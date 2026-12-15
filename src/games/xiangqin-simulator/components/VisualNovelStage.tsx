import { useEffect, useState } from 'react';
import {
  Briefcase,
  CalendarHeart,
  ChevronRight,
  Clock,
  GitBranch,
  Lock,
  Map as MapIcon,
  MessageSquarePlus,
  PhoneCall,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { isLLMReady, type LLMConfig } from '../../../services/llm';
import { CITY_LOCATIONS } from '../data/cityMap';
import { HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { STORY_NODES } from '../data/storyTree';
import { formatSlotClock } from '../engine/scheduleEngine';
import {
  canUseStageAiChat,
  NPC_AVATAR_URLS,
  resolveStageVisuals,
  shouldAdvanceOnKeyDown,
  shouldAdvanceOnStageClick,
} from '../engine/stageVisuals';
import { evaluateChoiceGate, MAX_AI_TURNS_PER_NODE } from '../engine/storyGate';
import { runHeroineAiDialogue } from '../services/aiDialogue';
import { voicePlayer } from '../services/voicePlayer';
import { useXiangqinStore } from '../store/useXiangqinStore';
import { HeroineExprAvatar, HeroinePortrait, MOOD_LABEL } from './HeroinePortrait';

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥'];

interface VisualNovelStageProps {
  llmConfig: LLMConfig;
  overlayOpen?: boolean;
  onOpenLLMConfig: () => void;
  onOpenStoryTree: () => void;
  onOpenPhone: () => void;
  onOpenMap: () => void;
}

export function VisualNovelStage({
  llmConfig,
  overlayOpen = false,
  onOpenLLMConfig,
  onOpenStoryTree,
  onOpenPhone,
  onOpenMap,
}: VisualNovelStageProps) {
  const {
    protagonistId,
    week,
    timeSlot,
    stats,
    heroines,
    flags,
    appointments,
    committedHeroineId,
    currentNodeId,
    currentBeatIndex,
    pendingTransition,
    replayOnlyMode,
    aiTurnsByNode,
    customStageDialogue,
    advanceBeat,
    selectChoice,
    selectWorkweekStrategy,
    advanceTimeSlot,
    attendAppointment,
    applyAiStageResult,
    clearCustomStageDialogue,
    resetToProtagonistSelect,
    pushToast,
  } = useXiangqinStore();

  const isAiConfigured = isLLMReady(llmConfig);
  const [aiBoxOpen, setAiBoxOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStreamingText, setAiStreamingText] = useState('');
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);

  const node = STORY_NODES[currentNodeId];
  if (!node) return null;

  const isHub = node.id === 'hub_daily';
  const isPlayingReaction = Boolean(pendingTransition && pendingTransition.reactionBeats.length > 0);
  const beat = isPlayingReaction
    ? pendingTransition!.reactionBeats[
        Math.min(pendingTransition!.beatIndex, pendingTransition!.reactionBeats.length - 1)
      ]
    : node.beats[Math.min(currentBeatIndex, Math.max(0, node.beats.length - 1))];

  const hasMoreBeats = isPlayingReaction || (!isHub && currentBeatIndex + 1 < node.beats.length);
  const canAdvance = hasMoreBeats || Boolean(customStageDialogue);

  const visuals = resolveStageVisuals(node, beat, customStageDialogue);
  const portraitHeroine =
    visuals.portraitHeroineId && heroines[visuals.portraitHeroineId]?.offlineMet
      ? HEROINES[visuals.portraitHeroineId]
      : undefined;

  const npcId = beat?.speaker === 'npc' ? (beat.npcId ?? beat.npcAvatarId) : undefined;
  const npcPortraitUrl = npcId ? NPC_AVATAR_URLS[npcId] : undefined;
  const protagonist = PROTAGONISTS[protagonistId];

  const statusHeroineId = visuals.statusHeroineId;
  const statusHeroine =
    statusHeroineId && heroines[statusHeroineId]?.offlineMet ? HEROINES[statusHeroineId] : undefined;
  const statusHeroineState = statusHeroine ? heroines[statusHeroine.id] : undefined;

  const allowStageAi = canUseStageAiChat(node, heroines, visuals);
  const aiTargetHeroine = allowStageAi && statusHeroine ? statusHeroine : undefined;
  const aiTargetHeroineState = aiTargetHeroine ? heroines[aiTargetHeroine.id] : undefined;

  const usedAiTurns = aiTurnsByNode[currentNodeId] ?? 0;
  const remainingAiTurns = Math.max(0, MAX_AI_TURNS_PER_NODE - usedAiTurns);

  const displayMood =
    customStageDialogue?.mood ?? visuals.mood ?? statusHeroineState?.currentMood ?? 'neutral';
  const displayOutfit = visuals.outfit;
  const displaySpeaker = customStageDialogue
    ? customStageDialogue.speakerName
    : beat?.speakerName ?? '旁白';
  const displayText = aiStreamingText || customStageDialogue?.text || beat?.text || '';

  const currentSlotApt = appointments.find(
    (a) => a.status === 'scheduled' && a.week === week && a.slot === timeSlot,
  );

  const triggerAdvance = () => {
    if (customStageDialogue) {
      clearCustomStageDialogue();
    } else if (hasMoreBeats) {
      advanceBeat();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditableFocused = Boolean(
        target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      );
      if (
        shouldAdvanceOnKeyDown({
          key: e.key,
          canAdvance,
          aiLoading,
          overlayOpen: overlayOpen || aiBoxOpen || confirmSkipOpen,
          isEditableFocused,
        })
      ) {
        e.preventDefault();
        triggerAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const isInteractiveTarget = Boolean(
      target?.closest('button, input, textarea, a, select, [data-no-stage-advance="true"]'),
    );
    if (
      shouldAdvanceOnStageClick({
        canAdvance,
        aiLoading,
        overlayOpen: overlayOpen || aiBoxOpen || confirmSkipOpen,
        isInteractiveTarget,
      })
    ) {
      triggerAdvance();
    }
  };

  const handleSendAi = async () => {
    if (!aiTargetHeroine || !aiTargetHeroineState) return;
    if (remainingAiTurns <= 0) {
      pushToast(`本场约会自由对话已达上限（${MAX_AI_TURNS_PER_NODE}轮），请选择选项推进`, 'warn');
      return;
    }
    if (!isAiConfigured) {
      onOpenLLMConfig();
      return;
    }
    const text = aiInput.trim();
    if (!text || aiLoading) return;
    setAiLoading(true);
    setAiStreamingText('');
    try {
      const res = await runHeroineAiDialogue({
        mode: 'stage',
        heroine: aiTargetHeroine,
        heroineState: aiTargetHeroineState,
        protagonist,
        stats,
        committedHeroineName: committedHeroineId ? HEROINES[committedHeroineId].name : null,
        sceneContext: `${node.chapterTitle} - ${node.title}（${beat?.text ?? ''}）`,
        userInput: text,
        llmConfig,
        onStreamText: (partial) => setAiStreamingText(partial),
      });
      setAiInput('');
      setAiStreamingText('');
      setAiBoxOpen(false);
      applyAiStageResult({
        heroineId: aiTargetHeroine.id,
        userText: text,
        reply: res.reply,
        heartDelta: res.heartDelta,
        guardDelta: res.guardDelta,
        awkwardDelta: res.awkwardDelta,
        mood: res.mood,
        moneyTransfer: res.moneyTransfer,
        unlockAddress: res.unlockAddress,
        overrideBranchTag: res.overrideBranchTag,
        memoryNote: res.memoryNote,
      });
    } catch (err) {
      setAiStreamingText('');
      pushToast((err as Error).message || 'AI 对话请求失败，请检查模型配置', 'warn');
    } finally {
      setAiLoading(false);
    }
  };

  const totalBeatsCount = isPlayingReaction ? pendingTransition!.reactionBeats.length : node.beats.length;
  const activeBeatNo = isPlayingReaction ? pendingTransition!.beatIndex + 1 : currentBeatIndex + 1;

  return (
    <div
      onClick={handleStageClick}
      className={`relative h-full w-full overflow-hidden bg-[#0b111c] select-none ${
        canAdvance ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* 全屏实景底图 */}
      <img
        src={node.bgUrl}
        alt={node.title}
        className="absolute inset-0 h-full w-full object-cover object-center transition-all duration-700"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/45" />
      <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black/55 via-transparent to-black/50 md:block" />

      {/* 仅重温模式标识 */}
      {replayOnlyMode && (
        <div
          data-no-stage-advance="true"
          className="absolute left-3 top-14 z-20 flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-950/80 px-3 py-1 text-[11px] text-sky-200 backdrop-blur-md"
        >
          <span>重温模式（不影响主线）</span>
          <button type="button" onClick={onOpenStoryTree} className="underline hover:text-white cursor-pointer">
            返回分支图
          </button>
        </div>
      )}

      {/* 角色立绘层：女主 / NPC / 男主（严禁未见面女主现身，矮横屏自动缩高避让） */}
      {portraitHeroine ? (
        <div className="pointer-events-none absolute bottom-[32%] left-1/2 z-10 h-[50%] -translate-x-1/2 max-h-[540px] md:bottom-0 md:left-[4%] md:h-[78%] md:translate-x-0 [@media(max-height:500px)]:h-[62%]">
          <HeroinePortrait
            heroineId={portraitHeroine.id}
            outfit={displayOutfit}
            mood={displayMood}
            className="h-full"
          />
        </div>
      ) : npcPortraitUrl && !beat?.isRemoteCall ? (
        <div className="pointer-events-none absolute bottom-[32%] left-1/2 z-10 h-[48%] -translate-x-1/2 max-h-[520px] md:bottom-0 md:left-[4%] md:h-[76%] md:translate-x-0 [@media(max-height:500px)]:h-[60%]">
          <img
            src={npcPortraitUrl}
            alt={displaySpeaker}
            className="h-full w-auto object-contain object-bottom drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
          />
        </div>
      ) : (isHub || beat?.speaker === 'player') ? (
        <div className="pointer-events-none absolute bottom-[32%] left-1/2 z-10 h-[46%] -translate-x-1/2 max-h-[480px] opacity-95 md:bottom-0 md:left-[4%] md:h-[72%] md:translate-x-0 [@media(max-height:500px)]:h-[58%]">
          <img
            src={protagonist.portraitUrl}
            alt={protagonist.name}
            className="h-full w-auto object-contain object-bottom drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
          />
        </div>
      ) : null}

      {/* 远程视频/语音通话小窗（老妈/王姨打来微信视频时显示） */}
      {npcPortraitUrl && beat?.isRemoteCall && (
        <div className="pointer-events-none absolute right-3 top-14 z-20 flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-slate-950/85 p-2.5 text-white shadow-2xl backdrop-blur-md">
          <img
            src={npcPortraitUrl}
            alt={displaySpeaker}
            className="h-12 w-12 rounded-xl border border-white/15 object-cover object-top"
          />
          <div>
            <div className="flex items-center gap-1 text-xs font-bold text-emerald-300">
              <PhoneCall className="h-3.5 w-3.5 animate-pulse" />
              {displaySpeaker}
            </div>
            <div className="mt-0.5 text-[10px] text-white/65">微信连线中…</div>
          </div>
        </div>
      )}

      {/* 右上角女主状态微胶囊（仅线下见面后展示） */}
      {statusHeroine && statusHeroineState && (
        <div className="pointer-events-none absolute right-2.5 top-14 z-20 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/65 px-2.5 py-1.5 text-[11px] text-white backdrop-blur-md sm:right-4 sm:px-3 sm:text-xs">
          <HeroineExprAvatar
            heroineId={statusHeroine.id}
            mood={displayMood}
            sizeClass="h-7 w-7 sm:h-8 sm:w-8"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5 font-medium text-[#E2C275]">
              <span>{statusHeroine.name}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/80">
                {MOOD_LABEL[displayMood]}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-white/80 sm:text-[11px]">
              <span>心动 {statusHeroineState.heart}</span>
              <span className={statusHeroineState.guard >= 70 ? 'font-semibold text-rose-400' : ''}>
                戒心 {statusHeroineState.guard}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 交互容器：竖屏纵向堆叠 / 桌面影视构图 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-3 pb-3 md:inset-0 md:block md:p-0">
        {/* ==================== 日程中心行动面板 (hub_daily) ==================== */}
        {isHub && (
          <div
            data-no-stage-advance="true"
            className="pointer-events-auto flex max-h-[48dvh] w-full flex-col gap-2 overflow-y-auto md:absolute md:bottom-6 md:right-6 md:max-h-[68dvh] md:w-[39%] md:min-w-[300px] md:max-w-[440px]"
          >
            <div className="rounded-2xl border border-white/15 bg-slate-950/85 p-3.5 text-white shadow-2xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-sky-300">
                  <Clock className="mr-1 inline h-3.5 w-3.5" />
                  {formatSlotClock(week, timeSlot)}
                </span>
                <span className="text-[11px] text-white/60">精力 {stats.energy}/100</span>
              </div>

              {/* 工作日打包策略选择 */}
              {timeSlot === 'workweek' ? (
                <div className="space-y-1.5">
                  <p className="mb-2 text-[11px] text-white/75">
                    选择本周一至周五的工作重心（结算周薪并进入周三晚自由时段）：
                  </p>
                  <button
                    type="button"
                    onClick={() => selectWorkweekStrategy('balanced')}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-950/60 px-3 py-2 text-left text-xs transition hover:bg-emerald-900/70"
                  >
                    <div>
                      <div className="font-bold text-emerald-200">
                        <Briefcase className="mr-1 inline h-3.5 w-3.5" />
                        稳健上班保精力
                      </div>
                      <div className="text-[10px] text-white/70">正常周薪 · 精力 +10</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-emerald-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectWorkweekStrategy('overtime')}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-400/30 bg-amber-950/60 px-3 py-2 text-left text-xs transition hover:bg-amber-900/70"
                  >
                    <div>
                      <div className="font-bold text-amber-200">拼命冲绩效（高薪）</div>
                      <div className="text-[10px] text-white/70">1.45倍周薪 + 奖金 · 洞察 +1 · 精力 -30</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-amber-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectWorkweekStrategy('afterwork_social')}
                    className="flex w-full items-center justify-between rounded-xl border border-sky-400/30 bg-sky-950/60 px-3 py-2 text-left text-xs transition hover:bg-sky-900/70"
                  >
                    <div>
                      <div className="font-bold text-sky-200">准点下班社交进修</div>
                      <div className="text-[10px] text-white/70">0.95倍周薪 · 情商 +1 · 精力 -10</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-sky-300" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* 如果本时段有预约，置顶醒目赴约入口 */}
                  {currentSlotApt && (
                    <button
                      type="button"
                      onClick={() => attendAppointment(currentSlotApt.id)}
                      className="flex w-full items-center justify-between rounded-xl bg-rose-600 px-3.5 py-2.5 text-left text-xs font-bold text-white shadow-lg transition hover:bg-rose-700"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <CalendarHeart className="h-4 w-4" />
                          立刻赴约：与 {HEROINES[currentSlotApt.heroineId].name} 见面！
                        </div>
                        <div className="mt-0.5 text-[10px] font-normal text-rose-100">
                          地点：{CITY_LOCATIONS[currentSlotApt.locationId].name}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onOpenPhone}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-950/65 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70"
                    >
                      <Smartphone className="h-4 w-4" />
                      刷手机/微信约人
                    </button>
                    <button
                      type="button"
                      onClick={onOpenMap}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-950/65 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-900/70"
                    >
                      <MapIcon className="h-4 w-4" />
                      都市指南行动
                    </button>
                  </div>

                  {/* 推进到下一时段（若本时段有约则二次确认防误跳爽约） */}
                  {!confirmSkipOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (currentSlotApt) setConfirmSkipOpen(true);
                        else advanceTimeSlot();
                      }}
                      className="w-full rounded-xl border border-white/15 bg-white/10 py-2 text-xs font-semibold text-white/80 hover:bg-white/20"
                    >
                      结束本时段，推进到下一时段 →
                    </button>
                  ) : (
                    <div className="rounded-xl border border-rose-400/50 bg-rose-950/80 p-2.5 text-xs text-rose-100">
                      <p className="font-semibold">
                        警告：本时段你约了 {HEROINES[currentSlotApt!.heroineId].name}！直接跳过将触发爽约惩罚，确定要跳过吗？
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmSkipOpen(false)}
                          className="flex-1 rounded-lg bg-white/15 py-1.5 font-semibold text-white hover:bg-white/25"
                        >
                          取消，先去赴约
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmSkipOpen(false);
                            advanceTimeSlot();
                          }}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 font-bold text-white hover:bg-rose-700"
                        >
                          确认跳过
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 剧情选项区 / 结局卡 ==================== */}
        {!isHub && !hasMoreBeats && !customStageDialogue && (
          <div
            data-no-stage-advance="true"
            className="pointer-events-auto flex max-h-[34dvh] w-full flex-col gap-1.5 overflow-y-auto md:absolute md:bottom-6 md:right-6 md:max-h-[58dvh] md:w-[37%] md:min-w-[270px] md:max-w-[420px] md:gap-2 [@media(max-height:500px)]:max-h-[45dvh]"
          >
            {node.isEnding ? (
              <div className="rounded-2xl border border-[#C5A46D]/50 bg-black/85 p-3.5 text-white shadow-2xl backdrop-blur-md sm:p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E2C275]">
                  {node.endingType === 'HE'
                    ? '完美达成 · HAPPY ENDING'
                    : node.endingType === 'NE'
                      ? '平淡是真 · NORMAL ENDING'
                      : '现实考验 · BAD ENDING'}
                </div>
                <div className="mt-1 text-sm font-bold text-white sm:text-base">{node.title}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenStoryTree}
                    className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 cursor-pointer"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    查看分支回溯
                  </button>
                  <button
                    type="button"
                    onClick={resetToProtagonistSelect}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white/90 hover:bg-white/20 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    换男主重开
                  </button>
                </div>
              </div>
            ) : (
              <>
                {allowStageAi && aiTargetHeroine && (
                  <div>
                    {!aiBoxOpen ? (
                      <button
                        type="button"
                        onClick={() => setAiBoxOpen(true)}
                        disabled={remainingAiTurns <= 0}
                        className="flex min-h-[38px] w-full items-center justify-between rounded-full border border-sky-400/40 bg-sky-950/80 px-3.5 py-1.5 text-xs text-sky-200 backdrop-blur-md transition hover:border-sky-300 hover:bg-sky-900/85 disabled:opacity-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                          <span className="truncate">亲自开口（面对面 AI 自由对话）</span>
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] text-sky-300/85">
                          {isAiConfigured ? `剩 ${remainingAiTurns} 轮` : '去配置'}
                        </span>
                      </button>
                    ) : (
                      <div className="rounded-2xl border border-sky-400/45 bg-slate-950/92 p-2.5 shadow-xl backdrop-blur-md">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={aiInput}
                            onChange={(e) => setAiInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleSendAi();
                            }}
                            placeholder={
                              isAiConfigured
                                ? `对${aiTargetHeroine.name}说点什么…`
                                : '点击右侧先配置 AI 模型'
                            }
                            disabled={aiLoading}
                            className="flex-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-sky-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSendAi()}
                            disabled={aiLoading}
                            className="flex h-8 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            {isAiConfigured ? (aiLoading ? '...' : '发送') : '配置'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiBoxOpen(false)}
                            className="px-1.5 text-xs text-white/60 hover:text-white cursor-pointer"
                          >
                            收起
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {node.choices.map((choice, idx) => {
                  const targetNode =
                    choice.nextNodeId === '__HUB__' ? STORY_NODES.hub_daily : STORY_NODES[choice.nextNodeId];
                  const gate = evaluateChoiceGate({
                    choice,
                    stats,
                    protagonistId,
                    heroines,
                    flags,
                    committedHeroineId,
                    targetNode,
                  });
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => selectChoice(choice.id)}
                      title={gate.passed ? undefined : gate.reason}
                      className={`group flex min-h-[42px] items-center gap-2 rounded-2xl border px-3 py-2 text-left text-xs backdrop-blur-md transition md:rounded-full md:px-3.5 md:text-sm ${
                        gate.passed
                          ? 'border-white/20 bg-black/75 text-white hover:border-[#E2C275] hover:bg-black/90 cursor-pointer'
                          : 'border-rose-400/35 bg-black/55 text-white/55 cursor-not-allowed'
                      }`}
                    >
                      <span
                        className={`shrink-0 text-sm font-bold ${
                          gate.passed ? 'text-[#E2C275]' : 'text-rose-300/75'
                        }`}
                      >
                        {gate.passed ? CIRCLED_NUMS[idx] ?? `${idx + 1}.` : <Lock className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="leading-snug">{choice.label}</div>
                        {!gate.passed && gate.reason && (
                          <div className="mt-0.5 truncate text-[10px] text-rose-300/90">
                            条件未满足：{gate.reason}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}

        {customStageDialogue && !aiLoading && (
          <div className="pointer-events-auto flex justify-end md:absolute md:bottom-6 md:right-6">
            <button
              type="button"
              onClick={clearCustomStageDialogue}
              className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E2C275]/60 bg-black/80 px-4 py-2 text-xs font-medium text-[#E2C275] backdrop-blur-md hover:bg-black/95 cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              回到分支选项
            </button>
          </div>
        )}

        {/* 字幕框 */}
        <div className="pointer-events-auto rounded-2xl border border-white/10 bg-black/82 px-3.5 py-3 backdrop-blur-md md:absolute md:bottom-5 md:left-6 md:right-[42%] md:rounded-xl md:border-none md:bg-gradient-to-r md:from-black/85 md:via-black/70 md:to-transparent md:px-5 md:py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-sm font-semibold tracking-wide text-[#E2C275] sm:text-base">
                {displaySpeaker}
              </span>
              <span className="truncate text-[11px] text-white/45">
                {node.title} · {activeBeatNo}/{totalBeatsCount}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {beat?.audioKey && !customStageDialogue && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    voicePlayer.play(beat.audioKey);
                  }}
                  title="重播语音"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              )}
              {canAdvance && (
                <span className="flex animate-pulse items-center gap-0.5 text-[11px] text-[#E2C275]">
                  点任意处继续 <ChevronRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>
          <div className="my-1.5 h-px w-40 bg-gradient-to-r from-[#C5A46D]/75 to-transparent sm:w-48" />
          <p className="text-xs leading-relaxed text-white/95 sm:text-sm sm:leading-6">{displayText}</p>
        </div>
      </div>
    </div>
  );
}
