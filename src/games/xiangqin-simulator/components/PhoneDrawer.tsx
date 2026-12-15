import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarHeart,
  Check,
  ChevronRight,
  Gift,
  Heart,
  Info,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { isLLMReady, type LLMConfig } from '../../../services/llm';
import { CITY_LOCATIONS } from '../data/cityMap';
import { DELIVERY_MENU } from '../data/deliveryMenu';
import { HEROINE_LIST, HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { MOM_QUICK_REPLIES, WECHAT_QUICK_REPLIES } from '../data/wechatScripts';
import {
  formatSlotClock,
  getSlotKey,
  getUpcomingAvailableSlots,
} from '../engine/scheduleEngine';
import { NPC_AVATAR_URLS } from '../engine/stageVisuals';
import { runHeroineAiDialogue } from '../services/aiDialogue';
import { useXiangqinStore } from '../store/useXiangqinStore';
import type {
  CityLocationId,
  HeroineId,
  PhoneAppId,
  PhoneRouteTarget,
  TimeSlot,
} from '../types';

const PHONE_ASSET_BASE = './assets/games/xiangqin-simulator/phone';

interface Props {
  open: boolean;
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onClose: () => void;
  initialRoute?: PhoneRouteTarget | null;
}

const STAGE_CN: Record<string, string> = {
  stranger: '未认识',
  online_chat: '线上破冰',
  icebreak: '初次见面',
  dating: '恋爱磨合',
  cohabiting: '同居阶段',
  meet_parents: '已见家长',
  married: '修成正果',
  blocked: '已被拉黑',
};

const DATE_LOCATIONS: CityLocationId[] = ['cafe', 'alley', 'museum', 'mall', 'riverside', 'hsr_station'];

export const PhoneDrawer: React.FC<Props> = ({ open, llmConfig, onOpenLLMConfig, onClose, initialRoute }) => {
  const [app, setApp] = useState<PhoneAppId>('home');
  const [wechatView, setWechatView] = useState<'list' | 'new_friends' | 'chat' | 'mom_chat' | 'profile'>('list');
  const [activeHeroineId, setActiveHeroineId] = useState<HeroineId | null>(null);
  const [chatTab, setChatTab] = useState<'replies' | 'invite' | 'money' | 'ai'>('replies');
  const [aiInput, setAiInput] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const [inviteSlotIdx, setInviteSlotIdx] = useState(0);
  const [inviteLoc, setInviteLoc] = useState<CityLocationId>('cafe');
  const [deliveryTarget, setDeliveryTarget] = useState<HeroineId | ''>('');

  const chatEndRef = useRef<HTMLDivElement>(null);

  const protagonistId = useXiangqinStore((s) => s.protagonistId);
  const committedHeroineId = useXiangqinStore((s) => s.committedHeroineId);
  const week = useXiangqinStore((s) => s.week);
  const timeSlot = useXiangqinStore((s) => s.timeSlot);
  const stats = useXiangqinStore((s) => s.stats);
  const heroines = useXiangqinStore((s) => s.heroines);
  const friendRequests = useXiangqinStore((s) => s.friendRequests);
  const appointments = useXiangqinStore((s) => s.appointments);
  const wechatChats = useXiangqinStore((s) => s.wechatChats);
  const unreadWechatIds = useXiangqinStore((s) => s.unreadWechatIds);
  const usedQuickReplyIds = useXiangqinStore((s) => s.usedQuickReplyIds);
  const usedMomReplyIds = useXiangqinStore((s) => s.usedMomReplyIds);
  const momMessages = useXiangqinStore((s) => s.momMessages);
  const unreadMomCount = useXiangqinStore((s) => s.unreadMomCount);
  const moments = useXiangqinStore((s) => s.moments);
  const bankSms = useXiangqinStore((s) => s.bankSms);
  const deliveryOrders = useXiangqinStore((s) => s.deliveryOrders);
  const stockMarket = useXiangqinStore((s) => s.stockMarket);
  const stockHoldings = useXiangqinStore((s) => s.stockHoldings);
  const lastManualStockRefreshSlot = useXiangqinStore((s) => s.lastManualStockRefreshSlot);

  const acceptFriendRequest = useXiangqinStore((s) => s.acceptFriendRequest);
  const declineFriendRequest = useXiangqinStore((s) => s.declineFriendRequest);
  const markWechatRead = useXiangqinStore((s) => s.markWechatRead);
  const markMomRead = useXiangqinStore((s) => s.markMomRead);
  const replyToMom = useXiangqinStore((s) => s.replyToMom);
  const sendQuickWechatReply = useXiangqinStore((s) => s.sendQuickWechatReply);
  const appendAiWechatExchange = useXiangqinStore((s) => s.appendAiWechatExchange);
  const scheduleDate = useXiangqinStore((s) => s.scheduleDate);
  const apologizeMissedDate = useXiangqinStore((s) => s.apologizeMissedDate);
  const revealHeroineIntel = useXiangqinStore((s) => s.revealHeroineIntel);
  const sendRedPacket = useXiangqinStore((s) => s.sendRedPacket);
  const sendTransfer = useXiangqinStore((s) => s.sendTransfer);
  const repayDebt = useXiangqinStore((s) => s.repayDebt);
  const requestBorrowFixed = useXiangqinStore((s) => s.requestBorrowFixed);
  const orderFoodDelivery = useXiangqinStore((s) => s.orderFoodDelivery);
  const likeMoment = useXiangqinStore((s) => s.likeMoment);
  const buyStockShares = useXiangqinStore((s) => s.buyStockShares);
  const sellStockShares = useXiangqinStore((s) => s.sellStockShares);
  const refreshStockMarket = useXiangqinStore((s) => s.refreshStockMarket);

  useEffect(() => {
    if (open && initialRoute) {
      setApp(initialRoute.app);
      if (initialRoute.wechatView) setWechatView(initialRoute.wechatView);
      if (initialRoute.heroineId) {
        setActiveHeroineId(initialRoute.heroineId);
        markWechatRead(initialRoute.heroineId);
      }
      if (initialRoute.wechatView === 'mom_chat') {
        markMomRead();
      }
    }
  }, [open, initialRoute, markWechatRead, markMomRead]);

  const upcomingSlots = useMemo(() => getUpcomingAvailableSlots(week, timeSlot, 4), [week, timeSlot]);

  useEffect(() => {
    if (activeHeroineId) {
      const pref = HEROINES[activeHeroineId].preferredLocations[0];
      if (pref) setInviteLoc(pref);
    }
  }, [activeHeroineId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [wechatChats, momMessages, activeHeroineId, wechatView]);

  if (!open) return null;

  const pendingReqCount = friendRequests.filter((r) => r.status === 'pending').length;
  const totalWechatBadge = pendingReqCount + unreadWechatIds.length + unreadMomCount;
  const metHeroines = HEROINE_LIST.filter((h) => heroines[h.id]?.met);
  const visibleMoments = moments.filter((m) => m.authorName === '老妈' || heroines[m.heroineId]?.met);
  const curSlotKey = getSlotKey(week, timeSlot);
  const stockRefreshUsed = lastManualStockRefreshSlot === curSlotKey;

  const activeHDef = activeHeroineId ? HEROINES[activeHeroineId] : null;
  const activeHState = activeHeroineId ? heroines[activeHeroineId] : null;
  const activeMissedApt = activeHeroineId
    ? appointments.find((a) => a.heroineId === activeHeroineId && a.status === 'missed')
    : undefined;

  const availableQuickReplies = activeHeroineId && activeHState
    ? (WECHAT_QUICK_REPLIES[activeHeroineId] ?? []).filter((r) => {
        if (usedQuickReplyIds.includes(r.id)) return false;
        if (r.stage === 'warming') {
          return activeHState.heart >= 20 || activeHState.offlineMet;
        }
        if (r.stage === 'dating') {
          return activeHState.offlineMet && ((activeHState.datesCompleted ?? 0) >= 1 || activeHState.heart >= 42);
        }
        return true;
      })
    : [];

  const availableMomReplies = MOM_QUICK_REPLIES.filter(
    (r) => r.minWeek <= week && !usedMomReplyIds.includes(r.id),
  );

  const handleSendAiWechat = async () => {
    if (!activeHeroineId || !activeHDef || !activeHState || !aiInput.trim() || aiSending) return;
    if (!isLLMReady(llmConfig)) {
      onOpenLLMConfig();
      return;
    }
    const text = aiInput.trim();
    setAiInput('');
    setAiSending(true);
    try {
      const res = await runHeroineAiDialogue({
        mode: 'wechat',
        heroine: activeHDef,
        heroineState: activeHState,
        protagonist: PROTAGONISTS[protagonistId],
        stats,
        committedHeroineName: committedHeroineId ? HEROINES[committedHeroineId].name : undefined,
        sceneContext: `微信私聊（${formatSlotClock(week, timeSlot)}）`,
        userInput: text,
        llmConfig,
      });
      appendAiWechatExchange(activeHeroineId, text, res);
    } finally {
      setAiSending(false);
    }
  };

  const handleScheduleDate = () => {
    if (!activeHeroineId) return;
    const slotChoice = upcomingSlots[inviteSlotIdx] ?? upcomingSlots[0];
    if (!slotChoice) return;
    const res = scheduleDate(
      activeHeroineId,
      slotChoice.week,
      slotChoice.slot as Exclude<TimeSlot, 'workweek'>,
      inviteLoc,
    );
    if (res.ok) {
      setChatTab('replies');
    }
  };

  const APPS: Array<{ id: PhoneAppId; name: string; icon: string; badge?: number }> = [
    { id: 'wechat', name: '微信', icon: `${PHONE_ASSET_BASE}/app_wechat.png`, badge: totalWechatBadge },
    { id: 'meituan', name: '美团外卖', icon: `${PHONE_ASSET_BASE}/app_meituan.png` },
    { id: 'stock', name: '掌上证券', icon: `${PHONE_ASSET_BASE}/app_stock.png` },
    { id: 'moments', name: '朋友圈', icon: `${PHONE_ASSET_BASE}/app_moments.png` },
    { id: 'bank', name: '手机银行', icon: `${PHONE_ASSET_BASE}/app_bank.png` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/55 backdrop-blur-sm sm:p-4">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-950 shadow-2xl sm:h-[90vh] sm:max-h-[820px] sm:w-[400px] sm:rounded-[38px] sm:border-[6px] sm:border-slate-800">
        {/* 顶部手机状态栏 */}
        <div className="flex shrink-0 items-center justify-between bg-slate-900/90 px-5 py-2 text-[11px] font-medium text-white">
          <span>{formatSlotClock(week, timeSlot)}</span>
          <div className="flex items-center gap-2">
            <span className="text-emerald-400">5G</span>
            <span>¥{stats.savings.toLocaleString()}</span>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-full bg-white/15 p-1 text-white hover:bg-white/25"
              aria-label="收起手机"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 主屏幕 / 各 App 视图 */}
        <div className="relative flex flex-1 flex-col overflow-hidden bg-slate-50">
          {/* ================= 桌面主屏 ================= */}
          {app === 'home' && (
            <div
              className="flex flex-1 flex-col justify-between overflow-y-auto bg-cover bg-center p-5"
              style={{ backgroundImage: `url(${PHONE_ASSET_BASE}/wallpaper.png)` }}
            >
              <div className="mt-2 rounded-2xl bg-white/80 p-3.5 text-slate-800 shadow-sm backdrop-blur-md">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-700">
                  <span>第 {week} / 8 周 · 脱单进度</span>
                  <span>精力 {stats.energy}/100</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {pendingReqCount > 0
                    ? `微信有 ${pendingReqCount} 条新好友申请待筛选，点开微信看看吧！`
                    : `已通过 ${metHeroines.length} 位联系人，约会安排可在微信里发起。`}
                </p>
              </div>

              <div className="my-auto grid grid-cols-3 gap-x-4 gap-y-6 py-6">
                {APPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setApp(item.id);
                      if (item.id === 'wechat') setWechatView('list');
                    }}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <div className="relative h-16 w-16 overflow-hidden rounded-[18px] shadow-md transition-transform group-hover:scale-105 group-active:scale-95">
                      <img src={item.icon} alt={item.name} className="h-full w-full object-cover" />
                      {item.badge && item.badge > 0 ? (
                        <span className="absolute right-1 top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow">
                          {item.badge}
                        </span>
                      ) : null}
                    </div>
                    <span className="rounded-full bg-slate-900/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                      {item.name}
                    </span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-white/75 px-3.5 py-2 text-center text-[11px] text-slate-700 backdrop-blur-md">
                提示：联系人资料与王姨打听底细已整合进「微信」右上角资料页
              </div>
            </div>
          )}

          {/* ================= 微信 App ================= */}
          {app === 'wechat' && (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-100">
              {/* 微信顶栏 */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (wechatView === 'profile') setWechatView('chat');
                    else if (wechatView !== 'list') setWechatView('list');
                    else setApp('home');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-sky-600"
                >
                  <ArrowLeft className="h-4 w-4" />
                  {wechatView === 'list' ? '桌面' : '返回'}
                </button>
                <span className="text-sm font-bold text-slate-900">
                  {wechatView === 'list' && '微信'}
                  {wechatView === 'new_friends' && '新的朋友'}
                  {wechatView === 'mom_chat' && '老妈'}
                  {wechatView === 'chat' && activeHDef?.name}
                  {wechatView === 'profile' && `${activeHDef?.name} · 资料与底细`}
                </span>
                {wechatView === 'chat' && activeHeroineId ? (
                  <button
                    type="button"
                    onClick={() => setWechatView('profile')}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    <Info className="h-3.5 w-3.5" />
                    资料
                  </button>
                ) : (
                  <span className="w-10" />
                )}
              </div>

              {/* 1) 微信消息列表 */}
              {wechatView === 'list' && (
                <div className="flex-1 divide-y divide-slate-200/80 overflow-y-auto bg-white">
                  {/* 新的朋友入口 */}
                  <button
                    type="button"
                    onClick={() => setWechatView('new_friends')}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                      <UserPlus className="h-5 w-5" />
                      {pendingReqCount > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                          {pendingReqCount}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">新的朋友</span>
                        <span className="text-[11px] text-amber-600">
                          {pendingReqCount > 0 ? `${pendingReqCount} 位待筛选` : '暂无新申请'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        长辈与朋友推荐的相亲名片，由你自主决定通过或婉拒
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </button>

                  {/* 置顶老妈会话 */}
                  <button
                    type="button"
                    onClick={() => {
                      markMomRead();
                      setWechatView('mom_chat');
                    }}
                    className="flex w-full items-center gap-3 bg-sky-50/40 px-4 py-3 text-left transition hover:bg-sky-50"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img src={NPC_AVATAR_URLS.mom} alt="老妈" className="h-full w-full object-cover object-top" />
                      {unreadMomCount > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                          {unreadMomCount}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">老妈（置顶）</span>
                        <span className="text-[10px] text-slate-400">
                          {momMessages[momMessages.length - 1]?.time}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {momMessages[momMessages.length - 1]?.text}
                      </p>
                    </div>
                  </button>

                  {/* 已通过的好友列表 */}
                  {metHeroines.length === 0 ? (
                    <div className="px-6 py-10 text-center text-xs text-slate-400">
                      还没有通过任何女嘉宾的好友申请，先点上方「新的朋友」挑合眼缘的聊聊吧！
                    </div>
                  ) : (
                    metHeroines.map((hDef) => {
                      const hs = heroines[hDef.id];
                      const msgs = wechatChats[hDef.id] ?? [];
                      const lastMsg = msgs[msgs.length - 1];
                      const isUnread = unreadWechatIds.includes(hDef.id);
                      const hasApt = appointments.some((a) => a.heroineId === hDef.id && a.status === 'scheduled');
                      return (
                        <button
                          key={hDef.id}
                          type="button"
                          onClick={() => {
                            setActiveHeroineId(hDef.id);
                            markWechatRead(hDef.id);
                            setChatTab('replies');
                            setWechatView('chat');
                          }}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                            <img
                              src={hDef.portraits.work}
                              alt={hDef.name}
                              className="h-full w-full object-cover object-top"
                            />
                            {isUnread && (
                              <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-sm font-bold text-slate-900">{hDef.name}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                {STAGE_CN[hs.stage]} · ♥{hs.heart}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {hasApt ? '📅 已约好见面，记得去城市地图赴约！' : lastMsg?.text ?? '已通过好友，开始聊天吧'}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {/* 2) 新的朋友审核列表 */}
              {wechatView === 'new_friends' && (
                <div className="flex-1 space-y-3 overflow-y-auto p-3">
                  {friendRequests.map((req) => {
                    const hDef = HEROINES[req.heroineId];
                    return (
                      <div
                        key={req.heroineId}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={hDef.portraits.work}
                            alt={hDef.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover object-top"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-slate-900">
                                {hDef.name} · {hDef.age}岁
                              </span>
                              <span className="text-[10px] text-slate-400">{req.receivedClock}</span>
                            </div>
                            <div className="text-[11px] font-medium text-sky-700">
                              {hDef.profession}（介绍人：{req.introducer}）
                            </div>
                            <p className="mt-1.5 rounded-xl bg-slate-50 p-2 text-xs leading-relaxed text-slate-600">
                              “{req.verificationNote}”
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => declineFriendRequest(req.heroineId)}
                                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                礼貌婉拒（精力+8）
                              </button>
                              <button
                                type="button"
                                onClick={() => acceptFriendRequest(req.heroineId)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                                通过验证
                              </button>
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-slate-400">
                              {req.status === 'accepted' ? '已添加为好友' : '已礼貌婉拒'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 3) 老妈专属微信对话 */}
              {wechatView === 'mom_chat' && (
                <div className="flex flex-1 flex-col overflow-hidden">
                  <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                    {momMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-start gap-2 ${m.sender === 'player' ? 'flex-row-reverse' : ''}`}
                      >
                        {m.sender !== 'player' && (
                          <img
                            src={NPC_AVATAR_URLS.mom}
                            alt="老妈"
                            className="h-8 w-8 shrink-0 rounded-lg object-cover object-top"
                          />
                        )}
                        <div
                          className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                            m.sender === 'player'
                              ? 'bg-emerald-500 text-white'
                              : 'bg-white text-slate-800'
                          }`}
                        >
                          <p>{m.text}</p>
                          <span
                            className={`mt-1 block text-[10px] ${
                              m.sender === 'player' ? 'text-emerald-100' : 'text-slate-400'
                            }`}
                          >
                            {m.time}
                          </span>
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>
                  <div className="shrink-0 space-y-1.5 border-t border-slate-200 bg-white p-3">
                    {availableMomReplies.length === 0 ? (
                      <p className="text-center text-xs text-slate-400">
                        老妈最近叮嘱的话你都回复过啦，下周她还会发来新关心～
                      </p>
                    ) : (
                      availableMomReplies.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => replyToMom(r.id)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
                        >
                          {r.label}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 4) 联系人聊天界面 */}
              {wechatView === 'chat' && activeHDef && activeHState && (
                <div className="flex flex-1 flex-col overflow-hidden">
                  {/* 顶部状态迷你条 */}
                  <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                    <span>
                      {STAGE_CN[activeHState.stage]} · 心动 <strong className="text-rose-600">{activeHState.heart}</strong> · 戒心{' '}
                      <strong className="text-amber-600">{activeHState.guard}</strong>
                    </span>
                    <span>已约会 {activeHState.datesCompleted ?? 0}/3 次</span>
                  </div>

                  {/* 爽约道歉补救条 */}
                  {activeMissedApt && activeHState.stage !== 'blocked' && (
                    <div className="flex shrink-0 items-center justify-between gap-2 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      <span>上次爽约了她！趁现在诚恳道歉补救</span>
                      <button
                        type="button"
                        onClick={() => apologizeMissedDate(activeMissedApt.id)}
                        className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                      >
                        诚恳道歉
                      </button>
                    </div>
                  )}

                  {/* 消息流 */}
                  <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                    {(wechatChats[activeHDef.id] ?? []).map((m) =>
                      m.sender === 'system' ? (
                        <div key={m.id} className="text-center text-[11px] text-slate-400">
                          {m.text}
                        </div>
                      ) : (
                        <div
                          key={m.id}
                          className={`flex items-start gap-2 ${m.sender === 'player' ? 'flex-row-reverse' : ''}`}
                        >
                          {m.sender === 'heroine' && (
                            <img
                              src={activeHDef.portraits.work}
                              alt={activeHDef.name}
                              className="h-8 w-8 shrink-0 rounded-lg object-cover object-top"
                            />
                          )}
                          <div
                            className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                              m.cardType && m.cardType !== 'text'
                                ? 'border border-amber-300 bg-amber-50 text-amber-900'
                                : m.sender === 'player'
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-white text-slate-800'
                            }`}
                          >
                            {m.cardTitle && (
                              <div className="mb-1 text-[11px] font-bold text-amber-700">
                                {m.cardTitle}
                                {m.cardAmount ? ` · ¥${m.cardAmount}` : ''}
                              </div>
                            )}
                            <p>{m.text}</p>
                            <span
                              className={`mt-1 block text-[10px] ${
                                m.sender === 'player' && !m.cardType ? 'text-emerald-100' : 'text-slate-400'
                              }`}
                            >
                              {m.time}
                            </span>
                          </div>
                        </div>
                      ),
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* 底部操作切换栏 */}
                  <div className="shrink-0 border-t border-slate-200 bg-white">
                    <div className="grid grid-cols-4 border-b border-slate-100 text-[11px] font-semibold">
                      {[
                        { id: 'replies' as const, label: '话术' },
                        { id: 'invite' as const, label: '约见面' },
                        { id: 'money' as const, label: '红包/转账' },
                        { id: 'ai' as const, label: '自由聊' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setChatTab(t.id)}
                          className={`py-2 transition ${
                            chatTab === t.id
                              ? 'border-b-2 border-sky-600 text-sky-700'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="max-h-52 overflow-y-auto p-3">
                      {chatTab === 'replies' && (
                        <div className="space-y-1.5">
                          {availableQuickReplies.length === 0 ? (
                            <p className="py-2 text-center text-xs text-slate-400">
                              快捷话题已聊完，试试点「约见面」或「自由聊」吧！
                            </p>
                          ) : (
                            availableQuickReplies.slice(0, 3).map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => sendQuickWechatReply(activeHDef.id, r.id)}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition hover:border-sky-300 hover:bg-sky-50"
                              >
                                <div className="font-medium">{r.label}</div>
                                {r.checkLabel && (
                                  <span className="mt-0.5 inline-block text-[10px] font-semibold text-sky-600">
                                    {r.checkLabel}
                                  </span>
                                )}
                              </button>
                            ))
                          )}
                        </div>
                      )}

                      {chatTab === 'invite' && (
                        <div className="space-y-2.5 text-xs">
                          <div>
                            <div className="mb-1 font-semibold text-slate-700">1. 选择约会时段</div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {upcomingSlots.map((sl, idx) => (
                                <button
                                  key={`${sl.week}-${sl.slot}`}
                                  type="button"
                                  onClick={() => setInviteSlotIdx(idx)}
                                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                                    inviteSlotIdx === idx
                                      ? 'border-sky-600 bg-sky-50 text-sky-700'
                                      : 'border-slate-200 bg-white text-slate-600'
                                  }`}
                                >
                                  {sl.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="mb-1 font-semibold text-slate-700">2. 选择约会地点</div>
                            <div className="flex flex-wrap gap-1.5">
                              {DATE_LOCATIONS.map((locId) => {
                                const isPref = activeHDef.preferredLocations.includes(locId);
                                return (
                                  <button
                                    key={locId}
                                    type="button"
                                    onClick={() => setInviteLoc(locId)}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                                      inviteLoc === locId
                                        ? 'border-sky-600 bg-sky-600 font-bold text-white'
                                        : 'border-slate-200 bg-white text-slate-600'
                                    }`}
                                  >
                                    {CITY_LOCATIONS[locId].name.split(' ')[0]}
                                    {isPref ? ' ★' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleScheduleDate}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            <CalendarHeart className="h-4 w-4" />
                            发送约会邀请（约好后去地图赴约）
                          </button>
                        </div>
                      )}

                      {chatTab === 'money' && (
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>本周心意额度：{activeHState.weeklyGiftCount ?? 0} / 2 次</span>
                            {activeHState.debt > 0 && (
                              <span className="font-bold text-rose-600">
                                待还借款 ¥{activeHState.debt.toLocaleString()}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => sendRedPacket(activeHDef.id, 200, '请你喝杯好咖啡～')}
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500 py-2 font-bold text-white hover:bg-rose-600"
                            >
                              <Gift className="h-3.5 w-3.5" />
                              发 ¥200 红包
                            </button>
                            <button
                              type="button"
                              onClick={() => sendTransfer(activeHDef.id, 520, '一点小心意')}
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 font-bold text-white hover:bg-amber-600"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              转 ¥520
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => requestBorrowFixed(activeHDef.id, 1000, 'sincere')}
                              className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              诚恳周转 ¥1,000
                            </button>
                            {activeHState.debt > 0 && (
                              <button
                                type="button"
                                onClick={() => repayDebt(activeHDef.id)}
                                className="rounded-xl bg-emerald-600 py-1.5 font-bold text-white hover:bg-emerald-700"
                              >
                                还清 ¥{activeHState.debt}
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {chatTab === 'ai' && (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={aiInput}
                              onChange={(e) => setAiInput(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSendAiWechat()}
                              placeholder={`给 ${activeHDef.name} 发消息…`}
                              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-500"
                            />
                            <button
                              type="button"
                              disabled={aiSending || !aiInput.trim()}
                              onClick={handleSendAiWechat}
                              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" />
                              {aiSending ? '发送中' : '发送'}
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            每时段前 2 条自由对话计入心动/戒心变化，多约线下见面升温更快。
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 5) 合并进微信的联系人资料与王姨打听底细页 */}
              {wechatView === 'profile' && activeHDef && activeHState && (
                <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
                  <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-3.5">
                    <img
                      src={activeHDef.portraits.work}
                      alt={activeHDef.name}
                      className="h-16 w-16 rounded-2xl border border-slate-200 object-cover object-top"
                    />
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {activeHDef.name} · {activeHDef.age}岁
                      </h3>
                      <p className="text-sky-700">{activeHDef.profession}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{activeHDef.originTag}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400">心动值</div>
                      <div className="text-base font-bold text-rose-600">{activeHState.heart}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">戒心值</div>
                      <div className="text-base font-bold text-amber-600">{activeHState.guard}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">约会进度</div>
                      <div className="text-base font-bold text-sky-600">
                        {activeHState.datesCompleted ?? 0} / 3
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5 leading-relaxed text-slate-600">
                    <div className="mb-1 font-bold text-slate-900">人物印象</div>
                    <p>{activeHDef.bio}</p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      偏好约会地：{activeHDef.preferredLocations.map((l) => CITY_LOCATIONS[l].name).join('、')}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      外卖地址：{activeHState.addressUnlocked ? activeHDef.deliveryAddress : '尚未获取（在微信聊天中解锁）'}
                    </p>
                  </div>

                  {/* 王姨打听底细 */}
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-bold text-amber-900">
                        <Sparkles className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
                        王姨私下底细情报
                      </span>
                      <span className="text-[11px] text-amber-700">剩余打听次数：{stats.intelUsesLeft}</span>
                    </div>
                    {activeHState.intelRevealed ? (
                      <div className="space-y-1.5 text-amber-900">
                        <p>{activeHDef.minefield}</p>
                        <p className="text-emerald-800">【破冰钥匙】{activeHDef.breakthroughKey}</p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => revealHeroineIntel(activeHDef.id)}
                        className="mt-1 w-full rounded-xl bg-amber-500 py-2 font-bold text-white hover:bg-amber-600"
                      >
                        消耗 1 次机会向王姨打听底细
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 美团外卖 App ================= */}
          {app === 'meituan' && (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
              <div className="flex shrink-0 items-center justify-between border-b border-amber-200 bg-amber-400 px-3 py-2.5 text-slate-900">
                <button
                  type="button"
                  onClick={() => setApp('home')}
                  className="inline-flex items-center gap-1 text-xs font-bold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  桌面
                </button>
                <span className="text-sm font-extrabold">美团外卖 · 暖心投喂</span>
                <span className="w-10" />
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                <div className="rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 text-xs font-bold text-slate-800">选择收货对象（需先在微信要到地址）</div>
                  <div className="flex flex-wrap gap-1.5">
                    {metHeroines.filter((h) => heroines[h.id].addressUnlocked).length === 0 ? (
                      <p className="text-xs text-slate-400">暂无已解锁地址的联系人，先去微信聊天要地址吧！</p>
                    ) : (
                      metHeroines
                        .filter((h) => heroines[h.id].addressUnlocked)
                        .map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setDeliveryTarget(h.id)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              deliveryTarget === h.id
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {h.name}
                          </button>
                        ))
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {DELIVERY_MENU.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.shopName} · {item.desc}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!deliveryTarget}
                        onClick={() => deliveryTarget && orderFoodDelivery(deliveryTarget, item.id)}
                        className="shrink-0 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-40"
                      >
                        ¥{item.price} 下单
                      </button>
                    </div>
                  ))}
                </div>

                {deliveryOrders.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-3">
                    <div className="mb-1.5 text-xs font-bold text-slate-800">历史外卖订单</div>
                    <div className="space-y-1.5 text-[11px] text-slate-600">
                      {deliveryOrders.slice(0, 5).map((o) => (
                        <div key={o.id} className="flex justify-between">
                          <span>
                            送给 {o.heroineName} · {o.itemName}
                          </span>
                          <span className="font-semibold text-amber-700">¥{o.price}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 掌上证券 App（A股红涨绿跌） ================= */}
          {app === 'stock' && (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-sky-700 px-3 py-2.5 text-white">
                <button
                  type="button"
                  onClick={() => setApp('home')}
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  桌面
                </button>
                <span className="text-sm font-bold">掌上证券 · 第{stockMarket.day}交易日</span>
                <button
                  type="button"
                  disabled={stockRefreshUsed}
                  onClick={() => refreshStockMarket()}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold hover:bg-white/25 disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  {stockRefreshUsed ? '本时段已刷' : '刷新'}
                </button>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                  <div className="font-bold">
                    <TrendingUp className="mr-1 inline h-3.5 w-3.5" />
                    市场快讯
                  </div>
                  <p className="mt-1 leading-relaxed">{stockMarket.headline}</p>
                  {stockMarket.nextHint && heroines.shen_shuyao?.met && (
                    <p className="mt-1.5 rounded-lg bg-white/80 p-2 text-[11px] text-slate-700">
                      {stockMarket.nextHint.reason}
                    </p>
                  )}
                </div>

                {stockMarket.stocks.map((st) => {
                  const pct = ((st.price - st.prevPrice) / st.prevPrice) * 100;
                  const isUp = pct >= 0;
                  const hold = stockHoldings[st.id];
                  return (
                    <div key={st.id} className="rounded-2xl border border-slate-200 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-900">{st.name}</span>
                          <span className="ml-1.5 text-[10px] text-slate-400">
                            {st.code} · {st.sector}
                          </span>
                        </div>
                        <div className={`text-right text-xs font-bold ${isUp ? 'text-rose-600' : 'text-emerald-600'}`}>
                          ¥{st.price.toFixed(2)} ({isUp ? '+' : ''}
                          {pct.toFixed(1)}%)
                        </div>
                      </div>
                      {hold && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          持仓：{hold.shares} 股 · 均价 ¥{hold.avgCost.toFixed(2)}
                        </div>
                      )}
                      <div className="mt-2.5 flex gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => buyStockShares(st.id, 100)}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 font-bold text-white hover:bg-rose-700"
                        >
                          买 100 股
                        </button>
                        <button
                          type="button"
                          disabled={!hold || hold.shares < 100}
                          onClick={() => sellStockShares(st.id, 100)}
                          className="flex-1 rounded-lg bg-emerald-600 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                        >
                          卖 100 股
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 朋友圈 App ================= */}
          {app === 'moments' && (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setApp('home')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700"
                >
                  <ArrowLeft className="h-4 w-4" />
                  桌面
                </button>
                <span className="text-sm font-bold text-slate-900">朋友圈</span>
                <span className="w-10" />
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                {visibleMoments.map((m) => (
                  <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <div className="flex items-start gap-2.5">
                      <img
                        src={m.avatarUrl}
                        alt={m.authorName}
                        className="h-10 w-10 shrink-0 rounded-xl object-cover object-top"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">{m.authorName}</span>
                          <span className="text-[10px] text-slate-400">{m.timeAgo}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">{m.content}</p>
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            disabled={m.liked}
                            onClick={() => likeMoment(m.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              m.liked
                                ? 'bg-rose-50 text-rose-500'
                                : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                            }`}
                          >
                            <Heart className={`h-3 w-3 ${m.liked ? 'fill-rose-500' : ''}`} />
                            {m.liked ? '已赞' : '点赞'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= 手机银行 App ================= */}
          {app === 'bank' && (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
              <div className="flex shrink-0 items-center justify-between border-b border-sky-700 bg-sky-700 px-3 py-2.5 text-white">
                <button
                  type="button"
                  onClick={() => setApp('home')}
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  桌面
                </button>
                <span className="text-sm font-bold">手机银行</span>
                <span className="w-10" />
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                <div className="rounded-2xl bg-gradient-to-br from-sky-600 to-blue-700 p-4 text-white shadow">
                  <div className="text-xs text-sky-100">当前可用存款</div>
                  <div className="mt-1 text-2xl font-extrabold">¥{stats.savings.toLocaleString()}</div>
                  <div className="mt-2 flex justify-between text-[11px] text-sky-100">
                    <span>月薪 ¥{stats.monthlySalary.toLocaleString()}</span>
                    <span>月房租 ¥{stats.monthlyRent.toLocaleString()}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 text-xs font-bold text-slate-800">收支流水明细</div>
                  <div className="divide-y divide-slate-100">
                    {bankSms.map((sms) => (
                      <div key={sms.id} className="flex items-center justify-between py-2 text-xs">
                        <div>
                          <div className="font-medium text-slate-800">{sms.title}</div>
                          <div className="text-[10px] text-slate-400">{sms.time}</div>
                        </div>
                        <span
                          className={`font-bold ${sms.amount >= 0 ? 'text-rose-600' : 'text-emerald-700'}`}
                        >
                          {sms.amount >= 0 ? '+' : ''}¥{sms.amount.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 底部拟真 Home 导航条 */}
        <div className="flex shrink-0 items-center justify-center bg-slate-900 py-2">
          <button
            type="button"
            onClick={() => setApp('home')}
            className="h-1.5 w-28 rounded-full bg-white/40 transition hover:bg-white/70"
            aria-label="返回手机主屏幕"
          />
        </div>
      </div>
    </div>
  );
};
