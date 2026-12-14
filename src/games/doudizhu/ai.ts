import {
  Card,
  HandCombo,
  RANK_LABEL,
  classifyHand,
  findBeatingPlays,
  findLeadingPlays,
  formatCardsCompact,
} from './engine';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export type SeatIndex = 0 | 1 | 2; // 0: Human (bottom), 1: Right AI, 2: Left AI
export type DouDizhuDifficulty = 'easy' | 'medium' | 'hard';

export interface DouDizhuHistoryEntry {
  seat: SeatIndex;
  type: 'play' | 'pass';
  combo?: HandCombo;
}

export interface DouDizhuPlayContext {
  seat: SeatIndex;
  landlordSeat: SeatIndex;
  hand: Card[];
  cardCounts: [number, number, number];
  lastPlay: { seat: SeatIndex; combo: HandCombo } | null;
  bottomCards?: Card[];
  playedCards?: Card[];
  history?: DouDizhuHistoryEntry[];
}

function nextSeat(s: SeatIndex): SeatIndex {
  return ((s + 1) % 3) as SeatIndex;
}

function seatLabel(s: SeatIndex): string {
  return s === 0 ? '玩家' : s === 1 ? '右家' : '左家';
}

/* ==================== 记牌器与残牌分析 ==================== */

interface CardCounterInfo {
  remainingOutside: Map<number, number>; // rank -> count held by the OTHER two players
  bigJokerOut: boolean;
  smallJokerOut: boolean;
  twosOut: number;
  acesOut: number;
  kingsOut: number;
  possibleBombsOut: number[]; // ranks with 4 cards still outside
  highestOutsideSingle: number;
  highestOutsidePair: number;
  summaryText: string;
}

function buildCardCounter(hand: Card[], playedCards: Card[] = []): CardCounterInfo {
  const totalDeck = new Map<number, number>();
  for (let r = 3; r <= 15; r++) totalDeck.set(r, 4);
  totalDeck.set(16, 1);
  totalDeck.set(17, 1);

  for (const c of hand) {
    totalDeck.set(c.rank, Math.max(0, (totalDeck.get(c.rank) || 0) - 1));
  }
  for (const c of playedCards) {
    totalDeck.set(c.rank, Math.max(0, (totalDeck.get(c.rank) || 0) - 1));
  }

  const bigJokerOut = (totalDeck.get(17) || 0) > 0;
  const smallJokerOut = (totalDeck.get(16) || 0) > 0;
  const twosOut = totalDeck.get(15) || 0;
  const acesOut = totalDeck.get(14) || 0;
  const kingsOut = totalDeck.get(13) || 0;

  const possibleBombsOut: number[] = [];
  let highestOutsideSingle = 0;
  let highestOutsidePair = 0;

  for (let r = 17; r >= 3; r--) {
    const cnt = totalDeck.get(r) || 0;
    if (cnt > 0 && highestOutsideSingle === 0) highestOutsideSingle = r;
    if (cnt >= 2 && highestOutsidePair === 0) highestOutsidePair = r;
    if (cnt === 4 && r <= 15) possibleBombsOut.push(r);
  }

  const parts: string[] = [];
  if (bigJokerOut && smallJokerOut) parts.push('双王均在外面(防王炸)');
  else if (bigJokerOut) parts.push('大王在外面');
  else if (smallJokerOut) parts.push('小王在外面');
  else parts.push('大小王已绝');

  parts.push(`外面剩 2×${twosOut}、A×${acesOut}、K×${kingsOut}`);
  if (possibleBombsOut.length > 0) {
    parts.push(
      `外面可能藏炸弹：${possibleBombsOut
        .slice(0, 5)
        .map((r) => RANK_LABEL[r])
        .join('/')}`
    );
  }

  return {
    remainingOutside: totalDeck,
    bigJokerOut,
    smallJokerOut,
    twosOut,
    acesOut,
    kingsOut,
    possibleBombsOut,
    highestOutsideSingle,
    highestOutsidePair,
    summaryText: parts.join('；'),
  };
}

/* ==================== 手牌结构与手数估算器 ==================== */

interface HandEval {
  turns: number; // 预计还需要几手出完
  controlScore: number; // 控牌力（大小王、2、A、炸弹）
  bombCount: number;
  singlesCount: number;
  value: number; // 综合评分（越高越好）
}

