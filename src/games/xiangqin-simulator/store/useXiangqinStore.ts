import { createPersistedStore } from './miniStore';
import { CITY_LOCATIONS } from '../data/cityMap';
import { DELIVERY_MENU } from '../data/deliveryMenu';
import { HEROINE_LIST, HEROINES } from '../data/heroines';
import { PROTAGONISTS } from '../data/protagonists';
import { STORY_NODES } from '../data/storyTree';
import { INITIAL_MOMENTS, WECHAT_OPENERS, WECHAT_QUICK_REPLIES } from '../data/wechatScripts';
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
  DeliveryOrder,
  HeroineId,
  HeroineState,
  MomentPost,
  MoodType,
  NodeSnapshot,
  PendingTransition,
  PlayerStats,
  ProtagonistId,
  StockHolding,
  StockMarketState,
  WeChatMessage,
} from '../types';

export interface ToastNotice {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'warn';
}

function createInitialHeroines(): Record<HeroineId, HeroineState> {
  const result = {} as Record<HeroineId, HeroineState>;
  for (const h of HEROINE_LIST) {
    const isZhou = h.id === 'zhou_wanning';
    result[h.id] = {
      id: h.id,
      met: isZhou, // 开局节点 m1_hometown_wechat 通过老家亲戚推送名片先认识周晚宁，其余6人随剧情依次解锁
      offlineMet: false,
      addressUnlocked: false,
      stage: isZhou ? 'online_chat' : 'stranger',
      heart: isZhou ? 22 : 12,
      guard: isZhou ? 42 : 55,
      awkward: 10,
      currentMood: 'neutral',
      currentLocation: h.preferredLocations[0] ?? 'cafe',
      intelRevealed: false,
      cohabiting: false,
      married: false,
      debt: 0,
      weeklyDeliveryCount: 0,
      weeksSinceContact: 0,
      memoryNotes: [],
    };
  }
  return result;
}

function createInitialWeChat(): Record<HeroineId, WeChatMessage[]> {
  const result = {} as Record<HeroineId, WeChatMessage[]>;
  for (const h of HEROINE_LIST) {
    const opener = WECHAT_OPENERS[h.id];
    result[h.id] = [
      {
        id: `init_${h.id}`,
        sender: 'heroine',
        text: opener.text,
        time: '12:30',
        audioKey: opener.audioKey,
      },
    ];
  }
  return result;
}

function formatClock(week: number, weekday: number): string {
  const names = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  return `第${week}周 ${names[(weekday - 1) % 7]}`;
}

function buildSnapshot(
  nodeId: string,
  protagonistId: ProtagonistId,
  week: number,
  weekday: number,
  committedHeroineId: HeroineId | null,
  stats: PlayerStats,
  heroines: Record<HeroineId, HeroineState>,
  flags: string[],
): NodeSnapshot {
  return {
    nodeId,
    savedAt: formatClock(week, weekday),
    protagonistId,
    week,
    weekday,
    committedHeroineId,
    stats: JSON.parse(JSON.stringify(stats)),
    heroines: JSON.parse(JSON.stringify(heroines)),
    flags: [...flags],
  };
}

function applyWeeklyMaintenance(
  heroines: Record<HeroineId, HeroineState>,
): { decayNotice?: string } {
  let decayNotice: string | undefined;
  for (const h of Object.values(heroines)) {
    h.weeklyDeliveryCount = 0;
    if (h.id === 'zhou_wanning' && h.met && !h.cohabiting && !h.married && h.stage !== 'blocked') {
      h.weeksSinceContact += 1;
      if (h.weeksSinceContact >= 2) {
        h.heart = Math.max(0, h.heart - 4);
        h.guard = Math.min(100, h.guard + 4);
        decayNotice = '异地冷淡提醒：超过两周未联系周晚宁（心动 -4，戒心 +4）';
      }
    }
  }
  return { decayNotice };
}

export interface XiangqinState {
  started: boolean;
  protagonistId: ProtagonistId;
  week: number;
  weekday: number; // 1-7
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

