import { callLLMChat, extractJSON, LLMConfig } from '../../services/llm';
import { CARD_MAP } from './cards';
import { ARENA_W, BRIDGE_LEFT_X, BRIDGE_RIGHT_X, deployCard } from './engine';
import { GameState, LLMTacticalMove } from './types';

function summarizeStateForLLM(state: GameState): string {
  const towers = state.towers.map((t) => {
    const side = t.team === 'enemy' ? '我方(红)' : '敌方(蓝)';
    const name =
      t.kind === 'king'
        ? '国王塔'
        : t.lane === 'left'
          ? '左路公主塔'
          : '右路公主塔';
    return `${side}${name}:${t.destroyed ? '已毁' : `${Math.round(t.hp)}/${t.maxHp}`}`;
  });

  const leftPlayerUnits = state.units
    .filter((u) => u.team === 'player' && u.x < ARENA_W / 2)
    .map((u) => `${CARD_MAP[u.cardId]?.name ?? u.cardId}(y=${Math.round(u.y)},hp=${Math.round(u.hp)})`);
  const rightPlayerUnits = state.units
    .filter((u) => u.team === 'player' && u.x >= ARENA_W / 2)
    .map((u) => `${CARD_MAP[u.cardId]?.name ?? u.cardId}(y=${Math.round(u.y)},hp=${Math.round(u.hp)})`);

  const handDesc = state.enemyDeck.hand
    .map((id) => {
      const c = CARD_MAP[id];
      return c ? `${c.id}(${c.name},${c.cost}费,${c.type === 'spell' ? '法术' : c.movement === 'air' ? '空中' : '地面'})` : id;
    })
    .join('、');

  return [
    `剩余时间:${Math.ceil(state.timeRemaining)}秒${state.overtime ? '(加时赛)' : ''}，当前圣水倍率:${state.elixirRate}x`,
    `我方当前圣水:${state.enemyElixir.toFixed(1)}/10`,
    `防御塔状态: ${towers.join(' | ')}`,
    `对手(蓝方)左路兵力(y越小越靠近我方塔): ${leftPlayerUnits.length ? leftPlayerUnits.join(', ') : '无'}`,
    `对手(蓝方)右路兵力: ${rightPlayerUnits.length ? rightPlayerUnits.join(', ') : '无'}`,
    `我方当前手牌: ${handDesc}`,
  ].join('\n');
}

export async function requestLLMTacticalMove(
  config: LLMConfig,
  state: GameState
): Promise<LLMTacticalMove | null> {
  const affordableIds = state.enemyDeck.hand.filter(
    (id) => (CARD_MAP[id]?.cost ?? 99) <= state.enemyElixir
  );
  if (affordableIds.length === 0) return null;

  const snapshot = summarizeStateForLLM(state);
  const systemPrompt =
    '你是《皇室战争》传奇段位AI指挥官（操控上方红方，对手是下方蓝方）。请根据战局从当前圣水足够的手牌中选择1张出牌，返回严格JSON：{"cardId":"手牌英文id","lane":"left或right","zone":"defense或bridge或back","taunt":"不超过18字的简短战术播报或挑衅"}。只输出JSON，不要多余文字。';

  const reply = await callLLMChat(
    { ...config, timeoutMs: Math.min(config.timeoutMs || 12000, 12000) },
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: snapshot },
    ],
    { temperature: 0.45, maxTokens: 140, jsonMode: true }
  );

  const parsed = extractJSON<Partial<LLMTacticalMove>>(reply);
  if (!parsed || !parsed.cardId) return null;

  const validCardId = affordableIds.includes(parsed.cardId)
    ? parsed.cardId
    : affordableIds[0];
  const lane: 'left' | 'right' = parsed.lane === 'right' ? 'right' : 'left';
  const zone: 'back' | 'bridge' | 'defense' =
    parsed.zone === 'back' || parsed.zone === 'bridge' || parsed.zone === 'defense'
      ? parsed.zone
      : 'defense';

  return {
    cardId: validCardId,
    lane,
    zone,
    taunt: typeof parsed.taunt === 'string' ? parsed.taunt.slice(0, 28) : undefined,
  };
}

export function executeLLMMoveOnState(
  state: GameState,
  move: LLMTacticalMove
): boolean {
  const handIdx = state.enemyDeck.hand.indexOf(move.cardId);
  if (handIdx === -1) return false;
  const card = CARD_MAP[move.cardId];
  if (!card || state.enemyElixir < card.cost) return false;

  const laneX = move.lane === 'left' ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;

  let x = laneX + (Math.random() - 0.5) * 1.1;
  let y = 12.6;

  if (card.type === 'spell') {
    // Target largest enemy cluster in chosen lane, or player princess tower
    const laneUnits = state.units.filter(
      (u) =>
        u.team === 'player' &&
        (move.lane === 'left' ? u.x < ARENA_W / 2 : u.x >= ARENA_W / 2)
    );
    if (laneUnits.length > 0) {
      const target = laneUnits[0];
      x = target.x;
      y = target.y;
    } else {
      const tower = state.towers.find(
        (t) =>
          t.team === 'player' &&
          !t.destroyed &&
          (t.lane === move.lane || t.kind === 'king')
      );
      if (tower) {
        x = tower.x;
        y = tower.y;
      }
    }
  } else if (card.type === 'building') {
    x = 9 + (move.lane === 'left' ? -1.4 : 1.4);
    y = 10.5;
  } else if (move.zone === 'back') {
    y = 4.6;
  } else if (move.zone === 'defense') {
    y = 9.4;
  } else {
    y = 13.1;
  }

  return deployCard(state, 'enemy', handIdx, x, y);
}
