import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  GitBranch,
  Map as MapIcon,
  MessageCircle,
  MoreHorizontal,
  RotateCcw,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LLMConfig } from '../../services/llm';
import { CityMapOverlay } from './components/CityMapOverlay';
import { PhoneDrawer } from './components/PhoneDrawer';
import { ProtagonistSelect } from './components/ProtagonistSelect';
import { StoryTreeModal } from './components/StoryTreeModal';
import { VisualNovelStage } from './components/VisualNovelStage';
import { formatSlotClock } from './engine/scheduleEngine';
import { useXiangqinStore } from './store/useXiangqinStore';
import type { PhoneRouteTarget } from './types';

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
    timeSlot,
    stats,
    friendRequests,
    unreadWechatIds,
    unreadMomCount,
    unlockedEndingIds,
    phoneBanner,
    muted,
    toast,
    startNewGame,
    resetToProtagonistSelect,
    setMuted,
    dismissToast,
    dismissPhoneBanner,
  } = useXiangqinStore();

  const [treeOpen, setTreeOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneRoute, setPhoneRoute] = useState<PhoneRouteTarget | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismissToast, 3400);
    return () => clearTimeout(t);
  }, [toast, dismissToast]);

  const pendingReqCount = friendRequests.filter((r) => r.status === 'pending').length;
  const totalPhoneBadge = pendingReqCount + unreadWechatIds.length + unreadMomCount;

  const openPhoneWithRoute = (route: PhoneRouteTarget | null) => {
    setPhoneRoute(route);
    setPhoneOpen(true);
    dismissPhoneBanner();
  };

  // 开局选角页（4 位男主 AI 写实立绘）
  if (!started) {
    return (
      <div className="relative h-[100dvh] w-full overflow-y-auto bg-slate-50 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur-md sm:px-8">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回大厅
          </button>
          <button
            type="button"
            onClick={onOpenLLMConfig}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            AI 对话配置（可选）
          </button>
        </div>
        <ProtagonistSelect
          onSelect={(id) => startNewGame(id)}
          unlockedEndingsCount={unlockedEndingIds.length}
        />
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#080d16] text-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 顶部自适应状态栏 */}
      <div className="pointer-events-none absolute left-0 right-0 top-[env(safe-area-inset-top)] z-30 flex items-center justify-between gap-1.5 px-2.5 py-2 sm:px-5 sm:py-2.5">
        {/* 左侧：返回 + 都市指南 + 周数时段存款 */}
        <div className="pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onExit}
            title="返回大厅"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white/85 backdrop-blur-md hover:bg-black/85 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2.5 text-[11px] font-medium text-white backdrop-blur-md hover:border-sky-400 sm:px-3 sm:text-xs cursor-pointer"
          >
            <MapIcon className="h-3.5 w-3.5 text-sky-300" />
            <span>地图</span>
          </button>

          <div className="flex h-8 items-center gap-1.5 truncate rounded-full border border-white/15 bg-black/65 px-2.5 text-[11px] backdrop-blur-md sm:gap-2 sm:px-3 sm:text-xs">
            <span className="font-medium text-white/90">{formatSlotClock(week, timeSlot)}</span>
            <span className="text-white/25">|</span>
            <span className="font-bold text-amber-300">¥{stats.savings.toLocaleString()}</span>
            {protagonistId === 'gu_chengze' && stats.familyDeadlineWeeks > 0 && (
              <span className="hidden text-rose-300 sm:inline">· 剩{stats.familyDeadlineWeeks}周</span>
            )}
          </div>
        </div>

        {/* 右侧：手机主按钮 + 桌面快捷 / 移动端「更多」折叠菜单 */}
        <div className="pointer-events-auto relative flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => openPhoneWithRoute(null)}
            className="relative flex h-8 items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-950/75 px-3 text-[11px] font-bold text-white backdrop-blur-md hover:border-emerald-300 sm:text-xs cursor-pointer"
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-300" />
            <span>手机</span>
            {totalPhoneBadge > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                {totalPhoneBadge}
              </span>
            )}
          </button>

          {/* 桌面展开次要按钮 */}
          <button
            type="button"
            onClick={() => setTreeOpen(true)}
            className="hidden h-8 items-center gap-1 rounded-full border border-sky-400/35 bg-sky-950/75 px-3 text-xs font-medium text-sky-200 backdrop-blur-md hover:bg-sky-900 md:flex cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5" />
            分支图
          </button>
          <button
            type="button"
            onClick={() => setMuted(!muted)}
            title={muted ? '开启语音' : '静音'}
            className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white/85 backdrop-blur-md hover:bg-black/85 md:flex cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenLLMConfig}
            title="AI 配置"
            className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white/85 backdrop-blur-md hover:bg-black/85 md:flex cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetToProtagonistSelect}
            className="hidden h-8 items-center rounded-full border border-white/15 bg-black/65 px-2.5 text-[11px] text-white/80 backdrop-blur-md hover:bg-black/85 md:flex cursor-pointer"
          >
            换角色
          </button>

          {/* 移动端折叠「更多」菜单 */}
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-md md:hidden cursor-pointer"
            aria-label="更多操作"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {moreMenuOpen && (
            <div className="absolute right-0 top-10 z-50 w-40 rounded-2xl border border-white/15 bg-slate-900/95 p-1.5 text-xs shadow-2xl backdrop-blur-md md:hidden">
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setTreeOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-white hover:bg-white/10"
              >
                <GitBranch className="h-3.5 w-3.5 text-sky-300" />
                剧情分支图
              </button>
              <button
                type="button"
                onClick={() => {
                  setMuted(!muted);
                  setMoreMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-white hover:bg-white/10"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-300" />}
                {muted ? '开启语音' : '静音模式'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onOpenLLMConfig();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-white hover:bg-white/10"
              >
                <Settings className="h-3.5 w-3.5 text-slate-300" />
                AI 模型配置
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  resetToProtagonistSelect();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-rose-300 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                换男主重开
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 顶部微信风格可点击通知横幅 */}
      {phoneBanner && !phoneOpen && (
        <div className="fixed left-1/2 top-14 z-40 w-[92%] max-w-md -translate-x-1/2">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-3 text-slate-900 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                if (phoneBanner.kind === 'friend_request') {
                  openPhoneWithRoute({ app: 'wechat', wechatView: 'new_friends' });
                } else if (phoneBanner.kind === 'mom_message') {
                  openPhoneWithRoute({ app: 'wechat', wechatView: 'mom_chat' });
                } else if (phoneBanner.heroineId) {
                  openPhoneWithRoute({
                    app: 'wechat',
                    wechatView: 'chat',
                    heroineId: phoneBanner.heroineId,
                  });
                } else {
                  openPhoneWithRoute({ app: 'wechat', wechatView: 'list' });
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">{phoneBanner.title}</div>
                <div className="truncate text-[11px] text-slate-500">{phoneBanner.preview}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={dismissPhoneBanner}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="关闭通知"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 主舞台 */}
      <VisualNovelStage
        llmConfig={llmConfig}
        overlayOpen={treeOpen || mapOpen || phoneOpen}
        onOpenLLMConfig={onOpenLLMConfig}
        onOpenStoryTree={() => setTreeOpen(true)}
        onOpenPhone={() => openPhoneWithRoute(null)}
        onOpenMap={() => setMapOpen(true)}
      />

      {/* 轻量 Toast 反馈 */}
      {toast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] w-[90%] max-w-md -translate-x-1/2 text-center md:bottom-auto md:top-28">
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
      <PhoneDrawer
        open={phoneOpen}
        llmConfig={llmConfig}
        onOpenLLMConfig={onOpenLLMConfig}
        initialRoute={phoneRoute}
        onClose={() => setPhoneOpen(false)}
      />
    </div>
  );
}