  // Story progression & 《完蛋》 branch tree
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

  // Weekday work & life actions
  performWeekdayAction: (
    action: 'work' | 'overtime' | 'sideGig' | 'freelanceRisk' | 'studyEq' | 'gymStyle' | 'rest',
  ) => void;
  upgradeHousing: () => void;
  revealHeroineIntel: (heroineId: HeroineId) => void;

  // City Map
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
  const startNodeId = 'm1_hometown_wechat';
  const initFlags = ['met_zhou_wanning'];
  return {
    started: true,
    protagonistId,
    week: 1,
    weekday: 1,
    locationId: 'home' as CityLocationId,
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
      [startNodeId]: buildSnapshot(startNodeId, protagonistId, 1, 1, null, stats, heroines, initFlags),
    },
    flags: initFlags,
    wechatChats: createInitialWeChat(),
    unreadWechatIds: ['zhou_wanning'] as HeroineId[],
    moments: INITIAL_MOMENTS.map((m) => ({ ...m })),
    bankSms: [
      {
        id: 'sms_init',
        time: formatClock(1, 1),
        title: `开户初始资产（${proto.name}）`,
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
    const enterTargetNode = (
      targetNodeId: string,
      overrides?: Partial<
        Pick<
          XiangqinState,
          'stats' | 'heroines' | 'flags' | 'unreadWechatIds' | 'bankSms' | 'committedHeroineId'
        >
      >,
    ) => {
      const state = get();
      const targetNode = STORY_NODES[targetNodeId];
      if (!targetNode) return;

      const nextStats = overrides?.stats ?? { ...state.stats };
      const nextHeroines =
        overrides?.heroines ??
        (JSON.parse(JSON.stringify(state.heroines)) as Record<HeroineId, HeroineState>);
      const nextFlags = overrides?.flags ? [...overrides.flags] : [...state.flags];
      const nextUnread = overrides?.unreadWechatIds
        ? [...overrides.unreadWechatIds]
        : [...state.unreadWechatIds];
      const nextSms = overrides?.bankSms ? [...overrides.bankSms] : [...state.bankSms];
      const nextCommitted =
        overrides?.committedHeroineId !== undefined
          ? overrides.committedHeroineId
          : state.committedHeroineId;

      if (targetNode.onEnterFlag && !nextFlags.includes(targetNode.onEnterFlag)) {
        nextFlags.push(targetNode.onEnterFlag);
      }
      if (targetNode.onEnterMetHeroine) {
        const mh = nextHeroines[targetNode.onEnterMetHeroine];
        if (mh && !mh.met) {
          mh.met = true;
          if (mh.stage === 'stranger') {
            mh.stage = HEROINES[targetNode.onEnterMetHeroine].requiresChatBeforeMeet
              ? 'online_chat'
              : 'icebreak';
          }
          if (!nextUnread.includes(targetNode.onEnterMetHeroine)) {
            nextUnread.push(targetNode.onEnterMetHeroine);
          }
        }
      }
      if (targetNode.onEnterOfflineMetHeroine) {
        const oh = nextHeroines[targetNode.onEnterOfflineMetHeroine];
        if (oh) {
          oh.met = true;
          oh.offlineMet = true;
          if (oh.stage === 'stranger' || oh.stage === 'online_chat') oh.stage = 'icebreak';
        }
      }
      if (targetNode.onEnterUnlockAddressHeroine) {
        const ah = nextHeroines[targetNode.onEnterUnlockAddressHeroine];
        if (ah) ah.addressUnlocked = true;
      }
      if (targetNode.isEnding && targetNode.endingType === 'HE' && targetNode.heroineId) {
        const eh = nextHeroines[targetNode.heroineId];
        if (eh) {
          eh.married = true;
          eh.stage = 'married';
        }
      }

      // 推进 1 天时间并刷新大A行情
      let nextWeek = state.week;
      let nextWeekday = state.weekday + 1;
      let decayNotice: string | undefined;
      if (nextWeekday > 7) {
        nextWeekday = 1;
        nextWeek += 1;
        decayNotice = applyWeeklyMaintenance(nextHeroines).decayNotice;
      }

      const nextMarket = stepStockMarket(state.stockMarket ?? createInitialStockMarket());

      const unlockedNodeIds = state.unlockedNodeIds.includes(targetNodeId)
        ? state.unlockedNodeIds
        : [...state.unlockedNodeIds, targetNodeId];

      const unlockedEndingIds =
        targetNode.isEnding && !state.unlockedEndingIds.includes(targetNodeId)
          ? [...state.unlockedEndingIds, targetNodeId]
          : state.unlockedEndingIds;

      const nextSnapshots = {
        ...state.nodeSnapshots,
        [targetNodeId]: buildSnapshot(
          targetNodeId,
          state.protagonistId,
          nextWeek,
          nextWeekday,
          nextCommitted,
          nextStats,
          nextHeroines,
          nextFlags,
        ),
      };

      set({
        week: nextWeek,
        weekday: nextWeekday,
        locationId: targetNode.locationId,
        committedHeroineId: nextCommitted,
        stats: nextStats,
        heroines: nextHeroines,
        currentNodeId: targetNodeId,
        currentBeatIndex: 0,
        pendingTransition: null,
        replayOnlyMode: false,
        unlockedNodeIds,
        unlockedEndingIds,
        nodeSnapshots: nextSnapshots,
        flags: nextFlags,
        unreadWechatIds: nextUnread,
        bankSms: nextSms.slice(0, 30),
        stockMarket: nextMarket,
        customStageDialogue: null,
        ...(decayNotice ? { toast: { id: Date.now(), text: decayNotice, tone: 'warn' } } : {}),
      });

      const firstBeat = targetNode.beats[0];
      if (firstBeat?.audioKey) {
        voicePlayer.play(firstBeat.audioKey);
      }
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
        if (node?.beats[0]?.audioKey) {
          voicePlayer.play(node.beats[0].audioKey);
        }
      },

      resetToProtagonistSelect: () => {
        voicePlayer.stop();
        set({ started: false, pendingTransition: null });
      },

      setMuted: (muted) => {
        voicePlayer.setMuted(muted);
        set({ muted });
      },

      dismissToast: () => set({ toast: null }),

      pushToast: (text, tone = 'info') => set({ toast: { id: Date.now(), text, tone } }),

      advanceBeat: () => {
        const { currentNodeId, currentBeatIndex, pendingTransition } = get();

        // 若正在播放选项后的即时反应节拍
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
            enterTargetNode(pendingTransition.targetNodeId);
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

        const targetNodeRaw = STORY_NODES[choice.nextNodeId];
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
          state.pushToast(gate.reason ?? '门禁条件未满足，无法选择该项', 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const nextFlags = [...state.flags];
        const nextSms = [...state.bankSms];
        const nextUnread = [...state.unreadWechatIds];
        let nextCommitted = state.committedHeroineId;

        const eff = choice.effects;
        if (choice.costSavings && !(eff && eff.savingsDelta !== undefined)) {
          nextStats.savings = Math.max(0, nextStats.savings - choice.costSavings);
        }

        if (eff) {
          if (eff.savingsDelta) {
            nextStats.savings = Math.max(0, nextStats.savings + eff.savingsDelta);
          }
          if (eff.eqDelta) nextStats.eq = Math.max(0, nextStats.eq + eff.eqDelta);
          if (eff.humorDelta) nextStats.humor = Math.max(0, nextStats.humor + eff.humorDelta);
          if (eff.insightDelta) nextStats.insight = Math.max(0, nextStats.insight + eff.insightDelta);
          if (eff.styleDelta) nextStats.style = Math.max(0, nextStats.style + eff.styleDelta);
          if (eff.energyDelta) {
            nextStats.energy = Math.max(0, Math.min(100, nextStats.energy + eff.energyDelta));
          }
          if (eff.unlockFlag && !nextFlags.includes(eff.unlockFlag)) {
            nextFlags.push(eff.unlockFlag);
          }
          if (eff.triggerSmsTitle && eff.triggerSmsAmount !== undefined) {
            nextSms.unshift({
              id: `sms_${Date.now()}`,
              time: formatClock(state.week, state.weekday),
              title: eff.triggerSmsTitle,
              amount: eff.triggerSmsAmount,
              balance: nextStats.savings,
            });
          }

          if (eff.markMetHeroine) {
            const mh = nextHeroines[eff.markMetHeroine];
            if (mh && !mh.met) {
              mh.met = true;
              if (mh.stage === 'stranger') mh.stage = 'online_chat';
              if (!nextUnread.includes(eff.markMetHeroine)) nextUnread.push(eff.markMetHeroine);
            }
          }
          if (eff.markOfflineMetHeroine) {
            const oh = nextHeroines[eff.markOfflineMetHeroine];
            if (oh) {
              oh.met = true;
              oh.offlineMet = true;
              if (oh.stage === 'stranger' || oh.stage === 'online_chat') oh.stage = 'icebreak';
            }
          }
          if (eff.unlockAddressHeroine) {
            const ah = nextHeroines[eff.unlockAddressHeroine];
            if (ah) ah.addressUnlocked = true;
          }
          if (eff.commitHeroine) {
            nextCommitted = eff.commitHeroine;
            const ch = nextHeroines[eff.commitHeroine];
            if (ch) ch.cohabiting = true;
          }

          const targetHId = eff.targetHeroineId ?? node.heroineId;
          if (targetHId) {
            const h = nextHeroines[targetHId];
            if (h) {
              h.weeksSinceContact = 0;
              if (eff.heartDelta) h.heart = Math.max(0, Math.min(100, h.heart + eff.heartDelta));
              if (eff.guardDelta) h.guard = Math.max(0, Math.min(100, h.guard + eff.guardDelta));
              if (eff.awkwardDelta) h.awkward = Math.max(0, Math.min(100, h.awkward + eff.awkwardDelta));
              if (eff.stageChange && canTransitionStage(h.stage, eff.stageChange)) {
                h.stage = eff.stageChange;
                if (eff.stageChange === 'cohabiting') h.cohabiting = true;
                if (eff.stageChange === 'married') h.married = true;
              }
              if (eff.memoryNote) h.memoryNotes.push(eff.memoryNote);
              if (h.guard >= 85) h.stage = 'blocked';
            }
          }
        }

        let targetNodeId = choice.nextNodeId;
        const activeHId = eff?.targetHeroineId ?? node.heroineId;
        if (activeHId && nextHeroines[activeHId]?.guard >= 85 && targetNodeId !== 'ending_be_blocked') {
          targetNodeId = 'ending_be_blocked';
        }

        const targetNode = STORY_NODES[targetNodeId];
        if (!targetNode) return;

        // 若选项配有当场反应节拍，先停留在当前场景播完反应台词再转场
        if (choice.reactionBeats && choice.reactionBeats.length > 0 && targetNodeId === choice.nextNodeId) {
          set({
            committedHeroineId: nextCommitted,
            stats: nextStats,
            heroines: nextHeroines,
            flags: nextFlags,
            unreadWechatIds: nextUnread,
            bankSms: nextSms.slice(0, 30),
            customStageDialogue: null,
            pendingTransition: {
              targetNodeId,
              reactionBeats: choice.reactionBeats,
              beatIndex: 0,
            },
          });
          const firstReaction = choice.reactionBeats[0];
          if (firstReaction?.audioKey) voicePlayer.play(firstReaction.audioKey);
          return;
        }

        enterTargetNode(targetNodeId, {
          stats: nextStats,
          heroines: nextHeroines,
          flags: nextFlags,
          unreadWechatIds: nextUnread,
          bankSms: nextSms,
          committedHeroineId: nextCommitted,
        });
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
        overrideBranchTag,
        memoryNote,
      }) => {
        const state = get();
        const node = STORY_NODES[state.currentNodeId];
        const usedTurns = state.aiTurnsByNode[state.currentNodeId] ?? 0;
        if (usedTurns >= MAX_AI_TURNS_PER_NODE) {
          state.pushToast(`当前节点 AI 自由对话已达上限（${MAX_AI_TURNS_PER_NODE}轮），请选择剧情选项推进`, 'warn');
          return;
        }

        const nextStats = { ...state.stats };
        const nextSms = [...state.bankSms];
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        if (h) {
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
              time: formatClock(state.week, state.weekday),
              title: `${HEROINES[heroineId].name} 微信转账入账（借款）`,
              amount: moneyTransfer,
              balance: nextStats.savings,
            });
          }
          if (memoryNote) h.memoryNotes.push(memoryNote);
          if (h.guard >= 85) h.stage = 'blocked';
        }

