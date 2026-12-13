import { AvatarId } from '../../components/GameAvatars';

export type LLCardValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface LLCardDef {
  value: LLCardValue;
  name: string;
  count: number;
  shortDesc: string;
  color: string;
}

export const LL_CARDS: Record<LLCardValue, LLCardDef> = {
  1: { value: 1, name: '侍卫', count: 5, shortDesc: '猜对手非侍卫牌，猜中淘汰', color: 'border-indigo-300 bg-indigo-50 text-indigo-900' },
  2: { value: 2, name: '神父', count: 2, shortDesc: '偷看一名对手的手牌', color: 'border-sky-300 bg-sky-50 text-sky-900' },
  3: { value: 3, name: '男爵', count: 2, shortDesc: '与一名对手拼点，小者淘汰', color: 'border-amber-300 bg-amber-50 text-amber-900' },
  4: { value: 4, name: '侍女', count: 2, shortDesc: '直到下回合前免疫所有效果', color: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  5: { value: 5, name: '王子', count: 2, shortDesc: '指定一人弃手牌重摸(含自己)', color: 'border-purple-300 bg-purple-50 text-purple-900' },
  6: { value: 6, name: '国王', count: 1, shortDesc: '与一名对手交换手牌', color: 'border-orange-300 bg-orange-50 text-orange-900' },
  7: { value: 7, name: '伯爵夫人', count: 1, shortDesc: '若与国王/王子同手必须打出', color: 'border-rose-300 bg-rose-50 text-rose-900' },
  8: { value: 8, name: '公主', count: 1, shortDesc: '打出或被弃掉立即出局', color: 'border-pink-400 bg-pink-50 text-pink-900' },
};

export interface LLPlayer {
  id: number;
  name: string;
  isHuman: boolean;
  avatar: AvatarId;
  hand: LLCardValue[];
  discards: LLCardValue[];
  alive: boolean;
  protected: boolean;
  hearts: number;
}

export interface LLState {
  deck: LLCardValue[];
  burnedCard: LLCardValue;
  players: LLPlayer[];
  turn: number; // 0..3
  round: number;
  targetHearts: number;
  roundWinner: number | null;
  matchWinner: number | null;
  lastAction: string;
  peekInfo: string; // Secret info only for human (e.g. Priest peek)
  aiMemory: Record<number, LLCardValue | null>; // What AI knows about others
}

export interface LLPlayAction {
  cardIndex: 0 | 1;
  targetId?: number;
  guardGuess?: LLCardValue;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildDeck(): LLCardValue[] {
  const deck: LLCardValue[] = [];
  ([1, 2, 3, 4, 5, 6, 7, 8] as LLCardValue[]).forEach((v) => {
    for (let i = 0; i < LL_CARDS[v].count; i++) deck.push(v);
  });
  return shuffle(deck);
}

const NAMES = ['你', '安妮女爵', '奥兰多公爵', '罗宾侍卫'];
const AVATARS: AvatarId[] = ['player', 'royal_princess', 'royal_noble', 'royal_guard'];

export function createLoveLetterMatch(targetHearts = 3, existingHearts?: number[], round = 1): LLState {
  const deck = buildDeck();
  const burnedCard = deck.pop()!;

  const players: LLPlayer[] = [0, 1, 2, 3].map((id) => ({
    id,
    name: NAMES[id],
    isHuman: id === 0,
    avatar: AVATARS[id],
    hand: [deck.pop()!],
    discards: [],
    alive: true,
    protected: false,
    hearts: existingHearts ? existingHearts[id] : 0,
  }));

  // Starting player (0) draws second card
  players[0].hand.push(deck.pop()!);

  return {
    deck,
    burnedCard,
    players,
    turn: 0,
    round,
    targetHearts,
    roundWinner: null,
    matchWinner: null,
    lastAction: `第 ${round} 轮开始！已暗置 1 张牌，轮到你出牌`,
    peekInfo: '',
    aiMemory: {},
  };
}

export function mustPlayCountess(hand: LLCardValue[]): boolean {
  return hand.includes(7) && (hand.includes(5) || hand.includes(6));
}

export function getValidTargets(state: LLState, actorId: number, card: LLCardValue): number[] {
  if (card === 4 || card === 7 || card === 8) return [];
  const others = state.players
    .filter((p) => p.id !== actorId && p.alive && !p.protected)
    .map((p) => p.id);
  if (card === 5) {
    // Prince can target self even if others are protected
    return [...others, actorId];
  }
  return others;
}

function advanceTurnOrFinishRound(state: LLState): LLState {
  const alivePlayers = state.players.filter((p) => p.alive);

  // Check if only 1 player remains or deck is empty
  if (alivePlayers.length <= 1 || state.deck.length === 0) {
    let winner = alivePlayers[0];
    if (alivePlayers.length > 1) {
      // Highest hand card wins; tie-breaker: highest discard sum
      winner = [...alivePlayers].sort((a, b) => {
        const ha = a.hand[0] ?? 0;
        const hb = b.hand[0] ?? 0;
        if (hb !== ha) return hb - ha;
        const da = a.discards.reduce((s, x) => s + x, 0);
        const db = b.discards.reduce((s, x) => s + x, 0);
        return db - da;
      })[0];
    }

    const players = state.players.map((p) =>
      p.id === winner.id ? { ...p, hearts: p.hearts + 1 } : p
    );
    const updatedWinner = players[winner.id];
    const matchWinner = updatedWinner.hearts >= state.targetHearts ? winner.id : null;

    const reason =
      alivePlayers.length <= 1
        ? `${winner.name} 成为最后幸存者，赢得本轮爱心！`
        : `牌库耗尽拼点，${winner.name} 以【${LL_CARDS[winner.hand[0]].name}(${winner.hand[0]})】赢得本轮爱心！`;

    return {
      ...state,
      players,
      roundWinner: winner.id,
      matchWinner,
      lastAction: matchWinner !== null ? `👑 ${winner.name} 集齐 ${state.targetHearts} 颗爱心，赢得整场胜利！` : reason,
    };
  }

  // Find next alive player and draw a card for them
  let nextTurn = (state.turn + 1) % 4;
  while (!state.players[nextTurn].alive) {
    nextTurn = (nextTurn + 1) % 4;
  }

  const deck = [...state.deck];
  const drawn = deck.pop()!;
  const players = state.players.map((p) =>
    p.id === nextTurn
      ? { ...p, protected: false, hand: [...p.hand, drawn] }
      : p
  );

  return {
    ...state,
    deck,
    players,
    turn: nextTurn,
  };
}

export function applyLoveLetterPlay(state: LLState, action: LLPlayAction): LLState {
  if (state.roundWinner !== null || state.matchWinner !== null) return state;

  const actorIdx = state.turn;
  const players = state.players.map((p) => ({
    ...p,
    hand: [...p.hand],
    discards: [...p.discards],
  }));
  const actor = players[actorIdx];
  const playedCard = actor.hand[action.cardIndex];
  if (!playedCard) return state;

  // Enforce Countess rule
  if (mustPlayCountess(actor.hand) && playedCard !== 7) {
    return state;
  }

  actor.hand.splice(action.cardIndex, 1);
  actor.discards.push(playedCard);

  const deck = [...state.deck];
  const aiMemory = { ...state.aiMemory };
  let peekInfo = state.peekInfo;
  let msg = `${actor.name} 打出了【${LL_CARDS[playedCard].name}(${playedCard})】`;

  const validTargets = getValidTargets({ ...state, players }, actorIdx, playedCard);
  const targetId =
    action.targetId !== undefined && validTargets.includes(action.targetId)
      ? action.targetId
      : validTargets[0];

  if (playedCard === 8) {
    actor.alive = false;
    msg += '，主动弃掉公主直接出局！';
  } else if (playedCard === 7) {
    msg += '（贵族礼仪，无额外效果）';
  } else if (playedCard === 4) {
    actor.protected = true;
    msg += '，获得侍女守护免疫一轮！';
  } else if (targetId === undefined) {
    msg += '，但场上其余玩家均受侍女保护，效果落空';
  } else {
    const target = players[targetId];
    if (playedCard === 1) {
      const guess: LLCardValue = action.guardGuess && action.guardGuess !== 1 ? action.guardGuess : 8;
      if (target.hand[0] === guess) {
        target.alive = false;
        target.discards.push(target.hand.pop()!);
        msg += ` 指认 ${target.name} 为【${LL_CARDS[guess].name}】——命中！${target.name} 出局！`;
      } else {
        msg += ` 指认 ${target.name} 为【${LL_CARDS[guess].name}】——未猜中`;
      }
    } else if (playedCard === 2) {
      const seen = target.hand[0];
      if (actor.isHuman) {
        peekInfo = `神父偷看结果：${target.name} 当前手牌是【${LL_CARDS[seen].name}(${seen})】`;
      } else {
        aiMemory[targetId] = seen;
      }
      msg += ` 悄悄查看了 ${target.name} 的手牌`;
    } else if (playedCard === 3) {
      const myVal = actor.hand[0];
      const oppVal = target.hand[0];
      if (myVal > oppVal) {
        target.alive = false;
        target.discards.push(target.hand.pop()!);
        msg += ` 与 ${target.name} 拼点获胜！${target.name}（${LL_CARDS[oppVal].name}）出局！`;
      } else if (myVal < oppVal) {
        actor.alive = false;
        actor.discards.push(actor.hand.pop()!);
        msg += ` 与 ${target.name} 拼点落败！${actor.name}（${LL_CARDS[myVal].name}）出局！`;
      } else {
        msg += ` 与 ${target.name} 拼点平手，相安无事`;
      }
    } else if (playedCard === 5) {
      const discarded = target.hand.pop()!;
      target.discards.push(discarded);
      if (discarded === 8) {
        target.alive = false;
        msg += ` 迫使 ${target.name} 弃掉了【公主】，${target.name} 出局！`;
      } else {
        const replacement = deck.length > 0 ? deck.pop()! : state.burnedCard;
        target.hand.push(replacement);
        aiMemory[targetId] = null;
        msg += ` 迫使 ${target.name} 弃掉【${LL_CARDS[discarded].name}】并重摸 1 张牌`;
      }
    } else if (playedCard === 6) {
      const tmp = actor.hand[0];
      actor.hand[0] = target.hand[0];
      target.hand[0] = tmp;
      if (actor.isHuman) {
        peekInfo = `国王换牌：你将【${LL_CARDS[tmp].name}(${tmp})】换给了 ${target.name}`;
      } else {
        aiMemory[targetId] = tmp;
      }
      msg += ` 与 ${target.name} 交换了手牌！`;
    }
  }

  return advanceTurnOrFinishRound({
    ...state,
    deck,
    players,
    lastAction: msg,
    peekInfo,
    aiMemory,
  });
}
