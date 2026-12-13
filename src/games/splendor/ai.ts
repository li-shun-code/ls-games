import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import {
  DevCard,
  GEM_COLORS,
  GEM_META,
  GemColor,
  SplendorAction,
  SplendorState,
  canAffordCard,
  missingTokensForCard,
} from './engine';

export interface SplendorAIDecision {
  action: SplendorAction;
  engine: 'program' | 'llm';
  reason?: string;
}

function cardValueScore(state: SplendorState, card: DevCard): number {
  const ai = state.players.ai;
  // Noble synergy
  let nobleBoost = 0;
  for (const n of state.nobles) {
    const req = n.req[card.bonus] ?? 0;
    if (req > ai.bonuses[card.bonus]) {
      nobleBoost += 1.6;
    }
  }
  const totalCost = GEM_COLORS.reduce((s, c) => s + (card.cost[c] ?? 0), 0);
  const effectiveCost = GEM_COLORS.reduce(
    (s, c) => s + Math.max(0, (card.cost[c] ?? 0) - ai.bonuses[c]),
    0
  );
  return card.points * 3.8 + nobleBoost + (card.tier === 1 ? 1.5 : 0.8) - effectiveCost * 0.45 - totalCost * 0.08;
}

export function chooseProgramSplendorAction(state: SplendorState): SplendorAIDecision {
  const ai = state.players.ai;

  // 1. Check all affordable cards (reserved + market)
  const affordable: { action: SplendorAction; card: DevCard; score: number }[] = [];

  ai.reserved.forEach((card, index) => {
    if (canAffordCard(ai, card)) {
      affordable.push({
        action: { type: 'buy_reserved', index },
        card,
        score: cardValueScore(state, card) + 0.6,
      });
    }
  });

  ([3, 2, 1] as const).forEach((tier) => {
    state.market[tier].forEach((card, slot) => {
      if (card && canAffordCard(ai, card)) {
        affordable.push({
          action: { type: 'buy_market', tier, slot },
          card,
          score: cardValueScore(state, card),
        });
      }
    });
  });

  if (affordable.length > 0) {
    affordable.sort((a, b) => b.score - a.score);
    const best = affordable[0];
    return {
      action: best.action,
      engine: 'program',
      reason: `买下 ${best.card.tier} 级${GEM_META[best.card.bonus].name}卡${best.card.points > 0 ? `拿下 ${best.card.points} 分` : '扩充宝石产能'}`,
    };
  }

  // 2. Pick a target card we're closest to affording
  const candidates: { card: DevCard; tier: 1 | 2 | 3; slot: number; missingSum: number; score: number }[] = [];
  ([1, 2, 3] as const).forEach((tier) => {
    state.market[tier].forEach((card, slot) => {
      if (!card) return;
      const miss = missingTokensForCard(ai, card);
      const sum = GEM_COLORS.reduce((s, c) => s + miss[c], 0);
      if (sum <= 6) {
        candidates.push({
          card,
          tier,
          slot,
          missingSum: sum,
          score: cardValueScore(state, card) - sum * 1.1,
        });
      }
    });
  });

  // 3. Check if reserving a high-value card for gold is smart
  if (ai.reserved.length < 3 && state.bank.gold > 0) {
    const highTarget = candidates.find((c) => c.card.points >= 3 && c.missingSum <= 2);
    if (highTarget) {
      return {
        action: { type: 'reserve_market', tier: highTarget.tier, slot: highTarget.slot },
        engine: 'program',
        reason: `预留高分 ${highTarget.card.tier} 级卡并收入黄金百搭币`,
      };
    }
  }

  // 4. Take tokens needed by top target cards
  const colorNeed: Record<GemColor, number> = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  candidates.sort((a, b) => b.score - a.score);
  candidates.slice(0, 3).forEach((cand, idx) => {
    const weight = 3 - idx;
    const miss = missingTokensForCard(ai, cand.card);
    for (const c of GEM_COLORS) {
      colorNeed[c] += miss[c] * weight;
    }
  });

  const availableColors = GEM_COLORS.filter((c) => state.bank[c] > 0).sort(
    (a, b) => colorNeed[b] - colorNeed[a] || state.bank[b] - state.bank[a]
  );

  // If a single color is heavily needed and bank >= 4, take 2 same
  if (availableColors.length > 0) {
    const topColor = availableColors[0];
    if (
      state.bank[topColor] >= 4 &&
      colorNeed[topColor] >= 6 &&
      (availableColors.length < 3 || colorNeed[topColor] >= (colorNeed[availableColors[1]] ?? 0) * 1.8)
    ) {
      return {
        action: { type: 'take_same', color: topColor },
        engine: 'program',
        reason: `集中拿取 2 枚${GEM_META[topColor].name}筹备目标卡牌`,
      };
    }

    const pick = availableColors.slice(0, 3);
    if (pick.length > 0) {
      return {
        action: { type: 'take_diff', colors: pick },
        engine: 'program',
        reason: `拿取 ${pick.map((c) => GEM_META[c].name).join('、')} 积累资源`,
      };
    }
  }

  // Fallback: reserve any market card
  for (const tier of [1, 2, 3] as const) {
    for (let slot = 0; slot < 4; slot++) {
      if (state.market[tier][slot] && ai.reserved.length < 3) {
        return {
          action: { type: 'reserve_market', tier, slot },
          engine: 'program',
          reason: '市场筹码紧缺，预留发展卡',
        };
      }
    }
  }

  return {
    action: { type: 'take_diff', colors: availableColors.slice(0, 1) },
    engine: 'program',
    reason: '收集可用宝石',
  };
}

