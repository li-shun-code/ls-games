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

  // 1. Leading a new trick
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

    const nonBombs = candidates.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
    const pool = nonBombs.length > 0 ? nonBombs : candidates;

    if (difficulty === 'easy') {
      const picked = pool[Math.floor(Math.random() * Math.min(3, pool.length))];
      return { combo: picked, reason: `首发「${picked.name}」。` };
    }

    // Score leading candidates: shed multi-card combos first, keep high cards for control
    const scored = pool.map((c) => {
      let val = c.cards.length * 14 - c.mainRank * 1.5;
      if (c.type === 'straight' || c.type === 'pair_straight') val += 20;
      if (c.type === 'airplane' || c.type === 'airplane_single' || c.type === 'airplane_pair') val += 24;
      if (c.type === 'triple_one' || c.type === 'triple_pair') val += 14;
      if (c.type === 'pair') val += 5;
      return { c, val };
    });
    scored.sort((a, b) => b.val - a.val);

    const oppSeats = ([0, 1, 2] as SeatIndex[]).filter(
      (s) => s !== seat && (isLandlord || s === landlordSeat)
    );
    const oppMinCards = Math.min(...oppSeats.map((s) => cardCounts[s]));

    if (oppMinCards === 1) {
      const nonSingle = scored.find((x) => x.c.type !== 'single');
      if (nonSingle) {
        return { combo: nonSingle.c, reason: `防对手报单，优先出「${nonSingle.c.name}」。` };
      }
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

  // Instant win play!
  const winningPlay = beating.find((c) => c.cards.length === hand.length);
  if (winningPlay) {
    return { combo: winningPlay, reason: `「${winningPlay.name}」直接走完获胜！` };
  }

  const isTeammatePlay = !isLandlord && lastPlay.seat !== landlordSeat;
  const lastSeatCards = cardCounts[lastPlay.seat];

  // Teammate awareness
  if (isTeammatePlay && difficulty !== 'easy') {
    if (
      lastSeatCards <= 5 ||
      lastPlay.combo.mainRank >= 12 ||
      lastPlay.combo.type === 'bomb' ||
      lastPlay.combo.cards.length >= 4
    ) {
      return { combo: null, reason: '队友牌权占优，放行配合。' };
    }
  }

  const nonBombs = beating.filter((c) => c.type !== 'bomb' && c.type !== 'rocket');
  const bombs = beating.filter((c) => c.type === 'bomb' || c.type === 'rocket');

  if (nonBombs.length > 0) {
    if (isTeammatePlay && nonBombs[0].mainRank >= 14) {
      return { combo: null, reason: '不浪费大牌压队友，选择不出。' };
    }
    const chosen = nonBombs[0];
    return { combo: chosen, reason: `用「${chosen.name}」压制上家。` };
  }

  const opponentDangerous = !isTeammatePlay && lastSeatCards <= 6;
  const almostOut = hand.length <= 6;
  if (bombs.length > 0 && (opponentDangerous || almostOut)) {
    const chosen = bombs[0];
    return { combo: chosen, reason: `关键时刻祭出「${chosen.name}」夺回牌权！` };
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

  // Hard Win Guard: if we can empty our hand in one shot, always take it!
  if (isLeading) {
    const whole = classifyHand(ctx.hand);
    if (whole) {
      return { combo: whole, reason: `一手清牌「${whole.name}」直接获胜！`, byLLM: useLLM && isLLMReady(llmConfig) };
    }
  } else {
    const winPlay = legalPlays.find((p) => p.cards.length === ctx.hand.length);
    if (winPlay) {
      return { combo: winPlay, reason: `压死并清手「${winPlay.name}」直接获胜！`, byLLM: useLLM && isLLMReady(llmConfig) };
    }
  }

  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = computeProgramPlay(ctx, difficulty);
    return { ...prog, byLLM: false };
  }

  const progRec = computeProgramPlay(ctx, 'hard');
  const recIndex = progRec.combo
    ? legalPlays.findIndex((p) => p.name === progRec.combo!.name && p.cards.length === progRec.combo!.cards.length)
    : -1;

  const isLandlord = ctx.seat === ctx.landlordSeat;
  const seatLabel = (s: SeatIndex) => (s === 0 ? '玩家' : s === 1 ? '右家' : '左家');
  const roleName = isLandlord ? '地主' : '农民';
  const isTeammateLast = !isLeading && !isLandlord && ctx.lastPlay!.seat !== ctx.landlordSeat;

  const tacticalNotes: string[] = [];
  if (isTeammateLast) {
    tacticalNotes.push(`🤝 上家出牌的是你的农民队友（剩余 ${ctx.cardCounts[ctx.lastPlay!.seat]} 张），若队友牌大或快走完，务必选择 -1 不出放行！`);
  }
  const oppSeats = ([0, 1, 2] as SeatIndex[]).filter(
    (s) => s !== ctx.seat && (isLandlord || s === ctx.landlordSeat)
  );
  for (const os of oppSeats) {
    if (ctx.cardCounts[os] <= 2) {
      tacticalNotes.push(`⚠️ 警报：对手${seatLabel(os)}仅剩 ${ctx.cardCounts[os]} 张牌！务必强力顶牌或出非单张牌型阻止其走完！`);
    }
  }

  const optionsText = legalPlays
    .map(
      (p, idx) =>
        `${idx}: [${p.name}] ${formatCardsCompact(p.cards)}${idx === recIndex ? ' [策略引擎推荐]' : ''}`
    )
    .join('\n');

  const systemPrompt = `你是一位职业斗地主特级大师，当前身份是【${roleName}】。
你的打牌铁律：
1. 领出时优先顺走顺子、连对、三带、飞机等大牌型，减少单牌手数，保留2和大小王控牌权；
2. 农民之间必须高度配合：队友占优或残局快走完时主动放行（选 -1），绝不乱炸或拿大牌压队友；
3. 对手报单（剩1张）或报双（剩2张）时，领出尽量避开对方能顺走的牌型，跟牌该顶就顶、该炸就炸；
4. 非关键抢牌权或阻止对手获胜时，不要盲目浪费炸弹和王炸。
${isLeading ? '当前由你领出，必须从列表中选一个编号（不能填 -1）。' : '当前为跟牌，可选列表编号或填 -1 表示不出。'}
只输出严格 JSON：{"playIndex": 0, "reason": "不超过20字的简短牌理"}`;

  const lastDesc = isLeading
    ? '当前由你自由领出（无压牌限制）'
    : `上家（${seatLabel(ctx.lastPlay!.seat)} · ${
        ctx.lastPlay!.seat === ctx.landlordSeat ? '地主' : '农民'
      }）出了：[${ctx.lastPlay!.combo.name}] ${formatCardsCompact(ctx.lastPlay!.combo.cards)}`;

  const userPrompt = `你的手牌 (${ctx.hand.length}张)：${formatCardsCompact(ctx.hand)}
各家剩余：玩家=${ctx.cardCounts[0]}张，右家=${ctx.cardCounts[1]}张，左家=${ctx.cardCounts[2]}张（地主：${seatLabel(
    ctx.landlordSeat
  )}）。
${lastDesc}
${tacticalNotes.length > 0 ? `\n局势提醒：\n${tacticalNotes.join('\n')}\n` : ''}
合法出牌编号列表：
${optionsText}
${isLeading ? '' : `-1: 不出（过）${recIndex === -1 ? ' [策略引擎推荐]' : ''}`}

请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, maxTokens: 140, jsonMode: true }
    );
    const parsed = extractJSON<{ playIndex?: number; reason?: string }>(raw);
    if (parsed && typeof parsed.playIndex === 'number' && Number.isInteger(parsed.playIndex)) {
      if (!isLeading && parsed.playIndex === -1) {
        return {
          combo: null,
          reason: parsed.reason?.trim() || '选择过牌保留实力。',
          byLLM: true,
        };
      }
      if (parsed.playIndex >= 0 && parsed.playIndex < legalPlays.length) {
        const picked = legalPlays[parsed.playIndex];
        return {
          combo: picked,
          reason: parsed.reason?.trim() || `打出「${picked.name}」。`,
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
