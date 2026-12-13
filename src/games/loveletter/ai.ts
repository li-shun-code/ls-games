import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import {
  LLCardValue,
  LLPlayAction,
  LLState,
  LL_CARDS,
  getValidTargets,
  mustPlayCountess,
} from './engine';

function getRemainingCardCounts(state: LLState, actorId: number): { val: LLCardValue; rem: number }[] {
  const actor = state.players[actorId];
  const seen: Record<number, number> = {};
  state.players.forEach((p) =>
    p.discards.forEach((d) => {
      seen[d] = (seen[d] ?? 0) + 1;
    })
  );
  actor.hand.forEach((h) => {
    seen[h] = (seen[h] ?? 0) + 1;
  });

  return ([1, 2, 3, 4, 5, 6, 7, 8] as LLCardValue[])
    .map((v) => ({ val: v, rem: Math.max(0, LL_CARDS[v].count - (seen[v] ?? 0)) }))
    .filter((x) => x.rem > 0);
}

export function chooseProgramLoveLetterAction(state: LLState): LLPlayAction {
  const actor = state.players[state.turn];
  const [c0, c1] = actor.hand;

  if (mustPlayCountess(actor.hand)) {
    return { cardIndex: c0 === 7 ? 0 : 1 };
  }

  let cardIndex: 0 | 1;
  if (c0 === 8) cardIndex = 1;
  else if (c1 === 8) cardIndex = 0;
  else if (c0 === 4 || c1 === 4) {
    cardIndex = c0 === 4 ? 0 : 1;
  } else if (c0 === 1 || c1 === 1) {
    cardIndex = c0 === 1 ? 0 : 1;
  } else if (c0 === 2 || c1 === 2) {
    cardIndex = c0 === 2 ? 0 : 1;
  } else {
    cardIndex = c0 <= c1 ? 0 : 1;
  }

  const played = actor.hand[cardIndex];
  const kept = actor.hand[cardIndex === 0 ? 1 : 0];
  const targets = getValidTargets(state, actor.id, played);

  if (targets.length === 0) return { cardIndex };

  let targetId = targets[0];
  if (played === 1) {
    const knownTarget = targets.find((tid) => {
      const m = state.aiMemory[tid];
      return m !== null && m !== undefined && m !== 1;
    });
    if (knownTarget !== undefined) {
      return {
        cardIndex,
        targetId: knownTarget,
        guardGuess: state.aiMemory[knownTarget]!,
      };
    }

    const candidates = getRemainingCardCounts(state, actor.id)
      .filter((x) => x.val !== 1)
      .sort((a, b) => b.rem - a.rem || b.val - a.val);

    targetId = [...targets].sort((a, b) => state.players[b].hearts - state.players[a].hearts)[0];
    return {
      cardIndex,
      targetId,
      guardGuess: candidates[0]?.val ?? 3,
    };
  }

  if (played === 5) {
    const princessHolder = targets.find((tid) => tid !== actor.id && state.aiMemory[tid] === 8);
    if (princessHolder !== undefined) {
      return { cardIndex, targetId: princessHolder };
    }
    const others = targets.filter((tid) => tid !== actor.id);
    return { cardIndex, targetId: others[0] ?? actor.id };
  }

  if (played === 3 && kept <= 2) {
    const otherIdx: 0 | 1 = cardIndex === 0 ? 1 : 0;
    if (actor.hand[otherIdx] !== 8) {
      const altCard = actor.hand[otherIdx];
      const altTargets = getValidTargets(state, actor.id, altCard);
      return { cardIndex: otherIdx, targetId: altTargets[0] };
    }
  }

  targetId = [...targets].sort((a, b) => state.players[b].hearts - state.players[a].hearts)[0];
  return { cardIndex, targetId };
}

export async function chooseLoveLetterAIAction(
  state: LLState,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<LLPlayAction> {
  const prog = chooseProgramLoveLetterAction(state);
  if (!useLLM || !isLLMReady(llmConfig)) return prog;

  const actor = state.players[state.turn];
  if (mustPlayCountess(actor.hand)) return prog;

  const [c0, c1] = actor.hand;
  const remList = getRemainingCardCounts(state, actor.id)
    .map((x) => `${LL_CARDS[x.val].name}(${x.val})×${x.rem}`)
    .join('、');

  const knownMemories = Object.entries(state.aiMemory)
    .filter(([tid, val]) => {
      const p = state.players[Number(tid)];
      return p && p.alive && !p.protected && val !== null && val !== undefined && Number(tid) !== actor.id;
    })
    .map(([tid, val]) => `${state.players[Number(tid)].name}(${tid}号)已知底牌为【${LL_CARDS[val!].name}(${val})】`);

  const playersSummary = state.players
    .filter((p) => p.id !== actor.id)
    .map(
      (p) =>
        `${p.id}号:${p.name}[${!p.alive ? '已出局' : p.protected ? '侍女免疫' : '可指定'}|爱心:${p.hearts}/${state.targetHearts}|弃牌:${
          p.discards.map((d) => `${LL_CARDS[d].name}(${d})`).join('/') || '无'
        }]`
    )
    .join('\n');

  const systemPrompt = `你是桌游《情书(Love Letter)》记牌推理大师「${actor.name}」。
博弈铁律：
1. 绝对不要主动打出公主(8)自杀；
2. 若你已知某位可指定玩家的底牌（非侍卫1），手上有侍卫(1)必直接狙击！若已知对方拿公主(8)，手上有王子(5)必逼其弃牌淘汰！
3. 手上有男爵(3)时，若另一张保留牌点数≤2，千万别轻易打男爵拼点送死；
4. 用侍卫(1)盲猜时，只猜【未知剩余牌表】中确实还存在的牌（绝不猜已经全部出完的牌！），优先针对爱心数领先的对手。
只输出严格 JSON：{"cardIndex":0或1,"targetId":目标id数字,"guardGuess":2到8的数字}`;

  const userPrompt = `第 ${state.round} 轮，牌库剩 ${state.deck.length} 张。最近事件：${state.lastAction}
你的两张手牌：
- cardIndex=0：【${LL_CARDS[c0].name}(${c0})】(${LL_CARDS[c0].shortDesc})
- cardIndex=1：【${LL_CARDS[c1].name}(${c1})】(${LL_CARDS[c1].shortDesc})
${knownMemories.length > 0 ? `\n你的情报记忆：${knownMemories.join('；')}` : ''}
未知剩余牌统计（不含你手牌与明面弃牌）：${remList}
其他玩家状态：
${playersSummary}

请输出最优出牌 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.2, maxTokens: 100, jsonMode: true }
    );
    const parsed = extractJSON<{ cardIndex?: number; targetId?: number; guardGuess?: number }>(raw);
    const ci: 0 | 1 = parsed?.cardIndex === 1 ? 1 : 0;
    const chosenCard = actor.hand[ci];
    if (chosenCard === 8) return prog;
    const validTargets = getValidTargets(state, actor.id, chosenCard);
    const tid = validTargets.includes(Number(parsed?.targetId))
      ? Number(parsed?.targetId)
      : validTargets[0];
    const gg =
      chosenCard === 1 && Number(parsed?.guardGuess) >= 2 && Number(parsed?.guardGuess) <= 8
        ? (Number(parsed?.guardGuess) as LLCardValue)
        : prog.guardGuess ?? 3;
    return { cardIndex: ci, targetId: tid, guardGuess: gg };
  } catch {
    return prog;
  }
}