function removeCards(hand: Card[], played: Card[]): Card[] {
  const idSet = new Set(played.map((c) => c.id));
  return hand.filter((c) => !idSet.has(c.id));
}

/** 估算剩余手牌质量：手数越少、炸弹和大牌控权越多，得分越高 */
function evaluateRemainingHand(hand: Card[], counter: CardCounterInfo): HandEval {
  if (hand.length === 0) {
    return { turns: 0, controlScore: 100, bombCount: 0, singlesCount: 0, value: 9999 };
  }
  if (classifyHand(hand)) {
    return { turns: 1, controlScore: 50, bombCount: 0, singlesCount: 0, value: 400 };
  }

  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  }

  let bombCount = 0;
  let controlScore = 0;

  // Rocket
  if (counts.has(16) && counts.has(17)) {
    bombCount += 1;
    controlScore += 32;
    counts.delete(16);
    counts.delete(17);
  } else {
    if (counts.has(17)) controlScore += 16;
    if (counts.has(16)) controlScore += counter.bigJokerOut ? 11 : 15;
  }

  // Bombs
  for (const [r, cnt] of Array.from(counts.entries())) {
    if (cnt === 4) {
      bombCount += 1;
      controlScore += 24 + (r - 3) * 0.6;
      counts.delete(r);
    }
  }

  // Greedily extract longest straights (5+) to estimate realistic turns
  let straightTurns = 0;
  let foundStraight = true;
  while (foundStraight) {
    foundStraight = false;
    let bestStart = -1;
    let bestLen = 0;
    let curStart = -1;
    let curLen = 0;
    for (let r = 3; r <= 14; r++) {
      if ((counts.get(r) || 0) >= 1) {
        if (curLen === 0) curStart = r;
        curLen++;
        if (curLen > bestLen) {
          bestLen = curLen;
          bestStart = curStart;
        }
      } else {
        curLen = 0;
      }
    }
    if (bestLen >= 5) {
      foundStraight = true;
      straightTurns++;
      for (let r = bestStart; r < bestStart + bestLen; r++) {
        const left = (counts.get(r) || 0) - 1;
        if (left <= 0) counts.delete(r);
        else counts.set(r, left);
      }
    }
  }

  let triples = 0;
  let pairs = 0;
  let singles = 0;

  for (const [r, cnt] of counts.entries()) {
    if (cnt === 3) {
      triples++;
      if (r >= 13) controlScore += 4;
    } else if (cnt === 2) {
      pairs++;
      if (r === 15) controlScore += 14;
      else if (r === 14) controlScore += 7;
      else if (r >= counter.highestOutsidePair) controlScore += 9;
    } else if (cnt === 1) {
      singles++;
      if (r === 15) controlScore += counter.bigJokerOut || counter.smallJokerOut ? 9 : 14;
      else if (r === 14) controlScore += counter.twosOut === 0 ? 10 : 4;
      else if (r >= counter.highestOutsideSingle) controlScore += 10;
    }
  }

  // Each triple can carry 1 single or 1 pair for free
  const carryableSingles = Math.min(triples, singles);
  const leftoverTriples = triples - carryableSingles;
  const carryablePairs = Math.min(leftoverTriples, pairs);

  const effectiveSingles = singles - carryableSingles;
  const effectivePairs = pairs - carryablePairs;
  const turns = straightTurns + triples + effectivePairs + effectiveSingles + bombCount;

  // Higher value = better remaining hand
  const value =
    controlScore -
    turns * 18 -
    effectiveSingles * 3.5 -
    hand.length * 1.2 +
    bombCount * 10;

  return {
    turns,
    controlScore,
    bombCount,
    singlesCount: effectiveSingles,
    value,
  };
}

/** 检测打出一手牌是否拆了原手里的炸弹或王炸 */
function breaksBombOrRocket(hand: Card[], combo: HandCombo): boolean {
  if (combo.type === 'bomb' || combo.type === 'rocket') return false;
  const counts = new Map<number, number>();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);

  const hasRocket = counts.has(16) && counts.has(17);
  for (const c of combo.cards) {
    if (counts.get(c.rank) === 4) return true;
    if (hasRocket && (c.rank === 16 || c.rank === 17)) return true;
  }
  return false;
}

