import { useEffect, useState } from 'react';
import {
  ChevronRight,
  GitBranch,
  Lock,
  MessageSquarePlus,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { isLLMReady, type LLMConfig } from '../../../services/llm';
import { HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { STORY_NODES } from '../data/storyTree';
import {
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
}

export function VisualNovelStage({
  llmConfig,
  overlayOpen = false,
  onOpenLLMConfig,
  onOpenStoryTree,
}: VisualNovelStageProps) {
  const {
    protagonistId,
    stats,
    heroines,
    flags,
    committedHeroineId,
    currentNodeId,
    currentBeatIndex,
    pendingTransition,
    replayOnlyMode,
    aiTurnsByNode,
    customStageDialogue,
    advanceBeat,
    selectChoice,
    applyAiStageResult,
    clearCustomStageDialogue,
    resetToProtagonistSelect,
    pushToast,
  } = useXiangqinStore();

  const isAiConfigured = isLLMReady(llmConfig);
  const openLlmDialog = (_open: boolean) => onOpenLLMConfig();

  const [aiBoxOpen, setAiBoxOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStreamingText, setAiStreamingText] = useState('');

  const node = STORY_NODES[currentNodeId];
  if (!node) return null;

  const isPlayingReaction = Boolean(pendingTransition && pendingTransition.reactionBeats.length > 0);
  const beat = isPlayingReaction
    ? pendingTransition!.reactionBeats[
        Math.min(pendingTransition!.beatIndex, pendingTransition!.reactionBeats.length - 1)
      ]
    : node.beats[Math.min(currentBeatIndex, Math.max(0, node.beats.length - 1))];

  const hasMoreBeats = isPlayingReaction || currentBeatIndex + 1 < node.beats.length;
  const canAdvance = hasMoreBeats || Boolean(customStageDialogue);

  const visuals = resolveStageVisuals(node, beat, customStageDialogue);
  const portraitHeroine = visuals.portraitHeroineId ? HEROINES[visuals.portraitHeroineId] : undefined;
  const statusHeroineId = visuals.statusHeroineId;
  const statusHeroine = statusHeroineId ? HEROINES[statusHeroineId] : undefined;
  const statusHeroineState = statusHeroineId ? heroines[statusHeroineId] : undefined;

  // AI 自由对话目标女主：优先当前在场/通话女主，其次节点主女主
  const aiTargetHeroineId = visuals.portraitHeroineId ?? visuals.statusHeroineId ?? node.heroineId;
  const aiTargetHeroine = aiTargetHeroineId ? HEROINES[aiTargetHeroineId] : undefined;
  const aiTargetHeroineState = aiTargetHeroineId ? heroines[aiTargetHeroineId] : undefined;

  const usedAiTurns = aiTurnsByNode[currentNodeId] ?? 0;
  const remainingAiTurns = Math.max(0, MAX_AI_TURNS_PER_NODE - usedAiTurns);

  const displayMood =
    customStageDialogue?.mood ?? visuals.mood ?? statusHeroineState?.currentMood ?? 'neutral';
  const displayOutfit = visuals.outfit;
  const displaySpeaker = customStageDialogue
    ? customStageDialogue.speakerName
    : beat?.speakerName ?? '旁白';
  const displayText = aiStreamingText || customStageDialogue?.text || beat?.text || '';

  const triggerAdvance = () => {
    if (customStageDialogue) {
      clearCustomStageDialogue();
    } else if (hasMoreBeats) {
      advanceBeat();
    }
  };

  // 全局空格 / 回车推进（弹窗打开、输入框聚焦或选项展开时防误触）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditableFocused = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable),
      );
      if (
        shouldAdvanceOnKeyDown({
          key: e.key,
          canAdvance,
          aiLoading,
          overlayOpen: overlayOpen || aiBoxOpen,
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
        overlayOpen: overlayOpen || aiBoxOpen,
        isInteractiveTarget,
      })
    ) {
      triggerAdvance();
    }
  };

  const handleSendAi = async () => {
    if (!aiTargetHeroine || !aiTargetHeroineState) return;
    if (remainingAiTurns <= 0) {
      pushToast(`本节点 AI 自由对话已达上限（${MAX_AI_TURNS_PER_NODE}轮），请选择分支选项推进`, 'warn');
      return;
    }
    if (!isAiConfigured) {
      openLlmDialog(true);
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
        protagonist: PROTAGONISTS[protagonistId],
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
      {/* 电影级暗角与底部渐变衬托字幕 */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/45" />
      <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black/55 via-transparent to-black/50 md:block" />

      {/* 仅重温模式标识 */}
      {replayOnlyMode && (
        <div
          data-no-stage-advance="true"
          className="absolute left-3 top-14 z-20 flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-950/80 px-3 py-1 text-[11px] text-sky-200 backdrop-blur-md"
        >
          <span>重温模式（不影响主线）</span>
          <button
            type="button"
            onClick={onOpenStoryTree}
            className="underline hover:text-white cursor-pointer"
          >
            返回分支图
          </button>
        </div>
      )}

      {/* 女主半身立绘：严格按在场逻辑渲染（旁白/NPC/远程语音绝不乱挂立绘） */}
      {portraitHeroine && (
        <div className="pointer-events-none absolute bottom-[34%] left-1/2 z-10 h-[52%] -translate-x-1/2 md:bottom-0 md:left-[3%] md:h-[82%] md:max-h-[620px] md:translate-x-0">
          <HeroinePortrait
            heroineId={portraitHeroine.id}
            outfit={displayOutfit}
            mood={displayMood}
            className="h-full"
          />
        </div>
      )}

      {/* 右上角角色状态微胶囊（仅当女主真实在场或处于远程语音通话中展示） */}
      {statusHeroine && statusHeroineState && (
        <div className="pointer-events-none absolute right-2.5 top-12 z-20 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/60 px-2.5 py-1.5 text-[11px] text-white backdrop-blur-md sm:right-4 sm:top-14 sm:px-3 sm:text-xs">
          <HeroineExprAvatar
            heroineId={statusHeroine.id}
            mood={displayMood}
            sizeClass="h-7 w-7 sm:h-8 sm:w-8"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5 font-medium text-[#E2C275]">
              <span>{statusHeroine.name}</span>
              {visuals.isRemoteCall ? (
                <span className="flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                  <PhoneCall className="h-2.5 w-2.5" /> 微信语音
                </span>
              ) : (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/80">
                  {MOOD_LABEL[displayMood]}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-white/80 sm:text-[11px]">
              <span>心动 {statusHeroineState.heart}</span>
              <span className={statusHeroineState.guard >= 70 ? 'text-rose-400 font-semibold' : ''}>
                戒心 {statusHeroineState.guard}
              </span>
              {statusHeroineState.debt > 0 && (
                <span className="text-amber-300">欠¥{statusHeroineState.debt}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 交互容器：竖屏下为底部纵向堆叠（选项在上、字幕在下），横屏/桌面下为左右影视构图 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-3 pb-3 md:inset-0 md:block md:p-0">
        {/* 选项区 / 结局卡（竖屏在字幕正上方，桌面在右下角） */}
        {!hasMoreBeats && !customStageDialogue && (
          <div
            data-no-stage-advance="true"
            className="pointer-events-auto flex max-h-[34dvh] w-full flex-col gap-1.5 overflow-y-auto md:absolute md:bottom-6 md:right-6 md:max-h-[58dvh] md:w-[37%] md:min-w-[270px] md:max-w-[420px] md:gap-2"
          >
            {node.isEnding ? (
              <div className="rounded-2xl border border-[#C5A46D]/50 bg-black/80 p-3.5 text-white backdrop-blur-md shadow-2xl sm:p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E2C275]">
                  {node.endingType === 'HE'
                    ? '完美达成 · HAPPY ENDING'
                    : node.endingType === 'FUNNY'
                      ? '爆笑名场面 · FUNNY ENDING'
                      : '现实考验 · BAD ENDING'}
                </div>
                <div className="mt-1 text-sm font-bold text-white sm:text-base">{node.endingTitle}</div>
                <p className="mt-1 text-xs leading-relaxed text-white/80">{node.endingSummary}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenStoryTree}
                    className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 cursor-pointer"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    回到分支树改写结局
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
                {/* AI 自由对话输入展开区 */}
                {node.allowAiChat && aiTargetHeroine && (
                  <div>
                    {!aiBoxOpen ? (
                      <button
                        type="button"
                        onClick={() => setAiBoxOpen(true)}
                        disabled={remainingAiTurns <= 0}
                        className="flex w-full min-h-[38px] items-center justify-between rounded-full border border-sky-400/40 bg-sky-950/80 px-3.5 py-1.5 text-xs text-sky-200 backdrop-blur-md transition hover:border-sky-300 hover:bg-sky-900/85 disabled:opacity-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                          <span className="truncate">亲自开口（AI 自由对话）</span>
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] text-sky-300/85">
                          {isAiConfigured ? `剩 ${remainingAiTurns} 轮` : '去配置'}
                        </span>
                      </button>
                    ) : (
                      <div className="rounded-2xl border border-sky-400/45 bg-slate-950/92 p-2.5 backdrop-blur-md shadow-xl">
                        {node.aiHint && (
                          <div className="mb-1.5 text-[11px] text-sky-200/80">
                            {node.aiHint}（剩余 {remainingAiTurns} 轮）
                          </div>
                        )}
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
                                : '点击右侧先配置 AI 模型（不配也可玩固定选项）'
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

                {/* 固定悬浮编号选项栈（接入 9 道门禁实时检定） */}
                {node.choices.map((choice, idx) => {
                  const targetNode = STORY_NODES[choice.nextNodeId];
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
                          ? 'border-white/20 bg-black/72 text-white hover:border-[#E2C275] hover:bg-black/85 cursor-pointer'
                          : 'border-rose-400/35 bg-black/55 text-white/55 hover:bg-black/65 cursor-not-allowed'
                      }`}
                    >
                      <span
                        className={`shrink-0 text-sm font-bold ${
                          gate.passed ? 'text-[#E2C275]' : 'text-rose-300/75'
                        }`}
                      >
                        {gate.passed ? (
                          CIRCLED_NUMS[idx] ?? `${idx + 1}.`
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="leading-snug">{choice.label}</div>
                        {!gate.passed && gate.reason && (
                          <div className="mt-0.5 truncate text-[10px] text-rose-300/90">
                            门禁拦截：{gate.reason}
                          </div>
                        )}
                      </div>
                      {choice.checkLabel && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            gate.passed
                              ? 'border border-emerald-400/30 bg-emerald-500/20 text-emerald-300'
                              : 'border border-rose-400/30 bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {choice.checkLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}

        {/* AI 回复确认按钮 */}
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

        {/* 字幕框：竖屏底栏全宽 / 横屏桌面左下渐变字幕区（点击任意处均可推进） */}
        <div className="pointer-events-auto rounded-2xl border border-white/10 bg-black/82 px-3.5 py-3 backdrop-blur-md md:absolute md:bottom-5 md:left-6 md:right-[41%] md:rounded-xl md:border-none md:bg-gradient-to-r md:from-black/85 md:via-black/70 md:to-transparent md:px-5 md:py-3.5">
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
                <span className="flex items-center gap-0.5 text-[11px] text-[#E2C275] animate-pulse">
                  点任意处继续 <ChevronRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>
          <div className="my-1.5 h-px w-40 bg-gradient-to-r from-[#C5A46D]/75 to-transparent sm:w-48" />
          <p className="text-xs leading-relaxed text-white/95 sm:text-sm sm:leading-6">
            {displayText}
          </p>
        </div>
      </div>
    </div>
  );
}
