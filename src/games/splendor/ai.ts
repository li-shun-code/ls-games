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
  let nobleBoost = 0;
  for (const n of state.nobles) {
    const req = n.req[card.bonus] ?? 0;
    if (req > ai.bonuses[card.bonus]) {
      nobleBoost += 1.8;
    }
  }
  const totalCost = GEM_COLORS.reduce((s, c) => s + (card.cost[c] ?? 0), 0);
  const effectiveCost = GEM_COLORS.reduce(
    (s, c) => s + Math.max(0, (card.cost[c] ?? 0) - ai.bonuses[c]),
    0
  );
  return card.points * 4.0 + nobleBoost + (card.tier === 1 ? 1.5 : 0.9) - effectiveCost * 0.45 - totalCost * 0.08;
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
        score: cardValueScore(state, card) + 0.8,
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

  // 2. Pick target cards we're closest to affording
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

  // 3. Reserve high-value card for gold if close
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
  const prog = chooseProgramSplendorAction(state);
  if (!useLLM || !isLLMReady(llmConfig)) {
    return prog;
  }

  const ai = state.players.ai;
  const human = state.players.human;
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

  // Program recommendation
  options.push({
    id: idx++,
    desc: `[引擎推荐] ${prog.reason ?? '拿取宝石'}`,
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

  const noblesText = state.nobles
    .map((n) => `${n.name}(需:${GEM_COLORS.filter((c) => (n.req[c] ?? 0) > 0).map((c) => `${GEM_META[c].short}${n.req[c]}`).join(' ')})`)
    .join('；');

  const formatCardBrief = (c: DevCard) => {
    const costStr = GEM_COLORS.filter((k) => (c.cost[k] ?? 0) > 0)
      .map((k) => `${GEM_META[k].short}${c.cost[k]}`)
      .join('');
    return `${c.tier}级[${GEM_META[c.bonus].short}+${c.points}分|费:${costStr}]`;
  };
  const marketText = ([3, 2, 1] as const)
    .map((t) => `T${t}: ${state.market[t].filter(Boolean).map((c) => formatCardBrief(c!)).join(' , ')}`)
    .join('\n');

  const systemPrompt = `你是桌游《璀璨宝石(Splendor)》竞技高手。
核心策略：
1. 前期优先购买低费 1 级卡滚起永久宝石折扣，同时对齐场上贵族卡需求（+3分）；
2. 中后期迅速抢购高分 2/3 级卡冲线；能直接买分且达成目标分时必买；
3. 拿筹码必须服务于明确的目标卡牌，避免浪费回合拿无用颜色；对手快买走关键高分卡时可预留卡位。
只输出严格 JSON：{"id": 行动编号数字, "reason": "不超过20字的策略说明"}`;

  const userPrompt = `第 ${state.round} 回合，目标 ${state.targetPoints} 分。
我方状态：${ai.points}分 | 永久加成：${GEM_COLORS.map((c) => `${GEM_META[c].short}${ai.bonuses[c]}`).join(' ')} | 筹码：${GEM_COLORS.map((c) => `${GEM_META[c].short}${ai.tokens[c]}`).join(' ')} 金${ai.tokens.gold}
对手状态：${human.points}分 | 永久加成：${GEM_COLORS.map((c) => `${GEM_META[c].short}${human.bonuses[c]}`).join(' ')} | 筹码：${GEM_COLORS.map((c) => `${GEM_META[c].short}${human.tokens[c]}`).join(' ')} 金${human.tokens.gold}
银行余量：${GEM_COLORS.map((c) => `${GEM_META[c].short}${state.bank[c]}`).join(' ')} 金${state.bank.gold}
场上贵族：${noblesText || '无'}
当前市场卡牌：
${marketText}

可选行动列表：
${options.map((o) => `${o.id}. ${o.desc}`).join('\n')}

请选出最优行动编号并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, maxTokens: 120, jsonMode: true }
    );
    const parsed = extractJSON<{ id?: number; reason?: string }>(raw);
    const matched = options.find((o) => o.id === Number(parsed?.id));
    if (matched) {
      return {
        action: matched.action,
        engine: 'llm',
        reason: parsed?.reason?.trim() || matched.desc,
      };
    }
  } catch {
    if (!llmConfig.fallbackToProgramAI) {
      throw new Error('大模型思考失败');
    }
  }

  return prog;
}