/** 判断这手牌在当前记牌器下是否为绝顶大牌（基本没人能不用炸弹管住） */
function isBossPlay(combo: HandCombo, counter: CardCounterInfo): boolean {
  if (combo.type === 'rocket') return true;
  if (combo.type === 'bomb') {
    return !counter.possibleBombsOut.some((r) => r > combo.mainRank) && !(counter.bigJokerOut && counter.smallJokerOut);
  }
  if (combo.type === 'single') return combo.mainRank >= counter.highestOutsideSingle;
  if (combo.type === 'pair') return combo.mainRank >= counter.highestOutsidePair;
  return false;
}

/* ==================== 叫分评估 ==================== */

/** Heuristic hand strength score for bidding (0..3) */
export function computeProgramBid(hand: Card[], currentMaxBid: number): number {
  const counter = buildCardCounter(hand, []);
  const evalInfo = evaluateRemainingHand(hand, counter);

  let score = 0;
  const counts = new Map<number, number>();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);

  const hasSmallJoker = counts.has(16);
  const hasBigJoker = counts.has(17);
  if (hasSmallJoker && hasBigJoker) score += 8.5;
  else if (hasBigJoker) score += 4.2;
  else if (hasSmallJoker) score += 2.8;

  score += (counts.get(15) || 0) * 2.6; // 2s
  score += (counts.get(14) || 0) * 1.1; // Aces

  for (const [r, cnt] of counts.entries()) {
    if (cnt === 4) score += 6;
    if (cnt === 3 && r >= 11) score += 1.5;
  }

  // Reward tidy hand structure (fewer turns)
  if (evalInfo.turns <= 5) score += 3.5;
  else if (evalInfo.turns <= 7) score += 1.5;
  else if (evalInfo.turns >= 10) score -= 2.5;

  let desired = 0;
  if (score >= 13.5) desired = 3;
  else if (score >= 9.5) desired = 2;
  else if (score >= 6.5) desired = 1;

  if (desired <= currentMaxBid) return 0;
  return desired;
}

/* ==================== 强力程序 AI（含记牌/拆牌/上下家配合） ==================== */

function getSeatPositionRole(seat: SeatIndex, landlordSeat: SeatIndex): 'landlord' | 'upstream' | 'downstream' {
  if (seat === landlordSeat) return 'landlord';
  // nextSeat(seat) === landlordSeat means I sit right before landlord (地主上家 · 守门员顶牌位)
  if (nextSeat(seat) === landlordSeat) return 'upstream';
  // 地主下家 · 助攻/传牌位
  return 'downstream';
}

