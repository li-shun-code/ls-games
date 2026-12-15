import { createPersistedStore } from './miniStore';
import { CITY_LOCATIONS } from '../data/cityMap';
import { DELIVERY_MENU } from '../data/deliveryMenu';
import { HEROINE_LIST, HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { getDateNodeId, getEndingNodeId, getStartNodeId, STORY_NODES } from '../data/storyTree';
import {
  INITIAL_MOMENTS,
  MOM_QUICK_REPLIES,
  MOM_WEEKLY_MESSAGES,
  WECHAT_OPENERS,
  WECHAT_QUICK_REPLIES,
} from '../data/wechatScripts';
import {
  canManualRefreshStock,
  canSendQuickReply,
  canSendWeeklyGift,
  formatSlotLabel,
  getNextTimeSlot,
  getSlotKey,
  getWaveFriendRequestsForWeek,
  isSlotPast,
  resolveWorkweekStrategy,
  TOTAL_GAME_WEEKS,
  validateDateLocationForHeroine,
} from '../engine/scheduleEngine';
import {
  buyStock,
  createInitialStockMarket,
  sellStock,
  stepStockMarket,
} from '../engine/stockMarket';
import {
  canTransitionStage,
  evaluateBorrowMoneyGate,
  evaluateChoiceGate,
  evaluateFoodDeliveryGate,
  evaluateGiftMoneyGate,
  MAX_AI_TURNS_PER_NODE,
} from '../engine/storyGate';
import { voicePlayer } from '../services/voicePlayer';
import type {
  BankSms,
  CityLocationId,
  DateAppointment,
  DeliveryOrder,
  FriendRequest,
  HeroineId,
  HeroineState,
  MomentPost,
  MoodType,
  NodeSnapshot,
  PendingTransition,
  PhoneBannerNotice,
  PlayerStats,
  ProtagonistId,
  StockHolding,
  StockMarketState,
  TimeSlot,
  WeChatMessage,
  WorkweekStrategy,
} from '../types';

export interface ToastNotice {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'warn';
}

function slotToWeekday(slot: TimeSlot): number {
  if (slot === 'workweek') return 1;
  if (slot === 'wed_night') return 3;
  if (slot === 'sat_day' || slot === 'sat_night') return 6;
  return 7;
}

function createInitialHeroines(): Record<HeroineId, HeroineState> {
  const result = {} as Record<HeroineId, HeroineState>;
  for (const h of HEROINE_LIST) {
    const wave = h.wave ?? 1;
    const initHeart = wave === 1 ? 16 : wave === 2 ? 20 : 22;
    const initGuard = wave === 1 ? 46 : wave === 2 ? 42 : 40;
    result[h.id] = {
      id: h.id,
      met: false, // 必须由玩家在手机微信「新的朋友」中手动点击通过后才认识
      offlineMet: false,
      addressUnlocked: false,
      stage: 'stranger',
      heart: initHeart,
      guard: initGuard,
      awkward: 10,
      currentMood: 'neutral',
      currentLocation: h.preferredLocations[0] ?? 'cafe',
      intelRevealed: false,
      cohabiting: false,
      married: false,
      debt: 0,
      weeklyDeliveryCount: 0,
      weeklyGiftCount: 0,
      datesCompleted: 0,
      dailyAiWechatCount: 0,
      weeksSinceContact: 0,
      memoryNotes: [],
    };
  }
  return result;
}

function createInitialWeChat(): Record<HeroineId, WeChatMessage[]> {
  const result = {} as Record<HeroineId, WeChatMessage[]>;
  for (const h of HEROINE_LIST) {
    result[h.id] = []; // 通过好友申请后动态写入带当前时钟时间戳的开场白
  }
  return result;
}

function buildWaveRequests(week: number, slot: TimeSlot): FriendRequest[] {
  const wave = getWaveFriendRequestsForWeek(week);
  const clock = formatSlotLabel(week, slot);
  return wave.map((item) => {
    const hDef = HEROINES[item.heroineId];
    return {
      heroineId: item.heroineId,
      fromName: hDef.name,
      introducer: hDef.introducer ?? item.introducer,
      verificationNote: hDef.verificationNote ?? item.verificationNote,
      receivedClock: clock,
      status: 'pending',
    };
  });
}

function buildSnapshot(
  nodeId: string,
  protagonistId: ProtagonistId,
  week: number,
  slot: TimeSlot,
  committedHeroineId: HeroineId | null,
  stats: PlayerStats,
  heroines: Record<HeroineId, HeroineState>,
  flags: string[],
): NodeSnapshot {
  return {
    nodeId,
    savedAt: formatSlotLabel(week, slot),
    protagonistId,
    week,
    weekday: slotToWeekday(slot),
    slot,
    committedHeroineId,
    stats: JSON.parse(JSON.stringify(stats)),
    heroines: JSON.parse(JSON.stringify(heroines)),
    flags: [...flags],
  };
}

export function resolveFinalEndingNodeId(
  protagonistId: ProtagonistId,
  stats: PlayerStats,
  heroines: Record<HeroineId, HeroineState>,
  committedHeroineId: HeroineId | null,
): string {
  if (committedHeroineId) {
    const ch = heroines[committedHeroineId];
    if (ch && ch.stage !== 'blocked' && ch.heart >= 60) {
      return getEndingNodeId(committedHeroineId);
    }
  }
  // 脚踏多条船且未定心收心 -> 即使刻意避开商场，年底依然无法糊弄收场
  const multiDating = Object.values(heroines).filter(
    (h) =>
      h.met &&
      h.offlineMet &&
      h.stage !== 'blocked' &&
      (h.stage === 'dating' || h.stage === 'meet_parents') &&
      h.heart >= 60,
  );
  if (!committedHeroineId && multiDating.length >= 2) {
    return 'ending_be_scandal';
  }
  const bestCandidate = Object.values(heroines)
    .filter((h) => h.met && h.offlineMet && h.stage !== 'blocked' && (h.datesCompleted ?? 0) >= 3 && h.heart >= 65)
    .sort((a, b) => b.heart - a.heart)[0];
  if (bestCandidate) {
    return getEndingNodeId(bestCandidate.id);
  }
  if (protagonistId === 'gu_chengze' && !committedHeroineId) {
    return 'ending_be_gu_frozen';
  }
  if (stats.savings <= 0) {
    return 'ending_be_bankrupt';
  }
  return 'ending_ne_single';
}

export interface XiangqinState {
  started: boolean;
  protagonistId: ProtagonistId;
  week: number; // 1..8
  weekday: number; // 兼容旧展示
  timeSlot: TimeSlot;
  locationId: CityLocationId;
  committedHeroineId: HeroineId | null;
  stats: PlayerStats;
  heroines: Record<HeroineId, HeroineState>;
  currentNodeId: string;
  currentBeatIndex: number;
  pendingTransition: PendingTransition | null;
  replayOnlyMode: boolean;
  unlockedNodeIds: string[];
  unlockedEndingIds: string[];
  nodeSnapshots: Record<string, NodeSnapshot>;
  flags: string[];

  // 重构版核心：好友申请、预约日程、防刷记录、老妈微信、顶部横幅
  friendRequests: FriendRequest[];
  appointments: DateAppointment[];
  usedQuickReplyIds: string[];
  usedMomReplyIds: string[];
  momMessages: WeChatMessage[];
  unreadMomCount: number;
  lastManualStockRefreshSlot: string | null;
  phoneBanner: PhoneBannerNotice | null;

  wechatChats: Record<HeroineId, WeChatMessage[]>;
  unreadWechatIds: HeroineId[];
  moments: MomentPost[];
  bankSms: BankSms[];
  deliveryOrders: DeliveryOrder[];
  stockMarket: StockMarketState;
  stockHoldings: Record<string, StockHolding>;
  aiTurnsByNode: Record<string, number>;
  customStageDialogue: { heroineId?: HeroineId; speakerName: string; text: string; mood?: MoodType } | null;
  muted: boolean;
  toast: ToastNotice | null;

  // Actions
  startNewGame: (protagonistId: ProtagonistId) => void;
  resetToProtagonistSelect: () => void;
  setMuted: (muted: boolean) => void;
  dismissToast: () => void;
  pushToast: (text: string, tone?: 'info' | 'success' | 'warn') => void;
  dismissPhoneBanner: () => void;

  // 日程流转与城市行动
  selectWorkweekStrategy: (strategy: WorkweekStrategy) => void;
  advanceTimeSlot: () => void;
  performCityAction: (locationId: CityLocationId) => void;

  // 好友申请筛选 & 老妈微信 & 约会预约/赴约
  acceptFriendRequest: (heroineId: HeroineId) => void;
  declineFriendRequest: (heroineId: HeroineId) => void;
  markMomRead: () => void;
  replyToMom: (replyId: string) => void;
  scheduleDate: (
    heroineId: HeroineId,
    week: number,
    slot: Exclude<TimeSlot, 'workweek'>,
    locationId: CityLocationId,
  ) => { ok: boolean; reason?: string };
  attendAppointment: (appointmentId: string) => void;
  apologizeMissedDate: (appointmentId: string) => void;

  // Story progression & branch tree
  advanceBeat: () => void;
  selectChoice: (choiceId: string) => void;
  applyAiStageResult: (res: {
    heroineId: HeroineId;
    userText: string;
    reply: string;
    heartDelta: number;
    guardDelta: number;
    awkwardDelta: number;
    mood: MoodType;
    moneyTransfer?: number;
    unlockAddress?: boolean;
    overrideBranchTag?: string;
    memoryNote?: string;
  }) => void;
  clearCustomStageDialogue: () => void;
  jumpToNode: (nodeId: string, mode: 'replay_only' | 'rebranch') => void;

  // 兼容/辅助操作
  upgradeHousing: () => void;
  revealHeroineIntel: (heroineId: HeroineId) => void;
  travelToLocation: (locationId: CityLocationId) => void;

  // Phone: WeChat, Red Packet, Transfer, Borrow, Meituan Delivery, Stock Market & Moments
  markWechatRead: (heroineId: HeroineId) => void;
  sendQuickWechatReply: (heroineId: HeroineId, replyId: string) => void;
  appendAiWechatExchange: (
    heroineId: HeroineId,
    userText: string,
    res: {
      reply: string;
      heartDelta: number;
      guardDelta: number;
      awkwardDelta: number;
      mood: MoodType;
      moneyTransfer?: number;
      unlockAddress?: boolean;
      memoryNote?: string;
    },
  ) => void;
  sendRedPacket: (heroineId: HeroineId, amount: number, note: string) => void;
  sendTransfer: (heroineId: HeroineId, amount: number, note: string) => void;
  repayDebt: (heroineId: HeroineId) => void;
  requestBorrowFixed: (
    heroineId: HeroineId,
    requestedAmount: number,
    style: 'sincere' | 'humor' | 'shameless',
  ) => void;
  orderFoodDelivery: (heroineId: HeroineId, itemId: string) => void;
  likeMoment: (momentId: string) => void;
  buyStockShares: (stockId: string, shares: number) => void;
  sellStockShares: (stockId: string, shares: number) => void;
  refreshStockMarket: () => void;
}

function createInitialState(protagonistId: ProtagonistId) {
  const proto = PROTAGONISTS[protagonistId];
  const stats: PlayerStats = { ...proto.initialStats };
  const heroines = createInitialHeroines();
  const startNodeId = getStartNodeId(protagonistId);
  const wave1 = buildWaveRequests(1, 'workweek');
  const clock = formatSlotLabel(1, 'workweek');

  return {
    started: true,
    protagonistId,
    week: 1,
    weekday: 1,
    timeSlot: 'workweek' as TimeSlot,
    locationId: STORY_NODES[startNodeId]?.locationId ?? ('home' as CityLocationId),
    committedHeroineId: null as HeroineId | null,
    stats,
    heroines,
    currentNodeId: startNodeId,
    currentBeatIndex: 0,
    pendingTransition: null as PendingTransition | null,
    replayOnlyMode: false,
    unlockedNodeIds: [startNodeId],
    unlockedEndingIds: [] as string[],
    nodeSnapshots: {
      [startNodeId]: buildSnapshot(startNodeId, protagonistId, 1, 'workweek', null, stats, heroines, []),
    },
    flags: [] as string[],
    friendRequests: wave1,
    appointments: [] as DateAppointment[],
    usedQuickReplyIds: [] as string[],
    usedMomReplyIds: [] as string[],
    momMessages: [
      {
        id: 'mom_init_w1',
        sender: 'heroine' as const,
        text: proto.momOpeningLine,
        time: clock,
      },
    ],
    unreadMomCount: 1,
    lastManualStockRefreshSlot: null as string | null,
    phoneBanner: {
      id: Date.now(),
      kind: 'friend_request' as const,
      title: '微信 · 3 条新的好友申请',
      preview: '老妈与王姨给你推了 3 位姑娘的名片，点开手机「新的朋友」自主筛选吧！',
    },
    wechatChats: createInitialWeChat(),
    unreadWechatIds: [] as HeroineId[],
    moments: INITIAL_MOMENTS.map((m) => ({ ...m })),
    bankSms: [
      {
        id: 'sms_init',
        time: clock,
        title: `初始资产入账（${proto.name}）`,
        amount: stats.savings,
        balance: stats.savings,
      },
    ],
    deliveryOrders: [] as DeliveryOrder[],
    stockMarket: createInitialStockMarket(),
    stockHoldings: {} as Record<string, StockHolding>,
    aiTurnsByNode: {} as Record<string, number>,
    customStageDialogue: null,
  };
}

export const useXiangqinStore = createPersistedStore<XiangqinState>(
  (set, get) => {
    const enterNode = (
      targetNodeId: string,
      overrides?: Partial<
        Pick<
          XiangqinState,
          | 'stats'
          | 'heroines'
          | 'flags'
          | 'unreadWechatIds'
          | 'bankSms'
          | 'committedHeroineId'
          | 'week'
          | 'timeSlot'
          | 'appointments'
          | 'friendRequests'
          | 'momMessages'
          | 'unreadMomCount'
          | 'phoneBanner'
        >
      >,
    ) => {
      const state = get();
      const resolvedId = targetNodeId === '__HUB__' ? 'hub_daily' : targetNodeId;
      const targetNode = STORY_NODES[resolvedId];
      if (!targetNode) return;

      const nextWeek = overrides?.week ?? state.week;
      const nextSlot = overrides?.timeSlot ?? state.timeSlot;
      const nextStats = overrides?.stats ?? { ...state.stats };
      const nextHeroines =
        overrides?.heroines ??
        (JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>);
      const nextFlags = overrides?.flags ? [...overrides.flags] : [...state.flags];
      const nextCommitted =
        overrides?.committedHeroineId !== undefined
          ? overrides.committedHeroineId
          : state.committedHeroineId;

      if (targetNode.onEnterFlag && !nextFlags.includes(targetNode.onEnterFlag)) {
        nextFlags.push(targetNode.onEnterFlag);
      }
      if (targetNode.isEnding && targetNode.endingType === 'HE' && targetNode.heroineId) {
        const eh = nextHeroines[targetNode.heroineId];
        if (eh) {
          eh.married = true;
          eh.stage = 'married';
        }
      }

      const unlockedNodeIds = state.unlockedNodeIds.includes(resolvedId)
        ? state.unlockedNodeIds
        : [...state.unlockedNodeIds, resolvedId];

      const unlockedEndingIds =
        targetNode.isEnding && !state.unlockedEndingIds.includes(resolvedId)
          ? [...state.unlockedEndingIds, resolvedId]
          : state.unlockedEndingIds;

      const nextSnapshots = {
        ...state.nodeSnapshots,
        [resolvedId]: buildSnapshot(
          resolvedId,
          state.protagonistId,
          nextWeek,
          nextSlot,
          nextCommitted,
          nextStats,
          nextHeroines,
          nextFlags,
        ),
      };

      set({
        week: nextWeek,
        weekday: slotToWeekday(nextSlot),
        timeSlot: nextSlot,
        locationId: targetNode.locationId,
        committedHeroineId: nextCommitted,
        stats: nextStats,
        heroines: nextHeroines,
        currentNodeId: resolvedId,
        currentBeatIndex: 0,
        pendingTransition: null,
        replayOnlyMode: false,
        unlockedNodeIds,
        unlockedEndingIds,
        nodeSnapshots: nextSnapshots,
        flags: nextFlags,
        unreadWechatIds: overrides?.unreadWechatIds ?? state.unreadWechatIds,
        bankSms: (overrides?.bankSms ?? state.bankSms).slice(0, 30),
        appointments: overrides?.appointments ?? state.appointments,
        friendRequests: overrides?.friendRequests ?? state.friendRequests,
        momMessages: overrides?.momMessages ?? state.momMessages,
        unreadMomCount: overrides?.unreadMomCount ?? state.unreadMomCount,
        phoneBanner: overrides?.phoneBanner !== undefined ? overrides.phoneBanner : state.phoneBanner,
        customStageDialogue: null,
      });

      const firstBeat = targetNode.beats[0];
      if (firstBeat?.audioKey) voicePlayer.play(firstBeat.audioKey);
    };

    const progressSlotInternal = (
      extraStats?: PlayerStats,
      extraHeroines?: Record<HeroineId, HeroineState>,
      extraSms?: BankSms[],
      toastText?: string,
      toastTone: 'info' | 'success' | 'warn' = 'info',
    ) => {
      const state = get();
      const nextPos = getNextTimeSlot(state.week, state.timeSlot);
      const nextStats = extraStats ? { ...extraStats } : { ...state.stats };
      const nextHeroines = extraHeroines
        ? (JSON.parse(JSON.stringify(extraHeroines)) as Record<HeroineId, HeroineState>)
        : (JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>);
      const nextSms = extraSms ? [...extraSms] : [...state.bankSms];
      const nextChats = { ...state.wechatChats };
      const nextUnread = [...state.unreadWechatIds];
      let nextBanner = state.phoneBanner;

      // 重置所有女主的当前时段 AI 微信计分次数
      for (const h of Object.values(nextHeroines)) {
        h.dailyAiWechatCount = 0;
      }

      // 检查是否刚刚爽约了某个已预约的约会
      const nextAppointments = state.appointments.map((apt) => {
        if (
          apt.status === 'scheduled' &&
          isSlotPast({ week: apt.week, slot: apt.slot }, { week: nextPos.week, slot: nextPos.slot })
        ) {
          const h = nextHeroines[apt.heroineId];
          if (h && h.stage !== 'blocked') {
            h.heart = Math.max(0, h.heart - 10);
            h.guard = Math.min(100, h.guard + 18);
            h.currentMood = 'angry';
            if (h.guard >= 85) h.stage = 'blocked';
            const hDef = HEROINES[apt.heroineId];
            const clock = formatSlotLabel(nextPos.week, nextPos.slot);
            nextChats[apt.heroineId] = [
              ...(nextChats[apt.heroineId] ?? []),
              {
                id: `miss_${Date.now()}_${apt.heroineId}`,
                sender: 'heroine',
                text: `我今天在「${CITY_LOCATIONS[apt.locationId].name}」等了你好久都没见人……临时有事也该提前说一声呀。`,
                time: clock,
                heartDelta: -10,
              },
            ];
            if (!nextUnread.includes(apt.heroineId)) nextUnread.push(apt.heroineId);
            nextBanner = {
              id: Date.now() + 3,
              kind: 'wechat_message',
              heroineId: apt.heroineId,
              title: `${hDef.name} 发来消息（爽约提醒）`,
              preview: `我等了你好久都没见人……快去微信诚恳道歉补救！`,
            };
          }
          return { ...apt, status: 'missed' as const };
        }
        return apt;
      });

      // 第 8 周周日结束 -> 进入春节终局结算
      if (nextPos.gameFinished) {
        const endingId = resolveFinalEndingNodeId(
          state.protagonistId,
          nextStats,
          nextHeroines,
          state.committedHeroineId,
        );
        enterNode(endingId, {
          week: 8,
          timeSlot: 'sun_day',
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms,
          appointments: nextAppointments,
          unreadWechatIds: nextUnread,
          phoneBanner: null,
        });
        return;
      }

      let nextRequests = [...state.friendRequests];
      let nextMomMsgs = [...state.momMessages];
      let nextUnreadMom = state.unreadMomCount;

      // 跨周结算：房租/生活费、周限次重置、新一波好友申请、老妈周消息
      if (nextPos.weekWrapped) {
        const weeklyCost = Math.round((nextStats.monthlyRent + nextStats.livingCost) / 4);
        nextStats.savings = Math.max(0, nextStats.savings - weeklyCost);
        const weekClock = formatSlotLabel(nextPos.week, nextPos.slot);
        nextSms.unshift({
          id: `sms_rent_w${nextPos.week}_${Date.now()}`,
          time: weekClock,
          title: `第 ${nextPos.week} 周房租与生活费扣款`,
          amount: -weeklyCost,
          balance: nextStats.savings,
        });

        for (const h of Object.values(nextHeroines)) {
          h.weeklyDeliveryCount = 0;
          h.weeklyGiftCount = 0;
          if (h.met && !h.married && h.stage !== 'blocked') {
            h.weeksSinceContact += 1;
          }
        }

        if (state.protagonistId === 'gu_chengze' && nextStats.familyDeadlineWeeks > 0) {
          nextStats.familyDeadlineWeeks = Math.max(0, nextStats.familyDeadlineWeeks - 1);
        }

        // 发放新一波好友申请（W2/W3/W4）
        const newWave = buildWaveRequests(nextPos.week, nextPos.slot).filter(
          (req) => !nextRequests.some((old) => old.heroineId === req.heroineId),
        );
        if (newWave.length > 0) {
          nextRequests = [...newWave, ...nextRequests];
          nextBanner = {
            id: Date.now() + 1,
            kind: 'friend_request',
            title: `微信 · 收到 ${newWave.length} 条新好友申请`,
            preview: `${newWave.map((w) => w.fromName).join('、')} 请求添加你为好友，去手机看看！`,
          };
        }

        // 老妈每周新消息
        const momText = MOM_WEEKLY_MESSAGES[nextPos.week];
        if (momText) {
          nextMomMsgs = [
            ...nextMomMsgs,
            {
              id: `mom_w${nextPos.week}_${Date.now()}`,
              sender: 'heroine',
              text: momText,
              time: weekClock,
            },
          ];
          nextUnreadMom += 1;
          if (newWave.length === 0) {
            nextBanner = {
              id: Date.now() + 2,
              kind: 'mom_message',
              title: '老妈 发来一条微信',
              preview: momText.slice(0, 34) + (momText.length > 34 ? '…' : ''),
            };
          }
        }
      }

      const nextMarket = stepStockMarket(state.stockMarket ?? createInitialStockMarket());

      set({
        week: nextPos.week,
        weekday: slotToWeekday(nextPos.slot),
        timeSlot: nextPos.slot,
        stats: nextStats,
        heroines: nextHeroines,
        bankSms: nextSms.slice(0, 30),
        wechatChats: nextChats,
        unreadWechatIds: nextUnread,
        appointments: nextAppointments,
        friendRequests: nextRequests,
        momMessages: nextMomMsgs,
        unreadMomCount: nextUnreadMom,
        phoneBanner: nextBanner,
        stockMarket: nextMarket,
        ...(toastText ? { toast: { id: Date.now(), text: toastText, tone: toastTone } } : {}),
      });
    };

    return {
      ...createInitialState('lin_che'),
      started: false,
      muted: false,
      toast: null,

      startNewGame: (protagonistId) => {
        const fresh = createInitialState(protagonistId);
        set({ ...fresh, toast: null });
        const node = STORY_NODES[fresh.currentNodeId];
        if (node?.beats[0]?.audioKey) voicePlayer.play(node.beats[0].audioKey);
      },

      resetToProtagonistSelect: () => {
        voicePlayer.stop();
        set({ started: false, pendingTransition: null, phoneBanner: null });
      },

      setMuted: (muted) => {
        voicePlayer.setMuted(muted);
        set({ muted });
      },

      dismissToast: () => set({ toast: null }),
      pushToast: (text, tone = 'info') => set({ toast: { id: Date.now(), text, tone } }),
      dismissPhoneBanner: () => set({ phoneBanner: null }),

      selectWorkweekStrategy: (strategy) => {
        const state = get();
        if (state.timeSlot !== 'workweek') {
          state.pushToast('当前不是工作日时段，请在地图行动或推进时段', 'warn');
          return;
        }
        const res = resolveWorkweekStrategy(strategy, state.stats.monthlySalary);
        const nextStats = {
          ...state.stats,
          savings: state.stats.savings + res.income,
          energy: Math.max(0, Math.min(100, state.stats.energy + res.energyDelta)),
          eq: state.stats.eq + res.eqDelta,
          insight: state.stats.insight + res.insightDelta,
        };
        const clock = formatSlotLabel(state.week, 'workweek');
        const nextSms: BankSms[] = [
          {
            id: `sms_work_w${state.week}_${Date.now()}`,
            time: clock,
            title: `第 ${state.week} 周工作结算（${res.label}）`,
            amount: res.income,
            balance: nextStats.savings,
          },
          ...state.bankSms,
        ];

        progressSlotInternal(
          nextStats,
          state.heroines,
          nextSms,
          `${res.summary}（进入第 ${state.week} 周 · 周三晚）`,
          'success',
        );

        // 第 4 周工作日结束后自动触发父母排骨藕汤家宴戏份
        const afterState = get();
        if (afterState.week === 4 && !afterState.flags.includes('w4_family_dinner_done')) {
          enterNode('event_w4_family_dinner');
        }
      },

      advanceTimeSlot: () => {
        const state = get();
        if (state.timeSlot === 'workweek') {
          state.selectWorkweekStrategy('balanced');
          return;
        }
        progressSlotInternal(undefined, undefined, undefined, '时间推进到下一个时段', 'info');
      },

      performCityAction: (locationId) => {
        const state = get();
        if (state.timeSlot === 'workweek') {
          state.pushToast('工作日请先选择本周工作重心（稳健/加班/下班社交）', 'warn');
          return;
        }
        const loc = CITY_LOCATIONS[locationId];
        if (!loc) return;

        if (loc.actionCost > 0 && state.stats.savings < loc.actionCost) {
          state.pushToast(`余额不足 ¥${loc.actionCost}，先去加班或赚钱吧`, 'warn');
          return;
        }
        if (loc.actionEnergy > 0 && state.stats.energy < loc.actionEnergy) {
          state.pushToast(`精力不足 ${loc.actionEnergy}，先回「租住小屋」补觉恢复吧！`, 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const clock = formatSlotLabel(state.week, state.timeSlot);
        nextStats.savings = Math.max(0, nextStats.savings - loc.actionCost);
        nextStats.energy = Math.max(0, Math.min(100, nextStats.energy - loc.actionEnergy));

        let msg = `在「${loc.name}」完成了${loc.actionTitle}`;
        if (locationId === 'office') {
          const earn = 1600 + nextStats.jobLevel * 400;
          nextStats.savings += earn;
          nextStats.insight += 1;
          nextSms.unshift({
            id: `sms_city_office_${Date.now()}`,
            time: clock,
            title: '周末冲刺加班/私单结算',
            amount: earn,
            balance: nextStats.savings,
          });
          msg = `写字楼冲刺完成！入账 +¥${earn.toLocaleString()}，洞察 +1`;
        } else if (locationId === 'home') {
          msg = '回家踏实补了一觉，精力恢复 +30！';
        } else if (locationId === 'matchmaker') {
          nextStats.eq += 1;
          nextStats.insight += 1;
          nextStats.intelUsesLeft += 1;
          msg = '跟王姨喝茶取经：情商 +1、洞察 +1、打听底细次数 +1！';
        } else if (locationId === 'cafe') {
          nextStats.eq += 1;
          msg = '在云境咖啡馆提前踩点品咖：情商 +1';
        } else if (locationId === 'alley') {
          nextStats.humor += 1;
          msg = '在烟火老巷逛吃聊家常：幽默 +1';
        } else if (locationId === 'museum') {
          nextStats.insight += 1;
          msg = '在市文博馆安静看展充电：洞察 +1';
        } else if (locationId === 'mall') {
          nextStats.style += 1;
          msg = '在星河广场换了身清爽行头：形象 +1';
        } else if (locationId === 'riverside') {
          nextStats.style += 1;
          msg = '江边夜跑吹风：精力 +10、形象 +1';
        }

        if (loc.actionCost > 0) {
          nextSms.unshift({
            id: `sms_city_${locationId}_${Date.now()}`,
            time: clock,
            title: `${loc.name} · ${loc.actionTitle}`,
            amount: -loc.actionCost,
            balance: nextStats.savings,
          });
        }

        set({ locationId });
        progressSlotInternal(nextStats, state.heroines, nextSms, msg, 'success');
      },

      acceptFriendRequest: (heroineId) => {
        const state = get();
        const req = state.friendRequests.find((r) => r.heroineId === heroineId && r.status === 'pending');
        if (!req) return;

        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        h.met = true;
        h.stage = 'online_chat';
        h.weeksSinceContact = 0;

        const opener = WECHAT_OPENERS[heroineId];
        const clock = formatSlotLabel(state.week, state.timeSlot);
        const existingChat = state.wechatChats[heroineId] ?? [];
        const nextChat: WeChatMessage[] =
          existingChat.length > 0
            ? existingChat
            : [
                {
                  id: `sys_add_${heroineId}`,
                  sender: 'system',
                  text: `你已通过 ${HEROINES[heroineId].name} 的好友申请（介绍人：${req.introducer}）`,
                  time: clock,
                },
                {
                  id: `open_${heroineId}_${Date.now()}`,
                  sender: 'heroine',
                  text: opener.text,
                  time: clock,
                  audioKey: opener.audioKey,
                },
              ];

        const nextUnread = state.unreadWechatIds.includes(heroineId)
          ? state.unreadWechatIds
          : [...state.unreadWechatIds, heroineId];

        set({
          heroines: nextHeroines,
          friendRequests: state.friendRequests.map((r) =>
            r.heroineId === heroineId ? { ...r, status: 'accepted' } : r,
          ),
          wechatChats: { ...state.wechatChats, [heroineId]: nextChat },
          unreadWechatIds: nextUnread,
          toast: {
            id: Date.now(),
            text: `已通过 ${HEROINES[heroineId].name} 的好友申请，可以开始微信聊天啦！`,
            tone: 'success',
          },
        });
      },

      declineFriendRequest: (heroineId) => {
        const state = get();
        const req = state.friendRequests.find((r) => r.heroineId === heroineId && r.status === 'pending');
        if (!req) return;
        set({
          friendRequests: state.friendRequests.map((r) =>
            r.heroineId === heroineId ? { ...r, status: 'declined' } : r,
          ),
          stats: {
            ...state.stats,
            energy: Math.min(100, state.stats.energy + 8),
          },
          toast: {
            id: Date.now(),
            text: `已礼貌婉拒 ${HEROINES[heroineId].name}，专注当下节奏，精力 +8`,
            tone: 'info',
          },
        });
      },

      markMomRead: () => set({ unreadMomCount: 0 }),

      replyToMom: (replyId) => {
        const state = get();
        if (state.usedMomReplyIds.includes(replyId)) return;
        const item = MOM_QUICK_REPLIES.find((r) => r.id === replyId);
        if (!item) return;

        const clock = formatSlotLabel(state.week, state.timeSlot);
        const nextStats = {
          ...state.stats,
          energy: Math.min(100, state.stats.energy + (item.energyDelta ?? 0)),
          eq: state.stats.eq + (item.eqDelta ?? 0),
        };
        set({
          stats: nextStats,
          usedMomReplyIds: [...state.usedMomReplyIds, replyId],
          unreadMomCount: 0,
          momMessages: [
            ...state.momMessages,
            { id: `mom_p_${Date.now()}`, sender: 'player', text: item.playerText, time: clock },
            { id: `mom_r_${Date.now() + 1}`, sender: 'heroine', text: item.momReply, time: clock },
          ],
          toast: {
            id: Date.now(),
            text: `回复了老妈微信${item.energyDelta ? `，精力 +${item.energyDelta}` : ''}${item.eqDelta ? `，情商 +${item.eqDelta}` : ''}`,
            tone: 'success',
          },
        });
      },

      scheduleDate: (heroineId, week, slot, locationId) => {
        const state = get();
        const hState = state.heroines[heroineId];
        const hDef = HEROINES[heroineId];
        const fail = (reason: string) => {
          state.pushToast(reason, 'warn');
          return { ok: false, reason };
        };

        if (!hState || !hState.met || hState.stage === 'blocked') {
          return fail('需先通过微信好友申请且未被拉黑');
        }

        if (
          week < 1 ||
          week > TOTAL_GAME_WEEKS ||
          isSlotPast({ week, slot }, { week: state.week, slot: state.timeSlot })
        ) {
          return fail('不能预约已过去或超出八周期限的时段哦！');
        }

        // 防止对同一位女主重复预约多场未赴约行程
        const existingSameHeroine = state.appointments.find(
          (a) => a.status === 'scheduled' && a.heroineId === heroineId,
        );
        if (existingSameHeroine) {
          return fail(
            `你和${hDef.name}已经约好了 ${formatSlotLabel(existingSameHeroine.week, existingSameHeroine.slot)} 见面，先完成这次赴约再约下一次吧！`,
          );
        }

        const datesDone = hState.datesCompleted ?? 0;
        if (datesDone >= 3) {
          return fail(`你和${hDef.name}已经完成全部 3 阶正式约会与见家长啦！`);
        }

        // 第 1 次奔现门禁
        if (datesDone === 0) {
          const minHeart = hDef.meetMinHeart ?? 24;
          const maxGuard = hDef.meetMaxGuard ?? 52;
          if (hState.heart < minHeart || hState.guard > maxGuard) {
            return fail(
              `再多聊几句熟络一下吧（需心动 ≥ ${minHeart} 且戒心 ≤ ${maxGuard}，当前 ${hState.heart}/${hState.guard}）`,
            );
          }
        }
        // 第 2/3 次约会门禁
        if (datesDone === 1 && hState.heart < 42) {
          return fail(`心动值达到 42 后才能约第二次深度见面（当前 ${hState.heart}）`);
        }
        if (datesDone === 2 && hState.heart < 62) {
          return fail(`心动值达到 62 后才能约见家长/确立关系（当前 ${hState.heart}）`);
        }

        // 检查同一时段是否已约了别人
        const existingSameSlot = state.appointments.find(
          (a) => a.status === 'scheduled' && a.week === week && a.slot === slot,
        );
        if (existingSameSlot) {
          return fail(
            `该时段你已经约了 ${HEROINES[existingSameSlot.heroineId].name}，换个时段别撞车呀！`,
          );
        }

        // 检查地点偏好
        const locCheck = validateDateLocationForHeroine(heroineId, locationId);
        const clock = formatSlotLabel(state.week, state.timeSlot);
        if (!locCheck.ok) {
          const reply = hDef.dislikedLocationReply ?? locCheck.suggestion ?? '这个地方不太合适，咱们换个地方吧。';
          set({
            wechatChats: {
              ...state.wechatChats,
              [heroineId]: [
                ...(state.wechatChats[heroineId] ?? []),
                {
                  id: `inv_rej_p_${Date.now()}`,
                  sender: 'player',
                  text: `这周${formatSlotLabel(week, slot)}，要不要一起去「${CITY_LOCATIONS[locationId].name}」见个面？`,
                  time: clock,
                },
                {
                  id: `inv_rej_h_${Date.now() + 1}`,
                  sender: 'heroine',
                  text: reply,
                  time: clock,
                },
              ],
            },
            toast: { id: Date.now(), text: `${hDef.name}婉拒了这个地点，看看她在微信的建议吧`, tone: 'warn' },
          });
          return { ok: false, reason: reply };
        }

        const nextDateIdx = (datesDone + 1) as 1 | 2 | 3;
        const sceneNodeId = getDateNodeId(heroineId, nextDateIdx);
        const newApt: DateAppointment = {
          id: `apt_${heroineId}_${week}_${slot}_${Date.now()}`,
          heroineId,
          week,
          slot,
          locationId,
          dateIndex: nextDateIdx,
          sceneNodeId,
          status: 'scheduled',
        };

        const dateLabel = nextDateIdx === 1 ? '初次奔现' : nextDateIdx === 2 ? '深度约会' : '正式见家长';
        set({
          appointments: [newApt, ...state.appointments],
          wechatChats: {
            ...state.wechatChats,
            [heroineId]: [
              ...(state.wechatChats[heroineId] ?? []),
              {
                id: `inv_ok_p_${Date.now()}`,
                sender: 'player',
                text: `约好啦！${formatSlotLabel(week, slot)} 在「${CITY_LOCATIONS[locationId].name}」见～`,
                time: clock,
                cardType: 'date_invite',
                cardTitle: `约会行程 · ${dateLabel}`,
              },
              {
                id: `inv_ok_h_${Date.now() + 1}`,
                sender: 'heroine',
                text: `好呀，那我记在日历里啦！${formatSlotLabel(week, slot)}「${CITY_LOCATIONS[locationId].name}」见，不许放我鸽子哦～`,
                time: clock,
              },
            ],
          },
          toast: {
            id: Date.now(),
            text: `已预约与 ${hDef.name} 的${dateLabel}（${formatSlotLabel(week, slot)} · ${CITY_LOCATIONS[locationId].name}），届时去城市地图赴约！`,
            tone: 'success',
          },
        });
        return { ok: true };
      },

      attendAppointment: (appointmentId) => {
        const state = get();
        const apt = state.appointments.find((a) => a.id === appointmentId && a.status === 'scheduled');
        if (!apt) return;

        // 严格校验必须到达约定周次与时段才可赴约，禁止跨时段抢跑
        if (apt.week !== state.week || apt.slot !== state.timeSlot) {
          state.pushToast(
            `这场约会定在 ${formatSlotLabel(apt.week, apt.slot)}，还没到约定时间呢！`,
            'warn',
          );
          return;
        }

        const nextApts = state.appointments.map((a) =>
          a.id === appointmentId ? { ...a, status: 'attended' as const } : a,
        );

        // 脚踏两条船撞车修罗场检测（同时在处 ≥ 2 位，在商场或咖啡馆赴约即触发，且先标记已赴约避免误判爽约）
        const datingHeroines = Object.values(state.heroines).filter(
          (h) => h.stage === 'dating' || h.stage === 'meet_parents',
        );
        if (
          (apt.locationId === 'mall' || apt.locationId === 'cafe') &&
          datingHeroines.length >= 2 &&
          !state.flags.includes('clash_triggered')
        ) {
          enterNode('event_clash_mall', {
            appointments: nextApts,
          });
          return;
        }

        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[apt.heroineId];
        h.met = true;
        h.offlineMet = true;
        h.weeksSinceContact = 0;
        h.datesCompleted = Math.max(h.datesCompleted ?? 0, apt.dateIndex);
        if (h.stage === 'stranger' || h.stage === 'online_chat') {
          h.stage = 'icebreak';
        }

        enterNode(apt.sceneNodeId, {
          heroines: nextHeroines,
          appointments: nextApts,
        });
      },

      apologizeMissedDate: (appointmentId) => {
        const state = get();
        const apt = state.appointments.find((a) => a.id === appointmentId && a.status === 'missed');
        if (!apt) return;

        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[apt.heroineId];
        if (!h || h.stage === 'blocked') return;

        h.heart = Math.min(100, h.heart + 5);
        h.guard = Math.max(0, h.guard - 10);
        h.currentMood = 'neutral';
        const clock = formatSlotLabel(state.week, state.timeSlot);

        set({
          heroines: nextHeroines,
          appointments: state.appointments.map((a) =>
            a.id === appointmentId ? { ...a, status: 'apologized' as const } : a,
          ),
          wechatChats: {
            ...state.wechatChats,
            [apt.heroineId]: [
              ...(state.wechatChats[apt.heroineId] ?? []),
              {
                id: `ap_p_${Date.now()}`,
                sender: 'player',
                text: '真的非常抱歉！那天临时出了急事没及时通知你，是我不对，下回我一定认真补请你。',
                time: clock,
              },
              {
                id: `ap_h_${Date.now() + 1}`,
                sender: 'heroine',
                text: '唉，看你态度还算诚恳就先原谅你这一次，下不为例哦。重新约个时间吧。',
                time: clock,
                heartDelta: 5,
              },
            ],
          },
          toast: {
            id: Date.now(),
            text: `诚恳道歉成功！${HEROINES[apt.heroineId].name}戒心 -10、心动 +5，可以重新邀约了`,
            tone: 'success',
          },
        });
      },

      advanceBeat: () => {
        const { currentNodeId, currentBeatIndex, pendingTransition } = get();
        if (pendingTransition) {
          const nextIdx = pendingTransition.beatIndex + 1;
          if (nextIdx < pendingTransition.reactionBeats.length) {
            set({
              pendingTransition: { ...pendingTransition, beatIndex: nextIdx },
              customStageDialogue: null,
            });
            const nextBeat = pendingTransition.reactionBeats[nextIdx];
            if (nextBeat?.audioKey) voicePlayer.play(nextBeat.audioKey);
          } else {
            const targetId = pendingTransition.targetNodeId;
            const shouldAdvanceSlot = pendingTransition.returnToHubAfter;
            enterNode(targetId);
            if (shouldAdvanceSlot && targetId === '__HUB__') {
              progressSlotInternal();
            }
          }
          return;
        }

        const node = STORY_NODES[currentNodeId];
        if (!node) return;
        if (currentBeatIndex + 1 < node.beats.length) {
          const nextIdx = currentBeatIndex + 1;
          set({ currentBeatIndex: nextIdx, customStageDialogue: null });
          const nextBeat = node.beats[nextIdx];
          if (nextBeat?.audioKey) voicePlayer.play(nextBeat.audioKey);
        }
      },

      selectChoice: (choiceId) => {
        const state = get();
        const node = STORY_NODES[state.currentNodeId];
        if (!node) return;
        const choice = node.choices.find((c) => c.id === choiceId);
        if (!choice) return;

        const targetNodeRaw = choice.nextNodeId === '__HUB__' ? STORY_NODES.hub_daily : STORY_NODES[choice.nextNodeId];
        const gate = evaluateChoiceGate({
          choice,
          stats: state.stats,
          protagonistId: state.protagonistId,
          heroines: state.heroines,
          flags: state.flags,
          committedHeroineId: state.committedHeroineId,
          targetNode: targetNodeRaw,
        });

        if (!gate.passed) {
          state.pushToast(gate.reason ?? '条件未满足，无法选择该项', 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const nextFlags = [...state.flags];
        const nextSms = [...state.bankSms];
        const nextUnread = [...state.unreadWechatIds];
        let nextCommitted = state.committedHeroineId;
        const clock = formatSlotLabel(state.week, state.timeSlot);

        const eff = choice.effects;
        const cost = choice.costSavings ?? eff?.costSavings ?? 0;
        if (cost > 0) {
          nextStats.savings = Math.max(0, nextStats.savings - cost);
          nextSms.unshift({
            id: `sms_choice_${Date.now()}`,
            time: clock,
            title: `${node.title} · 消费`,
            amount: -cost,
            balance: nextStats.savings,
          });
        }

        if (eff) {
          if (eff.savingsDelta) nextStats.savings = Math.max(0, nextStats.savings + eff.savingsDelta);
          const eqD = eff.eqDelta ?? eff.eq ?? 0;
          const humD = eff.humorDelta ?? eff.humor ?? 0;
          const insD = eff.insightDelta ?? eff.insight ?? 0;
          const styD = eff.styleDelta ?? eff.style ?? 0;
          const eneD = eff.energyDelta ?? eff.energy ?? 0;
          if (eqD) nextStats.eq = Math.max(0, nextStats.eq + eqD);
          if (humD) nextStats.humor = Math.max(0, nextStats.humor + humD);
          if (insD) nextStats.insight = Math.max(0, nextStats.insight + insD);
          if (styD) nextStats.style = Math.max(0, nextStats.style + styD);
          if (eneD) nextStats.energy = Math.max(0, Math.min(100, nextStats.energy + eneD));

          if (eff.unlockFlag && !nextFlags.includes(eff.unlockFlag)) {
            nextFlags.push(eff.unlockFlag);
          }

          const targetHId = eff.targetHeroineId ?? eff.heroineId ?? node.heroineId;
          if (eff.commitHeroine) {
            nextCommitted = typeof eff.commitHeroine === 'string' ? eff.commitHeroine : targetHId ?? nextCommitted;
          }

          if (targetHId) {
            const h = nextHeroines[targetHId];
            if (h) {
              h.weeksSinceContact = 0;
              const heartD = eff.heartDelta ?? eff.heart ?? 0;
              const guardD = eff.guardDelta ?? eff.guard ?? 0;
              if (heartD) h.heart = Math.max(0, Math.min(100, h.heart + heartD));
              if (guardD) h.guard = Math.max(0, Math.min(100, h.guard + guardD));
              if (eff.awkwardDelta) h.awkward = Math.max(0, Math.min(100, h.awkward + eff.awkwardDelta));
              const nextStage = eff.stageChange ?? eff.stage;
              if (nextStage && canTransitionStage(h.stage, nextStage)) {
                h.stage = nextStage;
              }
              if (eff.memoryNote) h.memoryNotes.push(eff.memoryNote);
              if (h.guard >= 85) h.stage = 'blocked';
            }
          }
        }

        // 约会节点（date_*）与撞车修罗场完成后自动推进当前时段；开局和第4周家宴不额外消耗时段
        const consumesSlot = node.id.startsWith('date_') || node.id === 'event_clash_mall';

        if (choice.reactionBeats && choice.reactionBeats.length > 0) {
          set({
            committedHeroineId: nextCommitted,
            stats: nextStats,
            heroines: nextHeroines,
            flags: nextFlags,
            unreadWechatIds: nextUnread,
            bankSms: nextSms.slice(0, 30),
            customStageDialogue: null,
            pendingTransition: {
              targetNodeId: choice.nextNodeId,
              reactionBeats: choice.reactionBeats,
              beatIndex: 0,
              returnToHubAfter: consumesSlot,
            },
          });
          const firstReaction = choice.reactionBeats[0];
          if (firstReaction?.audioKey) voicePlayer.play(firstReaction.audioKey);
          return;
        }

        enterNode(choice.nextNodeId, {
          stats: nextStats,
          heroines: nextHeroines,
          flags: nextFlags,
          unreadWechatIds: nextUnread,
          bankSms: nextSms,
          committedHeroineId: nextCommitted,
        });
        if (consumesSlot && choice.nextNodeId === '__HUB__') {
          progressSlotInternal();
        }
      },

      applyAiStageResult: ({
        heroineId,
        reply,
        heartDelta,
        guardDelta,
        awkwardDelta,
        mood,
        moneyTransfer = 0,
        unlockAddress = false,
        memoryNote,
      }) => {
        const state = get();
        const usedTurns = state.aiTurnsByNode[state.currentNodeId] ?? 0;
        if (usedTurns >= MAX_AI_TURNS_PER_NODE) {
          state.pushToast(`当前约会 AI 自由对话已达上限（${MAX_AI_TURNS_PER_NODE}轮），请选择下方剧情选项继续`, 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        if (!h || !h.offlineMet || h.stage === 'blocked') {
          state.pushToast('仅限已面对面约会的对象开启实景自由对话', 'warn');
          return;
        }

        h.weeksSinceContact = 0;
        h.heart = Math.max(0, Math.min(100, h.heart + heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + guardDelta));
        h.awkward = Math.max(0, Math.min(100, h.awkward + awkwardDelta));
        h.currentMood = mood;
        if (unlockAddress) h.addressUnlocked = true;
        if (moneyTransfer > 0) {
          nextStats.savings += moneyTransfer;
          h.debt += moneyTransfer;
          nextSms.unshift({
            id: `sms_ai_borrow_${Date.now()}`,
            time: formatSlotLabel(state.week, state.timeSlot),
            title: `${HEROINES[heroineId].name} 微信转账入账（借款）`,
            amount: moneyTransfer,
            balance: nextStats.savings,
          });
        }
        if (memoryNote) h.memoryNotes.push(memoryNote);
        if (h.guard >= 85) h.stage = 'blocked';

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          aiTurnsByNode: { ...state.aiTurnsByNode, [state.currentNodeId]: usedTurns + 1 },
          customStageDialogue: {
            heroineId,
            speakerName: HEROINES[heroineId].name,
            text: reply,
            mood,
          },
          toast: {
            id: Date.now(),
            text: `${HEROINES[heroineId].name}：心动 ${heartDelta >= 0 ? `+${heartDelta}` : heartDelta} / 戒心 ${guardDelta >= 0 ? `+${guardDelta}` : guardDelta}`,
            tone: heartDelta >= 0 ? 'success' : 'warn',
          },
        });
      },

      clearCustomStageDialogue: () => set({ customStageDialogue: null }),

      jumpToNode: (nodeId, mode) => {
        const state = get();
        const node = STORY_NODES[nodeId];
        if (!node) return;
        const snap = state.nodeSnapshots[nodeId];

        if (mode === 'rebranch' && snap) {
          const snapSlot = snap.slot ?? 'workweek';
          set({
            protagonistId: snap.protagonistId,
            week: snap.week,
            weekday: slotToWeekday(snapSlot),
            timeSlot: snapSlot,
            committedHeroineId: snap.committedHeroineId ?? null,
            stats: JSON.parse(JSON.stringify(snap.stats)),
            heroines: JSON.parse(JSON.stringify(snap.heroines)),
            flags: [...snap.flags],
            currentNodeId: nodeId,
            currentBeatIndex: 0,
            pendingTransition: null,
            locationId: node.locationId,
            replayOnlyMode: false,
            customStageDialogue: null,
            toast: {
              id: Date.now(),
              text: `已回溯到「${node.title}」的存档快照`,
              tone: 'success',
            },
          });
        } else {
          set({
            currentNodeId: nodeId,
            currentBeatIndex: 0,
            pendingTransition: null,
            locationId: node.locationId,
            replayOnlyMode: mode === 'replay_only',
            customStageDialogue: null,
            toast: {
              id: Date.now(),
              text: mode === 'replay_only' ? `正在重温片段：${node.title}` : `跳转至：${node.title}`,
              tone: 'info',
            },
          });
        }
      },

      upgradeHousing: () => {
        const state = get();
        const nextTier = state.stats.housingTier + 1;
        if (nextTier > 4) {
          state.pushToast('你已经住进精装婚房了！', 'info');
          return;
        }
        const costs: Record<number, number> = { 2: 6000, 3: 15000, 4: 45000 };
        const names: Record<number, string> = {
          2: '精致一居室',
          3: '江景两居室',
          4: '市中心婚房首付定金',
        };
        const cost = costs[nextTier];
        if (state.stats.savings < cost) {
          state.pushToast(`升级到「${names[nextTier]}」需要 ¥${cost.toLocaleString()}`, 'warn');
          return;
        }
        const nextStats = {
          ...state.stats,
          savings: state.stats.savings - cost,
          housingTier: nextTier,
          style: state.stats.style + 1,
        };
        set({
          stats: nextStats,
          bankSms: [
            {
              id: `sms_house_${Date.now()}`,
              time: formatSlotLabel(state.week, state.timeSlot),
              title: `升级居住条件：${names[nextTier]}`,
              amount: -cost,
              balance: nextStats.savings,
            },
            ...state.bankSms,
          ].slice(0, 30),
          toast: {
            id: Date.now(),
            text: `已搬入「${names[nextTier]}」！形象魅力 +1`,
            tone: 'success',
          },
        });
      },

      revealHeroineIntel: (heroineId) => {
        const state = get();
        if (state.stats.intelUsesLeft <= 0) {
          state.pushToast('打听底细次数已用完，可以去城市地图「知心红娘茶社」找王姨喝茶补充！', 'warn');
          return;
        }
        const h = state.heroines[heroineId];
        if (!h || h.intelRevealed) return;
        set({
          stats: { ...state.stats, intelUsesLeft: state.stats.intelUsesLeft - 1 },
          heroines: {
            ...state.heroines,
            [heroineId]: { ...h, intelRevealed: true },
          },
          toast: {
            id: Date.now(),
            text: `王姨悄悄告诉你「${HEROINES[heroineId].name}」的雷区与喜好！`,
            tone: 'success',
          },
        });
      },

      travelToLocation: (locationId) => {
        set({ locationId });
      },

      markWechatRead: (heroineId) => {
        set((s) => ({
          unreadWechatIds: s.unreadWechatIds.filter((id) => id !== heroineId),
        }));
      },

      sendQuickWechatReply: (heroineId, replyId) => {
        const state = get();
        if (!canSendQuickReply(state.usedQuickReplyIds, replyId)) {
          state.pushToast('这句话你已经发过啦，换个新话题聊聊吧！', 'warn');
          return;
        }
        const list = WECHAT_QUICK_REPLIES[heroineId] ?? [];
        const item = list.find((r) => r.id === replyId);
        if (!item) return;

        if (item.condition?.minEq && state.stats.eq < item.condition.minEq) {
          state.pushToast(`需要情商 ≥ ${item.condition.minEq}`, 'warn');
          return;
        }
        if (item.condition?.minHeart && state.heroines[heroineId].heart < item.condition.minHeart) {
          state.pushToast(`需要心动值 ≥ ${item.condition.minHeart}`, 'warn');
          return;
        }

        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        if (!h || !h.met || h.stage === 'blocked') return;

        h.weeksSinceContact = 0;
        h.heart = Math.max(0, Math.min(100, h.heart + item.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + item.guardDelta));
        h.currentMood = item.mood;
        if (item.unlockAddress) h.addressUnlocked = true;
        if (h.guard >= 85) h.stage = 'blocked';

        const now = formatSlotLabel(state.week, state.timeSlot);
        const prevChat = state.wechatChats[heroineId] ?? [];
        const updatedChat: WeChatMessage[] = [
          ...prevChat,
          { id: `p_${Date.now()}`, sender: 'player', text: item.replyText, time: now },
          {
            id: `h_${Date.now() + 1}`,
            sender: 'heroine',
            text: item.heroineReply,
            time: now,
            audioKey: item.audioKey,
            heartDelta: item.heartDelta,
          },
        ];

        const addrTag = item.unlockAddress ? ' ｜ 已解锁收货地址（可点美团外卖）！' : '';
        set({
          heroines: nextHeroines,
          usedQuickReplyIds: [...state.usedQuickReplyIds, replyId],
          wechatChats: { ...state.wechatChats, [heroineId]: updatedChat },
          toast: {
            id: Date.now(),
            text: `${HEROINES[heroineId].name}：心动 ${item.heartDelta >= 0 ? `+${item.heartDelta}` : item.heartDelta}${addrTag}`,
            tone: item.heartDelta >= 0 ? 'success' : 'warn',
          },
        });

        if (item.audioKey) voicePlayer.play(item.audioKey);
      },

      appendAiWechatExchange: (heroineId, userText, res) => {
        const state = get();
        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        const now = formatSlotLabel(state.week, state.timeSlot);
        const prevChat = state.wechatChats[heroineId] ?? [];

        // 防刷：每个时段前 2 次 AI 聊天计分，超出仅纯聊天不加分
        const usedAiCount = h?.dailyAiWechatCount ?? 0;
        const effectiveHeart = usedAiCount < 2 ? res.heartDelta : Math.min(0, res.heartDelta);
        const effectiveGuard = usedAiCount < 2 ? res.guardDelta : Math.max(0, res.guardDelta);

        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          { id: `p_${Date.now()}`, sender: 'player', text: userText, time: now },
          {
            id: `h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.reply,
            time: now,
            heartDelta: effectiveHeart,
          },
        ];

        if (h) {
          h.weeksSinceContact = 0;
          h.dailyAiWechatCount = usedAiCount + 1;
          h.heart = Math.max(0, Math.min(100, h.heart + effectiveHeart));
          h.guard = Math.max(0, Math.min(100, h.guard + effectiveGuard));
          h.awkward = Math.max(0, Math.min(100, h.awkward + res.awkwardDelta));
          h.currentMood = res.mood;
          if (res.unlockAddress) h.addressUnlocked = true;
          if (res.moneyTransfer && res.moneyTransfer > 0) {
            nextStats.savings += res.moneyTransfer;
            h.debt += res.moneyTransfer;
            newMsgs.push({
              id: `tr_in_${Date.now() + 2}`,
              sender: 'heroine',
              text: `${HEROINES[heroineId].name}向你发起了一笔微信转账`,
              time: now,
              cardType: 'transfer_in',
              cardTitle: '微信转账 · 已收款入账',
              cardAmount: res.moneyTransfer,
            });
            nextSms.unshift({
              id: `sms_tr_in_${Date.now()}`,
              time: now,
              title: `${HEROINES[heroineId].name} 微信转账（借款）`,
              amount: res.moneyTransfer,
              balance: nextStats.savings,
            });
          }
          if (res.memoryNote) h.memoryNotes.push(res.memoryNote);
          if (h.guard >= 85) h.stage = 'blocked';
        }

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text:
              usedAiCount >= 2
                ? `${HEROINES[heroineId].name}回复了你（本时段线上聊天加分已达上限，线下约会升温更快）`
                : `${HEROINES[heroineId].name}：心动 ${effectiveHeart >= 0 ? `+${effectiveHeart}` : effectiveHeart} / 戒心 ${effectiveGuard >= 0 ? `+${effectiveGuard}` : effectiveGuard}`,
            tone: effectiveHeart >= 0 ? 'success' : 'warn',
          },
        });
      },

      sendRedPacket: (heroineId, amount, note) => {
        const state = get();
        const hState = state.heroines[heroineId];
        if (!hState) return;
        if (!canSendWeeklyGift(hState.weeklyGiftCount ?? 0)) {
          state.pushToast('本周给她的红包/转账次数已达上限（2次），感情靠真诚别靠硬砸钱哦！', 'warn');
          return;
        }

        const res = evaluateGiftMoneyGate({
          kind: 'red_packet',
          heroineId,
          hState,
          amount,
          savings: state.stats.savings,
        });
        if (!res.allowed) {
          state.pushToast(res.reason ?? '无法发送红包', 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        const now = formatSlotLabel(state.week, state.timeSlot);

        if (!res.refunded) {
          nextStats.savings = Math.max(0, nextStats.savings - amount);
          nextSms.unshift({
            id: `sms_rp_${Date.now()}`,
            time: now,
            title: `微信发红包给 ${HEROINES[heroineId].name}`,
            amount: -amount,
            balance: nextStats.savings,
          });
        }

        h.weeksSinceContact = 0;
        h.weeklyGiftCount = (h.weeklyGiftCount ?? 0) + 1;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;
        if (h.guard >= 85) h.stage = 'blocked';

        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          {
            id: `rp_${Date.now()}`,
            sender: 'player',
            text: note,
            time: now,
            cardType: res.refunded ? 'red_packet_refund' : 'red_packet',
            cardTitle: res.refunded ? '微信红包 · 已被对方退回' : '微信红包 · 对方已领取',
            cardAmount: amount,
          },
          {
            id: `rp_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.replyText,
            time: now,
            heartDelta: res.heartDelta,
          },
        ];

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text: res.refunded
              ? `红包被退回！${HEROINES[heroineId].name}戒心 +${res.guardDelta}`
              : `发出 ¥${amount} 红包：${HEROINES[heroineId].name} 心动 +${res.heartDelta}`,
            tone: res.refunded ? 'warn' : 'success',
          },
        });
      },

      sendTransfer: (heroineId, amount, note) => {
        const state = get();
        const hState = state.heroines[heroineId];
        if (!hState) return;
        if (!canSendWeeklyGift(hState.weeklyGiftCount ?? 0)) {
          state.pushToast('本周给她的红包/转账次数已达上限（2次）', 'warn');
          return;
        }

        const res = evaluateGiftMoneyGate({
          kind: 'transfer',
          heroineId,
          hState,
          amount,
          savings: state.stats.savings,
        });
        if (!res.allowed) {
          state.pushToast(res.reason ?? '无法发起转账', 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        const now = formatSlotLabel(state.week, state.timeSlot);

        if (!res.refunded) {
          nextStats.savings = Math.max(0, nextStats.savings - amount);
          nextSms.unshift({
            id: `sms_tr_${Date.now()}`,
            time: now,
            title: `微信转账给 ${HEROINES[heroineId].name}`,
            amount: -amount,
            balance: nextStats.savings,
          });
        }

        h.weeksSinceContact = 0;
        h.weeklyGiftCount = (h.weeklyGiftCount ?? 0) + 1;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;
        if (h.guard >= 85) h.stage = 'blocked';

        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          {
            id: `tr_${Date.now()}`,
            sender: 'player',
            text: note,
            time: now,
            cardType: res.refunded ? 'red_packet_refund' : 'transfer_out',
            cardTitle: res.refunded ? '微信转账 · 已被对方退还' : '微信转账 · 对方已收款',
            cardAmount: amount,
          },
          {
            id: `tr_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.replyText,
            time: now,
            heartDelta: res.heartDelta,
          },
        ];

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text: res.refunded
              ? `转账被退还！${HEROINES[heroineId].name}戒心 +${res.guardDelta}`
              : `转账 ¥${amount.toLocaleString()} 成功：心动 +${res.heartDelta}`,
            tone: res.refunded ? 'warn' : 'success',
          },
        });
      },

      repayDebt: (heroineId) => {
        const state = get();
        const hState = state.heroines[heroineId];
        if (!hState || hState.debt <= 0) return;

        const amount = hState.debt;
        if (state.stats.savings < amount) {
          state.pushToast(`余额不足 ¥${amount.toLocaleString()}，先去上班凑齐欠款吧`, 'warn');
          return;
        }

        const nextStats = { ...state.stats, savings: state.stats.savings - amount };
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        h.debt = 0;
        h.weeksSinceContact = 0;
        h.heart = Math.min(100, h.heart + 6);
        h.guard = Math.max(0, h.guard - 10);
        h.currentMood = 'happy';

        const now = formatSlotLabel(state.week, state.timeSlot);
        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          {
            id: `repay_${Date.now()}`,
            sender: 'player',
            text: '上次借你的钱还你啦，谢谢你当时救急！',
            time: now,
            cardType: 'transfer_out',
            cardTitle: '微信转账 · 还清借款',
            cardAmount: amount,
          },
          {
            id: `repay_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: '收到啦～有借有还最让人安心了。',
            time: now,
            heartDelta: 6,
          },
        ];

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: [
            {
              id: `sms_repay_${Date.now()}`,
              time: now,
              title: `还清 ${HEROINES[heroineId].name} 借款`,
              amount: -amount,
              balance: nextStats.savings,
            },
            ...state.bankSms,
          ].slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text: `已还清 ${HEROINES[heroineId].name} ¥${amount.toLocaleString()}！心动 +6，戒心 -10`,
            tone: 'success',
          },
        });
      },

      requestBorrowFixed: (heroineId, requestedAmount, style) => {
        const state = get();
        const hState = state.heroines[heroineId];
        if (!hState || !hState.met || hState.stage === 'blocked') return;

        const res = evaluateBorrowMoneyGate({
          heroineId,
          hState,
          requestedAmount,
          style,
          eq: state.stats.eq,
        });

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        const now = formatSlotLabel(state.week, state.timeSlot);

        h.weeksSinceContact = 0;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;
        if (h.guard >= 85) h.stage = 'blocked';

        const playerLine =
          style === 'sincere'
            ? `不好意思开口，这周临时周转不过来，能不能先借 ¥${requestedAmount.toLocaleString()}？发薪立刻还你。`
            : style === 'humor'
              ? `江湖救急！工资晚发两天，能不能先赞助 ¥${requestedAmount.toLocaleString()} 救命，下周请你吃大餐～`
              : `手头有点紧，你先转我 ¥${requestedAmount.toLocaleString()} 应急呗。`;

        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          { id: `br_p_${Date.now()}`, sender: 'player', text: playerLine, time: now },
          {
            id: `br_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.replyText,
            time: now,
            heartDelta: res.heartDelta,
          },
        ];

        if (res.approved && res.transferAmount > 0) {
          nextStats.savings += res.transferAmount;
          h.debt += res.transferAmount;
          newMsgs.push({
            id: `br_card_${Date.now() + 2}`,
            sender: 'heroine',
            text: `${HEROINES[heroineId].name}向你转账`,
            time: now,
            cardType: 'transfer_in',
            cardTitle: '微信转账 · 已收款入账',
            cardAmount: res.transferAmount,
          });
          nextSms.unshift({
            id: `sms_br_${Date.now()}`,
            time: now,
            title: `${HEROINES[heroineId].name} 微信转账（借款）`,
            amount: res.transferAmount,
            balance: nextStats.savings,
          });
        }

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text: res.approved
              ? `借钱成功！收到 ${HEROINES[heroineId].name} 转账 +¥${res.transferAmount.toLocaleString()}`
              : `借钱被拒！${HEROINES[heroineId].name}戒心 +${res.guardDelta}`,
            tone: res.approved ? 'success' : 'warn',
          },
        });
      },

      orderFoodDelivery: (heroineId, itemId) => {
        const state = get();
        const hState = state.heroines[heroineId];
        const item = DELIVERY_MENU.find((i) => i.id === itemId);
        if (!hState || !item) return;

        const res = evaluateFoodDeliveryGate(heroineId, hState, item, state.stats.savings);
        if (!res.allowed) {
          state.pushToast(res.reason ?? '无法下单外卖', 'warn');
          return;
        }

        const nextStats = { ...state.stats, savings: state.stats.savings - item.price };
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const h = nextHeroines[heroineId];
        h.weeksSinceContact = 0;
        h.weeklyDeliveryCount += 1;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;

        const now = formatSlotLabel(state.week, state.timeSlot);
        const hDef = HEROINES[heroineId];
        const order: DeliveryOrder = {
          id: `mt_${Date.now()}`,
          heroineId,
          heroineName: hDef.name,
          address: hDef.deliveryAddress,
          itemName: item.name,
          price: item.price,
          time: now,
          status: '已送达',
        };

        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          {
            id: `dlv_p_${Date.now()}`,
            sender: 'player',
            text: `给你点了一份「${item.name}」，骑手正送往：${hDef.deliveryAddress}`,
            time: now,
            cardType: 'delivery',
            cardTitle: `美团外卖 · ${item.shopName}`,
            cardAmount: item.price,
          },
          {
            id: `dlv_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.replyText,
            time: now,
            heartDelta: res.heartDelta,
          },
        ];

        set({
          stats: nextStats,
          heroines: nextHeroines,
          deliveryOrders: [order, ...state.deliveryOrders].slice(0, 20),
          bankSms: [
            {
              id: `sms_mt_${Date.now()}`,
              time: now,
              title: `美团外卖（送给${hDef.name}）：${item.name}`,
              amount: -item.price,
              balance: nextStats.savings,
            },
            ...state.bankSms,
          ].slice(0, 30),
          wechatChats: { ...state.wechatChats, [heroineId]: newMsgs },
          toast: {
            id: Date.now(),
            text: `美团外卖已送达 ${hDef.name}！心动 +${res.heartDelta}，戒心 ${res.guardDelta}`,
            tone: 'success',
          },
        });
      },

      likeMoment: (momentId) => {
        const state = get();
        const target = state.moments.find((m) => m.id === momentId);
        if (!target || target.liked) return;
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>;
        const isMom = target.authorName === '老妈';
        if (!isMom) {
          const h = nextHeroines[target.heroineId];
          if (!h || !h.met) return;
          h.heart = Math.min(100, h.heart + target.likeHeartBonus);
        }
        set({
          heroines: nextHeroines,
          moments: state.moments.map((m) => (m.id === momentId ? { ...m, liked: true } : m)),
          toast: {
            id: Date.now(),
            text: isMom
              ? '点赞了老妈的朋友圈，老妈开心得发了个微笑表情'
              : `点赞了 ${target.authorName} 的朋友圈，心动 +${target.likeHeartBonus}`,
            tone: 'success',
          },
        });
      },

      buyStockShares: (stockId, shares) => {
        const state = get();
        const market = state.stockMarket ?? createInitialStockMarket();
        const holdings = state.stockHoldings ?? {};
        const stock = market.stocks.find((s) => s.id === stockId);
        if (!stock) return;

        const res = buyStock(state.stats.savings, holdings, stock, shares);
        if (!res.ok) {
          state.pushToast(res.reason ?? '买入失败', 'warn');
          return;
        }

        const now = formatSlotLabel(state.week, state.timeSlot);
        set({
          stats: { ...state.stats, savings: res.savings },
          stockMarket: market,
          stockHoldings: res.holdings,
          bankSms: [
            {
              id: `sms_stock_buy_${Date.now()}`,
              time: now,
              title: `买入股票 ${stock.name}（${shares}股）`,
              amount: -res.cost,
              balance: res.savings,
            },
            ...state.bankSms,
          ].slice(0, 30),
          toast: {
            id: Date.now(),
            text: `买入「${stock.name}」${shares} 股成功，花费 ¥${res.cost.toLocaleString()}`,
            tone: 'success',
          },
        });
      },

      sellStockShares: (stockId, shares) => {
        const state = get();
        const market = state.stockMarket ?? createInitialStockMarket();
        const holdings = state.stockHoldings ?? {};
        const stock = market.stocks.find((s) => s.id === stockId);
        if (!stock) return;

        const res = sellStock(state.stats.savings, holdings, stock, shares);
        if (!res.ok) {
          state.pushToast(res.reason ?? '卖出失败', 'warn');
          return;
        }

        const now = formatSlotLabel(state.week, state.timeSlot);
        const pnlText =
          res.realizedPnl >= 0
            ? `盈利 +¥${res.realizedPnl.toLocaleString()}`
            : `亏损 -¥${Math.abs(res.realizedPnl).toLocaleString()}`;

        set({
          stats: { ...state.stats, savings: res.savings },
          stockMarket: market,
          stockHoldings: res.holdings,
          bankSms: [
            {
              id: `sms_stock_sell_${Date.now()}`,
              time: now,
              title: `卖出股票 ${stock.name}（${shares}股 · ${pnlText}）`,
              amount: res.proceeds,
              balance: res.savings,
            },
            ...state.bankSms,
          ].slice(0, 30),
          toast: {
            id: Date.now(),
            text: `卖出「${stock.name}」${shares} 股，回款 ¥${res.proceeds.toLocaleString()}（${pnlText}）`,
            tone: res.realizedPnl >= 0 ? 'success' : 'warn',
          },
        });
      },

      refreshStockMarket: () => {
        const state = get();
        const curSlotKey = getSlotKey(state.week, state.timeSlot);
        if (!canManualRefreshStock(state.lastManualStockRefreshSlot, curSlotKey)) {
          state.pushToast('本时段已手动刷新过行情，推进到下一时段后行情会自动更新！', 'warn');
          return;
        }
        const nextMarket = stepStockMarket(state.stockMarket ?? createInitialStockMarket());
        set({
          stockMarket: nextMarket,
          lastManualStockRefreshSlot: curSlotKey,
          toast: {
            id: Date.now(),
            text: `第 ${nextMarket.day} 个交易日行情已刷新！`,
            tone: 'info',
          },
        });
      },
    };
  },
  {
    name: 'xiangqin-simulator-save-v3-reboot',
    partialize: (state) => ({
      started: state.started,
      protagonistId: state.protagonistId,
      week: state.week,
      weekday: state.weekday,
      timeSlot: state.timeSlot,
      locationId: state.locationId,
      committedHeroineId: state.committedHeroineId,
      stats: state.stats,
      heroines: state.heroines,
      currentNodeId: state.currentNodeId,
      currentBeatIndex: state.currentBeatIndex,
      unlockedNodeIds: state.unlockedNodeIds,
      unlockedEndingIds: state.unlockedEndingIds,
      nodeSnapshots: state.nodeSnapshots,
      flags: state.flags,
      friendRequests: state.friendRequests,
      appointments: state.appointments,
      usedQuickReplyIds: state.usedQuickReplyIds,
      usedMomReplyIds: state.usedMomReplyIds,
      momMessages: state.momMessages,
      unreadMomCount: state.unreadMomCount,
      lastManualStockRefreshSlot: state.lastManualStockRefreshSlot,
      wechatChats: state.wechatChats,
      unreadWechatIds: state.unreadWechatIds,
      moments: state.moments,
      bankSms: state.bankSms,
      deliveryOrders: state.deliveryOrders,
      stockMarket: state.stockMarket,
      stockHoldings: state.stockHoldings,
      aiTurnsByNode: state.aiTurnsByNode,
      muted: state.muted,
    }),
  },
);
