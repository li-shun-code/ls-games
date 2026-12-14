import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  GitBranch,
  Map as MapIcon,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LLMConfig } from '../../services/llm';
import { CityMapOverlay } from './components/CityMapOverlay';
import { PhoneDrawer } from './components/PhoneDrawer';
import { StoryTreeModal } from './components/StoryTreeModal';
import { VisualNovelStage } from './components/VisualNovelStage';
import { WeekdayPanel } from './components/WeekdayPanel';
import { CITY_LOCATIONS } from './data/cityMap';
import { HEROINE_LIST } from './data/heroines';
import { PROTAGONIST_LIST } from './data/protagonists';
import { useXiangqinStore } from './store/useXiangqinStore';

export interface XiangqinGamePageProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onExit: () => void;
}

export default function XiangqinGamePage({ llmConfig, onOpenLLMConfig, onExit }: XiangqinGamePageProps) {
  const {
    started,
    protagonistId,
    week,
    weekday,
    locationId,
    stats,
    unreadWechatIds,
    muted,
    toast,
    startNewGame,
    resetToProtagonistSelect,
    setMuted,
    dismissToast,
  } = useXiangqinStore();

  const openLlmDialog = (_open: boolean) => onOpenLLMConfig();

  const [treeOpen, setTreeOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [weekdayOpen, setWeekdayOpen] = useState(false);

  // Toast 自动消失
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismissToast, 3400);
    return () => clearTimeout(t);
  }, [toast, dismissToast]);

  const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const currentLoc = CITY_LOCATIONS[locationId];

  // 开局男主角选择界面（全端响应式：手机竖屏单列 / 平板横屏双列 / 桌面四列）
  if (!started) {
    return (
      <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#080d16] text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <img
          src="./assets/games/xiangqin-simulator/cover.webp"
          alt="相亲模拟器封面"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080d16]/85 via-[#080d16]/75 to-[#080d16]" />

        {/* 顶栏 */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/85 hover:bg-white/20 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              大厅
            </button>
            <div>
              <h1 className="text-sm font-bold tracking-wide text-white sm:text-lg">
                《相亲模拟器》 · 选择开局身份
              </h1>
              <p className="text-[11px] text-white/60">
                单时间线交叉奇遇 · 7位实景女主 · 微信发红包/转账/借钱/美团外卖全闭环
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openLlmDialog(true)}
            className="flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/25 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            AI 配置（可选）
          </button>
        </div>

        {/* 4 位男主卡片响应式网格 */}
        <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {PROTAGONIST_LIST.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-white/15 bg-slate-900/80 p-4 backdrop-blur-md transition hover:border-sky-400/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold text-white">{p.name}</span>
                    <span
                      className={`rounded-full bg-gradient-to-r ${p.accentColor} px-2.5 py-0.5 text-[10px] font-semibold text-white`}
                    >
                      {p.tag}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-white/75">
                    <div>
                      <span className="text-white/45">学历：</span>
                      {p.education}
                    </div>
                    <div>
                      <span className="text-white/45">职业：</span>
                      {p.jobTitle}
                    </div>
                    <div>
                      <span className="text-white/45">家境：</span>
                      {p.familyBackground}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-black/35 p-2 text-[11px]">
                    <div>
                      <span className="text-white/45">存款 </span>
                      <strong className="text-amber-300">
                        ¥{p.initialStats.savings.toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      <span className="text-white/45">月薪 </span>
                      <strong className="text-emerald-300">
                        ¥{p.initialStats.monthlySalary.toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      <span className="text-white/45">情商 </span>
                      <strong className="text-sky-300">{p.initialStats.eq}</strong>
                    </div>
                    <div>
                      <span className="text-white/45">幽默 </span>
                      <strong className="text-sky-300">{p.initialStats.humor}</strong>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-sky-400/20 bg-sky-950/30 p-2.5">
                    <div className="text-[11px] font-bold text-sky-300">{p.mechanicTitle}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/70">
                      {p.mechanicSummary}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => startNewGame(p.id)}
                  className="mt-3.5 w-full min-h-[42px] rounded-xl bg-sky-600 py-2 text-xs font-bold text-white transition hover:bg-sky-500 cursor-pointer"
                >
                  以「{p.name}」开启单时间线故事
                </button>
              </div>
            ))}
          </div>

          {/* 7 位女主预告条 */}
          <div className="mx-auto mt-4 flex max-w-6xl flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/65 px-4 py-3 text-xs sm:flex-row sm:items-center sm:gap-3">
            <span className="shrink-0 font-semibold text-[#E2C275]">7 位实景女主（7种独立相遇来源）：</span>
            <div className="flex flex-1 items-center gap-3 overflow-x-auto pb-1 sm:pb-0">
              {HEROINE_LIST.map((h) => (
                <div key={h.id} className="flex shrink-0 items-center gap-1.5 text-[11px] text-white/80">
                  <span className="font-semibold text-white">{h.name}</span>
                  <span className="text-white/50">({h.originTag})</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#080d16] text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 顶部自适应状态胶囊栏（竖屏紧凑不换行遮挡 / 横屏完整展开） */}
      <div className="pointer-events-none absolute left-0 right-0 top-[env(safe-area-inset-top)] z-30 flex items-center justify-between gap-1.5 px-2.5 py-2 sm:px-5 sm:py-2.5">
        {/* 左侧：返回 + 地图 + 周数存款 */}
        <div className="pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onExit}
            title="返回大厅"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/85 backdrop-blur-md hover:bg-black/80 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 text-[11px] text-white backdrop-blur-md hover:border-sky-400 sm:px-3 sm:text-xs cursor-pointer"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#E2C275]" />
            <span className="hidden md:inline">{currentLoc.name}</span>
            <span className="md:hidden">地图</span>
          </button>

          <div className="flex h-8 items-center gap-1.5 truncate rounded-full border border-white/15 bg-black/60 px-2.5 text-[11px] backdrop-blur-md sm:gap-2 sm:px-3 sm:text-xs">
            <span className="text-white/75">
              W{week}·{dayNames[(weekday - 1) % 7]}
            </span>
            <span className="text-white/25">|</span>
            <span className="font-bold text-amber-300">¥{stats.savings.toLocaleString()}</span>
            {protagonistId === 'gu_chengze' && stats.familyDeadlineWeeks > 0 && (
              <span className="hidden text-rose-300 sm:inline">
                · 剩{stats.familyDeadlineWeeks}周
              </span>
            )}
          </div>
        </div>

        {/* 右侧：分支图 + 上班 + 手机 + 语音 + 设置 */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setTreeOpen(true)}
            title="剧情分支图"
            className="flex h-8 items-center gap-1 rounded-full border border-sky-400/40 bg-sky-950/75 px-2.5 text-[11px] font-medium text-sky-200 backdrop-blur-md hover:bg-sky-900 sm:px-3 sm:text-xs cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">分支图</span>
          </button>

          <button
            type="button"
            onClick={() => setWeekdayOpen(true)}
            title="上班与生活"
            className="flex h-8 items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 text-[11px] text-white backdrop-blur-md hover:border-amber-300 sm:px-3 sm:text-xs cursor-pointer"
          >
            <Briefcase className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">上班</span>
          </button>

          <button
            type="button"
            onClick={() => setPhoneOpen(true)}
            title="随身手机（微信/美团外卖/银行）"
            className="relative flex h-8 items-center gap-1 rounded-full border border-emerald-400/35 bg-black/65 px-2.5 text-[11px] text-white backdrop-blur-md hover:border-emerald-300 sm:px-3 sm:text-xs cursor-pointer"
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-300" />
            <span>手机</span>
            {unreadWechatIds.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {unreadWechatIds.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMuted(!muted)}
            title={muted ? '开启语音' : '静音'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/85 backdrop-blur-md hover:bg-black/80 cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => openLlmDialog(true)}
            title="AI 模型配置"
            className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/85 backdrop-blur-md hover:bg-black/80 sm:flex cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={resetToProtagonistSelect}
            title="切换男主/重开"
            className="hidden h-8 items-center rounded-full border border-white/15 bg-black/60 px-2.5 text-[11px] text-white/75 backdrop-blur-md hover:bg-black/80 md:flex cursor-pointer"
          >
            换角色
          </button>
        </div>
      </div>

      {/* 自适应视觉小说主舞台（竖屏上下分层 / 横屏桌面16:9构图） */}
      <VisualNovelStage
        llmConfig={llmConfig}
        overlayOpen={treeOpen || mapOpen || phoneOpen || weekdayOpen}
        onOpenLLMConfig={onOpenLLMConfig}
        onOpenStoryTree={() => setTreeOpen(true)}
      />

      {/* 轻量 Toast 反馈 */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] w-[90%] max-w-md -translate-x-1/2 text-center">
          <div
            className={`inline-block rounded-2xl border px-4 py-1.5 text-xs font-medium shadow-xl backdrop-blur-md ${
              toast.tone === 'warn'
                ? 'border-rose-400/50 bg-rose-950/90 text-rose-200'
                : toast.tone === 'success'
                  ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-200'
                  : 'border-sky-400/50 bg-slate-900/90 text-sky-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* 弹窗与抽屉 */}
      <StoryTreeModal open={treeOpen} onClose={() => setTreeOpen(false)} />
      <CityMapOverlay open={mapOpen} onClose={() => setMapOpen(false)} />
      <PhoneDrawer open={phoneOpen} llmConfig={llmConfig} onOpenLLMConfig={onOpenLLMConfig} onClose={() => setPhoneOpen(false)} />
      <WeekdayPanel open={weekdayOpen} onClose={() => setWeekdayOpen(false)} />
    </div>
  );
}