export function computeProgramPlay(
  ctx: DouDizhuPlayContext,
  difficulty: DouDizhuDifficulty
): { combo: HandCombo | null; reason: string } {
  const { seat, landlordSeat, hand, cardCounts, lastPlay, playedCards = [] } = ctx;
  const isLandlord = seat === landlordSeat;
  const posRole = getSeatPositionRole(seat, landlordSeat);
  const counter = buildCardCounter(hand, playedCards);
  const baseEval = evaluateRemainingHand(hand, counter);

  const oppSeats = ([0, 1, 2] as SeatIndex[]).filter(
    (s) => s !== seat && (isLandlord || s === landlordSeat)
  );
  const teammateSeat = isLandlord
    ? null
    : (([0, 1, 2] as SeatIndex[]).find((s) => s !== seat && s !== landlordSeat) ?? null);
  const oppMinCards = Math.min(...oppSeats.map((s) => cardCounts[s]));
  const teammateCards = teammateSeat !== null ? cardCounts[teammateSeat] : 99;

  // 1. 自由领出
  if (!lastPlay || lastPlay.seat === seat) {
    const whole = classifyHand(hand);
    if (whole) {
      return { combo: whole, reason: `一手${whole.name}清光，拿下！` };
    }

    const candidates = findLeadingPlays(hand);
    if (candidates.length === 0) {
      const single = classifyHand([hand[hand.length - 1]])!;
      return { combo: single, reason: `先出张${single.cards[0].label}探探路。` };
    }

    const nonBombs = candidates.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
    const pool = nonBombs.length > 0 ? nonBombs : candidates;

    if (difficulty === 'easy') {
      const picked = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
      return { combo: picked, reason: `先出一手${picked.name}试试水。` };
    }

    // 检查「绝杀两手走完」：如果打出某手绝顶大牌后，剩下刚好能一手走完，直接锁胜！
    for (const c of candidates) {
      const rem = removeCards(hand, c.cards);
      if (rem.length > 0 && classifyHand(rem) && isBossPlay(c, counter)) {
        return { combo: c, reason: `${c.name}拿稳牌权，下把直接走完！` };
      }
    }

    const scored = pool.map((c) => {
      const rem = removeCards(hand, c.cards);
      const remEval = evaluateRemainingHand(rem, counter);
      let val = remEval.value;

      // 严禁无故拆炸弹或王炸
      if (breaksBombOrRocket(hand, c)) val -= 60;

      // 优先顺走长牌型/多牌组合，保留大牌控权
      if (c.type === 'airplane' || c.type === 'airplane_single' || c.type === 'airplane_pair') val += 16;
      if (c.type === 'straight' || c.type === 'pair_straight') val += 13;
      if (c.type === 'triple_one' || c.type === 'triple_pair') val += 10;
      if (c.type === 'pair') val += 3;

      // 领出一般先出小/中牌，别把 2 和王当首发乱丢（除非快走完或防报单）
      if (c.mainRank >= 15 && remEval.turns > 2) val -= 18;
      else if (c.mainRank >= 14 && remEval.turns > 3) val -= 8;
      else val -= c.mainRank * 0.8;

      // 【关键战术1：防对手报单】
      if (oppMinCards === 1) {
        if (c.type === 'single') {
          // 必须顶最大单张，绝不能出小单送对方赢
          val += c.mainRank >= 14 ? 8 : -55;
        } else {
          val += 28;
        }
      }

      // 【关键战术2：防对手报双】
      if (oppMinCards === 2) {
        if (c.type === 'pair' && c.mainRank < 13) val -= 40;
        if (c.type === 'single' || c.type === 'triple_one' || c.type === 'straight') val += 15;
      }

      // 【关键战术3：农民配合——队友只剩1~2张时主动传牌】
      if (!isLandlord && teammateCards === 1 && oppMinCards > 1) {
        if (c.type === 'single' && c.mainRank <= 10) val += 45;
      } else if (!isLandlord && teammateCards === 2 && oppMinCards > 2) {
        if (c.type === 'pair' && c.mainRank <= 10) val += 38;
      }

      // 【关键战术4：地主上家守门员顶牌】
      if (posRole === 'upstream' && c.type === 'single' && oppMinCards <= 8) {
        // 地主上家出单张尽量顶 J/Q/K/A，别递 3/4/5 给地主顺小单
        if (c.mainRank >= 11 && c.mainRank <= 14) val += 10;
        if (c.mainRank <= 6) val -= 12;
      }

      return { c, val, remTurns: remEval.turns };
    });

    scored.sort((a, b) => b.val - a.val);
    const best = scored[0].c;

    let reason = `先走一手${best.name}，顺顺牌型。`;
    if (oppMinCards === 1 && best.type !== 'single') {
      reason = `对面报单了，走${best.name}卡住他！`;
    } else if (oppMinCards === 1 && best.type === 'single') {
      reason = `对面只剩一张，直接顶张${best.cards[0].label}！`;
    } else if (oppMinCards === 2 && best.type !== 'pair') {
      reason = `对面报双了，避开对子走${best.name}。`;
    } else if (!isLandlord && teammateCards <= 2 && oppMinCards > teammateCards) {
      reason = `队友快走完了，出${best.name}送队友一程！`;
    } else if (posRole === 'upstream' && best.type === 'single' && best.mainRank >= 11) {
      reason = `顶张${best.cards[0].label}守住门，不让地主顺小牌。`;
    } else if (best.cards.length >= 5) {
      reason = `先把${best.name}顺出去，手里清爽多了。`;
    }

    return { combo: best, reason };
  }

  // 2. 跟牌压制
  const beating = findBeatingPlays(hand, lastPlay.combo);
  if (beating.length === 0) {
    return { combo: null, reason: '管不上，过。' };
  }

  // 直接走完获胜！
  const winningPlay = beating.find((c) => c.cards.length === hand.length);
  if (winningPlay) {
    return { combo: winningPlay, reason: `${winningPlay.name}压死直接走完！` };
  }

  const isTeammatePlay = !isLandlord && lastPlay.seat !== landlordSeat;
  const lastSeatCards = cardCounts[lastPlay.seat];
  const nonBombs = beating.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
  const bombs = beating.filter((c) => c.type === 'bomb' || c.type === 'rocket');

  // 农民队友配合：队友出牌时的让路策略
  if (isTeammatePlay && difficulty !== 'easy') {
    const canInstantWinInTwo = beating.some((c) => {
      const rem = removeCards(hand, c.cards);
      return rem.length > 0 && classifyHand(rem) !== null && isBossPlay(c, counter);
    });
    if (!canInstantWinInTwo) {
      if (
        lastSeatCards <= 5 ||
        lastPlay.combo.mainRank >= 12 ||
        lastPlay.combo.type === 'bomb' ||
        lastPlay.combo.cards.length >= 4
      ) {
        return { combo: null, reason: '队友这手够大了，我让路！' };
      }
      // 如果是地主下家（接在队友后面、下家是地主还是队友？）：
      // Seat order: 0 -> 1 -> 2 -> 0. If lastPlay is teammate, nextSeat(seat) MUST be landlord!
      // 所以这里我一定是地主上家（守门员）：如果队友出得太小（比如 3~9），且地主快走完了，我可以顺手顶张中大牌守门；否则放行。
      const landlordDanger = cardCounts[landlordSeat] <= 5;
      if (!landlordDanger && lastPlay.combo.mainRank >= 10) {
        return { combo: null, reason: '队友牌不错，不抢队友牌权。' };
      }
      if (!landlordDanger && nonBombs.length > 0 && nonBombs[0].mainRank >= 14) {
        return { combo: null, reason: '大牌留着卡地主，先过。' };
      }
    }
  }

  // 评估每手非炸弹跟牌的代价（拆牌代价 + 剩余手数变化）
  if (nonBombs.length > 0) {
    const scoredFollow = nonBombs.map((c) => {
      const rem = removeCards(hand, c.cards);
      const remEval = evaluateRemainingHand(rem, counter);
      let score = remEval.value - baseEval.value;

      if (breaksBombOrRocket(hand, c)) score -= 75;
      // 尽量用能压住的最小牌，别杀鸡用牛刀（除非对手快走完要强顶）
      const urgent = !isTeammatePlay && lastSeatCards <= 4;
      if (!urgent) {
        score -= (c.mainRank - lastPlay.combo.mainRank) * 1.4;
        if (c.mainRank >= 15) score -= 10;
      } else {
        // 对手危险时，鼓励直接顶大牌夺牌权
        if (isBossPlay(c, counter)) score += 16;
      }
      return { c, score, remTurns: remEval.turns };
    });

    scoredFollow.sort((a, b) => b.score - a.score);
    const best = scoredFollow[0];

    // 如果不是危急时刻，且为了压一手牌把牌型拆得稀烂（手数反而增加很多或拆炸弹），干脆不要！
    const oppDangerous = !isTeammatePlay && lastSeatCards <= 4;
    if (
      difficulty === 'hard' &&
      !oppDangerous &&
      (breaksBombOrRocket(hand, best.c) || best.score < -32)
    ) {
      return { combo: null, reason: '硬管太拆牌了，先忍一手。' };
    }

    const reason = isTeammatePlay
      ? `帮队友顶张${best.c.name}，别让地主顺过。`
      : oppDangerous
      ? `不能放他走，${best.c.name}强行压住！`
      : `${best.c.name}管上！`;
    return { combo: best.c, reason };
  }

  // 炸弹 / 王炸决策
  const opponentDangerous = !isTeammatePlay && lastSeatCards <= 6;
  const canFinishAfterBomb = bombs.some((b) => {
    const rem = removeCards(hand, b.cards);
    return evaluateRemainingHand(rem, counter).turns <= 2;
  });

  if (bombs.length > 0 && !isTeammatePlay && (opponentDangerous || canFinishAfterBomb)) {
    const chosen = bombs[0];
    return {
      combo: chosen,
      reason: canFinishAfterBomb
        ? `${chosen.name}抢回牌权，准备收尾！`
        : `对面快走完了，直接${chosen.name}炸掉！`,
    };
  }

  return { combo: null, reason: '炸弹留着关键时刻用，先过。' };
}

