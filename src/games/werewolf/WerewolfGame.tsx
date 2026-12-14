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
  SlidersHorizontal,
  X,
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
  NightActionRecord,
  VoteRoundRecord,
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
import { CHARACTER_VOICES, playPresetVoice, speak, speakAsync, stopTTS, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { AvatarId, GameAvatar } from '../../components/GameAvatars';

interface WerewolfGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

const LIGHT_ROLE_BADGES: Record<Role, string> = {
  werewolf: 'bg-rose-50 text-rose-700 border-rose-200',
  seer: 'bg-sky-50 text-sky-700 border-sky-200',
  witch: 'bg-purple-50 text-purple-700 border-purple-200',
  hunter: 'bg-amber-50 text-amber-800 border-amber-200',
  villager: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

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
  const [witchSavedHistory, setWitchSavedHistory] = useState<NightActionRecord[]>([]);
  const [witchPoisonHistory, setWitchPoisonHistory] = useState<NightActionRecord[]>([]);
  const [wolfKillHistory, setWolfKillHistory] = useState<NightActionRecord[]>([]);
  const [voteHistory, setVoteHistory] = useState<VoteRoundRecord[]>([]);
  const [suspicion, setSuspicion] = useState<Record<number, number>>({});
  const [lastNightDead, setLastNightDead] = useState<number[]>([]);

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
  const [activeSpeech, setActiveSpeech] = useState<{ seat: number; name: string; text: string } | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [mobileTab, setMobileTab] = useState<'table' | 'logs'>('table');

  const logEndRef = useRef<HTMLDivElement>(null);
  const runIdRef = useRef(0);
  const recordedWinRef = useRef(false);
  const skipSpeechRef = useRef<(() => void) | null>(null);
  const manualSkipRef = useRef(false);
  const spokenTurnKeyRef = useRef<string | null>(null);

  const llmAvailable = isLLMReady(llmConfig);
  const effectiveUseLLM = aiEngineMode === 'llm' && llmAvailable;
  const humanPlayer = players.find((p) => p.isHuman);

  useEffect(() => {
    if (!llmAvailable && aiEngineMode === 'llm') {
      setAiEngineMode('program');
    }
  }, [llmAvailable, aiEngineMode]);

  useEffect(() => {
    if (phase === 'night_wolf') {
      sound.playNight();
      playPresetVoice('ww_night');
    } else if (phase === 'day_discuss') {
      sound.playDay();
    } else if (phase === 'day_vote') {
      playPresetVoice('ww_vote');
    }
  }, [phase]);

  useEffect(() => {
    if (!winner || !humanPlayer || recordedWinRef.current) return;
    recordedWinRef.current = true;
    const humanCamp: Camp = humanPlayer.role === 'werewolf' ? 'wolf' : 'good';
    if (winner === humanCamp) {
      sound.playWin();
      playPresetVoice('win');
      recordGameOutcome('werewolf', 'win');
    } else {
      sound.playLose();
      playPresetVoice('lose');
      recordGameOutcome('werewolf', 'loss');
    }
    onStatsUpdated?.();
  }, [winner, humanPlayer, onStatsUpdated]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const appendLog = useCallback((entry: Omit<LogEntry, 'id'>) => {
    setLogs((prev) => [
      ...prev,
      { ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
    ]);
  }, []);

  const buildAIContext = useCallback(
    (overridePlayers?: Player[], overrideLogs?: LogEntry[]): WerewolfAIContext => ({
      day,
      players: overridePlayers ?? players,
      publicLogs: overrideLogs ?? logs,
      seerChecks,
      witchAntidoteAvailable: witchAntidote,
      witchPoisonAvailable: witchPoison,
      witchSavedHistory,
      witchPoisonHistory,
      wolfKillHistory,
      voteHistory,
      speakOrder: speakQueue,
      suspicion,
      lastNightDeadSeats: lastNightDead,
    }),
    [
      day,
      players,
      logs,
      seerChecks,
      witchAntidote,
      witchPoison,
      witchSavedHistory,
      witchPoisonHistory,
      wolfKillHistory,
      voteHistory,
      speakQueue,
      suspicion,
      lastNightDead,
    ]
  );
  const buildAIContextRef = useRef(buildAIContext);
  buildAIContextRef.current = buildAIContext;

  const startGame = () => {
    stopTTS();
    skipSpeechRef.current?.();
    spokenTurnKeyRef.current = null;
    setActiveSpeech(null);
    runIdRef.current += 1;
    recordedWinRef.current = false;
    setShowConfig(false);
    const roles = shuffle(getModeRoles(mode));
    const names = shuffle(AI_NAMES);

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
    setWitchSavedHistory([]);
    setWitchPoisonHistory([]);
    setWolfKillHistory([]);
    setVoteHistory([]);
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

      playPresetVoice(deadSeats.length === 0 ? 'ww_peace' : 'ww_day');
      if (deadSeats.length > 0) {
        speak(`昨晚 ${deadSeats.map((s) => `${s}号`).join('、')} 倒牌出局。`, {
          voice: CHARACTER_VOICES.narrator,
          interrupt: false,
        });
      }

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
          content:
            win === 'good' ? '所有狼人已被放逐，好人阵营获胜！' : '狼人数量已占优，狼人阵营获胜！',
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

  useEffect(() => {
    const currentRun = runIdRef.current;
    let cancelled = false;

    const handleNightWolf = async () => {
      const aliveWolves = players.filter((p) => p.alive && p.role === 'werewolf');
      if (aliveWolves.length === 0) {
        setPhase('night_seer');
        return;
      }
      if (humanPlayer?.alive && humanPlayer.role === 'werewolf') return;

      setBusy(true);
      await waitForTTSIdle();
      if (cancelled || runIdRef.current !== currentRun) return;
      await new Promise((r) => setTimeout(r, 950));
      if (cancelled || runIdRef.current !== currentRun) return;

      const leadWolf = aliveWolves[0];
      const decision = await decideWolfTarget(
        leadWolf,
        buildAIContextRef.current(),
        effectiveUseLLM,
        llmConfig
      );
      if (cancelled || runIdRef.current !== currentRun) return;

      setWolfKillHistory((prev) => [...prev, { day, targetSeat: decision.targetSeat }]);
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
      if (seer.isHuman) return;

      setBusy(true);
      await waitForTTSIdle();
      if (cancelled || runIdRef.current !== currentRun) return;
      await new Promise((r) => setTimeout(r, 850));
      if (cancelled || runIdRef.current !== currentRun) return;

      const targetSeat = programSeerTarget(seer, buildAIContextRef.current());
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
        await waitForTTSIdle();
        if (cancelled || runIdRef.current !== currentRun) return;
        resolveNightAndStartDay(nightState, players, day);
        return;
      }
      if (witch.isHuman) return;

      setBusy(true);
      await waitForTTSIdle();
      if (cancelled || runIdRef.current !== currentRun) return;
      await new Promise((r) => setTimeout(r, 850));
      if (cancelled || runIdRef.current !== currentRun) return;

      const action = programWitchAction(witch, nightState.wolfTarget, buildAIContextRef.current());
      const finalNight: NightState = {
        ...nightState,
        witchSaved: action.save,
        witchPoisonTarget: action.poisonTarget,
      };
      if (action.save && nightState.wolfTarget !== null) {
        setWitchAntidote(false);
        setWitchSavedHistory((prev) => [...prev, { day, targetSeat: nightState.wolfTarget! }]);
      }
      if (action.poisonTarget !== null) {
        setWitchPoison(false);
        setWitchPoisonHistory((prev) => [...prev, { day, targetSeat: action.poisonTarget! }]);
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, day]);

  useEffect(() => {
    if (phase !== 'day_hunter' || !hunterContext) return;
    const hunter = players.find((p) => p.seat === hunterContext.seat);
    if (!hunter || hunter.isHuman) return;

    const currentRun = runIdRef.current;
    let cancelled = false;

    const runAIHunter = async () => {
      setBusy(true);
      await waitForTTSIdle();
      if (cancelled || runIdRef.current !== currentRun) return;
      await new Promise((r) => setTimeout(r, 1000));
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

  const handleSkipCurrentSpeech = () => {
    manualSkipRef.current = true;
    stopTTS();
    skipSpeechRef.current?.();
  };

  useEffect(() => {
    if (phase !== 'day_discuss' || currentSpeakerSeat === null) return;
    const speaker = players.find((p) => p.seat === currentSpeakerSeat);
    if (!speaker || !speaker.alive) {
      advanceSpeaker(currentSpeakerSeat, speakQueue);
      return;
    }
    if (speaker.isHuman) {
      setActiveSpeech(null);
      return;
    }

    const currentRun = runIdRef.current;
    const turnKey = `${currentRun}-${day}-${currentSpeakerSeat}`;
    if (spokenTurnKeyRef.current === turnKey) return;
    spokenTurnKeyRef.current = turnKey;

    let cancelled = false;
    manualSkipRef.current = false;

    const waitCancellable = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          skipSpeechRef.current = null;
          resolve();
        }, ms);
        skipSpeechRef.current = () => {
          clearTimeout(timer);
          skipSpeechRef.current = null;
          resolve();
        };
      });

    const runAISpeech = async () => {
      setBusy(true);
      const isFirstSpeaker = speakQueue[0] === speaker.seat;
      await waitForTTSIdle();
      if (cancelled || runIdRef.current !== currentRun) return;
      await waitCancellable(isFirstSpeaker ? 800 : 650);
      if (cancelled || runIdRef.current !== currentRun) return;

      const res = await generateDaySpeech(
        speaker,
        buildAIContextRef.current(),
        effectiveUseLLM,
        llmConfig
      );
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
      setActiveSpeech({ seat: speaker.seat, name: speaker.name, text: res.speech });

      const played = await speakAsync(res.speech, {
        voice: CHARACTER_VOICES.seat(speaker.seat),
        interrupt: false,
      });
      if (cancelled || runIdRef.current !== currentRun) return;

      if (!manualSkipRef.current) {
        if (!played) {
          const readMs = Math.min(8500, Math.max(3000, res.speech.length * 140));
          await waitCancellable(readMs);
        } else {
          await waitCancellable(750);
        }
      }
      if (cancelled || runIdRef.current !== currentRun) return;

      setActiveSpeech(null);
      advanceSpeaker(speaker.seat, speakQueue);
    };

    runAISpeech();
    return () => {
      cancelled = true;
      skipSpeechRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentSpeakerSeat, day]);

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

      await waitForTTSIdle();
      if (runIdRef.current !== currentRun) return;

      const exiledTarget = leaders.length === 1 && maxVotes > 0 ? leaders[0] : null;
      setVoteHistory((prev) => [...prev, { day, votes: allVotes, exiledSeat: exiledTarget }]);

      if (leaders.length !== 1 || maxVotes === 0) {
        appendLog({
          day,
          channel: 'system',
          speakerName: '法官',
          content: '平票或无人得票，今日无人被放逐。',
        });
        const played = await speakAsync('平票，今日无人被放逐。', {
          voice: CHARACTER_VOICES.narrator,
          interrupt: false,
        });
        if (runIdRef.current !== currentRun) return;
        await new Promise((r) => setTimeout(r, played ? 800 : 2600));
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
          content:
            win === 'good' ? '所有狼人已被放逐，好人阵营获胜！' : '狼人数量占优，狼人阵营获胜！',
        });
        return;
      }

      const exilePlayed = await speakAsync(`${exiledSeat}号以${maxVotes}票被放逐出局。`, {
        voice: CHARACTER_VOICES.narrator,
        interrupt: false,
      });
      if (runIdRef.current !== currentRun) return;

      if (exiledPlayer?.role === 'hunter') {
        setBusy(false);
        setHunterContext({ seat: exiledSeat, nextPhase: 'night_wolf' });
        setPhase('day_hunter');
        return;
      }

      await new Promise((r) => setTimeout(r, exilePlayed ? 800 : 2600));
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

  useEffect(() => {
    if (phase === 'day_vote' && humanPlayer && !humanPlayer.alive && !busy) {
      finalizeVotes('skip_human');
    }
  }, [phase, humanPlayer, busy, finalizeVotes]);

  const handleHumanWolfKill = (targetSeat: number) => {
    const targetPl = players.find((p) => p.seat === targetSeat);
    appendLog({
      day,
      channel: 'wolf',
      speakerName: '狼人频道',
      content: `你与狼队友锁定了今晚袭击目标：${targetSeat}号(${targetPl?.name})。`,
    });
    setWolfKillHistory((prev) => [...prev, { day, targetSeat }]);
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
      if (nightState.wolfTarget !== null) {
        setWitchSavedHistory((prev) => [...prev, { day, targetSeat: nightState.wolfTarget! }]);
      }
      appendLog({
        day,
        channel: 'private',
        speakerName: '女巫记录',
        content: `你使用了解药，救活了 ${nightState.wolfTarget}号。`,
      });
    } else if (poisonTarget !== null) {
      setWitchPoison(false);
      setWitchPoisonHistory((prev) => [...prev, { day, targetSeat: poisonTarget }]);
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

  /* ==================== SETUP SCREEN (CENTERED SINGLE SCREEN) ==================== */
  if (phase === 'setup') {
    const modeRoles =
      mode === '6p'
        ? (['random', 'werewolf', 'seer', 'witch', 'villager'] as const)
        : (['random', 'werewolf', 'seer', 'witch', 'hunter', 'villager'] as const);

    return (
      <div className="h-full w-full overflow-hidden flex items-center justify-center px-3 pt-12 pb-3 sm:p-4 bg-white">
        <div className="w-full max-w-2xl max-h-full overflow-y-auto rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 shadow-sm space-y-4 sm:space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-medium mb-2">
                <Moon className="w-3.5 h-3.5" />
                单人沉浸式 AI 狼人杀
              </div>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-stone-900">
                月夜狼影 · 创建牌局
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                内置逻辑推断程序 AI 零门槛开玩；配置大模型后，每位 AI 玩家将独立思考与辩论。
              </p>
            </div>
            <button
              onClick={onOpenLLMConfig}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              <Settings2 className="w-3.5 h-3.5 text-amber-600" />
              大模型配置
            </button>
          </div>

          {/* Mode Selection */}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">选择板子人数</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('6p');
                  if (preferredRole === 'hunter') setPreferredRole('random');
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  mode === '6p'
                    ? 'border-amber-500 bg-amber-50/70'
                    : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">6 人速推局</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    推荐
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-1">
                  2 狼 · 1 预 · 1 女 · 2 民（节奏明快）
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('9p')}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  mode === '9p'
                    ? 'border-amber-500 bg-amber-50/70'
                    : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">9 人标准局</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    完整神职
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-1">
                  3 狼 · 1 预 · 1 女 · 1 猎 · 3 民
                </p>
              </button>
            </div>
          </div>

          {/* Role Preference */}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">你的身份分配</label>
            <div className="flex flex-wrap gap-2">
              {modeRoles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPreferredRole(r)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    preferredRole === r
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {r === 'random' ? '随机分配' : `体验：${ROLE_INFO[r].name}`}
                </button>
              ))}
            </div>
          </div>

          {/* AI Engine */}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              AI 玩家驱动引擎
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAiEngineMode('program')}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                  !effectiveUseLLM
                    ? 'border-amber-500 bg-amber-50/70 text-stone-900'
                    : 'border-stone-200 bg-white text-stone-500'
                }`}
              >
                <Cpu className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">内置程序 AI</div>
                  <div className="text-[11px] opacity-75">零延迟、信念推断</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!llmAvailable) onOpenLLMConfig();
                  else setAiEngineMode('llm');
                }}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                  effectiveUseLLM
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-stone-200 bg-white text-stone-500'
                }`}
              >
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">
                    {llmAvailable ? `大模型 (${llmConfig.model})` : '配置大模型 AI'}
                  </div>
                  <div className="text-[11px] opacity-75">
                    {llmAvailable ? '自然辩论发言与伪装' : '点击填写 API Key'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startGame}
            className="w-full py-3 rounded-xl font-semibold text-sm bg-stone-900 text-white hover:bg-stone-800 transition-colors shadow-sm"
          >
            发牌入座 · 开始游戏
          </button>
        </div>
      </div>
    );
  }

  /* ==================== ACTIVE GAME TABLE (CENTERED SINGLE SCREEN) ==================== */
  const humanTurnToSpeak =
    phase === 'day_discuss' && humanPlayer?.alive && currentSpeakerSeat === humanPlayer.seat;
  const humanTurnToVote = phase === 'day_vote' && humanPlayer?.alive && !busy;
  const humanTurnWolf =
    phase === 'night_wolf' && humanPlayer?.alive && humanPlayer.role === 'werewolf';
  const humanTurnSeer =
    phase === 'night_seer' && humanPlayer?.alive && humanPlayer.role === 'seer';
  const humanTurnWitch =
    phase === 'night_witch' && humanPlayer?.alive && humanPlayer.role === 'witch';
  const humanTurnHunter = phase === 'day_hunter' && hunterContext?.seat === humanPlayer?.seat;

  const getPlayerAvatar = (p: Player, visible: boolean): AvatarId => {
    if (visible) {
      return `role_${p.role}` as AvatarId;
    }
    return `seat_${Math.min(9, Math.max(1, p.seat))}` as AvatarId;
  };

  return (
    <div className="relative h-full w-full overflow-hidden flex flex-col items-center justify-center px-1.5 sm:px-4 pt-12 pb-2 sm:py-4 bg-white">
      <div className="w-full max-w-6xl h-full max-h-[840px] flex flex-col gap-2 sm:gap-3 min-h-0">
        {/* Top Phase Banner */}
        <div
          className={`shrink-0 rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm transition-colors ${
            isNight
              ? 'bg-indigo-50/90 border-indigo-200'
              : phase === 'game_over'
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-stone-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {isNight ? (
              <Moon className="w-4 h-4 text-indigo-600" />
            ) : phase === 'game_over' ? (
              <Trophy className="w-4 h-4 text-amber-600" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <div>
              <div className="text-xs sm:text-sm font-semibold text-stone-900 leading-tight">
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
                <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span>
                    你的身份：
                    <strong className="text-amber-700">{ROLE_INFO[humanPlayer.role].name}</strong>
                  </span>
                  <span>·</span>
                  <span>{humanPlayer.alive ? '存活' : '已出局（观战中）'}</span>
                  {humanPlayer.role === 'witch' && (
                    <>
                      <span>·</span>
                      <span className="text-purple-700 font-medium">
                        解药{witchAntidote ? '✓' : '✗'} / 毒药{witchPoison ? '✓' : '✗'}
                      </span>
                    </>
                  )}
                  {humanPlayer.role === 'seer' && seerChecks.length > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-sky-700 font-medium">
                        已查验 {seerChecks.length} 人
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {busy && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-700 px-2 py-1 rounded-lg bg-amber-100/80">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="hidden sm:inline">
                  {effectiveUseLLM ? '大模型思考中' : 'AI 推演中'}
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                runIdRef.current += 1;
                setPhase('setup');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重开
            </button>
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                showConfig
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-stone-300 bg-stone-900 text-white hover:bg-stone-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showConfig ? '隐藏配置' : '配置'}</span>
            </button>
          </div>
        </div>

        {/* Mobile-only Tab Switcher between Seats & Live Logs */}
        <div className="shrink-0 flex lg:hidden items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
          <button
            type="button"
            onClick={() => setMobileTab('table')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mobileTab === 'table'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-500'
            }`}
          >
            牌桌座位 ({players.filter((p) => p.alive).length}活)
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('logs')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mobileTab === 'logs'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-500'
            }`}
          >
            实况发言 ({logs.length})
          </button>
        </div>

        {/* Main Centered Split (Fits remaining viewport height, zero page scroll) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3">
          {/* Left: Seats + Action Console */}
          <div className={`lg:col-span-7 flex flex-col gap-2.5 sm:gap-3 min-h-0 ${mobileTab === 'logs' ? 'hidden lg:flex' : 'flex'}`}>
            {/* Compact Player Seat Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 flex-1 min-h-0 overflow-y-auto pr-0.5 content-start">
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
                    className={`rounded-2xl border p-2 sm:p-3 transition-all ${
                      !p.alive
                        ? 'bg-stone-100 border-stone-200 opacity-60'
                        : isSpeaking
                        ? 'bg-amber-50 border-amber-400 shadow-sm ring-2 ring-amber-200'
                        : p.isHuman
                        ? 'bg-white border-amber-400/80 shadow-sm'
                        : 'bg-white border-stone-200 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <div className="relative shrink-0">
                          <GameAvatar
                            id={getPlayerAvatar(p, roleVisible)}
                            className={`w-10 h-10 sm:w-9 sm:h-9 ring-2 ${
                              !p.alive
                                ? 'ring-stone-300 grayscale'
                                : p.isHuman
                                ? 'ring-amber-400'
                                : 'ring-white'
                            } shadow-sm`}
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-stone-900 text-white text-[10px] font-bold flex items-center justify-center ring-1 ring-white">
                            {p.seat}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-xs font-semibold text-stone-900 truncate leading-tight">
                            {p.name}
                            {p.isHuman && (
                              <span className="ml-0.5 text-[11px] sm:text-[10px] text-amber-600">(你)</span>
                            )}
                          </div>
                          <div className="text-[11px] sm:text-[10px] text-stone-400 truncate">
                            {p.isHuman ? '人类玩家' : p.personality}
                          </div>
                        </div>
                      </div>

                      {!p.alive && <Skull className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-rose-500 shrink-0" />}
                      {isSpeaking && (
                        <span className="text-[11px] sm:text-[10px] px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 font-medium shrink-0">
                          发言
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {roleVisible ? (
                        <span
                          className={`text-[11px] sm:text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                            LIGHT_ROLE_BADGES[p.role]
                          }`}
                        >
                          {ROLE_INFO[p.role].name}
                        </span>
                      ) : (
                        <span className="text-[11px] sm:text-[10px] px-1.5 py-0.5 rounded border border-stone-200 bg-stone-50 text-stone-500">
                          身份未知
                        </span>
                      )}

                      {checkedRecord && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            checkedRecord.isWolf
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {checkedRecord.isWolf ? '狼人' : '金水'}
                        </span>
                      )}

                      {!p.alive && p.deathCause && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-200 text-stone-600">
                          {p.deathCause === 'wolf' && '被刀'}
                          {p.deathCause === 'poison' && '被毒'}
                          {p.deathCause === 'vote' && '放逐'}
                          {p.deathCause === 'hunter' && '中枪'}
                        </span>
                      )}

                      {votes[p.seat] !== undefined && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                          {votes[p.seat] === null ? '弃票' : `投${votes[p.seat]}号`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Action Console */}
            <div className="shrink-0 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm">
              {humanTurnWolf && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                    <Skull className="w-4 h-4" />
                    狼人请睁眼：选择今晚袭击目标
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players
                      .filter((p) => p.alive && p.role !== 'werewolf')
                      .map((p) => (
                        <button
                          key={p.seat}
                          type="button"
                          onClick={() => handleHumanWolfKill(p.seat)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          袭击 {p.seat}号 ({p.name})
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {humanTurnSeer && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                    <Eye className="w-4 h-4" />
                    预言家请睁眼：选择今晚查验目标
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players
                      .filter((p) => p.alive && !p.isHuman)
                      .map((p) => (
                        <button
                          key={p.seat}
                          type="button"
                          onClick={() => handleHumanSeerCheck(p.seat)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-600 hover:text-white transition-colors"
                        >
                          查验 {p.seat}号 ({p.name})
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {humanTurnWitch && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700">
                    <FlaskConical className="w-4 h-4" />
                    女巫请睁眼：今晚 {nightState.wolfTarget}号 遭到狼人袭击
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {witchAntidote && nightState.wolfTarget !== null && (
                      <button
                        type="button"
                        onClick={() => handleHumanWitchChoice(true, null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500"
                      >
                        解药救 {nightState.wolfTarget}号
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleHumanWitchChoice(false, null)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                    >
                      不用药
                    </button>
                    {witchPoison &&
                      players
                        .filter((p) => p.alive && !p.isHuman)
                        .map((p) => (
                          <button
                            key={p.seat}
                            type="button"
                            onClick={() => handleHumanWitchChoice(false, p.seat)}
                            className="px-2.5 py-1.5 rounded-lg text-xs border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-600 hover:text-white"
                          >
                            毒 {p.seat}号
                          </button>
                        ))}
                  </div>
                </div>
              )}

              {humanTurnHunter && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <Crosshair className="w-4 h-4" />
                    猎人技能：选择开枪带走一名玩家
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players
                      .filter((p) => p.alive && !p.isHuman)
                      .map((p) => (
                        <button
                          key={p.seat}
                          type="button"
                          onClick={() => finishHunterShot(p.seat)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-500 hover:text-white"
                        >
                          带走 {p.seat}号 ({p.name})
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => finishHunterShot(null)}
                      className="px-3 py-1.5 rounded-lg text-xs border border-stone-200 bg-stone-50 text-stone-600"
                    >
                      压枪不开
                    </button>
                  </div>
                </div>
              )}

              {humanTurnToSpeak && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-amber-800">
                    轮到你（1号）发言：
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_SPEECHES.map((s, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setHumanInput(s)}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 hover:bg-stone-200"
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
                      placeholder="输入发言内容（提及座位号如 3号 会影响 AI 推理）..."
                      className="flex-1 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-base sm:text-xs text-stone-900 placeholder-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleHumanSpeechSubmit()}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-sm sm:text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 shrink-0"
                    >
                      <Send className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      发言
                    </button>
                  </div>
                </div>
              )}

              {humanTurnToVote && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-amber-800">
                    <Vote className="w-4 h-4" />
                    放逐投票：选择你要投出的玩家
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players
                      .filter((p) => p.alive && !p.isHuman)
                      .map((p) => (
                        <button
                          key={p.seat}
                          type="button"
                          onClick={() => finalizeVotes(p.seat)}
                          className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-500 hover:text-white transition-colors"
                        >
                          投 {p.seat}号 ({p.name})
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => finalizeVotes(null)}
                      className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs border border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
                    >
                      弃票
                    </button>
                  </div>
                </div>
              )}

              {phase === 'game_over' && (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-amber-800">
                      {winner === 'good' ? '好人阵营大获全胜！' : '狼人阵营统治了村庄！'}
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      所有玩家真实身份已在上方座位卡揭晓。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhase('setup')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800"
                  >
                    再来一局
                  </button>
                </div>
              )}

              {!humanTurnWolf &&
                !humanTurnSeer &&
                !humanTurnWitch &&
                !humanTurnHunter &&
                !humanTurnToSpeak &&
                !humanTurnToVote &&
                phase !== 'game_over' && (
                  <div className="flex items-center justify-between gap-2 text-xs text-stone-600">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <FastForward className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      {activeSpeech ? (
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-amber-800 mr-1.5">{activeSpeech.seat}号 {activeSpeech.name} 正在发言：</span>
                          <span className="text-stone-700 line-clamp-1">{activeSpeech.text}</span>
                        </div>
                      ) : (
                        <span className="truncate">
                          {humanPlayer && !humanPlayer.alive
                            ? '你已出局，正在观战 AI 玩家的后续对局...'
                            : '其他玩家正在行动或思考发言，请留意右侧实况记录...'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {phase === 'day_discuss' && currentSpeakerSeat !== null && (
                        <button
                          type="button"
                          onClick={handleSkipCurrentSpeech}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors"
                        >
                          下一位
                        </button>
                      )}
                      <div className="flex items-center gap-1 text-stone-400">
                        <Users className="w-3.5 h-3.5" />
                        {players.filter((p) => p.alive).length}/{players.length}
                      </div>
                    </div>
                  </div>
                )}
            </div>
          </div>

          {/* Right: Live Transcript (Internal scroll only) */}
          <div className={`lg:col-span-5 rounded-2xl border border-stone-200 bg-white shadow-sm flex-col min-h-0 overflow-hidden ${mobileTab === 'table' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="shrink-0 flex items-center justify-between px-3.5 py-2.5 border-b border-stone-200 bg-stone-50/70">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                <Shield className="w-3.5 h-3.5 text-amber-600" />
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
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      activeLogTab === tab
                        ? 'bg-stone-900 text-white'
                        : 'text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
              {filteredLogs.map((l) => (
                <div
                  key={l.id}
                  className={`rounded-xl p-2.5 text-sm sm:text-xs leading-relaxed border ${
                    l.channel === 'system'
                      ? 'bg-amber-50/70 border-amber-200/80 text-stone-800'
                      : l.channel === 'wolf'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : l.channel === 'private'
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                      : 'bg-stone-50 border-stone-200/80 text-stone-800'
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-semibold text-stone-900">{l.speakerName}</span>
                    <div className="flex items-center gap-1">
                      {l.byLLM && (
                        <span className="text-[10px] px-1 rounded bg-emerald-100 text-emerald-700">
                          LLM
                        </span>
                      )}
                      <span className="text-[10px] text-stone-400">第{l.day}天</span>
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

      {/* Collapsible Slide-Over Configuration Drawer */}
      {showConfig && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-stone-900/15 backdrop-blur-[1px]"
          onClick={() => setShowConfig(false)}
        >
          <div
            className="w-80 max-w-[90vw] h-full bg-white border-l border-stone-200 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-stone-50">
            <span className="text-sm font-semibold text-stone-900">狼人杀对局配置</span>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-4 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-stone-600">AI 玩家驱动引擎</label>
                <button
                  type="button"
                  onClick={onOpenLLMConfig}
                  className="inline-flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 font-medium"
                >
                  <Settings2 className="w-3 h-3" />
                  大模型设置
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAiEngineMode('program')}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border ${
                    !effectiveUseLLM
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  程序 AI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!llmAvailable) onOpenLLMConfig();
                    else setAiEngineMode('llm');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border ${
                    effectiveUseLLM
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {llmAvailable ? '大模型 AI' : '去配置'}
                </button>
              </div>
            </div>

            {humanPlayer && (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1">
                <div className="font-semibold text-stone-900">
                  我的身份：{ROLE_INFO[humanPlayer.role].name}
                </div>
                <p className="text-stone-600 leading-relaxed">
                  {ROLE_INFO[humanPlayer.role].desc}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                runIdRef.current += 1;
                setShowConfig(false);
                setPhase('setup');
              }}
              className="w-full py-2 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800"
            >
              返回创建新牌局
            </button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
};
