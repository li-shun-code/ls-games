import {
  Card,
  HandCombo,
  classifyHand,
  findBeatingPlays,
  findLeadingPlays,
  formatCardsCompact,
} from './engine';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export type SeatIndex = 0 | 1 | 2; // 0: Human (bottom), 1: Right AI, 2: Left AI
export type DouDizhuDifficulty = 'easy' | 'medium' | 'hard';

/** Heuristic hand strength score for bidding (0..3) */
export function computeProgramBid(hand: Card[], currentMaxBid: number): number {
  let score = 0;
  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  }

  const hasSmallJoker = counts.has(16);
  const hasBigJoker = counts.has(17);
  if (hasSmallJoker && hasBigJoker) score += 8;
  else if (hasBigJoker) score += 4;
  else if (hasSmallJoker) score += 3;

  score += (counts.get(15) || 0) * 2.5; // 2s
  score += (counts.get(14) || 0) * 1.2; // Aces

  for (const [r, cnt] of counts.entries()) {
    if (cnt === 4) score += 5.5;
    if (cnt === 3 && r >= 11) score += 1.5;
  }

  let desired = 0;
  if (score >= 13) desired = 3;
  else if (score >= 9) desired = 2;
  else if (score >= 6) desired = 1;

  if (desired <= currentMaxBid) return 0;
  return desired;
}

export interface DouDizhuPlayContext {
  seat: SeatIndex;
  landlordSeat: SeatIndex;
  hand: Card[];
  cardCounts: [number, number, number];
  lastPlay: { seat: SeatIndex; combo: HandCombo } | null;
}

export function computeProgramPlay(
  ctx: DouDizhuPlayContext,
  difficulty: DouDizhuDifficulty
): { combo: HandCombo | null; reason: string } {
  const { seat, landlordSeat, hand, cardCounts, lastPlay } = ctx;
  const isLandlord = seat === landlordSeat;

  // 1. Leading a new trick (either no lastPlay or everyone passed back to us)
  if (!lastPlay || lastPlay.seat === seat) {
    const whole = classifyHand(hand);
    if (whole) {
      return { combo: whole, reason: `一手出完「${whole.name}」锁定胜局！` };
    }

    const candidates = findLeadingPlays(hand);
    if (candidates.length === 0) {
      const single = classifyHand([hand[hand.length - 1]])!;
      return { combo: single, reason: `出单张 ${single.cards[0].label}。` };
    }

    // Prefer shedding multi-card combos (straights, pair straights, triples) over singles, and avoid bombs
    const nonBombs = candidates.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
    const pool = nonBombs.length > 0 ? nonBombs : candidates;

    if (difficulty === 'easy') {
      const picked = pool[Math.floor(Math.random() * Math.min(3, pool.length))];
      return { combo: picked, reason: `首发「${picked.name}」。` };
    }

    // Score leading candidates: more cards shed & lower mainRank = better
    const scored = pool.map((c) => {
      let val = c.cards.length * 14 - c.mainRank * 1.4;
      if (c.type === 'straight' || c.type === 'pair_straight') val += 18;
      if (c.type === 'triple_one' || c.type === 'triple_pair') val += 12;
      if (c.type === 'pair') val += 4;
      return { c, val };
    });
    scored.sort((a, b) => b.val - a.val);

    // If opponent has only 1 card left and we lead, avoid leading low singles if possible
    const oppMinCards = Math.min(
      ...([0, 1, 2] as SeatIndex[])
        .filter((s) => s !== seat && (isLandlord || s === landlordSeat))
        .map((s) => cardCounts[s])
    );
    if (oppMinCards === 1) {
      const nonSingle = scored.find((x) => x.c.type !== 'single');
      if (nonSingle) {
        return { combo: nonSingle.c, reason: `防对手报单，优先出「${nonSingle.c.name}」。` };
      }
      // Otherwise play highest single
      const singles = pool.filter((c) => c.type === 'single').sort((a, b) => b.mainRank - a.mainRank);
      if (singles.length > 0) {
        return { combo: singles[0], reason: `对手仅剩 1 张，顶大牌「${singles[0].name}」。` };
      }
    }

    const best = scored[0].c;
    return { combo: best, reason: `主动出牌「${best.name}」，顺畅走牌。` };
  }

  // 2. Following someone else's play
  const beating = findBeatingPlays(hand, lastPlay.combo);
  if (beating.length === 0) {
    return { combo: null, reason: '手牌管不上，选择不出。' };
  }

  const isTeammatePlay = !isLandlord && lastPlay.seat !== landlordSeat;
  const lastSeatCards = cardCounts[lastPlay.seat];

  // Teammate awareness: if teammate played a strong card or has few cards left, let them keep control!
  if (isTeammatePlay && difficulty !== 'easy') {
    if (
      lastSeatCards <= 4 ||
      lastPlay.combo.mainRank >= 13 ||
      lastPlay.combo.type === 'bomb' ||
      lastPlay.combo.cards.length >= 4
    ) {
      return { combo: null, reason: '队友牌权占优，选择放行配合。' };
    }
  }

  const nonBombs = beating.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
  const bombs = beating.filter((c) => c.type === 'bomb' || c.type === 'rocket');

  if (nonBombs.length > 0) {
    // If teammate played a small card and we can only beat with a 2 or Joker, pass
    if (isTeammatePlay && nonBombs[0].mainRank >= 15) {
      return { combo: null, reason: '不浪费大牌压队友，选择不出。' };
    }
    const chosen = nonBombs[0];
    return { combo: chosen, reason: `用「${chosen.name}」压制上家。` };
  }

  // Only bombs/rocket available: use if we can win soon OR opponent is dangerous (<= 6 cards)
  const opponentDangerous = !isTeammatePlay && lastSeatCards <= 6;
  const almostOut = hand.length <= 6;
  if (bombs.length > 0 && (opponentDangerous || almostOut)) {
    const chosen = bombs[0];
    return { combo: chosen, reason: `关键时刻果断祭出「${chosen.name}」夺回牌权！` };
  }

  return { combo: null, reason: '保留炸弹等待时机，暂时不出。' };
}