export async function chooseSplendorAIAction(
  state: SplendorState,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<SplendorAIDecision> {
  if (!useLLM || !isLLMReady(llmConfig)) {
    return chooseProgramSplendorAction(state);
  }

  const ai = state.players.ai;
  const options: { id: number; desc: string; action: SplendorAction }[] = [];
  let idx = 1;

  // Affordable buys
  ai.reserved.forEach((card, rIdx) => {
    if (canAffordCard(ai, card)) {
      options.push({
        id: idx++,
        desc: `购买预留卡(${card.tier}级 ${GEM_META[card.bonus].name} +${card.points}分)`,
        action: { type: 'buy_reserved', index: rIdx },
      });
    }
  });
  ([3, 2, 1] as const).forEach((tier) => {
    state.market[tier].forEach((card, slot) => {
      if (card && canAffordCard(ai, card)) {
        options.push({
          id: idx++,
          desc: `购买市场${tier}级卡[${slot + 1}](${GEM_META[card.bonus].name} +${card.points}分)`,
          action: { type: 'buy_market', tier, slot },
        });
      }
    });
  });

  // Program recommendation as candidate + top take_same / take_diff
  const prog = chooseProgramSplendorAction(state);
  options.push({
    id: idx++,
    desc: `资源策略: ${prog.reason ?? '拿取宝石'}`,
    action: prog.action,
  });

  GEM_COLORS.forEach((c) => {
    if (state.bank[c] >= 4) {
      options.push({
        id: idx++,
        desc: `拿取2枚${GEM_META[c].name}`,
        action: { type: 'take_same', color: c },
      });
    }
  });

  const avail = GEM_COLORS.filter((c) => state.bank[c] > 0);
  if (avail.length >= 3) {
    options.push({
      id: idx++,
      desc: `拿取3色宝石(${avail.slice(0, 3).map((c) => GEM_META[c].name).join('/')})`,
      action: { type: 'take_diff', colors: avail.slice(0, 3) },
    });
  }

  const prompt = `你是桌游《璀璨宝石》高手。当前比分：你 ${ai.points} 分 vs 对手 ${state.players.human.points} 分（先到 ${state.targetPoints} 分胜）。
你的永久宝石加成：${GEM_COLORS.map((c) => `${GEM_META[c].short}${ai.bonuses[c]}`).join(' ')}
你的筹码：${GEM_COLORS.map((c) => `${GEM_META[c].short}${ai.tokens[c]}`).join(' ')} 金${ai.tokens.gold}
可选行动：
${options.map((o) => `${o.id}. ${o.desc}`).join('\n')}
请选出最佳行动编号，只返回 JSON：{"id": 数字, "reason": "不超过20字的简短思路"}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.3, maxTokens: 120, jsonMode: true }
    );
    const parsed = extractJSON<{ id?: number; reason?: string }>(raw);
    const matched = options.find((o) => o.id === Number(parsed?.id));
    if (matched) {
      return {
        action: matched.action,
        engine: 'llm',
        reason: parsed?.reason || matched.desc,
      };
    }
  } catch {
    if (!llmConfig.fallbackToProgramAI) {
      throw new Error('大模型思考失败');
    }
  }

  return prog;
}
