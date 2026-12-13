import { LLMConfig, callLLMChat, isLLMReady } from '../../services/llm';
import {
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

  if (!aiMelded) {
    if (totalInitialPoints >= 30 && newMelds.length > 0) {
      table.push(...newMelds);
      aiMelded = true;
    } else {
      hand = [...state.aiHand];
      playedTilesCount = 0;
    }
  } else {
    table.push(...newMelds);
  }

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
          role: 'system',
          content: '你是拉密数字牌(Rummikub)高手对手「数字大师」，说话干练机智，像真人牌友一样简短点评局势（不超过20字，不要引号和旁白）。',
        },
        {
          role: 'user',
          content: `本回合动作：“${result.comment}”。桌面已有 ${result.nextState.table.length} 组牌，牌池剩 ${result.nextState.pool.length} 张，你剩 ${result.nextState.aiHand.length} 张牌，对手剩 ${result.nextState.humanHand.length} 张牌。请点评一句：`,
        },
      ],
      { temperature: 0.65, maxTokens: 50 }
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
