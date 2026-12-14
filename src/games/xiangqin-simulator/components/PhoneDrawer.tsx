import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CreditCard,
  Eye,
  Gift,
  HandCoins,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import { isLLMReady, type LLMConfig } from '../../../services/llm';
import { DELIVERY_MENU, RED_PACKET_OPTIONS, TRANSFER_OPTIONS } from '../data/deliveryMenu';
import { HEROINE_LIST, HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { WECHAT_QUICK_REPLIES } from '../data/wechatScripts';
import { runHeroineAiDialogue } from '../services/aiDialogue';
import { voicePlayer } from '../services/voicePlayer';
import { useXiangqinStore } from '../store/useXiangqinStore';
import type { HeroineId } from '../types';
import { HeroineExprAvatar } from './HeroinePortrait';

interface PhoneDrawerProps {
  open: boolean;
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onClose: () => void;
}

type PhoneTab = 'wechat' | 'meituan' | 'stock' | 'moments' | 'bank' | 'intel';
type WechatActionPanel = 'none' | 'red_packet' | 'transfer' | 'borrow';

export function PhoneDrawer({ open, llmConfig, onOpenLLMConfig, onClose }: PhoneDrawerProps) {
  const {
    protagonistId,
    stats,
    heroines,
    committedHeroineId,
    wechatChats,
    unreadWechatIds,
    moments,
    bankSms,
    deliveryOrders,
    stockMarket,
    stockHoldings,
    markWechatRead,
    sendQuickWechatReply,
    appendAiWechatExchange,
    sendRedPacket,
    sendTransfer,
    repayDebt,
    requestBorrowFixed,
    orderFoodDelivery,
    buyStockShares,
    sellStockShares,
    refreshStockMarket,
    likeMoment,
    revealHeroineIntel,
    pushToast,
  } = useXiangqinStore();

  const isAiConfigured = isLLMReady(llmConfig);
  const openLlmDialog = (_open: boolean) => onOpenLLMConfig();

  // 门禁 1：仅展示在主线中已正式认识的女主
  const metHeroines = useMemo(
    () => HEROINE_LIST.filter((h) => heroines[h.id]?.met),
    [heroines],
  );

  const [tab, setTab] = useState<PhoneTab>('wechat');
  const [activeHeroineId, setActiveHeroineId] = useState<HeroineId>('zhou_wanning');
  const [actionPanel, setActionPanel] = useState<WechatActionPanel>('none');
  const [borrowAmount, setBorrowAmount] = useState<number>(1000);
  const [meituanCategory, setMeituanCategory] = useState<'all' | 'milk_tea' | 'coffee' | 'meal'>('all');
  const [inputText, setInputText] = useState('');
  const [sendingAi, setSendingAi] = useState(false);

  if (!open) return null;

  const effectiveHeroineId: HeroineId = heroines[activeHeroineId]?.met
    ? activeHeroineId
    : metHeroines[0]?.id ?? 'zhou_wanning';

  const activeHeroine = HEROINES[effectiveHeroineId];
  const activeState = heroines[effectiveHeroineId];
  const chats = wechatChats[effectiveHeroineId] ?? [];
  const quickReplies = WECHAT_QUICK_REPLIES[effectiveHeroineId] ?? [];

  const visibleMoments = moments.filter((m) => heroines[m.heroineId]?.met);
  const filteredMenu =
    meituanCategory === 'all'
      ? DELIVERY_MENU
      : DELIVERY_MENU.filter((i) => i.category === meituanCategory);

  const handleSendAiWechat = async () => {
    if (!isAiConfigured) {
      openLlmDialog(true);
      return;
    }
    const txt = inputText.trim();
    if (!txt || sendingAi) return;
    if (activeState.stage === 'blocked') {
      pushToast(`${activeHeroine.name} 已将你拉黑，请先在分支图回溯！`, 'warn');
      return;
    }
    setSendingAi(true);
    try {
      const res = await runHeroineAiDialogue({
        mode: 'wechat',
        heroine: activeHeroine,
        heroineState: activeState,
        protagonist: PROTAGONISTS[protagonistId],
        stats,
        committedHeroineName: committedHeroineId ? HEROINES[committedHeroineId].name : null,
        sceneContext: '手机微信私聊（可要地址、可聊天升温、也可开口周转借钱）',
        history: chats,
        userInput: txt,
        llmConfig,
      });
      setInputText('');
      appendAiWechatExchange(effectiveHeroineId, txt, res);
    } catch (err) {
      pushToast((err as Error).message || 'AI 微信回复失败', 'warn');
    } finally {
      setSendingAi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      {/* 手机竖屏全屏铺满，桌面/横屏右侧拟真手机壳 */}
      <div className="flex h-[100dvh] w-full flex-col border-white/15 bg-slate-950 text-white shadow-2xl sm:max-w-[440px] sm:border-l">
        {/* 手机顶部状态栏 */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/95 px-4 py-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-sky-400" />
            <span className="text-sm font-bold">随身手机</span>
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              余额 ¥{stats.savings.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 6 大 App 切换栏：微信 / 美团 / 炒股 / 朋友圈 / 银行 / 档案 */}
        <div className="grid grid-cols-6 border-b border-white/10 bg-slate-900/60 text-[10px]">
          {[
            { id: 'wechat' as const, label: '微信', icon: MessageCircle, badge: unreadWechatIds.length },
            { id: 'meituan' as const, label: '外卖', icon: UtensilsCrossed },
            { id: 'stock' as const, label: '炒股', icon: TrendingUp },
            { id: 'moments' as const, label: '朋友圈', icon: Heart },
            { id: 'bank' as const, label: '银行', icon: CreditCard },
            { id: 'intel' as const, label: '档案', icon: Eye },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 font-medium transition cursor-pointer ${
                  active
                    ? item.id === 'meituan'
                      ? 'border-b-2 border-amber-400 bg-amber-500/15 text-amber-300'
                      : item.id === 'stock'
                        ? 'border-b-2 border-rose-400 bg-rose-500/15 text-rose-300'
                        : 'border-b-2 border-sky-400 bg-sky-500/15 text-sky-300'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="absolute right-2 top-1 rounded-full bg-rose-500 px-1 text-[9px] text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-hidden">
          {/* ================= 1. 微信（聊天 + 发红包 + 转账 + 借钱 + 还债） ================= */}
          {tab === 'wechat' && (
            <div className="flex h-full flex-col">
              {/* 已认识联系人横条 */}
              <div className="flex gap-2 overflow-x-auto border-b border-white/10 px-3 py-2">
                {metHeroines.map((h) => {
                  const selected = h.id === effectiveHeroineId;
                  const unread = unreadWechatIds.includes(h.id);
                  const blocked = heroines[h.id].stage === 'blocked';
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setActiveHeroineId(h.id);
                        setActionPanel('none');
                        markWechatRead(h.id);
                      }}
                      className={`relative flex shrink-0 items-center gap-1.5 rounded-xl border px-2 py-1 text-xs transition cursor-pointer ${
                        selected
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <HeroineExprAvatar
                        heroineId={h.id}
                        mood={heroines[h.id].currentMood}
                        sizeClass="h-6 w-6"
                      />
                      <span>{h.name}</span>
                      {blocked && <span className="text-[10px] text-rose-400">拉黑</span>}
                      {unread && !blocked && <span className="h-2 w-2 rounded-full bg-rose-500" />}
                    </button>
                  );
                })}
              </div>

              {/* 当前联系人信息条（显示心动/戒心/地址状态/欠款状态） */}
              <div className="flex flex-wrap items-center justify-between gap-1 bg-slate-900/70 px-3.5 py-1.5 text-[11px] text-white/80">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-white">{activeHeroine.name}</span>
                  <span className="text-white/50">· {activeHeroine.originTag}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span>
                    心动 <strong className="text-sky-300">{activeState.heart}</strong>
                  </span>
                  <span>
                    戒心{' '}
                    <strong className={activeState.guard >= 70 ? 'text-rose-400' : 'text-amber-300'}>
                      {activeState.guard}
                    </strong>
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      activeState.addressUnlocked
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-white/50'
                    }`}
                  >
                    {activeState.addressUnlocked ? '已有地址' : '无地址'}
                  </span>
                </div>
              </div>

              {/* 若有未还借款，显示一键还债提示条 */}
              {activeState.debt > 0 && (
                <div className="flex items-center justify-between border-b border-amber-400/25 bg-amber-950/45 px-3.5 py-1.5 text-[11px] text-amber-200">
                  <span>当前欠 {activeHeroine.name} 借款：¥{activeState.debt.toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => repayDebt(effectiveHeroineId)}
                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    一键还清
                  </button>
                </div>
              )}

              {/* 聊天气泡区（支持微信红包 / 橙色转账 / 外卖卡片） */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                {chats.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2 ${
                      msg.sender === 'player' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {msg.sender === 'heroine' && (
                      <HeroineExprAvatar
                        heroineId={effectiveHeroineId}
                        mood={activeState.currentMood}
                        sizeClass="h-8 w-8 shrink-0"
                      />
                    )}

                    {msg.cardType && msg.cardType !== 'text' ? (
                      <div
                        className={`w-[78%] max-w-[260px] overflow-hidden rounded-2xl border shadow-md ${
                          msg.cardType === 'delivery'
                            ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                            : msg.cardType === 'red_packet_refund'
                              ? 'border-rose-400/40 bg-rose-950/70 text-rose-200'
                              : msg.cardType === 'transfer_in'
                                ? 'border-orange-400/60 bg-orange-500/25 text-orange-100'
                                : 'border-orange-400/50 bg-gradient-to-br from-orange-600/85 to-amber-600/80 text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 px-3 py-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/25">
                            {msg.cardType === 'delivery' ? (
                              <UtensilsCrossed className="h-4 w-4 text-amber-300" />
                            ) : msg.cardType === 'red_packet' || msg.cardType === 'red_packet_refund' ? (
                              <Gift className="h-4 w-4 text-amber-200" />
                            ) : (
                              <ArrowLeftRight className="h-4 w-4 text-white" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold">
                              ¥{(msg.cardAmount ?? 0).toLocaleString()}
                            </div>
                            <div className="truncate text-[11px] opacity-90">{msg.text}</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between bg-black/25 px-3 py-1 text-[10px] opacity-85">
                          <span>{msg.cardTitle}</span>
                          <span>{msg.time}</span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          msg.sender === 'player'
                            ? 'bg-sky-600 text-white'
                            : 'border border-white/10 bg-slate-800 text-white/95'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] opacity-70">
                          <span>{msg.time}</span>
                          {msg.audioKey && (
                            <button
                              type="button"
                              onClick={() => voicePlayer.play(msg.audioKey)}
                              className="flex items-center gap-0.5 text-sky-300 hover:text-white cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" /> 语音
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* 底部功能区：快捷选项 + 微信「+」资金抽屉 + AI 自由输入 */}
              <div className="border-t border-white/10 bg-slate-900/95 p-3 space-y-2">
                {activeState.stage === 'blocked' ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-950/60 py-2 text-xs text-rose-300">
                    <ShieldAlert className="h-4 w-4" />
                    消息已发出，但被对方拒收（请从分支图回溯）
                  </div>
                ) : (
                  <>
                    {/* 微信扩展功能抽屉：发红包 / 转账 / 开口借钱 */}
                    {actionPanel !== 'none' && (
                      <div className="rounded-xl border border-white/15 bg-slate-950/90 p-2.5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-amber-300">
                            {actionPanel === 'red_packet'
                              ? `发微信红包给 ${activeHeroine.name}`
                              : actionPanel === 'transfer'
                                ? `余额转账给 ${activeHeroine.name}`
                                : `向 ${activeHeroine.name} 开口借钱周转`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActionPanel('none')}
                            className="text-[11px] text-white/60 hover:text-white cursor-pointer"
                          >
                            关闭
                          </button>
                        </div>

                        {actionPanel === 'red_packet' && (
                          <div className="space-y-1.5">
                            {RED_PACKET_OPTIONS.map((opt) => (
                              <button
                                key={opt.amount}
                                type="button"
                                onClick={() => {
                                  sendRedPacket(effectiveHeroineId, opt.amount, opt.note);
                                  setActionPanel('none');
                                }}
                                className="flex w-full items-center justify-between rounded-lg border border-orange-400/30 bg-orange-500/15 px-3 py-2 text-xs text-orange-100 hover:bg-orange-500/25 cursor-pointer"
                              >
                                <span>{opt.label}</span>
                                <span className="text-[10px] text-amber-300">点击发送</span>
                              </button>
                            ))}
                            {activeHeroine.independentRedPacketSensitive && (
                              <p className="text-[10px] text-rose-300/80">
                                提示：独立型女生在未确立恋爱前收到 ≥¥520 大额红包可能会退回并涨戒心。
                              </p>
                            )}
                          </div>
                        )}

                        {actionPanel === 'transfer' && (
                          <div className="space-y-1.5">
                            {TRANSFER_OPTIONS.map((opt) => (
                              <button
                                key={opt.amount}
                                type="button"
                                onClick={() => {
                                  sendTransfer(effectiveHeroineId, opt.amount, opt.note);
                                  setActionPanel('none');
                                }}
                                className="flex w-full items-center justify-between rounded-lg border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                              >
                                <span>{opt.label}</span>
                                <span className="text-[10px] text-sky-300">扣除余额</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {actionPanel === 'borrow' && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-white/70">
                              <span>选择借款金额：</span>
                              <div className="flex gap-1.5">
                                {[500, 1000, 2000, 3000].map((amt) => (
                                  <button
                                    key={amt}
                                    type="button"
                                    onClick={() => setBorrowAmount(amt)}
                                    className={`rounded px-2 py-0.5 text-[11px] cursor-pointer ${
                                      borrowAmount === amt
                                        ? 'bg-amber-500 font-bold text-slate-950'
                                        : 'bg-white/10 text-white/75'
                                    }`}
                                  >
                                    ¥{amt}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {[
                                { style: 'sincere' as const, label: '诚恳说明急事' },
                                { style: 'humor' as const, label: '幽默撒娇周转' },
                                { style: 'shameless' as const, label: '厚脸皮硬要' },
                              ].map((s) => (
                                <button
                                  key={s.style}
                                  type="button"
                                  onClick={() => {
                                    requestBorrowFixed(effectiveHeroineId, borrowAmount, s.style);
                                    setActionPanel('none');
                                  }}
                                  className="rounded-lg border border-white/15 bg-white/10 px-2 py-2 text-[11px] text-white hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                                >
                                  {s.label}
                                </button>
                              ))}
                            </div>
                            <p className="text-[10px] text-white/55">
                              风控提示：心动 ≥ {activeHeroine.borrowMinHeart} 且戒心 ≤ 40 才可能同意；未达门槛开口会被当杀猪盘拉黑！也可用下方 AI 输入框亲自说服她。
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 快捷微信动作条 */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setActionPanel(actionPanel === 'red_packet' ? 'none' : 'red_packet')
                        }
                        className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] transition cursor-pointer ${
                          actionPanel === 'red_packet'
                            ? 'border-orange-400 bg-orange-500/25 text-orange-200'
                            : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <Gift className="h-3 w-3 text-orange-400" /> 发红包
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActionPanel(actionPanel === 'transfer' ? 'none' : 'transfer')
                        }
                        className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] transition cursor-pointer ${
                          actionPanel === 'transfer'
                            ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                            : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <ArrowLeftRight className="h-3 w-3 text-sky-400" /> 转账
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActionPanel(actionPanel === 'borrow' ? 'none' : 'borrow')
                        }
                        className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] transition cursor-pointer ${
                          actionPanel === 'borrow'
                            ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                            : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        <HandCoins className="h-3 w-3 text-amber-400" /> 借钱
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('meituan')}
                        className="flex items-center justify-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 py-1.5 text-[11px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                      >
                        <UtensilsCrossed className="h-3 w-3 text-amber-400" /> 点外卖
                      </button>
                    </div>

                    {/* 固定回复选项（包含要地址选项） */}
                    <div className="max-h-28 space-y-1.5 overflow-y-auto">
                      {quickReplies.map((qr) => (
                        <button
                          key={qr.id}
                          type="button"
                          onClick={() => sendQuickWechatReply(effectiveHeroineId, qr.id)}
                          className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-left text-[11px] text-white/90 hover:border-sky-400 hover:bg-sky-500/15 cursor-pointer"
                        >
                          <span className="line-clamp-1 flex-1">{qr.label}</span>
                          {qr.unlockAddress && !activeState.addressUnlocked && (
                            <span className="ml-1.5 shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                              要地址
                            </span>
                          )}
                          {qr.checkLabel && (
                            <span className="ml-1.5 shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                              {qr.checkLabel}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    {/* AI 自由输入框 */}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setActionPanel(actionPanel === 'none' ? 'red_packet' : 'none')
                        }
                        title="更多功能"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSendAiWechat();
                        }}
                        placeholder={
                          isAiConfigured
                            ? `AI 自由聊（可要地址 / 聊天 / 借钱）…`
                            : '未配置 AI 模型（点击右侧开启自由输入）'
                        }
                        disabled={sendingAi}
                        className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSendAiWechat()}
                        disabled={sendingAi}
                        className="flex h-8 items-center gap-1 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer"
                      >
                        {isAiConfigured ? (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            {sendingAi ? '...' : '发送'}
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            配AI
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ================= 2. 模拟「美团外卖」App（严格地址闭环门禁） ================= */}
          {tab === 'meituan' && (
            <div className="flex h-full flex-col bg-slate-950">
              {/* 美团招牌黄黑顶部栏 */}
              <div className="bg-amber-400 px-3.5 py-2.5 text-slate-950">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-extrabold text-sm">
                    <UtensilsCrossed className="h-4 w-4" />
                    <span>美团外卖 · 暖心投喂专送</span>
                  </div>
                  <span className="rounded-full bg-slate-950/15 px-2 py-0.5 text-[11px] font-bold">
                    余额 ¥{stats.savings.toLocaleString()}
                  </span>
                </div>

                {/* 收货人切换 */}
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
                  {metHeroines.map((h) => {
                    const st = heroines[h.id];
                    const selected = h.id === effectiveHeroineId;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setActiveHeroineId(h.id)}
                        className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          selected
                            ? 'bg-slate-950 text-amber-300'
                            : 'bg-slate-950/15 text-slate-900 hover:bg-slate-950/25'
                        }`}
                      >
                        <span>{h.name}</span>
                        {st.addressUnlocked ? (
                          <MapPin className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Lock className="h-3 w-3 opacity-70" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 收货地址闭环校验栏 */}
              <div className="border-b border-white/10 bg-slate-900/90 px-3.5 py-2.5">
                {activeState.addressUnlocked ? (
                  <div className="flex items-start gap-2 text-xs">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-emerald-300">
                        收货人：{activeHeroine.name}
                        {activeHeroine.isLongDistance && (
                          <span className="ml-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                            跨城异地专送
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-white/75">
                        {activeHeroine.deliveryAddress}
                      </div>
                      <div className="mt-0.5 text-[10px] text-white/45">
                        本周已投喂 {activeState.weeklyDeliveryCount} 次（每周第1次满好感，多点防刷递减）
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-400/35 bg-rose-950/40 p-2.5 text-xs">
                    <div className="flex items-start gap-2">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <div>
                        <div className="font-bold text-rose-300">
                          未获取「{activeHeroine.name}」的收货地址，无法下单！
                        </div>
                        <p className="mt-0.5 text-[11px] text-white/70">
                          请先切回微信聊天（点击「要地址」快捷选项或用 AI 聊天要到地址）或推进剧情解锁。
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('wechat')}
                      className="shrink-0 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 cursor-pointer"
                    >
                      去微信要地址
                    </button>
                  </div>
                )}
              </div>

              {/* 分类筛选 */}
              <div className="flex gap-1.5 border-b border-white/10 px-3.5 py-2 text-xs">
                {[
                  { id: 'all' as const, label: '全部' },
                  { id: 'milk_tea' as const, label: '奶茶甜饮' },
                  { id: 'coffee' as const, label: '精品咖啡' },
                  { id: 'meal' as const, label: '暖心正餐' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMeituanCategory(c.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition cursor-pointer ${
                      meituanCategory === c.id
                        ? 'bg-amber-400 font-bold text-slate-950'
                        : 'bg-white/10 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {/* 商品列表 + 历史订单 */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                {filteredMenu.map((item) => {
                  const isPref = activeHeroine.preferredFoodCategory === item.category;
                  const canOrder =
                    activeState.addressUnlocked &&
                    activeState.stage !== 'blocked' &&
                    stats.savings >= item.price;

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/80 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{item.name}</span>
                          {isPref && (
                            <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                              她最爱
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-white/50">{item.shopName}</div>
                        <p className="mt-1 text-[11px] text-white/70">{item.desc}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="text-sm font-extrabold text-amber-300">¥{item.price}</span>
                        <button
                          type="button"
                          disabled={!canOrder}
                          onClick={() => orderFoodDelivery(effectiveHeroineId, item.id)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                            canOrder
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-white/10 text-white/40 cursor-not-allowed'
                          }`}
                        >
                          {!activeState.addressUnlocked ? '缺地址' : '立即下单'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {deliveryOrders.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[11px] font-bold text-white/60">最近外卖订单</div>
                    {deliveryOrders.slice(0, 5).map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-white">
                            送给 {ord.heroineName} · {ord.itemName}
                          </div>
                          <div className="truncate text-[10px] text-white/45">{ord.time}</div>
                        </div>
                        <span className="ml-2 shrink-0 text-emerald-300">
                          -¥{ord.price} · {ord.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 2.5 掌上股市（A股红涨绿跌模拟炒股） ================= */}
          {tab === 'stock' && (() => {
            const holdingsMap = stockHoldings ?? {};
            const stocks = stockMarket?.stocks ?? [];
            let totalMarketValue = 0;
            let totalCostBasis = 0;
            for (const s of stocks) {
              const h = holdingsMap[s.id];
              if (h && h.shares > 0) {
                totalMarketValue += Math.round(h.shares * s.price);
                totalCostBasis += Math.round(h.shares * h.avgCost);
              }
            }
            const totalFloatingPnl = totalMarketValue - totalCostBasis;
            const totalAssets = stats.savings + totalMarketValue;
            const shenUnlocked =
              Boolean(heroines.shen_shuyao?.met) && (heroines.shen_shuyao?.heart ?? 0) >= 35;

            return (
              <div className="flex h-full flex-col bg-slate-950">
                {/* 顶部资产总览与刷新栏 */}
                <div className="border-b border-white/10 bg-slate-900/95 px-3.5 py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="h-4 w-4 text-rose-400" />
                      <span className="text-xs font-extrabold text-white">
                        掌上证券 · 第 {stockMarket?.day ?? 1} 交易日
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshStockMarket()}
                      className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" /> 刷新行情
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-slate-950/75 p-2.5 text-[11px]">
                    <div>
                      <div className="text-[10px] text-white/50">总资产</div>
                      <div className="font-bold text-white">¥{totalAssets.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/50">持仓市值</div>
                      <div className="font-bold text-sky-300">¥{totalMarketValue.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/50">持仓浮盈</div>
                      <div
                        className={`font-bold ${
                          totalFloatingPnl > 0
                            ? 'text-rose-400'
                            : totalFloatingPnl < 0
                              ? 'text-emerald-400'
                              : 'text-white/70'
                        }`}
                      >
                        {totalFloatingPnl >= 0
                          ? `+¥${totalFloatingPnl.toLocaleString()}`
                          : `-¥${Math.abs(totalFloatingPnl).toLocaleString()}`}
                      </div>
                    </div>
                  </div>

                  {/* 搞笑大盘头条 */}
                  <div className="rounded-lg border border-amber-400/25 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                    <span className="font-bold text-amber-300">【盘面快讯】</span>
                    {stockMarket?.headline ?? '大盘窄幅震荡，散户情绪稳定。'}
                  </div>

                  {/* 沈书瑶券商内部研报卡片 */}
                  {shenUnlocked && stockMarket?.nextHint ? (
                    <div className="rounded-xl border border-sky-400/35 bg-sky-950/40 px-2.5 py-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sky-300">沈书瑶 · 券商内部研报</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            stockMarket.nextHint.direction === 'up'
                              ? 'bg-rose-500/25 text-rose-300'
                              : 'bg-emerald-500/25 text-emerald-300'
                          }`}
                        >
                          下期看{stockMarket.nextHint.direction === 'up' ? '涨 ↑' : '跌 ↓'}
                        </span>
                      </div>
                      <p className="mt-1 text-white/85">
                        标的：<strong>{stockMarket.nextHint.stockName}</strong> — {stockMarket.nextHint.reason}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] text-white/55">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>认识「沈书瑶」且心动 ≥ 35 可解锁她的券商下期内部研报！</span>
                    </div>
                  )}
                </div>

                {/* 6 只股票行情列表与交易面板 */}
                <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                  {stocks.map((stock) => {
                    const holding = holdingsMap[stock.id];
                    const changePct =
                      stock.prevPrice > 0
                        ? ((stock.price - stock.prevPrice) / stock.prevPrice) * 100
                        : 0;
                    const isUp = changePct >= 0;
                    const maxAffordableLots = Math.floor(stats.savings / (stock.price * 100));
                    const floatingPnl =
                      holding && holding.shares > 0
                        ? Math.round((stock.price - holding.avgCost) * holding.shares)
                        : 0;

                    // 计算 10 点微型走势折线
                    const pts = stock.history.slice(-10);
                    const minP = Math.min(...pts);
                    const maxP = Math.max(...pts);
                    const span = Math.max(0.01, maxP - minP);
                    const polyPoints = pts
                      .map((p, idx) => {
                        const x = pts.length === 1 ? 36 : (idx / (pts.length - 1)) * 72;
                        const y = 22 - ((p - minP) / span) * 18;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');

                    return (
                      <div
                        key={stock.id}
                        className="rounded-2xl border border-white/10 bg-slate-900/80 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-white">
                                {stock.name}
                              </span>
                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white/60">
                                {stock.sector}
                              </span>
                            </div>
                            <div className="text-[10px] text-white/45">{stock.code} · {stock.desc}</div>
                          </div>

                          {/* 微型 K 线与现价 */}
                          <div className="flex shrink-0 items-center gap-2.5">
                            <svg width="72" height="26" className="overflow-visible">
                              <polyline
                                fill="none"
                                stroke={isUp ? '#fb7185' : '#34d399'}
                                strokeWidth="1.75"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={polyPoints}
                              />
                            </svg>
                            <div className="text-right">
                              <div
                                className={`text-sm font-extrabold ${
                                  isUp ? 'text-rose-400' : 'text-emerald-400'
                                }`}
                              >
                                ¥{stock.price.toFixed(2)}
                              </div>
                              <div
                                className={`flex items-center justify-end gap-0.5 text-[10px] font-semibold ${
                                  isUp ? 'text-rose-300' : 'text-emerald-300'
                                }`}
                              >
                                {isUp ? (
                                  <TrendingUp className="h-2.5 w-2.5" />
                                ) : (
                                  <TrendingDown className="h-2.5 w-2.5" />
                                )}
                                {isUp ? '+' : ''}
                                {changePct.toFixed(2)}%
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 持仓明细条 */}
                        {holding && holding.shares > 0 && (
                          <div className="flex items-center justify-between rounded-lg bg-black/35 px-2.5 py-1 text-[10px]">
                            <span className="text-white/75">
                              持仓 <strong>{holding.shares}</strong> 股 · 成本 ¥{holding.avgCost.toFixed(2)}
                            </span>
                            <span
                              className={`font-bold ${
                                floatingPnl >= 0 ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              浮盈 {floatingPnl >= 0 ? `+¥${floatingPnl}` : `-¥${Math.abs(floatingPnl)}`}
                            </span>
                          </div>
                        )}

                        {/* 买卖操作按钮（1手=100股） */}
                        <div className="grid grid-cols-5 gap-1 text-[10px]">
                          <button
                            type="button"
                            disabled={maxAffordableLots < 1}
                            onClick={() => buyStockShares(stock.id, 100)}
                            className="rounded-lg bg-rose-500/20 py-1.5 font-bold text-rose-200 hover:bg-rose-500/35 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          >
                            买1手
                          </button>
                          <button
                            type="button"
                            disabled={maxAffordableLots < 5}
                            onClick={() => buyStockShares(stock.id, 500)}
                            className="rounded-lg bg-rose-500/20 py-1.5 font-bold text-rose-200 hover:bg-rose-500/35 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          >
                            买5手
                          </button>
                          <button
                            type="button"
                            disabled={maxAffordableLots < 1}
                            onClick={() => buyStockShares(stock.id, maxAffordableLots * 100)}
                            className="rounded-lg bg-rose-600/35 py-1.5 font-bold text-rose-100 hover:bg-rose-600/50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          >
                            全仓
                          </button>
                          <button
                            type="button"
                            disabled={!holding || holding.shares < 200}
                            onClick={() =>
                              holding && sellStockShares(stock.id, Math.floor(holding.shares / 200) * 100)
                            }
                            className="rounded-lg bg-emerald-500/20 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/35 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          >
                            卖半
                          </button>
                          <button
                            type="button"
                            disabled={!holding || holding.shares <= 0}
                            onClick={() => holding && sellStockShares(stock.id, holding.shares)}
                            className="rounded-lg bg-emerald-600/35 py-1.5 font-bold text-emerald-100 hover:bg-emerald-600/50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          >
                            清仓
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* ================= 3. 朋友圈（仅展示已认识女主） ================= */}
          {tab === 'moments' && (
            <div className="h-full space-y-3 overflow-y-auto p-3.5">
              {visibleMoments.length === 0 ? (
                <div className="py-12 text-center text-xs text-white/50">
                  推进主线认识更多女生后，这里会出现她们的朋友圈动态。
                </div>
              ) : (
                visibleMoments.map((post) => (
                  <div
                    key={post.id}
                    className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <HeroineExprAvatar
                        heroineId={post.heroineId}
                        mood={heroines[post.heroineId]?.currentMood ?? 'neutral'}
                        sizeClass="h-9 w-9"
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{post.authorName}</div>
                        <div className="text-[10px] text-white/45">{post.timeAgo}</div>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-white/90">{post.content}</p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={post.liked}
                        onClick={() => likeMoment(post.id)}
                        className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] transition cursor-pointer ${
                          post.liked
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-white/10 text-white/80 hover:bg-sky-500/20 hover:text-sky-300'
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        {post.liked ? '已赞' : `点赞（心动 +${post.likeHeartBonus}）`}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================= 4. 银行短信与负债明细 ================= */}
          {tab === 'bank' && (
            <div className="h-full space-y-2.5 overflow-y-auto p-3.5">
              <div className="rounded-2xl border border-sky-400/30 bg-sky-950/40 p-3.5">
                <div className="text-[11px] text-sky-200/75">当前可用存款</div>
                <div className="mt-0.5 text-xl font-bold text-white">
                  ¥{stats.savings.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-white/60">
                  月薪 ¥{stats.monthlySalary.toLocaleString()} ｜ 月房租 ¥
                  {stats.monthlyRent.toLocaleString()} ｜ 生活费 ¥
                  {stats.livingCost.toLocaleString()}
                </div>
              </div>

              {HEROINE_LIST.filter((h) => (heroines[h.id]?.debt ?? 0) > 0).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-amber-200">欠 {h.name} 借款未还</div>
                    <div className="text-[10px] text-white/60">见家长前必须还清该笔借款</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => repayDebt(h.id)}
                    className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                  >
                    还 ¥{heroines[h.id].debt.toLocaleString()}
                  </button>
                </div>
              ))}

              {bankSms.map((sms) => (
                <div
                  key={sms.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium text-white">{sms.title}</div>
                    <div className="text-[10px] text-white/45">{sms.time}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div
                      className={`font-bold ${
                        sms.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {sms.amount >= 0
                        ? `+¥${sms.amount.toLocaleString()}`
                        : `-¥${Math.abs(sms.amount).toLocaleString()}`}
                    </div>
                    <div className="text-[10px] text-white/45">
                      余额 ¥{sms.balance.toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ================= 5. 女主档案与门禁情报 ================= */}
          {tab === 'intel' && (
            <div className="h-full space-y-2.5 overflow-y-auto p-3.5">
              <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                红娘情报透视剩余次数：<strong>{stats.intelUsesLeft}</strong> 次（已认识 {metHeroines.length}/7 位女主）
              </div>
              {HEROINE_LIST.map((h) => {
                const st = heroines[h.id];
                if (!st.met) {
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/40 p-3 text-xs text-white/45"
                    >
                      <div className="flex items-center gap-2">
                        <Lock className="h-4 w-4" />
                        <span>？？？ · 尚未在主线剧情中相遇（来源：{h.originTag}）</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-white/10 bg-slate-900/75 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <HeroineExprAvatar
                          heroineId={h.id}
                          mood={st.currentMood}
                          sizeClass="h-8 w-8"
                        />
                        <div>
                          <div className="text-xs font-bold text-white">
                            {h.name} · {h.age}岁
                            {h.isLongDistance && (
                              <span className="ml-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                                异地同乡
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-sky-300">
                            {h.profession} · {h.originTag}
                          </div>
                        </div>
                      </div>
                      {!st.intelRevealed && (
                        <button
                          type="button"
                          onClick={() => revealHeroineIntel(h.id)}
                          disabled={stats.intelUsesLeft <= 0}
                          className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500 disabled:opacity-40 cursor-pointer"
                        >
                          打听底细
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-white/70">{h.bio}</p>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-white/80">
                        心动 {st.heart} / 戒心 {st.guard}
                      </span>
                      {h.requiresChatBeforeMeet && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                          {st.offlineMet
                            ? '已线下奔现'
                            : `先聊后奔现（需心动≥${h.meetMinHeart}）`}
                        </span>
                      )}
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                        {st.addressUnlocked ? '外卖地址已解锁' : '外卖地址未解锁'}
                      </span>
                    </div>
                    {st.intelRevealed && (
                      <div className="rounded-lg bg-black/40 p-2 text-[11px] space-y-1">
                        <div className="text-rose-300">{h.minefield}</div>
                        <div className="text-emerald-300">【破局关键】{h.breakthroughKey}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
