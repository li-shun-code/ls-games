import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Sparkles,
  Cpu,
  Shield,
  Sword,
  ThumbsUp,
  ThumbsDown,
  CheckCircle2,
  XCircle,
  Crosshair,
  Loader2,
  ScrollText,
  Users,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { CHARACTER_VOICES, playPresetVoice, speak, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';
import {
  AVALON_ROLE_META,
  AvalonRole,
  AvalonState,
  QUEST_SIZES,
  createAvalonGame,
  getKnownBadgeForHuman,
} from './engine';
import { aiAssassinateMerlin, aiProposeTeam, aiQuestActionProgram, aiVoteProgram } from './ai';

interface AvalonGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

export const AvalonGame: React.FC<AvalonGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [preferredRole, setPreferredRole] = useState<AvalonRole | 'random'>('random');
  const [state, setState] = useState<AvalonState>(() => createAvalonGame('random'));
  const [selectedTeam, setSelectedTeam] = useState<number[]>([]);
  const [useLLM, setUseLLM] = useState<boolean>(true);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [mobileTab, setMobileTab] = useState<'table' | 'log'>('table');

  const recordedRef = useRef<boolean>(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const llmReady = isLLMReady(llmConfig);
  const effectiveLLM = useLLM && llmReady;

  const human = state.players[0];
  const questSize = QUEST_SIZES[state.questIndex] ?? 2;

  const resetGame = (rolePref: AvalonRole | 'random' = preferredRole) => {
    setPreferredRole(rolePref);
    setState(createAvalonGame(rolePref));
    setSelectedTeam([]);
    setAiBusy(false);
    recordedRef.current = false;
    sound.playStoneClick(80);
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.logs.length]);

  useEffect(() => {
    if (state.winner && !recordedRef.current) {
      recordedRef.current = true;
      if (state.winner === human.faction) {
        sound.playWin();
        playPresetVoice('win');
        recordGameOutcome('avalon', 'win');
      } else {
        sound.playLose();
        playPresetVoice('lose');
        recordGameOutcome('avalon', 'loss');
      }
      onStatsUpdated?.();
    }
  }, [state.winner, human.faction, onStatsUpdated]);

  // Helper to resolve votes once all 5 votes are in
  const resolveAllVotes = (prev: AvalonState, votes: Record<number, boolean>): AvalonState => {
    const approveCount = Object.values(votes).filter(Boolean).length;
    const approved = approveCount >= 3;
    const voteSummary = prev.players
      .map((p) => `${p.name}:${votes[p.id] ? '赞成' : '反对'}`)
      .join(' · ');
    const nextLogId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;

    if (approved) {
      sound.playDay();
      return {
        ...prev,
        votes,
        rejectCount: 0,
        phase: 'quest',
        logs: [
          ...prev.logs,
          {
            id: nextLogId,
            round: prev.questIndex + 1,
            kind: 'vote',
            text: `投票通过 (${approveCount}/5)：${voteSummary}。出征队伍进入秘密任务！`,
          },
        ],
      };
    } else {
      const nextReject = prev.rejectCount + 1;
      const nextLeader = (prev.leaderIndex + 1) % 5;
      if (nextReject >= 5) {
        return {
          ...prev,
          votes,
          rejectCount: nextReject,
          phase: 'gameover',
          winner: 'evil',
          winReason: '连续 5 次组队被否决，圆桌议会陷入混乱，红方坏人直接获胜！',
          logs: [
            ...prev.logs,
            {
              id: nextLogId,
              round: prev.questIndex + 1,
              kind: 'system',
              text: `投票否决 (${approveCount}/5)：连续 5 次流局，坏人阵营获胜！`,
            },
          ],
        };
      }
      sound.playCapture();
      return {
        ...prev,
        votes,
        rejectCount: nextReject,
        leaderIndex: nextLeader,
        proposedTeam: [],
        phase: 'propose',
        logs: [
          ...prev.logs,
          {
            id: nextLogId,
            round: prev.questIndex + 1,
            kind: 'vote',
            text: `投票未通过 (${approveCount}/5，流局 ${nextReject}/5)：${voteSummary}。队长移交至 ${prev.players[nextLeader].name}。`,
          },
        ],
      };
    }
  };

  // Helper to resolve quest outcome
  const resolveQuest = (prev: AvalonState, humanQuestChoice?: boolean): AvalonState => {
    let failCount = 0;
    for (const memberId of prev.proposedTeam) {
      const p = prev.players[memberId];
      const choice = p.isHuman ? (humanQuestChoice ?? true) : aiQuestActionProgram(prev, p);
      if (!choice) failCount += 1;
    }

    const questFailed = failCount > 0;
    const nextResults = [...prev.questResults];
    nextResults[prev.questIndex] = questFailed ? 'fail' : 'success';

    // Update AI suspicion matrix
    const nextSuspicion = { ...prev.suspicion };
    for (const id of prev.proposedTeam) {
      nextSuspicion[id] = Math.max(
        5,
        Math.min(95, (nextSuspicion[id] ?? 30) + (questFailed ? 26 : -14))
      );
    }

    const goodWins = nextResults.filter((r) => r === 'success').length;
    const evilWins = nextResults.filter((r) => r === 'fail').length;
    const nextLogId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;
    const questLog = {
      id: nextLogId,
      round: prev.questIndex + 1,
      kind: 'quest' as const,
      text: questFailed
        ? `第 ${prev.questIndex + 1} 轮任务失败！（出现 ${failCount} 张破坏票）当前比分 蓝 ${goodWins} : ${evilWins} 红`
        : `第 ${prev.questIndex + 1} 轮任务成功！（全员守护）当前比分 蓝 ${goodWins} : ${evilWins} 红`,
    };

    if (evilWins >= 3) {
      return {
        ...prev,
        questResults: nextResults,
        suspicion: nextSuspicion,
        phase: 'gameover',
        winner: 'evil',
        winReason: '红方坏人成功破坏 3 轮任务，夺取阿瓦隆！',
        logs: [...prev.logs, questLog],
      };
    }

    if (goodWins >= 3) {
      sound.playCheck();
      playPresetVoice('av_assassinate');
      return {
        ...prev,
        questResults: nextResults,
        suspicion: nextSuspicion,
        phase: 'assassinate',
        logs: [
          ...prev.logs,
          questLog,
          {
            id: nextLogId + 1,
            round: prev.questIndex + 1,
            kind: 'system',
            text: '好人率先完成 3 轮任务！进入最终【刺客行刺】环节——刺客若精准击杀梅林将逆转获胜！',
          },
        ],
      };
    }

    const nextQuest = prev.questIndex + 1;
    const nextLeader = (prev.leaderIndex + 1) % 5;
    if (questFailed) {
      sound.playCapture();
      playPresetVoice('av_quest_fail');
    } else {
      sound.playStoneClick(180);
      playPresetVoice('av_quest_ok');
    }

    return {
      ...prev,
      questIndex: nextQuest,
      leaderIndex: nextLeader,
      questResults: nextResults,
      suspicion: nextSuspicion,
      proposedTeam: [],
      votes: {},
      phase: 'propose',
      logs: [
        ...prev.logs,
        questLog,
        {
          id: nextLogId + 1,
          round: nextQuest + 1,
          kind: 'system',
          text: `进入第 ${nextQuest + 1} 轮任务（需 ${QUEST_SIZES[nextQuest]} 人），队长：${prev.players[nextLeader].name}`,
        },
      ],
    };
  };

  // Drive AI phases automatically
  useEffect(() => {
    if (state.phase === 'gameover') return;

    // 1. AI Leader Propose
    if (state.phase === 'propose' && !state.players[state.leaderIndex].isHuman) {
      let cancelled = false;
      setAiBusy(true);
      const runPropose = async () => {
        try {
          await waitForTTSIdle();
          if (cancelled) return;
          await new Promise((r) => setTimeout(r, 1000 + Math.floor(Math.random() * 400)));
          if (cancelled) return;
          const leader = state.players[state.leaderIndex];
          const res = await aiProposeTeam(state, leader, llmConfig, effectiveLLM);
          if (cancelled) return;
          sound.playStoneClick(100);
          speak(res.speech, {
            voice: CHARACTER_VOICES.seat(leader.id),
            interrupt: false,
          });
          setState((prev) => {
            const nextId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;
            return {
              ...prev,
              proposedTeam: res.team,
              votes: {},
              phase: 'vote',
              logs: [
                ...prev.logs,
                {
                  id: nextId,
                  round: prev.questIndex + 1,
                  speaker: leader.name,
                  kind: 'speech',
                  text: res.speech,
                },
              ],
            };
          });
        } finally {
          if (!cancelled) setAiBusy(false);
        }
      };
      runPropose();
      return () => {
        cancelled = true;
      };
    }

    // 2. Quest phase when human is NOT on the team -> auto-resolve
    if (state.phase === 'quest' && !state.proposedTeam.includes(0)) {
      let cancelled = false;
      setAiBusy(true);
      const runQuest = async () => {
        await waitForTTSIdle();
        if (cancelled) return;
        await new Promise((r) => setTimeout(r, 1200 + Math.floor(Math.random() * 400)));
        if (cancelled) return;
        setState((prev) => resolveQuest(prev));
        setAiBusy(false);
      };
      runQuest();
      return () => {
        cancelled = true;
      };
    }

    // 3. Assassinate phase when human is NOT the Assassin -> AI assassinates
    if (state.phase === 'assassinate' && human.role !== 'assassin') {
      let cancelled = false;
      setAiBusy(true);
      const runAssassinate = async () => {
        try {
          await waitForTTSIdle();
          if (cancelled) return;
          await new Promise((r) => setTimeout(r, 1400));
          if (cancelled) return;
          const res = await aiAssassinateMerlin(state, llmConfig, effectiveLLM);
          if (cancelled) return;
          setState((prev) => {
            const target = prev.players[res.targetId];
            const hitMerlin = target.role === 'merlin';
            const nextId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;
            return {
              ...prev,
              phase: 'gameover',
              winner: hitMerlin ? 'evil' : 'good',
              winReason: hitMerlin
                ? `刺客精准行刺了真梅林（${target.name}）！红方惊天翻盘获胜！`
                : `刺客误刺了 ${target.name}（${AVALON_ROLE_META[target.role].name}），梅林安然无恙，蓝方好人获胜！`,
              logs: [
                ...prev.logs,
                {
                  id: nextId,
                  round: prev.questIndex + 1,
                  kind: 'system',
                  text: res.reason,
                },
              ],
            };
          });
        } finally {
          if (!cancelled) setAiBusy(false);
        }
      };
      runAssassinate();
      return () => {
        cancelled = true;
      };
    }
  }, [state, human.role, llmConfig, effectiveLLM]);

  const handleToggleTeamMember = (id: number) => {
    if (state.phase !== 'propose' || state.leaderIndex !== 0) return;
    sound.playStoneClick(40);
    setSelectedTeam((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= questSize) return prev;
      return [...prev, id].sort((a, b) => a - b);
    });
  };

  const handleHumanSubmitTeam = () => {
    if (selectedTeam.length !== questSize) return;
    const names = selectedTeam.map((id) => state.players[id].name).join('、');
    sound.playDay();
    setState((prev) => {
      const nextId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;
      return {
        ...prev,
        proposedTeam: selectedTeam,
        votes: {},
        phase: 'vote',
        logs: [
          ...prev.logs,
          {
            id: nextId,
            round: prev.questIndex + 1,
            speaker: '你',
            kind: 'speech',
            text: `我提名 ${names} 执行第 ${prev.questIndex + 1} 轮任务。`,
          },
        ],
      };
    });
    setSelectedTeam([]);
  };

  const handleHumanVote = (approve: boolean) => {
    if (state.phase !== 'vote') return;
    const votes: Record<number, boolean> = { 0: approve };
    for (let i = 1; i < 5; i++) {
      votes[i] = aiVoteProgram(state, state.players[i]);
    }
    setState((prev) => resolveAllVotes(prev, votes));
  };

  const handleHumanQuestAction = (succeed: boolean) => {
    if (state.phase !== 'quest' || !state.proposedTeam.includes(0)) return;
    setState((prev) => resolveQuest(prev, succeed));
  };

  const handleHumanAssassinate = (targetId: number) => {
    if (state.phase !== 'assassinate' || human.role !== 'assassin') return;
    const target = state.players[targetId];
    const hitMerlin = target.role === 'merlin';
    setState((prev) => {
      const nextId = (prev.logs[prev.logs.length - 1]?.id ?? 0) + 1;
      return {
        ...prev,
        phase: 'gameover',
        winner: hitMerlin ? 'evil' : 'good',
        winReason: hitMerlin
          ? `你精准行刺了真梅林（${target.name}）！红方逆转夺冠！`
          : `你刺中了 ${target.name}（${AVALON_ROLE_META[target.role].name}），未能找出梅林，蓝方获胜！`,
        logs: [
          ...prev.logs,
          {
            id: nextId,
            round: prev.questIndex + 1,
            kind: 'system',
            text: `你挥剑刺向了 ${target.name}！`,
          },
        ],
      };
    });
  };

  const isHumanProposing = state.phase === 'propose' && state.leaderIndex === 0;
  const isHumanAssassinating = state.phase === 'assassinate' && human.role === 'assassin';

  return (
    <div className="relative h-full w-full bg-white flex flex-col items-center justify-center overflow-hidden px-1.5 sm:px-4 pt-12 pb-2 sm:py-3">
      <div className="w-full max-w-5xl h-full max-h-[820px] flex flex-col justify-between gap-2 min-h-0">
        {/* Top Bar: Role Pill + 5 Quest Circles + Settings */}
        <div className="shrink-0 flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-1.5 sm:py-2">
          {/* Human Role Identity */}
          <div className="flex items-center gap-2 min-w-0">
            <GameAvatar
              id={AVALON_ROLE_META[human.role].avatar}
              className="w-8 h-8 sm:w-9 sm:h-9 ring-2 ring-stone-200"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-stone-900">
                  {AVALON_ROLE_META[human.role].name}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    human.faction === 'good'
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {human.faction === 'good' ? '蓝方好人' : '红方坏人'}
                </span>
              </div>
              <div className="text-[10px] text-stone-500">流局计数 {state.rejectCount}/5</div>
            </div>
          </div>

          {/* 5 Quest Progress Track */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {QUEST_SIZES.map((sz, i) => {
              const res = state.questResults[i];
              const isCurr = i === state.questIndex && state.phase !== 'gameover';
              return (
                <div
                  key={i}
                  className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full border-2 flex flex-col items-center justify-center text-[10px] sm:text-xs font-black transition-all ${
                    res === 'success'
                      ? 'bg-sky-600 border-sky-700 text-white'
                      : res === 'fail'
                      ? 'bg-rose-600 border-rose-700 text-white'
                      : isCurr
                      ? 'bg-amber-50 border-amber-500 text-amber-800 ring-2 ring-amber-200'
                      : 'bg-white border-stone-300 text-stone-500'
                  }`}
                  title={`第 ${i + 1} 轮任务：需要 ${sz} 人`}
                >
                  {res === 'success' ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : res === 'fail' ? (
                    <XCircle className="w-4 h-4" />
                  ) : (
                    <span>{sz}人</span>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 shadow-sm shrink-0"
            title="游戏设置"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="shrink-0 flex md:hidden items-center gap-1 bg-stone-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setMobileTab('table')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 ${
              mobileTab === 'table' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            圆桌骑士
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('log')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 ${
              mobileTab === 'log' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            议会记录 ({state.logs.length})
          </button>
        </div>

        {/* Main Workspace: Left Round Table + Right Council Log */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 overflow-hidden">
          {/* Knights Table */}
          <div
            className={`${
              mobileTab === 'table' ? 'flex' : 'hidden'
            } md:flex md:col-span-7 flex-col justify-center bg-stone-50/70 border border-stone-200 rounded-2xl p-3 overflow-y-auto`}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {state.players.map((p) => {
                const isLeader = state.leaderIndex === p.id;
                const inProposed = state.proposedTeam.includes(p.id);
                const inSelected = selectedTeam.includes(p.id);
                const knownBadge = getKnownBadgeForHuman(state.players, p.id);
                const revealRole = state.phase === 'gameover' || p.isHuman;
                const voteVal = state.votes[p.id];
                const clickable =
                  isHumanProposing || (isHumanAssassinating && p.faction === 'good');

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      if (isHumanProposing) handleToggleTeamMember(p.id);
                      else if (isHumanAssassinating && p.faction === 'good') {
                        handleHumanAssassinate(p.id);
                      }
                    }}
                    className={`relative rounded-2xl border-2 p-2.5 flex flex-col items-center gap-1.5 bg-white transition-all text-center ${
                      inSelected || inProposed
                        ? 'border-amber-500 ring-2 ring-amber-200 bg-amber-50/40'
                        : isHumanAssassinating && p.faction === 'good'
                        ? 'border-rose-400 hover:bg-rose-50 cursor-pointer'
                        : 'border-stone-200'
                    } ${clickable ? 'cursor-pointer hover:-translate-y-0.5 shadow-sm' : 'cursor-default'}`}
                  >
                    {isLeader && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] sm:text-[9px] font-bold">
                        队长
                      </span>
                    )}
                    {(inProposed || inSelected) && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-sky-600 text-white text-[11px] sm:text-[9px] font-bold">
                        出征
                      </span>
                    )}

                    <GameAvatar
                      id={revealRole ? AVALON_ROLE_META[p.role].avatar : p.seatAvatar}
                      className="w-13 h-13 sm:w-14 sm:h-14"
                    />
                    <div className="font-bold text-sm text-stone-900">
                      {p.id + 1}号 · {p.name}
                    </div>

                    {revealRole ? (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] sm:text-[10px] font-bold ${
                          p.faction === 'good'
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {AVALON_ROLE_META[p.role].name}
                      </span>
                    ) : knownBadge ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] sm:text-[10px] font-bold bg-purple-100 text-purple-700">
                        {knownBadge}
                      </span>
                    ) : (
                      <span className="text-[11px] sm:text-[10px] text-stone-400">身份未知</span>
                    )}

                    {voteVal !== undefined && state.phase !== 'propose' && (
                      <span
                        className={`text-[10px] font-bold ${
                          voteVal ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {voteVal ? '✓ 赞成' : '✕ 反对'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Council Log */}
          <div
            className={`${
              mobileTab === 'log' ? 'flex' : 'hidden'
            } md:flex md:col-span-5 flex-col bg-stone-50/70 border border-stone-200 rounded-2xl p-3 min-h-0 overflow-hidden`}
          >
            <div className="shrink-0 text-xs font-bold text-stone-700 pb-2 border-b border-stone-200 flex items-center justify-between">
              <span>圆桌议会记录</span>
              {aiBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 py-2 pr-1">
              {state.logs.map((log) => (
                <div
                  key={log.id}
                  className={`rounded-xl px-2.5 py-2 text-sm sm:text-xs leading-relaxed border ${
                    log.kind === 'quest'
                      ? 'bg-amber-50 border-amber-200 text-amber-900 font-semibold'
                      : log.kind === 'speech'
                      ? 'bg-white border-stone-200 text-stone-800'
                      : log.kind === 'vote'
                      ? 'bg-sky-50/60 border-sky-200 text-sky-900'
                      : 'bg-stone-100/80 border-stone-200/80 text-stone-600'
                  }`}
                >
                  {log.speaker && (
                    <span className="font-bold text-stone-900 mr-1.5">{log.speaker}：</span>
                  )}
                  <span>{log.text}</span>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="shrink-0 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          {state.phase === 'gameover' ? (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-stone-900">
                {state.winner === human.faction ? '🎉 阵营胜利！' : '惜败！'} {state.winReason}
              </span>
              <button
                type="button"
                onClick={() => resetGame()}
                className="inline-flex items-center gap-1.5 px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-stone-900 text-white text-sm sm:text-xs font-semibold hover:bg-stone-800 shrink-0"
              >
                <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                再来一局
              </button>
            </div>
          ) : isHumanProposing ? (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-sm sm:text-xs text-stone-700 font-medium">
                你是本轮队长！请点击上方骑士卡片选择 <strong>{questSize}</strong> 人出征（已选{' '}
                {selectedTeam.length}/{questSize}）
              </span>
              <button
                type="button"
                disabled={selectedTeam.length !== questSize}
                onClick={handleHumanSubmitTeam}
                className="px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-amber-600 text-white text-sm sm:text-xs font-semibold hover:bg-amber-700 disabled:opacity-40 shrink-0"
              >
                确认提名
              </button>
            </div>
          ) : state.phase === 'vote' ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm sm:text-xs text-stone-700 font-medium">
                提议队伍：
                <strong>
                  {state.proposedTeam.map((id) => state.players[id].name).join('、')}
                </strong>
                ，请投票表决：
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleHumanVote(true)}
                  className="inline-flex items-center gap-1 px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-emerald-600 text-white text-sm sm:text-xs font-semibold hover:bg-emerald-700"
                >
                  <ThumbsUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  赞成出征
                </button>
                <button
                  type="button"
                  onClick={() => handleHumanVote(false)}
                  className="inline-flex items-center gap-1 px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-rose-600 text-white text-sm sm:text-xs font-semibold hover:bg-rose-700"
                >
                  <ThumbsDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  反对否决
                </button>
              </div>
            </div>
          ) : state.phase === 'quest' && state.proposedTeam.includes(0) ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm sm:text-xs text-stone-700 font-medium">
                你已加入出征队伍，请秘密投出你的任务牌：
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleHumanQuestAction(true)}
                  className="inline-flex items-center gap-1 px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-sky-600 text-white text-sm sm:text-xs font-semibold hover:bg-sky-700"
                >
                  <Shield className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  任务成功
                </button>
                {human.faction === 'evil' && (
                  <button
                    type="button"
                    onClick={() => handleHumanQuestAction(false)}
                    className="inline-flex items-center gap-1 px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-rose-600 text-white text-sm sm:text-xs font-semibold hover:bg-rose-700"
                  >
                    <Sword className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    破坏任务
                  </button>
                )}
              </div>
            </div>
          ) : isHumanAssassinating ? (
            <div className="w-full flex items-center gap-2 text-xs font-bold text-rose-700">
              <Crosshair className="w-4 h-4 shrink-0" />
              <span>你是刺客！请直接点击上方一名好人骑士头像，指认并刺杀真梅林！</span>
            </div>
          ) : (
            <div className="w-full flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
              <span>圆桌骑士正在行动中...</span>
            </div>
          )}
        </div>
      </div>

      {/* Slide-Over Config Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-900/20 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-white border-l border-stone-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-serif font-bold text-base text-stone-900">阿瓦隆 · 5人局设置</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">身份偏好</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'random', label: '随机身份' },
                      { id: 'merlin', label: '梅林 (蓝)' },
                      { id: 'percival', label: '派西维尔 (蓝)' },
                      { id: 'loyal', label: '忠臣 (蓝)' },
                      { id: 'morgana', label: '莫甘娜 (红)' },
                      { id: 'assassin', label: '刺客 (红)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => resetGame(opt.id)}
                      className={`py-1.5 rounded-xl text-xs font-semibold border ${
                        preferredRole === opt.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">AI 发言推理引擎</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseLLM(false)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      !effectiveLLM
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    程序推理 AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!llmReady) onOpenLLMConfig();
                      else setUseLLM(true);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      effectiveLLM
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    大模型飙戏 AI
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 space-y-1.5 text-xs text-stone-600 leading-relaxed">
                <div className="font-bold text-stone-800">你的当前身份说明</div>
                <p>{AVALON_ROLE_META[human.role].desc}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetGame();
                setDrawerOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重新洗牌开局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
