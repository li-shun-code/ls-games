import { LLMConfig, callLLMChat, isLLMReady } from '../../services/llm';
import {
  RummiTile,
  RummikubState,
  TableMeld,
  findBestMeldInHand,
  handPenaltySum,
  sortTilesByNumber,
  validateMeld,
} from './engine';

export interface RummikubAITurnResult {
  nextState: RummikubState;
  comment: string;
}

export function executeProgramRummikubTurn(state: RummikubState): RummikubAITurnResult {
  let hand = [...state.aiHand];
  const table: TableMeld[] = state.table.map((m) => ({ ...m, tiles: [...m.tiles] }));
  let pool = [...state.pool];
  let aiMelded = state.aiMelded;

  const newMelds: TableMeld[] = [];
  let totalInitialPoints = 0;
  let playedTilesCount = 0;

  // Step 1: Extract all valid melds from AI hand
  while (true) {
    const meld = findBestMeldInHand(hand);
    if (!meld) break;
    const check = validateMeld(meld);
    if (!check.valid) break;
    const ids = new Set(meld.map((t) => t.id));
    hand = hand.filter((t) => !ids.has(t.id));
    newMelds.push({ id: `m_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, tiles: check.ordered });
    totalInitialPoints += check.points;
    playedTilesCount += meld.length;
  }

  // Enforce 30-pt initial meld if not yet melded
  if (!aiMelded) {
    if (totalInitialPoints >= 30 && newMelds.length > 0) {
      table.push(...newMelds);
      aiMelded = true;
    } else {
      // Revert melds if < 30
      hand = [...state.aiHand];
      playedTilesCount = 0;
    }
  } else {
    table.push(...newMelds);
  }

  // Step 2: If already melded, try appending remaining tiles to existing table melds
  if (aiMelded) {
    let appended = true;
    while (appended) {
      appended = false;
      for (let hi = 0; hi < hand.length; hi++) {
        const tile = hand[hi];
        for (let mi = 0; mi < table.length; mi++) {
          const check = validateMeld([...table[mi].tiles, tile]);
          if (check.valid) {
            table[mi] = { ...table[mi], tiles: check.ordered };
            hand.splice(hi, 1);
            playedTilesCount += 1;
            appended = true;
            break;
          }
        }
        if (appended) break;
      }
    }
  }

  let actionText = '';
  if (playedTilesCount === 0) {
    if (pool.length > 0) {
      const drawn = pool.pop()!;
      hand = sortTilesByNumber([...hand, drawn]);
      actionText = '数字大师无合适组合，从牌池摸了 1 张牌';
    } else {
      actionText = '牌池已空，数字大师选择过牌';
    }
  } else {
    actionText = `数字大师打出了 ${playedTilesCount} 张牌（剩余 ${hand.length} 张）`;
  }

  let winner: 'human' | 'ai' | 'draw' | null = null;
  if (hand.length === 0) {
    winner = 'ai';
    actionText = '数字大师清空所有手牌，率先获胜！';
  } else if (pool.length === 0 && playedTilesCount === 0) {
    const hSum = handPenaltySum(state.humanHand);
    const aSum = handPenaltySum(hand);
    winner = hSum < aSum ? 'human' : hSum > aSum ? 'ai' : 'draw';
    actionText = `牌池耗尽比点数：你 ${hSum} 点 vs AI ${aSum} 点`;
  }

  return {
    nextState: {
      ...state,
      pool,
      table,
      aiHand: sortTilesByNumber(hand),
      aiMelded,
      turn: 'human',
      winner,
      lastAction: actionText,
    },
    comment: actionText,
  };
}

export async function runRummikubAITurn(
  state: RummikubState,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<RummikubAITurnResult> {
  const result = executeProgramRummikubTurn(state);
  if (!useLLM || !isLLMReady(llmConfig) || result.nextState.winner) {
    return result;
  }

  try {
    const reply = await callLLMChat(
      llmConfig,
      [
        {
          role: 'user',
          content: `你是拉密数字牌(Rummikub)AI对手「数字大师」。刚才的动作是：“${result.comment}”。你目前剩 ${result.nextState.aiHand.length} 张牌，人类玩家剩 ${result.nextState.humanHand.length} 张牌。请用一句简短俏皮的话（不超过20字）点评当前局势。`,
        },
      ],
      { temperature: 0.7, maxTokens: 50 }
    );
    if (reply) {
      return {
        ...result,
        comment: reply.replace(/^["“]|["”]$/g, '').trim(),
      };
    }
  } catch {
    // ignore LLM commentary error
  }

  return result;
}