export async function computeDouDizhuPlay(
  ctx: DouDizhuPlayContext,
  difficulty: DouDizhuDifficulty,
  useLLM: boolean,
  llmConfig: LLMConfig
): Promise<{ combo: HandCombo | null; reason: string; byLLM: boolean; warning?: string }> {
  const isLeading = !ctx.lastPlay || ctx.lastPlay.seat === ctx.seat;
  const legalPlays = isLeading
    ? findLeadingPlays(ctx.hand).slice(0, 18)
    : findBeatingPlays(ctx.hand, ctx.lastPlay!.combo).slice(0, 16);

  if (!isLeading && legalPlays.length === 0) {
    return { combo: null, reason: '无牌可管，选择不出。', byLLM: false };
  }

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramPlay(ctx, difficulty);
    return { ...prog, byLLM: false };
  }

  const roleName = ctx.seat === ctx.landlordSeat ? '地主' : '农民';
  const optionsText = legalPlays
    .map((p, idx) => `${idx}: [${p.name}] ${formatCardsCompact(p.cards)}`)
    .join('\n');

  const systemPrompt = `你是一位斗地主高手，当前身份是【${roleName}】。
请根据手牌结构、阵营配合与各方剩余牌数，从给出的【合法出牌编号列表】中选择最优决策。
${isLeading ? '当前由你领出，必须选择其中一个编号（不能不出）。' : '当前为跟牌，可选择编号出牌，或填 -1 表示“不出/过”。'}
只输出 JSON，不要输出多余文字：
{"playIndex": 0, "reason": "不超过20字的简短中文出牌思路"}`;

  const lastDesc = isLeading
    ? '当前由你自由领出（无压牌限制）'
    : `上家（${ctx.lastPlay!.seat === ctx.landlordSeat ? '地主' : '农民'}）出了：[${
        ctx.lastPlay!.combo.name
      }] ${formatCardsCompact(ctx.lastPlay!.combo.cards)}`;

  const userPrompt = `你的手牌 (${ctx.hand.length}张)：${formatCardsCompact(ctx.hand)}
各座位剩余牌数：玩家=${ctx.cardCounts[0]}张，右家=${ctx.cardCounts[1]}张，左家=${ctx.cardCounts[2]}张（地主在${
    ctx.landlordSeat === 0 ? '玩家' : ctx.landlordSeat === 1 ? '右家' : '左家'
  }）。
${lastDesc}

合法出牌编号列表：
${optionsText}
${isLeading ? '' : '-1: 不出（过）'}

请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: Math.min(llmConfig.temperature, 0.5), maxTokens: 140, jsonMode: true }
    );
    const parsed = extractJSON<{ playIndex?: number; reason?: string }>(raw);
    if (parsed && typeof parsed.playIndex === 'number' && Number.isInteger(parsed.playIndex)) {
      if (!isLeading && parsed.playIndex === -1) {
        return {
          combo: null,
          reason: parsed.reason || '大模型选择过牌保留实力。',
          byLLM: true,
        };
      }
      if (parsed.playIndex >= 0 && parsed.playIndex < legalPlays.length) {
        const picked = legalPlays[parsed.playIndex];
        return {
          combo: picked,
          reason: parsed.reason || `大模型打出「${picked.name}」。`,
          byLLM: true,
        };
      }
    }
    throw new Error(`模型返回无效出牌编号 (${parsed?.playIndex ?? raw.slice(0, 30)})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (llmConfig.fallbackToProgramAI) {
      const prog = computeProgramPlay(ctx, difficulty);
      return {
        ...prog,
        byLLM: false,
        warning: `大模型回退至程序 AI：${msg}`,
      };
    }
    throw err;
  }
}
