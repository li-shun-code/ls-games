import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Moon,
  Sun,
  Shield,
  Skull,
  Eye,
  FlaskConical,
  Crosshair,
  Send,
  RotateCcw,
  Cpu,
  Sparkles,
  Settings2,
  Trophy,
  Loader2,
  Users,
  Vote,
  FastForward,
} from 'lucide-react';
import {
  AI_NAMES,
  Camp,
  GamePhase,
  LogEntry,
  NightState,
  PERSONALITIES,
  Player,
  ROLE_INFO,
  Role,
  SeerCheck,
  WerewolfMode,
  checkWinner,
  getModeRoles,
} from './types';
import {
  WerewolfAIContext,
  decideVote,
  decideWolfTarget,
  generateDaySpeech,
  programHunterShoot,
  programSeerTarget,
  programWitchAction,
} from './ai';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { recordGameOutcome } from '../../services/stats';

interface WerewolfGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

/** Parse seat numbers and accusation/trust intent from human speech so program AI reacts */
function parseHumanSpeechSignals(text: string, maxSeat: number): Record<number, number> {
  const deltas: Record<number, number> = {};
  const matches = text.matchAll(/(\d+)\s*号/g);
  const negative = /怀疑|查杀|狼|投|出|踩|可疑|假|焊跳|划水|刀/.test(text);
  const positive = /金水|银水|好人|信|保|认下|站边/.test(text);

  for (const m of matches) {
    const seat = parseInt(m[1], 10);
    if (seat >= 2 && seat <= maxSeat) {
      if (negative && !positive) {
        deltas[seat] = (deltas[seat] ?? 0) + 2;
      } else if (positive && !negative) {
        deltas[seat] = (deltas[seat] ?? 0) - 1.5;
      } else {
        deltas[seat] = (deltas[seat] ?? 0) + 0.5;
      }
    }
  }
  return deltas;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const QUICK_SPEECHES = [
  '我是好人牌，先听完后置位发言再定票。',
  '我感觉 2号 发言有点划水，建议大家重点盘一盘。',
  '我是预言家，大家信我，跟着我走！',
  '先过麦，看大家投票站边情况。',
];

export const WerewolfGame: React.FC<WerewolfGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [mode, setMode] = useState<WerewolfMode>('6p');
  const [preferredRole, setPreferredRole] = useState<Role | 'random'>('random');
  const [aiEngineMode, setAiEngineMode] = useState<'program' | 'llm'>(() =>
    isLLMReady(llmConfig) ? 'llm' : 'program'
  );

  const [phase, setPhase] = useState<GamePhase>('setup');
  const [day, setDay] = useState(1);
  const [players, setPlayers] = useState<Player[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeLogTab, setActiveLogTab] = useState<'all' | 'public' | 'wolf'>('all');

  const [nightState, setNightState] = useState<NightState>({
    wolfTarget: null,
    seerTarget: null,
    witchSaved: false,
    witchPoisonTarget: null,
  });
  const [seerChecks, setSeerChecks] = useState<SeerCheck[]>([]);
  const [witchAntidote, setWitchAntidote] = useState(true);
  const [witchPoison, setWitchPoison] = useState(true);
  const [suspicion, setSuspicion] = useState<Record<number, number>>({});
  const [lastNightDead, setLastNightDead] = useState<number[]>([]);

  // Discussion & Voting states
  const [speakQueue, setSpeakQueue] = useState<number[]>([]);
  const [currentSpeakerSeat, setCurrentSpeakerSeat] = useState<number | null>(null);
  const [humanInput, setHumanInput] = useState('');
  const [votes, setVotes] = useState<Record<number, number | null>>({});
  const [hunterContext, setHunterContext] = useState<{
    seat: number;
    nextPhase: 'day_discuss' | 'night_wolf';
  } | null>(null);
  const [winner, setWinner] = useState<Camp | null>(null);
  const [busy, setBusy] = useState(false);

  const logEndRef = useRef<HTMLDivElement>(null);
  const runIdRef = useRef(0);
  const recordedWinRef = useRef(false);

  const llmAvailable = isLLMReady(llmConfig);
  const effectiveUseLLM = aiEngineMode === 'llm' && llmAvailable;
  const humanPlayer = players.find((p) => p.isHuman);

  useEffect(() => {
    if (!llmAvailable && aiEngineMode === 'llm') {
      setAiEngineMode('program');
    }
  }, [llmAvailable, aiEngineMode]);

  // Sound effects on phase transitions
  useEffect(() => {
    if (phase === 'night_wolf') {
      sound.playNight();
    } else if (phase === 'day_discuss') {
      sound.playDay();
    }
  }, [phase]);

  // Record game outcome & victory/defeat sound once
  useEffect(() => {
    if (!winner || !humanPlayer || recordedWinRef.current) return;
    recordedWinRef.current = true;
    const humanCamp: Camp = humanPlayer.role === 'werewolf' ? 'wolf' : 'good';
    if (winner === humanCamp) {
      sound.playWin();
      recordGameOutcome('werewolf', 'win');
    } else {
      sound.playLose();
      recordGameOutcome('werewolf', 'loss');
    }
    onStatsUpdated?.();
  }, [winner, humanPlayer, onStatsUpdated]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const appendLog = useCallback(
    (entry: Omit<LogEntry, 'id'>) => {
      setLogs((prev) => [
        ...prev,
        { ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
      ]);
    },
    []
  );

  const buildAIContext = useCallback(
    (overridePlayers?: Player[], overrideLogs?: LogEntry[]): WerewolfAIContext => ({
      day,
      players: overridePlayers ?? players,
      publicLogs: overrideLogs ?? logs,
      seerChecks,
      witchAntidoteAvailable: witchAntidote,
      witchPoisonAvailable: witchPoison,
      suspicion,
      lastNightDeadSeats: lastNightDead,
    }),
    [day, players, logs, seerChecks, witchAntidote, witchPoison, suspicion, lastNightDead]
  );

  /* ==================== START GAME ==================== */
  const startGame = () => {
    runIdRef.current += 1;
    recordedWinRef.current = false;
    const roles = shuffle(getModeRoles(mode));
    const names = shuffle(AI_NAMES);

    // Assign human to seat 1
    let humanRole = roles[0];
    if (preferredRole !== 'random' && roles.includes(preferredRole)) {
      const idx = roles.indexOf(preferredRole);
      [roles[0], roles[idx]] = [roles[idx], roles[0]];
      humanRole = roles[0];
    }

    const newPlayers: Player[] = roles.map((role, i) => ({
      seat: i + 1,
      name: i === 0 ? '你' : names[i - 1],
      isHuman: i === 0,
      role,
      alive: true,
      personality: PERSONALITIES[i % PERSONALITIES.length],
    }));

    const initSuspicion: Record<number, number> = {};
    newPlayers.forEach((p) => {
      initSuspicion[p.seat] = 0;
    });

    const initialLogs: LogEntry[] = [
      {
        id: 'init-1',
        day: 1,
        channel: 'system',
        speakerName: '法官',
        content: `新局开启（${mode === '6p' ? '6人速推局' : '9人标准局'}）。天黑请闭眼，第 1 夜降临。`,
      },
      {
        id: 'init-2',
        day: 1,
        channel: 'private',
        speakerName: '身份密函',
        content: `你的座位是 1号，真实身份为【${ROLE_INFO[humanRole].name}】。${ROLE_INFO[humanRole].desc}`,
      },
    ];

    if (humanRole === 'werewolf') {
      const mates = newPlayers
        .filter((p) => p.role === 'werewolf' && !p.isHuman)
        .map((p) => `${p.seat}号(${p.name})`)
        .join('、');
      initialLogs.push({
        id: 'init-3',
        day: 1,
        channel: 'wolf',
        speakerName: '狼人频道',
        content: `你的狼队友是：${mates}。`,
      });
    }

    setPlayers(newPlayers);
    setLogs(initialLogs);
    setDay(1);
    setSeerChecks([]);
    setWitchAntidote(true);
    setWitchPoison(true);
    setSuspicion(initSuspicion);
    setLastNightDead([]);
    setVotes({});
    setHunterContext(null);
    setWinner(null);
    setNightState({
      wolfTarget: null,
      seerTarget: null,
      witchSaved: false,
      witchPoisonTarget: null,
    });
    setPhase('night_wolf');
  };

  /* ==================== NIGHT RESOLVER ==================== */
  const resolveNightAndStartDay = useCallback(
    (finalNight: NightState, currentPlayers: Player[], currentDay: number) => {
      const deadSeats: number[] = [];
      let hunterKilledByWolf: number | null = null;

      const updated = currentPlayers.map((p) => {
        if (!p.alive) return p;
        const killedByWolf = finalNight.wolfTarget === p.seat && !finalNight.witchSaved;
        const killedByPoison = finalNight.witchPoisonTarget === p.seat;

        if (killedByWolf || killedByPoison) {
          deadSeats.push(p.seat);
          if (p.role === 'hunter' && killedByWolf && !killedByPoison) {
            hunterKilledByWolf = p.seat;
          }
          return {
            ...p,
            alive: false,
            deathCause: killedByPoison ? ('poison' as const) : ('wolf' as const),
            deathDay: currentDay,
          };
        }
        return p;
      });

      setPlayers(updated);
      setLastNightDead(deadSeats);

      const announceText =
        deadSeats.length === 0
          ? `天亮了！昨晚是个平安夜，无人倒牌。`
          : `天亮了！昨晚 ${deadSeats
              .map((s) => {
                const pl = updated.find((x) => x.seat === s);
                return `${s}号(${pl?.name})`;
              })
              .join('、')} 倒牌出局。`;

      appendLog({
        day: currentDay,
        channel: 'system',
        speakerName: '法官',
        content: announceText,
      });

      const win = checkWinner(updated);
      if (win) {
        setWinner(win);
        setPhase('game_over');
        appendLog({
          day: currentDay,
          channel: 'system',
          speakerName: '法官',
          content: win === 'good' ? '所有狼人已被放逐，好人阵营获胜！' : '狼人数量已占优，狼人阵营获胜！',
        });
        return;
      }

      if (hunterKilledByWolf !== null) {
        setHunterContext({ seat: hunterKilledByWolf, nextPhase: 'day_discuss' });
        setPhase('day_hunter');
        return;
      }

      const aliveSeats = updated.filter((p) => p.alive).map((p) => p.seat);
      setSpeakQueue(aliveSeats);
      setCurrentSpeakerSeat(aliveSeats[0] ?? null);
      setPhase('day_discuss');
    },
    [appendLog]
  );

  /* ==================== NIGHT PHASE AUTOMATION ==================== */
  useEffect(() => {
    const currentRun = runIdRef.current;
    let cancelled = false;

    const handleNightWolf = async () => {
      const aliveWolves = players.filter((p) => p.alive && p.role === 'werewolf');
      if (aliveWolves.length === 0) {
        setPhase('night_seer');
        return;
      }
      // If human is an alive werewolf, wait for human to pick target
      if (humanPlayer?.alive && humanPlayer.role === 'werewolf') return;

      setBusy(true);
      await new Promise((r) => setTimeout(r, 650));
      if (cancelled || runIdRef.current !== currentRun) return;

      const leadWolf = aliveWolves[0];
      const decision = await decideWolfTarget(leadWolf, buildAIContext(), effectiveUseLLM, llmConfig);
      if (cancelled || runIdRef.current !== currentRun) return;

      setNightState((prev) => ({ ...prev, wolfTarget: decision.targetSeat }));
      setBusy(false);
      setPhase('night_seer');
    };

    const handleNightSeer = async () => {
      const seer = players.find((p) => p.alive && p.role === 'seer');
      if (!seer) {
        setPhase('night_witch');
        return;
      }
      if (seer.isHuman) return; // Wait for human seer click

      setBusy(true);
      await new Promise((r) => setTimeout(r, 500));
      if (cancelled || runIdRef.current !== currentRun) return;

      const targetSeat = programSeerTarget(seer, buildAIContext());
      const targetPlayer = players.find((p) => p.seat === targetSeat);
      if (targetPlayer) {
        setSeerChecks((prev) => [
          ...prev,
          { day, targetSeat, isWolf: targetPlayer.role === 'werewolf' },
        ]);
      }
      setNightState((prev) => ({ ...prev, seerTarget: targetSeat }));
      setBusy(false);
      setPhase('night_witch');
    };

    const handleNightWitch = async () => {
      const witch = players.find((p) => p.alive && p.role === 'witch');
      if (!witch || (!witchAntidote && !witchPoison)) {
        resolveNightAndStartDay(nightState, players, day);
        return;
      }
      if (witch.isHuman) return; // Wait for human witch decision

      setBusy(true);
      await new Promise((r) => setTimeout(r, 550));
      if (cancelled || runIdRef.current !== currentRun) return;

      const action = programWitchAction(witch, nightState.wolfTarget, buildAIContext());
      const finalNight: NightState = {
        ...nightState,
        witchSaved: action.save,
        witchPoisonTarget: action.poisonTarget,
      };
      if (action.save) setWitchAntidote(false);
      if (action.poisonTarget !== null) setWitchPoison(false);
      setNightState(finalNight);
      setBusy(false);
      resolveNightAndStartDay(finalNight, players, day);
    };

    if (phase === 'night_wolf') handleNightWolf();
    else if (phase === 'night_seer') handleNightSeer();
    else if (phase === 'night_witch') handleNightWitch();

    return () => {
      cancelled = true;
    };
  }, [
    phase,
    players,
    humanPlayer,
    day,
    nightState,
    witchAntidote,
    witchPoison,
    effectiveUseLLM,
    llmConfig,
    buildAIContext,
    resolveNightAndStartDay,
  ]);

  /* ==================== HUNTER PHASE AUTOMATION ==================== */
  useEffect(() => {
    if (phase !== 'day_hunter' || !hunterContext) return;
    const hunter = players.find((p) => p.seat === hunterContext.seat);
    if (!hunter || hunter.isHuman) return;

    const currentRun = runIdRef.current;
    let cancelled = false;

    const runAIHunter = async () => {
      setBusy(true);
      await new Promise((r) => setTimeout(r, 800));
      if (cancelled || runIdRef.current !== currentRun) return;

      const target = programHunterShoot(hunter, buildAIContext());
      setBusy(false);
      finishHunterShot(target);
    };

    runAIHunter();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, hunterContext]);

  const finishHunterShot = (targetSeat: number | null) => {
    if (!hunterContext) return;
    let updated = players;
    if (targetSeat !== null) {
      const targetPl = players.find((p) => p.seat === targetSeat);
      updated = players.map((p) =>
        p.seat === targetSeat
          ? { ...p, alive: false, deathCause: 'hunter' as const, deathDay: day }
          : p
      );
      setPlayers(updated);
      appendLog({
        day,
        channel: 'system',
        speakerName: '猎人开枪',
        content: `${hunterContext.seat}号 猎人发动技能，开枪带走了 ${targetSeat}号(${targetPl?.name})！`,
      });
    } else {
      appendLog({
        day,
        channel: 'system',
        speakerName: '猎人技能',
        content: `${hunterContext.seat}号 猎人选择压枪不开。`,
      });
    }

    const win = checkWinner(updated);
    if (win) {
      setWinner(win);
      setPhase('game_over');
      appendLog({
        day,
        channel: 'system',
        speakerName: '法官',
        content: win === 'good' ? '所有狼人已出局，好人阵营获胜！' : '狼人阵营获胜！',
      });
      return;
    }

    const next = hunterContext.nextPhase;
    setHunterContext(null);
    if (next === 'day_discuss') {
      const aliveSeats = updated.filter((p) => p.alive).map((p) => p.seat);
      setSpeakQueue(aliveSeats);
      setCurrentSpeakerSeat(aliveSeats[0] ?? null);
      setPhase('day_discuss');
    } else {
      startNextNight(day + 1);
    }
  };

  /* ==================== DAY DISCUSSION AUTOMATION ==================== */
  const advanceSpeaker = useCallback(
    (finishedSeat: number, queue: number[]) => {
      const idx = queue.indexOf(finishedSeat);
      if (idx >= 0 && idx + 1 < queue.length) {
        setCurrentSpeakerSeat(queue[idx + 1]);
      } else {
        setCurrentSpeakerSeat(null);
        setVotes({});
        appendLog({
          day,
          channel: 'system',
          speakerName: '法官',
          content: `第 ${day} 天发言结束，进入放逐投票环节！`,
        });
        setPhase('day_vote');
      }
    },
    [day, appendLog]
  );

  useEffect(() => {
    if (phase !== 'day_discuss' || currentSpeakerSeat === null) return;
    const speaker = players.find((p) => p.seat === currentSpeakerSeat);
    if (!speaker || !speaker.alive) {
      advanceSpeaker(currentSpeakerSeat, speakQueue);
      return;
    }
    if (speaker.isHuman) return; // Wait for human speech input

    const currentRun = runIdRef.current;
    let cancelled = false;

    const runAISpeech = async () => {
      setBusy(true);
      if (!effectiveUseLLM) {
        await new Promise((r) => setTimeout(r, 850));
      }
      if (cancelled || runIdRef.current !== currentRun) return;

      const res = await generateDaySpeech(speaker, buildAIContext(), effectiveUseLLM, llmConfig);
      if (cancelled || runIdRef.current !== currentRun) return;

      appendLog({
        day,
        channel: 'public',
        speakerSeat: speaker.seat,
        speakerName: `${speaker.seat}号 ${speaker.name}`,
        content: res.speech,
        byLLM: res.byLLM,
      });

      if (res.accusedSeat) {
        setSuspicion((prev) => ({
          ...prev,
          [res.accusedSeat!]: (prev[res.accusedSeat!] ?? 0) + 1.5,
        }));
      }

      setBusy(false);
      advanceSpeaker(speaker.seat, speakQueue);
    };

    runAISpeech();
    return () => {
      cancelled = true;
    };
  }, [
    phase,
    currentSpeakerSeat,
    speakQueue,
    players,
    day,
    effectiveUseLLM,
    llmConfig,
    buildAIContext,
    appendLog,
    advanceSpeaker,
  ]);

  /* ==================== VOTING & EXILE ==================== */
  const startNextNight = useCallback(
    (nextDay: number) => {
      setDay(nextDay);
      setNightState({
        wolfTarget: null,
        seerTarget: null,
        witchSaved: false,
        witchPoisonTarget: null,
      });
      appendLog({
        day: nextDay,
        channel: 'system',
        speakerName: '法官',
        content: `天黑请闭眼，第 ${nextDay} 夜降临。`,
      });
      setPhase('night_wolf');
    },
    [appendLog]
  );

  const finalizeVotes = useCallback(
    async (humanVote: number | null | 'skip_human') => {
      const currentRun = runIdRef.current;
      setBusy(true);

      const allVotes: Record<number, number | null> = {};
      if (humanPlayer?.alive && humanVote !== 'skip_human') {
        allVotes[humanPlayer.seat] = humanVote;
      }

      const aliveAIs = players.filter((p) => p.alive && !p.isHuman);
      const ctx = buildAIContext();

      // Gather AI votes in parallel
      const aiResults = await Promise.all(
        aliveAIs.map(async (ai) => {
          const res = await decideVote(ai, ctx, effectiveUseLLM, llmConfig);
          return { seat: ai.seat, target: res.targetSeat };
        })
      );

      if (runIdRef.current !== currentRun) return;

      aiResults.forEach((r) => {
        allVotes[r.seat] = r.target;
      });

      setVotes(allVotes);

      // Tally votes
      const tally: Record<number, number> = {};
      const detailLines: string[] = [];
      Object.entries(allVotes).forEach(([voterStr, target]) => {
        const voter = Number(voterStr);
        if (target !== null) {
          tally[target] = (tally[target] ?? 0) + 1;
          detailLines.push(`${voter}号→${target}号`);
        } else {
          detailLines.push(`${voter}号弃票`);
        }
      });

      let maxVotes = 0;
      let leaders: number[] = [];
      Object.entries(tally).forEach(([seatStr, count]) => {
        const seat = Number(seatStr);
        if (count > maxVotes) {
          maxVotes = count;
          leaders = [seat];
        } else if (count === maxVotes) {
          leaders.push(seat);
        }
      });

      appendLog({
        day,
        channel: 'system',
        speakerName: '投票统计',
        content: `票型：${detailLines.join('，')}。`,
      });

      if (leaders.length !== 1 || maxVotes === 0) {
        appendLog({
          day,
          channel: 'system',
          speakerName: '法官',
          content: '平票或无人得票，今日无人被放逐。',
        });
        await new Promise((r) => setTimeout(r, 900));
        if (runIdRef.current !== currentRun) return;
        setBusy(false);
        startNextNight(day + 1);
        return;
      }

      const exiledSeat = leaders[0];
      const exiledPlayer = players.find((p) => p.seat === exiledSeat);
      const updated = players.map((p) =>
        p.seat === exiledSeat
          ? { ...p, alive: false, deathCause: 'vote' as const, deathDay: day }
          : p
      );
      setPlayers(updated);

      appendLog({
        day,
        channel: 'system',
        speakerName: '法官',
        content: `${exiledSeat}号(${exiledPlayer?.name}) 以 ${maxVotes} 票被放逐出局！`,
      });

      const win = checkWinner(updated);
      if (win) {
        setBusy(false);
        setWinner(win);
        setPhase('game_over');
        appendLog({
          day,
          channel: 'system',
          speakerName: '法官',
          content: win === 'good' ? '所有狼人已被放逐，好人阵营获胜！' : '狼人数量占优，狼人阵营获胜！',
        });
        return;
      }

      if (exiledPlayer?.role === 'hunter') {
        setBusy(false);
        setHunterContext({ seat: exiledSeat, nextPhase: 'night_wolf' });
        setPhase('day_hunter');
        return;
      }

      await new Promise((r) => setTimeout(r, 900));
      if (runIdRef.current !== currentRun) return;
      setBusy(false);
      startNextNight(day + 1);
    },
    [
      humanPlayer,
      players,
      buildAIContext,
      effectiveUseLLM,
      llmConfig,
      day,
      appendLog,
      startNextNight,
    ]
  );

  // Auto-resolve vote if human is already dead
  useEffect(() => {
    if (phase === 'day_vote' && humanPlayer && !humanPlayer.alive && !busy) {
      finalizeVotes('skip_human');
    }
  }, [phase, humanPlayer, busy, finalizeVotes]);

  /* ==================== HUMAN ACTION HANDLERS ==================== */
  const handleHumanWolfKill = (targetSeat: number) => {
    const targetPl = players.find((p) => p.seat === targetSeat);
    appendLog({
      day,
      channel: 'wolf',
      speakerName: '狼人频道',
      content: `你与狼队友锁定了今晚袭击目标：${targetSeat}号(${targetPl?.name})。`,
    });
    setNightState((prev) => ({ ...prev, wolfTarget: targetSeat }));
    setPhase('night_seer');
  };

  const handleHumanSeerCheck = (targetSeat: number) => {
    const targetPl = players.find((p) => p.seat === targetSeat);
    if (!targetPl) return;
    const isWolf = targetPl.role === 'werewolf';
    setSeerChecks((prev) => [...prev, { day, targetSeat, isWolf }]);
    appendLog({
      day,
      channel: 'private',
      speakerName: '预言家查验',
      content: `第 ${day} 夜查验结果：${targetSeat}号(${targetPl.name}) 是【${
        isWolf ? '狼人 (查杀)' : '好人 (金水)'
      }】！`,
    });
    setNightState((prev) => ({ ...prev, seerTarget: targetSeat }));
    setPhase('night_witch');
  };

  const handleHumanWitchChoice = (save: boolean, poisonTarget: number | null) => {
    const finalNight: NightState = {
      ...nightState,
      witchSaved: save,
      witchPoisonTarget: poisonTarget,
    };
    if (save) {
      setWitchAntidote(false);
      appendLog({
        day,
        channel: 'private',
        speakerName: '女巫记录',
        content: `你使用了解药，救活了 ${nightState.wolfTarget}号。`,
      });
    } else if (poisonTarget !== null) {
      setWitchPoison(false);
      appendLog({
        day,
        channel: 'private',
        speakerName: '女巫记录',
        content: `你使用了毒药，毒杀了 ${poisonTarget}号。`,
      });
    } else {
      appendLog({
        day,
        channel: 'private',
        speakerName: '女巫记录',
        content: '今晚你选择不使用药水。',
      });
    }
    setNightState(finalNight);
    resolveNightAndStartDay(finalNight, players, day);
  };

  const handleHumanSpeechSubmit = (text?: string) => {
    if (!humanPlayer || currentSpeakerSeat !== humanPlayer.seat) return;
    const content = (text ?? humanInput).trim() || '我暂时过麦，听后置位发言。';
    appendLog({
      day,
      channel: 'public',
      speakerSeat: humanPlayer.seat,
      speakerName: `${humanPlayer.seat}号 你`,
      content,
    });
    const deltas = parseHumanSpeechSignals(content, players.length);
    if (Object.keys(deltas).length > 0) {
      setSuspicion((prev) => {
        const next = { ...prev };
        Object.entries(deltas).forEach(([seatStr, delta]) => {
          const s = Number(seatStr);
          next[s] = (next[s] ?? 0) + delta;
        });
        return next;
      });
    }
    setHumanInput('');
    advanceSpeaker(humanPlayer.seat, speakQueue);
  };

  /* ==================== RENDER HELPERS ==================== */
  const canSeeRole = (p: Player) => {
    if (phase === 'game_over') return true;
    if (p.isHuman) return true;
    if (humanPlayer?.role === 'werewolf' && p.role === 'werewolf') return true;
    return false;
  };

  const filteredLogs = logs.filter((l) => {
    if (activeLogTab === 'public') return l.channel === 'public' || l.channel === 'system';
    if (activeLogTab === 'wolf') return l.channel === 'wolf' || l.channel === 'private';
    return true;
  });

  const isNight =
    phase === 'night_wolf' || phase === 'night_seer' || phase === 'night_witch';

  /* ==================== SETUP SCREEN ==================== */
  if (phase === 'setup') {
    const modeRoles = mode === '6p'
      ? (['random', 'werewolf', 'seer', 'witch', 'villager'] as const)
      : (['random', 'werewolf', 'seer', 'witch', 'hunter', 'villager'] as const);

    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="rounded-3xl border border-stone-800 bg-gradient-to-b from-stone-900/95 to-stone-950 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-medium mb-3">
                <Moon className="w-3.5 h-3.5" />
                单人沉浸式 AI 狼人杀
              </div>
              <h2 className="text-2xl font-serif font-bold text-stone-100">月夜狼影 · 创建牌局</h2>
              <p className="text-sm text-stone-400 mt-1">
                支持内置逻辑推断程序 AI 零门槛开玩；配置大模型后，每位 AI 玩家将独立思考、演戏与辩论。
              </p>
            </div>
            <button
              onClick={onOpenLLMConfig}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-700 bg-stone-800 text-xs font-medium text-amber-300 hover:bg-stone-700"
            >
              <Settings2 className="w-4 h-4" />
              大模型配置
            </button>
          </div>

          {/* Mode Selection */}
          <div>
            <label className="block text-xs font-medium text-stone-400 mb-2">选择板子人数</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('6p');
                  if (preferredRole === 'hunter') setPreferredRole('random');
                }}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  mode === '6p'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-stone-800 bg-stone-900/60 hover:border-stone-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-100">6 人速推局</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                    推荐体验
                  </span>
                </div>
                <p className="text-xs text-stone-400 mt-1.5">
                  2 狼人 · 1 预言家 · 1 女巫 · 2 平民（节奏明快，适合快速推理）
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('9p')}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  mode === '9p'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-stone-800 bg-stone-900/60 hover:border-stone-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-100">9 人标准局</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                    完整神职
                  </span>
                </div>
                <p className="text-xs text-stone-400 mt-1.5">
                  3 狼人 · 1 预言家 · 1 女巫 · 1 猎人 · 3 平民（经典博弈对抗）
                </p>
              </button>
            </div>
          </div>

          {/* Role Preference */}
          <div>
            <label className="block text-xs font-medium text-stone-400 mb-2">你的身份分配</label>
            <div className="flex flex-wrap gap-2">
              {modeRoles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPreferredRole(r)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    preferredRole === r
                      ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                      : 'border-stone-700/80 bg-stone-800/50 text-stone-300 hover:border-stone-600'
                  }`}
                >
                  {r === 'random' ? '随机分配' : `体验：${ROLE_INFO[r].name}`}
                </button>
              ))}
            </div>
          </div>

          {/* AI Engine */}
          <div>
            <label className="block text-xs font-medium text-stone-400 mb-2">AI 玩家驱动引擎</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAiEngineMode('program')}
                className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-left transition-colors ${
                  !effectiveUseLLM
                    ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                    : 'border-stone-800 bg-stone-900/60 text-stone-400'
                }`}
              >
                <Cpu className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">内置程序 AI</div>
                  <div className="text-[11px] opacity-75">零延迟、信念推断、离线畅玩</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!llmAvailable) onOpenLLMConfig();
                  else setAiEngineMode('llm');
                }}
                className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-left transition-colors ${
                  effectiveUseLLM
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-100'
                    : 'border-stone-800 bg-stone-900/60 text-stone-400'
                }`}
              >
                <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">
                    {llmAvailable ? `大模型 (${llmConfig.model})` : '配置大模型 AI'}
                  </div>
                  <div className="text-[11px] opacity-75">
                    {llmAvailable ? '自然辩论发言与高阶伪装' : '点击填写 API Key 启用'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startGame}
            className="w-full py-3.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-500 to-orange-500 text-stone-950 hover:from-amber-400 hover:to-orange-400 transition-all shadow-lg shadow-amber-500/20"
          >
            发牌入座 · 开始游戏
          </button>
        </div>
      </div>
    );
  }

  /* ==================== ACTIVE GAME TABLE ==================== */
  const humanTurnToSpeak =
    phase === 'day_discuss' && humanPlayer?.alive && currentSpeakerSeat === humanPlayer.seat;
  const humanTurnToVote = phase === 'day_vote' && humanPlayer?.alive && !busy;
  const humanTurnWolf =
    phase === 'night_wolf' && humanPlayer?.alive && humanPlayer.role === 'werewolf';
  const humanTurnSeer =
    phase === 'night_seer' && humanPlayer?.alive && humanPlayer.role === 'seer';
  const humanTurnWitch =
    phase === 'night_witch' && humanPlayer?.alive && humanPlayer.role === 'witch';
  const humanTurnHunter =
    phase === 'day_hunter' && hunterContext?.seat === humanPlayer?.seat;

  return (
    <div className="max-w-7xl mx-auto px-4 py-5">
      {/* Top Phase Banner */}
      <div
        className={`mb-5 rounded-2xl border px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          isNight
            ? 'bg-indigo-950/45 border-indigo-800/60'
            : phase === 'game_over'
            ? 'bg-amber-950/45 border-amber-700/60'
            : 'bg-stone-900/90 border-stone-800'
        }`}
      >
        <div className="flex items-center gap-3">
          {isNight ? (
            <Moon className="w-5 h-5 text-indigo-400" />
          ) : phase === 'game_over' ? (
            <Trophy className="w-5 h-5 text-amber-400" />
          ) : (
            <Sun className="w-5 h-5 text-amber-400" />
          )}
          <div>
            <div className="text-sm font-semibold text-stone-100">
              第 {day} {isNight ? '夜' : '天'} ·{' '}
              {phase === 'night_wolf' && '狼人袭击阶段'}
              {phase === 'night_seer' && '预言家查验阶段'}
              {phase === 'night_witch' && '女巫用药阶段'}
              {phase === 'day_hunter' && '猎人开枪阶段'}
              {phase === 'day_discuss' && '白天自由发言'}
              {phase === 'day_vote' && '放逐投票阶段'}
              {phase === 'game_over' &&
                (winner === 'good' ? '好人阵营胜利！' : '狼人阵营胜利！')}
            </div>
            {humanPlayer && (
              <div className="text-xs text-stone-400 mt-0.5 flex flex-wrap items-center gap-2">
                <span>
                  你的身份：
                  <strong className="text-amber-300">{ROLE_INFO[humanPlayer.role].name}</strong>
                </span>
                <span>·</span>
                <span>{humanPlayer.alive ? '存活' : '已出局（观战中）'}</span>
                {humanPlayer.role === 'witch' && (
                  <>
                    <span>·</span>
                    <span className="text-purple-300">
                      解药{witchAntidote ? '✓' : '✗'} / 毒药{witchPoison ? '✓' : '✗'}
                    </span>
                  </>
                )}
                {humanPlayer.role === 'seer' && seerChecks.length > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-sky-300">已查验 {seerChecks.length} 人</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {busy && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 px-2.5 py-1 rounded-lg bg-amber-500/10">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {effectiveUseLLM ? '大模型思考中...' : 'AI 推演中...'}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              runIdRef.current += 1;
              setPhase('setup');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重开新局
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Seats & Action Console */}
        <div className="lg:col-span-7 space-y-5">
          {/* Player Seat Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {players.map((p) => {
              const isSpeaking = phase === 'day_discuss' && currentSpeakerSeat === p.seat;
              const roleVisible = canSeeRole(p);
              const checkedRecord =
                humanPlayer?.role === 'seer'
                  ? seerChecks.find((c) => c.targetSeat === p.seat)
                  : undefined;

              return (
                <div
                  key={p.seat}
                  className={`relative rounded-2xl border p-3.5 transition-all ${
                    !p.alive
                      ? 'bg-stone-950/70 border-stone-800/60 opacity-55'
                      : isSpeaking
                      ? 'bg-amber-950/35 border-amber-500 shadow-lg shadow-amber-500/10'
                      : p.isHuman
                      ? 'bg-stone-900/95 border-amber-500/45'
                      : 'bg-stone-900/80 border-stone-800'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                          !p.alive
                            ? 'bg-stone-800 text-stone-500'
                            : p.isHuman
                            ? 'bg-amber-500 text-stone-950'
                            : 'bg-stone-800 text-stone-200'
                        }`}
                      >
                        {p.seat}
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-stone-100 leading-tight">
                          {p.name}
                          {p.isHuman && (
                            <span className="ml-1 text-[10px] text-amber-400">(你)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {p.isHuman ? '人类玩家' : p.personality}
                        </div>
                      </div>
                    </div>

                    {!p.alive && <Skull className="w-4 h-4 text-rose-400/80" />}
                    {isSpeaking && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-medium">
                        发言中
                      </span>
                    )}
                  </div>

                  {/* Role & Status Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {roleVisible ? (
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-md border font-medium ${
                          ROLE_INFO[p.role].badgeClass
                        }`}
                      >
                        {ROLE_INFO[p.role].name}
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-md border border-stone-700/80 bg-stone-800/60 text-stone-400">
                        身份未知
                      </span>
                    )}

                    {checkedRecord && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                          checkedRecord.isWolf
                            ? 'bg-rose-500/25 text-rose-300'
                            : 'bg-emerald-500/25 text-emerald-300'
                        }`}
                      >
                        {checkedRecord.isWolf ? '已验:狼人' : '已验:金水'}
                      </span>
                    )}

                    {!p.alive && p.deathCause && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 text-stone-400">
                        {p.deathCause === 'wolf' && '被刀'}
                        {p.deathCause === 'poison' && '被毒'}
                        {p.deathCause === 'vote' && '被放逐'}
                        {p.deathCause === 'hunter' && '中枪'}
                      </span>
                    )}

                    {votes[p.seat] !== undefined && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        {votes[p.seat] === null ? '上轮弃票' : `投→${votes[p.seat]}号`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Action Console */}
          <div className="rounded-2xl border border-stone-800 bg-stone-900/90 p-5">
            {/* 1. Human Wolf Night Kill */}
            {humanTurnWolf && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                  <Skull className="w-4 h-4" />
                  狼人请睁眼：选择今晚要袭击的目标
                </div>
                <div className="flex flex-wrap gap-2">
                  {players
                    .filter((p) => p.alive && p.role !== 'werewolf')
                    .map((p) => (
                      <button
                        key={p.seat}
                        type="button"
                        onClick={() => handleHumanWolfKill(p.seat)}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium border border-rose-500/40 bg-rose-950/40 text-rose-200 hover:bg-rose-600 hover:text-white transition-colors"
                      >
                        袭击 {p.seat}号 ({p.name})
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* 2. Human Seer Night Check */}
            {humanTurnSeer && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-sky-300">
                  <Eye className="w-4 h-4" />
                  预言家请睁眼：选择今晚要查验身份的玩家
                </div>
                <div className="flex flex-wrap gap-2">
                  {players
                    .filter((p) => p.alive && !p.isHuman)
                    .map((p) => (
                      <button
                        key={p.seat}
                        type="button"
                        onClick={() => handleHumanSeerCheck(p.seat)}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium border border-sky-500/40 bg-sky-950/40 text-sky-200 hover:bg-sky-600 hover:text-white transition-colors"
                      >
                        查验 {p.seat}号 ({p.name})
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* 3. Human Witch Night Action */}
            {humanTurnWitch && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-purple-300">
                  <FlaskConical className="w-4 h-4" />
                  女巫请睁眼：今晚 {nightState.wolfTarget}号 遭到狼人袭击
                </div>
                <div className="flex flex-wrap gap-2">
                  {witchAntidote && nightState.wolfTarget !== null && (
                    <button
                      type="button"
                      onClick={() => handleHumanWitchChoice(true, null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500"
                    >
                      使用解药救活 {nightState.wolfTarget}号
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleHumanWitchChoice(false, null)}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700"
                  >
                    今晚不用药
                  </button>
                </div>
                {witchPoison && (
                  <div className="pt-2 border-t border-stone-800">
                    <div className="text-xs text-stone-400 mb-2">或使用毒药毒杀一名玩家：</div>
                    <div className="flex flex-wrap gap-2">
                      {players
                        .filter((p) => p.alive && !p.isHuman)
                        .map((p) => (
                          <button
                            key={p.seat}
                            type="button"
                            onClick={() => handleHumanWitchChoice(false, p.seat)}
                            className="px-3 py-1.5 rounded-lg text-xs border border-purple-500/40 bg-purple-950/40 text-purple-200 hover:bg-purple-600 hover:text-white"
                          >
                            毒杀 {p.seat}号 ({p.name})
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. Human Hunter Shot */}
            {humanTurnHunter && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                  <Crosshair className="w-4 h-4" />
                  你倒牌了！作为猎人，你可以开枪带走一名玩家：
                </div>
                <div className="flex flex-wrap gap-2">
                  {players
                    .filter((p) => p.alive && !p.isHuman)
                    .map((p) => (
                      <button
                        key={p.seat}
                        type="button"
                        onClick={() => finishHunterShot(p.seat)}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium border border-amber-500/50 bg-amber-950/40 text-amber-200 hover:bg-amber-500 hover:text-stone-950"
                      >
                        开枪带走 {p.seat}号 ({p.name})
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => finishHunterShot(null)}
                    className="px-3.5 py-2 rounded-xl text-xs border border-stone-700 bg-stone-800 text-stone-300"
                  >
                    压枪不开
                  </button>
                </div>
              </div>
            )}

            {/* 5. Human Day Speech */}
            {humanTurnToSpeak && (
              <div className="space-y-3">
                <div className="text-sm font-semibold text-amber-300">
                  轮到你（1号）发言！陈述你的推理或伪装：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SPEECHES.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setHumanInput(s)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-stone-800 text-stone-300 hover:bg-stone-700 border border-stone-700/70"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={humanInput}
                    onChange={(e) => setHumanInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleHumanSpeechSubmit();
                    }}
                    placeholder="输入你的发言内容，回车发送..."
                    className="flex-1 rounded-xl border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleHumanSpeechSubmit()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400"
                  >
                    <Send className="w-3.5 h-3.5" />
                    发言
                  </button>
                </div>
              </div>
            )}

            {/* 6. Human Day Vote */}
            {humanTurnToVote && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                  <Vote className="w-4 h-4" />
                  投票放逐环节：请选择你认为最可疑的玩家
                </div>
                <div className="flex flex-wrap gap-2">
                  {players
                    .filter((p) => p.alive && !p.isHuman)
                    .map((p) => (
                      <button
                        key={p.seat}
                        type="button"
                        onClick={() => finalizeVotes(p.seat)}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium border border-amber-500/40 bg-stone-800 text-stone-100 hover:bg-amber-500 hover:text-stone-950 transition-colors"
                      >
                        投给 {p.seat}号 ({p.name})
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => finalizeVotes(null)}
                    className="px-3.5 py-2 rounded-xl text-xs border border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200"
                  >
                    弃票
                  </button>
                </div>
              </div>
            )}

            {/* 7. Game Over */}
            {phase === 'game_over' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-amber-300">
                    {winner === 'good' ? '好人阵营大获全胜！' : '狼人阵营统治了村庄！'}
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    所有玩家真实身份已在上方座位卡中完整揭晓。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400"
                >
                  再来一局
                </button>
              </div>
            )}

            {/* 8. Waiting / AI acting state */}
            {!humanTurnWolf &&
              !humanTurnSeer &&
              !humanTurnWitch &&
              !humanTurnHunter &&
              !humanTurnToSpeak &&
              !humanTurnToVote &&
              phase !== 'game_over' && (
                <div className="flex items-center justify-between text-xs text-stone-400">
                  <div className="flex items-center gap-2">
                    <FastForward className="w-4 h-4 text-amber-400" />
                    <span>
                      {humanPlayer && !humanPlayer.alive
                        ? '你已出局，正在观战 AI 玩家的后续对局...'
                        : '其他玩家正在行动或发言，请留意右侧对局记录...'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-stone-500">
                    <Users className="w-3.5 h-3.5" />
                    存活 {players.filter((p) => p.alive).length}/{players.length}
                  </div>
                </div>
              )}
          </div>
        </div>

        {/* Right: Live Transcript */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-800 bg-stone-900/85 flex flex-col h-[560px] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-200">
              <Shield className="w-4 h-4 text-amber-400" />
              对局实况与发言记录
            </div>
            <div className="flex gap-1">
              {(
                [
                  ['all', '全部'],
                  ['public', '公共'],
                  ['wolf', '密函'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveLogTab(tab)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    activeLogTab === tab
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredLogs.map((l) => (
              <div
                key={l.id}
                className={`rounded-xl p-3 text-xs leading-relaxed border ${
                  l.channel === 'system'
                    ? 'bg-stone-800/50 border-stone-700/60 text-amber-200/90'
                    : l.channel === 'wolf'
                    ? 'bg-rose-950/35 border-rose-800/50 text-rose-200'
                    : l.channel === 'private'
                    ? 'bg-indigo-950/35 border-indigo-800/50 text-indigo-200'
                    : 'bg-stone-950/70 border-stone-800 text-stone-200'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-stone-100">{l.speakerName}</span>
                  <div className="flex items-center gap-1.5">
                    {l.byLLM && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                        LLM
                      </span>
                    )}
                    <span className="text-[10px] text-stone-500">第{l.day}天</span>
                  </div>
                </div>
                <p>{l.content}</p>
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
};