        const nextAiTurns = {
          ...state.aiTurnsByNode,
          [state.currentNodeId]: usedTurns + 1,
        };

        const overrideNodeId =
          overrideBranchTag && node?.aiOverrideRoutes?.[overrideBranchTag]
            ? node.aiOverrideRoutes[overrideBranchTag]
            : undefined;

        if (overrideNodeId && STORY_NODES[overrideNodeId]) {
          const target = STORY_NODES[overrideNodeId];
          const unlockedNodeIds = state.unlockedNodeIds.includes(overrideNodeId)
            ? state.unlockedNodeIds
            : [...state.unlockedNodeIds, overrideNodeId];
          const unlockedEndingIds =
            target.isEnding && !state.unlockedEndingIds.includes(overrideNodeId)
              ? [...state.unlockedEndingIds, overrideNodeId]
              : state.unlockedEndingIds;

          set({
            stats: nextStats,
            heroines: nextHeroines,
            bankSms: nextSms.slice(0, 30),
            aiTurnsByNode: nextAiTurns,
            currentNodeId: overrideNodeId,
            currentBeatIndex: 0,
            pendingTransition: null,
            locationId: target.locationId,
            unlockedNodeIds,
            unlockedEndingIds,
            customStageDialogue: {
              heroineId,
              speakerName: HEROINES[heroineId].name,
              text: reply,
              mood,
            },
            toast: {
              id: Date.now(),
              text: `AI 对话改写了剧情走向 → ${target.title}`,
              tone: 'success',
            },
          });
          return;
        }

