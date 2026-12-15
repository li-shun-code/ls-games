import { HEROINES } from '../data/heroines';
import type {
  CityLocationId,
  DateAppointment,
  FriendRequest,
  HeroineId,
  HeroineState,
  TimeSlot,
  WeChatStage,
  WorkweekStrategy,
} from '../types';

export const TOTAL_GAME_WEEKS = 8;

export const SLOT_ORDER: TimeSlot[] = [
  'workweek',
  'wed_night',
  'sat_day',
  'sat_night',
  'sun_day',
];

export const FREE_SLOTS: Array<Exclude<TimeSlot, 'workweek'>> = [
  'wed_night',
  'sat_day',
  'sat_night',
  'sun_day',
];

export const SLOT_LABELS: Record<TimeSlot, string> = {
  workweek: '工作日（周一~周五）',
  wed_night: '周三晚',
  sat_day: '周六白天',
  sat_night: '周六晚上',
  sun_day: '周日白天',
};

export function formatSlotClock(week: number, slot: TimeSlot): string {
  return `第${week}周 · ${SLOT_LABELS[slot]}`;
}

export const formatSlotLabel = formatSlotClock;

export function getSlotKey(week: number, slot: TimeSlot): string {
  return `W${week}-${slot}`;
}

export function getNextTimeSlot(
  week: number,
  slot: TimeSlot,
): {
  week: number;
  slot: TimeSlot;
  weekWrapped: boolean;
  gameFinished: boolean;
} {
  const idx = SLOT_ORDER.indexOf(slot);
  if (idx < 0 || idx === SLOT_ORDER.length - 1) {
    if (week >= TOTAL_GAME_WEEKS) {
      return { week: TOTAL_GAME_WEEKS, slot: 'sun_day', weekWrapped: false, gameFinished: true };
    }
    return { week: week + 1, slot: 'workweek', weekWrapped: true, gameFinished: false };
  }
  return {
    week,
    slot: SLOT_ORDER[idx + 1],
    weekWrapped: false,
    gameFinished: false,
  };
}

export function compareSlotTime(
  a: { week: number; slot: TimeSlot },
  b: { week: number; slot: TimeSlot },
): number {
  if (a.week !== b.week) return a.week - b.week;
  return SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot);
}

/** 判断 target 时段是否已经早于 current 时段（用于爽约判定） */
export function isSlotPast(
  target: { week: number; slot: TimeSlot },
  current: { week: number; slot: TimeSlot },
): boolean {
  return compareSlotTime(target, current) < 0;
}

export function resolveWorkweekStrategy(
  strategy: WorkweekStrategy,
  monthlySalary: number,
): {
  label: string;
  income: number;
  energyDelta: number;
  eqDelta: number;
  insightDelta: number;
  summary: string;
} {
  const weeklyBase = Math.round(monthlySalary / 4);
  if (strategy === 'overtime') {
    const income = Math.round(weeklyBase * 1.45) + 450;
    return {
      label: '拼命冲绩效',
      income,
      energyDelta: -30,
      eqDelta: 0,
      insightDelta: 1,
      summary: `连轴转赶完项目节点，本周实发 ¥${income.toLocaleString()}，洞察 +1，精力 -30`,
    };
  }
  if (strategy === 'afterwork_social') {
    const income = Math.round(weeklyBase * 0.95);
    return {
      label: '准点下班社交进修',
      income,
      energyDelta: -10,
      eqDelta: 1,
      insightDelta: 0,
      summary: `准点下班看书复盘聊生活，本周实发 ¥${income.toLocaleString()}，情商 +1，精力 -10`,
    };
  }
  return {
    label: '稳健摸鱼保精力',
    income: weeklyBase,
    energyDelta: 10,
    eqDelta: 0,
    insightDelta: 0,
    summary: `按部就班完成工作，本周实发 ¥${weeklyBase.toLocaleString()}，精力恢复 +10`,
  };
}