/* ==================== 大模型决策封装（注入完整记牌器、历史与大师策略） ==================== */

export async function computeDouDizhuPlay(
  ctx: DouDizhuPlayContext,
  difficulty: DouDizhuDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig
): Promise<{ combo: HandCombo | null; reason: string; byLLM: boolean; warning?: string }> {
  const isLeading = !ctx.lastPlay || ctx.lastPlay.seat === ctx.seat;
  const legalPlays = isLeading
    ? findLeadingPlays(ctx.hand).slice(0, 20)
    : findBeatingPlays(ctx.hand, ctx.lastPlay!.combo).slice(0, 16);

  if (!isLeading && legalPlays.length === 0) {
    return { combo: null, reason: '管不上，过。', byLLM: false };
  }

  // 必胜硬保护：一手能走完绝不犹豫
  if (isLeading) {
    const whole = classifyHand(ctx.hand);
    if (whole) {
      return {
        combo: whole,
        reason: `一手${whole.name}走完，拿下！`,
        byLLM: useLLM && isLLMReady(llmConfig),
      };
    }
  } else {
    const winPlay = legalPlays.find((p) => p.cards.length === ctx.hand.length);
    if (winPlay) {
      return {
        combo: winPlay,
        reason: `${winPlay.name}压死直接走完！`,
        byLLM: useLLM && isLLMReady(llmConfig),
      };
    }
  }

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramPlay(ctx, difficulty);
    return { ...prog, byLLM: false };
  }

  const progRec = computeProgramPlay(ctx, 'hard');
  const recIndex = progRec.combo
    ? legalPlays.findIndex(
        (p) => p.name === progRec.combo!.name && p.cards.length === progRec.combo!.cards.length
      )
    : -1;

  const isLandlord = ctx.seat === ctx.landlordSeat;
  const posRole = getSeatPositionRole(ctx.seat, ctx.landlordSeat);
  const roleDesc =
    posRole === 'landlord'
      ? '地主（1打2，控牌权优先）'
      : posRole === 'upstream'
      ? '农民 · 地主上家（守门员位：顶大牌卡地主，不递小单）'
      : '农民 · 地主下家（助攻位：顺走己牌，必要时递小牌送队友）';

  const counter = buildCardCounter(ctx.hand, ctx.playedCards ?? []);
  const isTeammateLast = !isLeading && !isLandlord && ctx.lastPlay!.seat !== ctx.landlordSeat;

  const tacticalNotes: string[] = [];
  if (isTeammateLast) {
    tacticalNotes.push(
      `🤝 上手出牌的是你的农民队友（还剩 ${ctx.cardCounts[ctx.lastPlay!.seat]} 张），队友占优或快走完时请果断选 -1 放行，切忌乱压或乱炸队友！`
    );
  }
  const oppSeats = ([0, 1, 2] as SeatIndex[]).filter(
    (s) => s !== ctx.seat && (isLandlord || s === ctx.landlordSeat)
  );
  for (const os of oppSeats) {
    if (ctx.cardCounts[os] === 1) {
      tacticalNotes.push(
        `🚨 红色警报：对手${seatLabel(os)}已报单（仅剩 1 张）！领出优先走对子/顺子/三带，若只能出单必须顶最大单；跟牌切忌放小单！`
      );
    } else if (ctx.cardCounts[os] === 2) {
      tacticalNotes.push(
        `⚠️ 警报：对手${seatLabel(os)}已报双（仅剩 2 张）！尽量避开出小对子送对方走完！`
      );
    }
  }

  // 近期出牌历史流水（最多最近 10 手）
  const recentHistory = (ctx.history ?? []).slice(-10);
  const historyText =
    recentHistory.length === 0
      ? '（刚开局，暂无历史出牌）'
      : recentHistory
          .map((h) => {
            const rTag = h.seat === ctx.landlordSeat ? '地主' : '农民';
            return h.type === 'pass'
              ? `${seatLabel(h.seat)}(${rTag}): 不出`
              : `${seatLabel(h.seat)}(${rTag}): ${h.combo!.name} [${formatCardsCompact(h.combo!.cards)}]`;
          })
          .join(' → ');

  // 给每个合法候选附加「打出后剩余手数」提示，帮大模型一眼看穿拆牌代价
  const optionsText = legalPlays
    .map((p, idx) => {
      const rem = removeCards(ctx.hand, p.cards);
      const remTurns = evaluateRemainingHand(rem, counter).turns;
      const warnBreak = breaksBombOrRocket(ctx.hand, p) ? ' [⚠️会拆炸弹]' : '';
      const recTag = idx === recIndex ? ' [★引擎推荐]' : '';
      return `${idx}: [${p.name}] ${formatCardsCompact(p.cards)} (剩${rem.length}张/约${remTurns}手)${warnBreak}${recTag}`;
    })
    .join('\n');

  const bottomText =
    ctx.bottomCards && ctx.bottomCards.length > 0
      ? `地主亮明底牌：${formatCardsCompact(ctx.bottomCards)}`
      : '';

  const systemPrompt = `你是顶尖职业斗地主国手，当前身份与座位：【${roleDesc}】。
必须严格遵守以下斗地主核心技巧：
1. **算手数不乱拆牌**：优先减少剩余出牌手数（顺走顺子、连对、三带、飞机），绝不无故拆炸弹、拆王炸或拆好顺子。
2. **牢记记牌器与断张**：参考外面还剩多少大小王、2、A、K 和潜在炸弹，判断自己手里的大牌是不是场上最大绝张。
3. **农民精准配合**：地主上家要顶牌卡死地主过小牌；队友牌权占优或剩牌少时果断过牌(-1)放行，绝不窝里斗。
4. **残局铁律**：对手报单(1张)绝不递小单、报双(2张)绝不递小对；若自己两手必胜（大牌拿权+一手清牌），果断抢牌权收尾。
5. **真人牌桌口吻**：reason 字段请用自然接地气的真人打牌口吻（16字以内，如“队友牌大我先让路”、“先顺把顺子瘦瘦身”、“顶张K卡死地主”），不要说机械术语。
${isLeading ? '当前由你自由领出，必须从列表中选一个合法编号（不能填 -1）。' : '当前为跟牌，可选列表编号或填 -1 表示不出。'}
只输出严格 JSON：{"playIndex": 0, "reason": "16字以内真人牌桌口语理由"}`;

  const lastDesc = isLeading
    ? '当前由你自由领出（无压牌限制）'
    : `上手出牌：${seatLabel(ctx.lastPlay!.seat)}（${
        ctx.lastPlay!.seat === ctx.landlordSeat ? '地主' : '农民'
      }）打出 [${ctx.lastPlay!.combo.name}] ${formatCardsCompact(ctx.lastPlay!.combo.cards)}`;

  const userPrompt = `【你的手牌】(${ctx.hand.length}张)：${formatCardsCompact(ctx.hand)}
【各家剩余】玩家=${ctx.cardCounts[0]}张，右家=${ctx.cardCounts[1]}张，左家=${ctx.cardCounts[2]}张（地主：${seatLabel(
    ctx.landlordSeat
  )}）
${bottomText ? `【底牌记忆】${bottomText}\n` : ''}【记牌器情报】${counter.summaryText}
【近期出牌流水】${historyText}
【当前局面】${lastDesc}
${tacticalNotes.length > 0 ? `\n【局势提醒】\n${tacticalNotes.join('\n')}\n` : ''}
【可选出牌列表】：
${optionsText}
${isLeading ? '' : `-1: 不出（过）${recIndex === -1 ? ' [★引擎推荐]' : ''}`}

请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.2, maxTokens: 150, jsonMode: true }
    );
    const parsed = extractJSON<{ playIndex?: number; reason?: string }>(raw);
    if (parsed && typeof parsed.playIndex === 'number' && Number.isInteger(parsed.playIndex)) {
      if (!isLeading && parsed.playIndex === -1) {
        return {
          combo: null,
          reason: parsed.reason?.trim() || '先过一手，留着大牌。',
          byLLM: true,
        };
      }
      if (parsed.playIndex >= 0 && parsed.playIndex < legalPlays.length) {
        const picked = legalPlays[parsed.playIndex];
        return {
          combo: picked,
          reason: parsed.reason?.trim() || `走一手${picked.name}！`,
          byLLM: true,
        };
      }
    }
    throw new Error(`模型返回无效出牌编号 (${parsed?.playIndex ?? raw.slice(0, 30)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      return {
        ...progRec,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
