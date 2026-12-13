import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import {
  LLCardValue,
  LLPlayAction,
  LLState,
  LL_CARDS,
  getValidTargets,
  mustPlayCountess,
} from './engine';

export function chooseProgramLoveLetterAction(state: LLState): LLPlayAction {
  const actor = state.players[state.turn];
  const [c0, c1] = actor.hand;

  // 1. Mandatory Countess rule
  if (mustPlayCountess(actor.hand)) {
    return { cardIndex: c0 === 7 ? 0 : 1 };
  }

  // 2. Never willingly play Princess (8)
  let cardIndex: 0 | 1;
  if (c0 === 8) cardIndex = 1;
  else if (c1 === 8) cardIndex = 0;
  else if (c0 === 4 || c1 === 4) {
    // Handmaid is great protection
    cardIndex = c0 === 4 ? 0 : 1;
  } else if (c0 === 1 || c1 === 1) {
    cardIndex = c0 === 1 ? 0 : 1;
  } else if (c0 === 2 || c1 === 2) {
    cardIndex = c0 === 2 ? 0 : 1;
  } else {
    // Play lower card to keep higher card for showdown
    cardIndex = c0 <= c1 ? 0 : 1;
  }

  const played = actor.hand[cardIndex];
  const kept = actor.hand[cardIndex === 0 ? 1 : 0];
  const targets = getValidTargets(state, actor.id, played);

  if (targets.length === 0) return { cardIndex };

  // Prefer targeting players with most hearts or known cards
  let targetId = targets[0];
  if (played === 1) {
    // Guard: check if we know anyone's card in aiMemory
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

    // Card counting: guess highest-frequency remaining non-Guard card
    const seenCounts: Record<number, number> = {};
    state.players.forEach((p) =>
      p.discards.forEach((d) => {
        seenCounts[d] = (seenCounts[d] ?? 0) + 1;
      })
    );
    seenCounts[played] = (seenCounts[played] ?? 0) + 1;
    seenCounts[kept] = (seenCounts[kept] ?? 0) + 1;

    const candidates: { val: LLCardValue; rem: number }[] = ([2, 3, 4, 5, 6, 7, 8] as LLCardValue[])
      .map((v) => ({ val: v, rem: LL_CARDS[v].count - (seenCounts[v] ?? 0) }))
      .filter((x) => x.rem > 0)
      .sort((a, b) => b.rem - a.rem || b.val - a.val);

    targetId = [...targets].sort((a, b) => state.players[b].hearts - state.players[a].hearts)[0];
    return {
      cardIndex,
      targetId,
      guardGuess: candidates[0]?.val ?? 3,
    };
  }

  if (played === 5) {
    // Prince: if we know someone holds Princess (8), snipe them!
    const princessHolder = targets.find((tid) => tid !== actor.id && state.aiMemory[tid] === 8);
    if (princessHolder !== undefined) {
      return { cardIndex, targetId: princessHolder };
    }
    const others = targets.filter((tid) => tid !== actor.id);
    return { cardIndex, targetId: others[0] ?? actor.id };
  }

  if (played === 3 && kept <= 2) {
    // Avoid Baron if holding low card and another play exists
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
  const aliveOthers = state.players
    .filter((p) => p.id !== actor.id && p.alive && !p.protected)
    .map((p) => `${p.id}号:${p.name}(已弃:${p.discards.map((d) => LL_CARDS[d].name).join('/') || '无'})`);

  const prompt = `你是桌游《情书(Love Letter)》玩家 ${actor.name}。
你手上有两张牌：0号牌【${LL_CARDS[c0].name}(${c0})】、1号牌【${LL_CARDS[c1].name}(${c1})】。
可指定目标：${aliveOthers.join('；') || '无（均受保护）'}。
请决定打出哪张牌(cardIndex为0或1)、目标id(targetId)、若打侍卫(1)则给guardGuess(2~8)。切忌主动打公主(8)。
只返回 JSON：{"cardIndex":0,"targetId":0,"guardGuess":3}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.35, maxTokens: 90, jsonMode: true }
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