const WAVE_HEROINE_IDS: Record<number, HeroineId[]> = {
  1: ['zhou_wanning', 'shen_shuyao', 'tang_siyu'],
  2: ['ye_zhiqiu', 'chen_suian'],
  3: ['jiang_yingxue', 'wen_nanzhi'],
};

export function getWaveFriendRequestsForWeek(week: number): FriendRequest[] {
  const ids = WAVE_HEROINE_IDS[week] ?? [];
  const clock = formatSlotClock(week, week === 1 ? 'workweek' : 'wed_night');
  return ids.map((heroineId) => {
    const hDef = HEROINES[heroineId];
    return {
      heroineId,
      fromName: hDef.name,
      introducer: hDef.introducer ?? hDef.originTag,
      verificationNote: hDef.verificationNote ?? `你好，我是${hDef.name}，先加个微信认识一下～`,
      receivedClock: clock,
      status: 'pending',
    };
  });
}

export function getHeroineWeChatStage(hState: HeroineState): WeChatStage {
  const dates = hState.datesCompleted ?? (hState.offlineMet ? 1 : 0);
  if (dates >= 2 || hState.heart >= 60) return 'intimate';
  if (dates >= 1 || hState.offlineMet || hState.heart >= 32) return 'familiar';
  return 'icebreak';
}

export function getDateSceneNodeId(heroineId: HeroineId, dateIndex: 1 | 2 | 3): string {
  return `date_${heroineId}_${dateIndex}`;
}

export function validateDateLocationForHeroine(
  heroineId: HeroineId,
  locationId: CityLocationId,
): { ok: boolean; suggestion?: string } {
  const def = HEROINES[heroineId];
  if (def.dislikedLocations.includes(locationId)) {
    return {
      ok: false,
      suggestion:
        def.dislikedLocationReply ??
        `「${def.name}」婉拒了这个地点：不太习惯那边，换个她更偏好的安静去处吧。`,
    };
  }
  return { ok: true };
}

export function getUpcomingAvailableSlots(
  currentWeek: number,
  currentSlot: TimeSlot,
  count = 4,
): Array<{ week: number; slot: Exclude<TimeSlot, 'workweek'>; label: string }> {
  const results: Array<{ week: number; slot: Exclude<TimeSlot, 'workweek'>; label: string }> = [];
  let w = currentWeek;
  let s = currentSlot;
  let guard = 0;
  while (results.length < count && guard < 20) {
    guard++;
    const next = getNextTimeSlot(w, s);
    if (next.gameFinished) break;
    w = next.week;
    s = next.slot;
    if (s !== 'workweek') {
      results.push({
        week: w,
        slot: s,
        label: formatSlotClock(w, s),
      });
    }
  }
  return results;
}

export function findMissedAppointments(
  appointments: DateAppointment[],
  currentWeek: number,
  currentSlot: TimeSlot,
): DateAppointment[] {
  return appointments.filter(
    (a) =>
      a.status === 'scheduled' &&
      isSlotPast({ week: a.week, slot: a.slot }, { week: currentWeek, slot: currentSlot }),
  );
}

/** AC-5 防刷门禁 1：每条微信快捷回复仅可发送一次 */
export function canSendQuickReply(usedQuickReplyIds: string[], replyId: string): boolean {
  return !usedQuickReplyIds.includes(replyId);
}

/** AC-5 防刷门禁 2：每位女主每周最多接受 2 次红包/转账有效心意 */
export function canSendWeeklyGift(weeklyGiftCount: number): boolean {
  return weeklyGiftCount < 2;
}

/** AC-5 防刷门禁 3：股市手动刷新每时段最多 1 次 */
export function canManualRefreshStock(
  lastManualRefreshSlotKey: string | null | undefined,
  currentSlotKey: string,
): boolean {
  return lastManualRefreshSlotKey !== currentSlotKey;
}