        const extraTag =
          moneyTransfer > 0
            ? ` ｜ 收到转账 +¥${moneyTransfer.toLocaleString()}`
            : unlockAddress
              ? ' ｜ 已解锁外卖地址！'
              : '';

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          aiTurnsByNode: nextAiTurns,
          customStageDialogue: {
            heroineId,
            speakerName: HEROINES[heroineId].name,
            text: reply,
            mood,
          },
          toast: {
            id: Date.now(),
            text: `${HEROINES[heroineId].name}：心动 ${heartDelta >= 0 ? `+${heartDelta}` : heartDelta} / 戒心 ${guardDelta >= 0 ? `+${guardDelta}` : guardDelta}${extraTag}`,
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
          set({
            protagonistId: snap.protagonistId,
            week: snap.week,
            weekday: snap.weekday,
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
              text: `已回溯到「${node.title}」的存档快照，重新改写命运！`,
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

        const firstBeat = node.beats[0];
        if (firstBeat?.audioKey) voicePlayer.play(firstBeat.audioKey);
      },

      performWeekdayAction: (action) => {
        const state = get();
        const nextStats = { ...state.stats };
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const nextSms = [...state.bankSms];
        let msg = '';
        let tone: 'info' | 'success' | 'warn' = 'info';

        if (action !== 'rest' && nextStats.energy < 20) {
          state.pushToast('精力不足 20，先休息恢复状态再拼命吧！', 'warn');
          return;
        }

        if (action === 'work') {
          const dayPay = Math.round(nextStats.monthlySalary / 22);
          nextStats.savings += dayPay;
          nextStats.energy = Math.max(0, nextStats.energy - 20);
          msg = `踏实上班一天，入账 ¥${dayPay.toLocaleString()}`;
          tone = 'success';
          nextSms.unshift({
            id: `sms_${Date.now()}`,
            time: formatClock(state.week, state.weekday),
            title: '日常工作日薪入账',
            amount: dayPay,
            balance: nextStats.savings,
          });
        } else if (action === 'overtime') {
          const bonus = Math.round(nextStats.monthlySalary / 14) + 350;
          nextStats.savings += bonus;
          nextStats.energy = Math.max(0, nextStats.energy - 35);
          nextStats.insight += 1;
          msg = `996 狠命加班！额外拿加班绩效 ¥${bonus.toLocaleString()}，洞察 +1`;
          tone = 'success';
          nextSms.unshift({
            id: `sms_${Date.now()}`,
            time: formatClock(state.week, state.weekday),
            title: '加班绩效奖金',
            amount: bonus,
            balance: nextStats.savings,
          });
        } else if (action === 'sideGig') {
          const gig = 650 + nextStats.eq * 120;
          nextStats.savings += gig;
          nextStats.energy = Math.max(0, nextStats.energy - 25);
          msg = `下班跑外包副业赚了 ¥${gig.toLocaleString()}`;
          tone = 'success';
          nextSms.unshift({
            id: `sms_${Date.now()}`,
            time: formatClock(state.week, state.weekday),
            title: '副业接单结算',
            amount: gig,
            balance: nextStats.savings,
          });
        } else if (action === 'freelanceRisk') {
          nextStats.energy = Math.max(0, nextStats.energy - 30);
          const win = Math.random() > 0.38;
          if (win) {
            const big = 8500 + nextStats.humor * 800;
            nextStats.savings += big;
            msg = `高风险商单大获全胜！甲方爽快打款 ¥${big.toLocaleString()}`;
            tone = 'success';
            nextSms.unshift({
              id: `sms_${Date.now()}`,
              time: formatClock(state.week, state.weekday),
              title: '大额商业策划尾款',
              amount: big,
              balance: nextStats.savings,
            });
          } else {
            const loss = Math.min(nextStats.savings, 1800);
            nextStats.savings -= loss;
            msg = `踩坑遇到无良甲方拖欠尾款，倒贴差旅 ¥${loss.toLocaleString()}`;
            tone = 'warn';
            nextSms.unshift({
              id: `sms_${Date.now()}`,
              time: formatClock(state.week, state.weekday),
              title: '商单违约垫付损耗',
              amount: -loss,
              balance: nextStats.savings,
            });
          }
        } else if (action === 'studyEq') {
          const cost = 200;
          if (nextStats.savings < cost) {
            state.pushToast('存款不足 ¥200，无法报名社交沟通课', 'warn');
            return;
          }
          nextStats.savings -= cost;
          nextStats.energy = Math.max(0, nextStats.energy - 20);
          nextStats.eq += 1;
          nextStats.humor += 1;
          msg = '复盘社交话术与情绪管理（-¥200）：情商 +1，幽默 +1';
          tone = 'success';
        } else if (action === 'gymStyle') {
          const cost = 450;
          if (nextStats.savings < cost) {
            state.pushToast('存款不足 ¥450，无法添置穿搭行头', 'warn');
            return;
          }
          nextStats.savings -= cost;
          nextStats.energy = Math.max(0, nextStats.energy - 20);
          nextStats.style += 1;
          msg = '理发健身配新衬衫（-¥450）：形象穿搭 +1';
          tone = 'success';
        } else if (action === 'rest') {
          nextStats.energy = Math.min(100, nextStats.energy + 45);
          msg = '早睡调休一天，精力恢复 +45';
          tone = 'info';
        }

        let nextWeek = state.week;
        let nextWeekday = state.weekday + 1;
        if (nextWeekday > 7) {
          nextWeekday = 1;
          nextWeek += 1;
          const weeklyDeduction = Math.round((nextStats.monthlyRent + nextStats.livingCost) / 4);
          nextStats.savings = Math.max(0, nextStats.savings - weeklyDeduction);
          nextSms.unshift({
            id: `sms_rent_${Date.now()}`,
            time: formatClock(nextWeek, 1),
            title: '周度房租与日常开销自动扣款',
            amount: -weeklyDeduction,
            balance: nextStats.savings,
          });
          const { decayNotice } = applyWeeklyMaintenance(nextHeroines);
          if (decayNotice) msg += ` ｜ ${decayNotice}`;

          if (state.protagonistId === 'gu_chengze' && nextStats.familyDeadlineWeeks > 0) {
            nextStats.familyDeadlineWeeks -= 1;
            if (nextStats.familyDeadlineWeeks === 0 && !nextStats.cardFrozen) {
              nextStats.cardFrozen = true;
              nextStats.savings = Math.min(nextStats.savings, 5000);
              msg += ' ｜ 警告：家族期限已到，银行卡已被冻结！';
              tone = 'warn';
            }
          }
        }

        set({
          week: nextWeek,
          weekday: nextWeekday,
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          stockMarket: stepStockMarket(state.stockMarket ?? createInitialStockMarket()),
          toast: { id: Date.now(), text: msg, tone },
        });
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
          3: '江景两居室（适合同居）',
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
              time: formatClock(state.week, state.weekday),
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
          state.pushToast('红娘情报透视次数已用完', 'warn');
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
            text: `已看破「${HEROINES[heroineId].name}」的核心雷区与攻略钥匙！`,
            tone: 'success',
          },
        });
      },

      travelToLocation: (locationId) => {
        const loc = CITY_LOCATIONS[locationId];
        const state = get();
        set({ locationId });

        const matchingNode = Object.values(STORY_NODES).find(
          (n) => n.locationId === locationId && state.unlockedNodeIds.includes(n.id),
        );
        if (matchingNode && locationId !== 'office' && locationId !== 'home') {
          state.pushToast(`已抵达「${loc.name}」，可继续约会或在分支图切换该场景片段`, 'info');
        } else {
          state.pushToast(`已抵达「${loc.name}」`, 'info');
        }
      },

      markWechatRead: (heroineId) => {
        set((s) => ({
          unreadWechatIds: s.unreadWechatIds.filter((id) => id !== heroineId),
        }));
      },

      sendQuickWechatReply: (heroineId, replyId) => {
        const state = get();
        const list = WECHAT_QUICK_REPLIES[heroineId] ?? [];
        const item = list.find((r) => r.id === replyId);
        if (!item) return;

        if (item.condition?.minEq && state.stats.eq < item.condition.minEq) {
          state.pushToast(`该高情商回复需要情商 ≥ ${item.condition.minEq}`, 'warn');
          return;
        }

        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        if (!h || !h.met || h.stage === 'blocked') return;

        h.weeksSinceContact = 0;
        h.heart = Math.max(0, Math.min(100, h.heart + item.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + item.guardDelta));
        h.currentMood = item.mood;
        if (item.unlockAddress) h.addressUnlocked = true;
        if (h.guard >= 85) h.stage = 'blocked';

        const now = formatClock(state.week, state.weekday);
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

        const unlockedNodeIds =
          item.unlockNodeId && !state.unlockedNodeIds.includes(item.unlockNodeId)
            ? [...state.unlockedNodeIds, item.unlockNodeId]
            : state.unlockedNodeIds;

        const addrTag = item.unlockAddress ? ' ｜ 已获得收货地址（可点美团外卖）！' : '';
        set({
          heroines: nextHeroines,
          wechatChats: { ...state.wechatChats, [heroineId]: updatedChat },
          unlockedNodeIds,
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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        const now = formatClock(state.week, state.weekday);
        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          { id: `p_${Date.now()}`, sender: 'player', text: userText, time: now },
          {
            id: `h_${Date.now() + 1}`,
            sender: 'heroine',
            text: res.reply,
            time: now,
            heartDelta: res.heartDelta,
          },
        ];

        if (h) {
          h.weeksSinceContact = 0;
          h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
          h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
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

        const extra =
          res.moneyTransfer && res.moneyTransfer > 0
            ? ` ｜ 收到微信转账 +¥${res.moneyTransfer.toLocaleString()}`
            : res.unlockAddress
              ? ' ｜ 已拿到她的外卖地址！'
              : '';

        set({
          stats: nextStats,
          heroines: nextHeroines,
          bankSms: nextSms.slice(0, 30),
          wechatChats: {
            ...state.wechatChats,
            [heroineId]: newMsgs,
          },
          toast: {
            id: Date.now(),
            text: `${HEROINES[heroineId].name}：心动 ${res.heartDelta >= 0 ? `+${res.heartDelta}` : res.heartDelta} / 戒心 ${res.guardDelta >= 0 ? `+${res.guardDelta}` : res.guardDelta}${extra}`,
            tone: res.heartDelta >= 0 ? 'success' : 'warn',
          },
        });
      },

      sendRedPacket: (heroineId, amount, note) => {
        const state = get();
        const hState = state.heroines[heroineId];
        if (!hState) return;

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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        const now = formatClock(state.week, state.weekday);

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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        const now = formatClock(state.week, state.weekday);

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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        h.debt = 0;
        h.weeksSinceContact = 0;
        h.heart = Math.min(100, h.heart + 6);
        h.guard = Math.max(0, h.guard - 10);
        h.currentMood = 'happy';

        const now = formatClock(state.week, state.weekday);
        const prevChat = state.wechatChats[heroineId] ?? [];
        const newMsgs: WeChatMessage[] = [
          ...prevChat,
          {
            id: `repay_${Date.now()}`,
            sender: 'player',
            text: '上次借你的钱连同心意一并还你啦，谢谢你当时帮我！',
            time: now,
            cardType: 'transfer_out',
            cardTitle: '微信转账 · 还清借款',
            cardAmount: amount,
          },
          {
            id: `repay_h_${Date.now() + 1}`,
            sender: 'heroine',
            text: '收到啦～有借有还最让人安心了，以后遇到事也别一个人硬扛着。',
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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        const now = formatClock(state.week, state.weekday);

        h.weeksSinceContact = 0;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;
        if (h.guard >= 85) h.stage = 'blocked';

        const playerLine =
          style === 'sincere'
            ? `不好意思开口，这周临时出了点急事手头紧，能不能先周转 ¥${requestedAmount.toLocaleString()}？发工资立刻还你。`
            : style === 'humor'
              ? `救急救急！老板发薪晚了两天，富婆姐姐能不能先赞助 ¥${requestedAmount.toLocaleString()} 救命，下周请你吃大餐抵息～`
              : `最近手头实在紧，你先转我 ¥${requestedAmount.toLocaleString()} 应应急呗，咱俩谁跟谁啊。`;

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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[heroineId];
        h.weeksSinceContact = 0;
        h.weeklyDeliveryCount += 1;
        h.heart = Math.max(0, Math.min(100, h.heart + res.heartDelta));
        h.guard = Math.max(0, Math.min(100, h.guard + res.guardDelta));
        h.currentMood = res.mood;

        const now = formatClock(state.week, state.weekday);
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
        const nextHeroines = JSON.parse(JSON.stringify(state.heroines)) as Record<
          HeroineId,
          HeroineState
        >;
        const h = nextHeroines[target.heroineId];
        if (h) {
          h.heart = Math.min(100, h.heart + target.likeHeartBonus);
        }
        set({
          heroines: nextHeroines,
          moments: state.moments.map((m) => (m.id === momentId ? { ...m, liked: true } : m)),
          toast: {
            id: Date.now(),
            text: `点赞了 ${target.authorName} 的朋友圈，心动 +${target.likeHeartBonus}`,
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

        const now = formatClock(state.week, state.weekday);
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

        const now = formatClock(state.week, state.weekday);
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
        const nextMarket = stepStockMarket(state.stockMarket ?? createInitialStockMarket());
        set({
          stockMarket: nextMarket,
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
    name: 'xiangqin-simulator-save-v2',
    partialize: (state) => ({
      started: state.started,
      protagonistId: state.protagonistId,
      week: state.week,
      weekday: state.weekday,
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
