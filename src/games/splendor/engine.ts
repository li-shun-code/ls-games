export type GemColor = 'white' | 'blue' | 'green' | 'red' | 'black';
export type TokenColor = GemColor | 'gold';

export const GEM_COLORS: GemColor[] = ['white', 'blue', 'green', 'red', 'black'];
export const TOKEN_COLORS: TokenColor[] = ['white', 'blue', 'green', 'red', 'black', 'gold'];

export const GEM_META: Record<
  TokenColor,
  { name: string; short: string; bg: string; border: string; text: string; dot: string }
> = {
  white: {
    name: '钻石',
    short: '钻',
    bg: 'bg-stone-50',
    border: 'border-stone-300',
    text: 'text-stone-700',
    dot: 'bg-white border border-stone-400',
  },
  blue: {
    name: '蓝宝',
    short: '蓝',
    bg: 'bg-sky-50',
    border: 'border-sky-300',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
  },
  green: {
    name: '祖母绿',
    short: '绿',
    bg: 'bg-emerald-50',
    border: 'border-emerald-300',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
  red: {
    name: '红宝',
    short: '红',
    bg: 'bg-rose-50',
    border: 'border-rose-300',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
  },
  black: {
    name: '玛瑙',
    short: '黑',
    bg: 'bg-stone-800',
    border: 'border-stone-900',
    text: 'text-white',
    dot: 'bg-stone-900',
  },
  gold: {
    name: '黄金',
    short: '金',
    bg: 'bg-amber-100',
    border: 'border-amber-400',
    text: 'text-amber-800',
    dot: 'bg-amber-400',
  },
};

export interface DevCard {
  id: string;
  tier: 1 | 2 | 3;
  bonus: GemColor;
  points: number;
  cost: Partial<Record<GemColor, number>>;
}

export interface NobleTile {
  id: string;
  name: string;
  points: number;
  req: Partial<Record<GemColor, number>>;
}

export interface SplendorPlayer {
  id: 'human' | 'ai';
  name: string;
  tokens: Record<TokenColor, number>;
  bonuses: Record<GemColor, number>;
  reserved: DevCard[];
  nobles: NobleTile[];
  points: number;
  cardCount: number;
}

export interface SplendorState {
  bank: Record<TokenColor, number>;
  decks: Record<1 | 2 | 3, DevCard[]>;
  market: Record<1 | 2 | 3, (DevCard | null)[]>;
  nobles: NobleTile[];
  players: {
    human: SplendorPlayer;
    ai: SplendorPlayer;
  };
  turn: 'human' | 'ai';
  round: number;
  winner: 'human' | 'ai' | 'draw' | null;
  lastAction: string;
  targetPoints: number;
}

export type SplendorAction =
  | { type: 'take_diff'; colors: GemColor[] }
  | { type: 'take_same'; color: GemColor }
  | { type: 'buy_market'; tier: 1 | 2 | 3; slot: number }
  | { type: 'buy_reserved'; index: number }
  | { type: 'reserve_market'; tier: 1 | 2 | 3; slot: number };

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildDecks(): Record<1 | 2 | 3, DevCard[]> {
  const tier1: DevCard[] = [];
  const tier2: DevCard[] = [];
  const tier3: DevCard[] = [];
  let idCounter = 1;

  // Balanced authentic-style Splendor card distribution across 5 gem colors
  GEM_COLORS.forEach((bonus, idx) => {
    const c1 = GEM_COLORS[(idx + 1) % 5];
    const c2 = GEM_COLORS[(idx + 2) % 5];
    const c3 = GEM_COLORS[(idx + 3) % 5];
    const c4 = GEM_COLORS[(idx + 4) % 5];

    // Tier 1 (6 per color = 30 cards)
    tier1.push(
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 0, cost: { [c1]: 1, [c2]: 1, [c3]: 1, [c4]: 1 } },
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 0, cost: { [c1]: 2, [c2]: 1 } },
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 0, cost: { [c2]: 2, [c3]: 2 } },
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 0, cost: { [c3]: 3 } },
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 0, cost: { [c1]: 1, [c3]: 2, [c4]: 1 } },
      { id: `t1_${idCounter++}`, tier: 1, bonus, points: 1, cost: { [c4]: 4 } }
    );

    // Tier 2 (5 per color = 25 cards)
    tier2.push(
      { id: `t2_${idCounter++}`, tier: 2, bonus, points: 1, cost: { [c1]: 2, [c2]: 2, [c3]: 3 } },
      { id: `t2_${idCounter++}`, tier: 2, bonus, points: 1, cost: { [bonus]: 2, [c1]: 3, [c4]: 2 } },
      { id: `t2_${idCounter++}`, tier: 2, bonus, points: 2, cost: { [c2]: 5 } },
      { id: `t2_${idCounter++}`, tier: 2, bonus, points: 2, cost: { [c1]: 4, [c3]: 2, [c4]: 1 } },
      { id: `t2_${idCounter++}`, tier: 2, bonus, points: 3, cost: { [bonus]: 6 } }
    );

    // Tier 3 (4 per color = 20 cards)
    tier3.push(
      { id: `t3_${idCounter++}`, tier: 3, bonus, points: 3, cost: { [c1]: 3, [c2]: 3, [c3]: 5, [c4]: 3 } },
      { id: `t3_${idCounter++}`, tier: 3, bonus, points: 4, cost: { [c4]: 7 } },
      { id: `t3_${idCounter++}`, tier: 3, bonus, points: 4, cost: { [bonus]: 3, [c3]: 6, [c4]: 3 } },
      { id: `t3_${idCounter++}`, tier: 3, bonus, points: 5, cost: { [bonus]: 3, [c4]: 7 } }
    );
  });

  return {
    1: shuffle(tier1),
    2: shuffle(tier2),
    3: shuffle(tier3),
  };
}

const ALL_NOBLES: NobleTile[] = [
  { id: 'n1', name: '伊莎贝拉女王', points: 3, req: { white: 4, black: 4 } },
  { id: 'n2', name: '查理五世', points: 3, req: { white: 3, red: 3, black: 3 } },
  { id: 'n3', name: '美第奇公爵', points: 3, req: { blue: 4, green: 4 } },
  { id: 'n4', name: '凯瑟琳王后', points: 3, req: { blue: 3, green: 3, red: 3 } },
  { id: 'n5', name: '苏莱曼大帝', points: 3, req: { green: 4, red: 4 } },
  { id: 'n6', name: '亨利八世', points: 3, req: { red: 4, black: 4 } },
  { id: 'n7', name: '安妮女爵', points: 3, req: { white: 3, blue: 3, green: 3 } },
];

function emptyTokens(): Record<TokenColor, number> {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
}

function emptyBonuses(): Record<GemColor, number> {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0 };
}

export function totalTokens(tokens: Record<TokenColor, number>): number {
  return TOKEN_COLORS.reduce((s, c) => s + tokens[c], 0);
}

export function createInitialSplendorState(targetPoints = 15): SplendorState {
  const decks = buildDecks();
  const market: Record<1 | 2 | 3, (DevCard | null)[]> = {
    1: [decks[1].pop() ?? null, decks[1].pop() ?? null, decks[1].pop() ?? null, decks[1].pop() ?? null],
    2: [decks[2].pop() ?? null, decks[2].pop() ?? null, decks[2].pop() ?? null, decks[2].pop() ?? null],
    3: [decks[3].pop() ?? null, decks[3].pop() ?? null, decks[3].pop() ?? null, decks[3].pop() ?? null],
  };

  return {
    // 2-player official rule: 4 of each gem + 5 gold
    bank: { white: 4, blue: 4, green: 4, red: 4, black: 4, gold: 5 },
    decks,
    market,
    nobles: shuffle(ALL_NOBLES).slice(0, 3),
    players: {
      human: {
        id: 'human',
        name: '你',
        tokens: emptyTokens(),
        bonuses: emptyBonuses(),
        reserved: [],
        nobles: [],
        points: 0,
        cardCount: 0,
      },
      ai: {
        id: 'ai',
        name: '威尼斯宝石商',
        tokens: emptyTokens(),
        bonuses: emptyBonuses(),
        reserved: [],
        nobles: [],
        points: 0,
        cardCount: 0,
      },
    },
    turn: 'human',
    round: 1,
    winner: null,
    lastAction: '开局！先达到 15 点声望者获胜',
    targetPoints,
  };
}

export function canAffordCard(player: SplendorPlayer, card: DevCard): boolean {
  let goldNeeded = 0;
  for (const color of GEM_COLORS) {
    const req = card.cost[color] ?? 0;
    const net = Math.max(0, req - player.bonuses[color]);
    if (player.tokens[color] < net) {
      goldNeeded += net - player.tokens[color];
    }
  }
  return goldNeeded <= player.tokens.gold;
}

export function missingTokensForCard(player: SplendorPlayer, card: DevCard): Record<GemColor, number> {
  const miss: Record<GemColor, number> = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const color of GEM_COLORS) {
    const req = card.cost[color] ?? 0;
    const net = Math.max(0, req - player.bonuses[color]);
    miss[color] = Math.max(0, net - player.tokens[color]);
  }
  return miss;
}

function trimTokensToCap(player: SplendorPlayer, bank: Record<TokenColor, number>): void {
  // Enforce 10-token cap cleanly by returning excess non-gold tokens first
  while (totalTokens(player.tokens) > 10) {
    let maxColor: TokenColor = 'white';
    let maxVal = -1;
    for (const c of GEM_COLORS) {
      if (player.tokens[c] > maxVal) {
        maxVal = player.tokens[c];
        maxColor = c;
      }
    }
    if (maxVal <= 0) maxColor = 'gold';
    player.tokens[maxColor] -= 1;
    bank[maxColor] += 1;
  }
}

function checkNobles(player: SplendorPlayer, nobles: NobleTile[]): NobleTile | null {
  for (let i = 0; i < nobles.length; i++) {
    const n = nobles[i];
    const ok = GEM_COLORS.every((c) => player.bonuses[c] >= (n.req[c] ?? 0));
    if (ok) {
      const [claimed] = nobles.splice(i, 1);
      player.nobles.push(claimed);
      player.points += claimed.points;
      return claimed;
    }
  }
  return null;
}

export function applySplendorAction(state: SplendorState, action: SplendorAction): SplendorState {
  if (state.winner) return state;

  const next: SplendorState = {
    ...state,
    bank: { ...state.bank },
    decks: {
      1: [...state.decks[1]],
      2: [...state.decks[2]],
      3: [...state.decks[3]],
    },
    market: {
      1: [...state.market[1]],
      2: [...state.market[2]],
      3: [...state.market[3]],
    },
    nobles: [...state.nobles],
    players: {
      human: {
        ...state.players.human,
        tokens: { ...state.players.human.tokens },
        bonuses: { ...state.players.human.bonuses },
        reserved: [...state.players.human.reserved],
        nobles: [...state.players.human.nobles],
      },
      ai: {
        ...state.players.ai,
        tokens: { ...state.players.ai.tokens },
        bonuses: { ...state.players.ai.bonuses },
        reserved: [...state.players.ai.reserved],
        nobles: [...state.players.ai.nobles],
      },
    },
  };

  const actorKey = next.turn;
  const player = next.players[actorKey];
  let actionDesc = '';

  if (action.type === 'take_diff') {
    const unique = Array.from(new Set(action.colors)).slice(0, 3);
    const taken: GemColor[] = [];
    for (const c of unique) {
      if (next.bank[c] > 0) {
        next.bank[c] -= 1;
        player.tokens[c] += 1;
        taken.push(c);
      }
    }
    trimTokensToCap(player, next.bank);
    actionDesc = `${player.name} 拿取了 ${taken.map((c) => GEM_META[c].name).join('、')}`;
  } else if (action.type === 'take_same') {
    if (next.bank[action.color] >= 4) {
      next.bank[action.color] -= 2;
      player.tokens[action.color] += 2;
      trimTokensToCap(player, next.bank);
      actionDesc = `${player.name} 拿取了 2 枚${GEM_META[action.color].name}`;
    } else {
      return state;
    }
  } else if (action.type === 'buy_market' || action.type === 'buy_reserved') {
    let card: DevCard | null = null;
    if (action.type === 'buy_market') {
      card = next.market[action.tier][action.slot];
    } else {
      card = player.reserved[action.index] ?? null;
    }
    if (!card || !canAffordCard(player, card)) return state;

    // Pay cost
    let goldSpent = 0;
    for (const c of GEM_COLORS) {
      const req = card.cost[c] ?? 0;
      const net = Math.max(0, req - player.bonuses[c]);
      const payGem = Math.min(player.tokens[c], net);
      player.tokens[c] -= payGem;
      next.bank[c] += payGem;
      goldSpent += net - payGem;
    }
    player.tokens.gold -= goldSpent;
    next.bank.gold += goldSpent;

    player.bonuses[card.bonus] += 1;
    player.points += card.points;
    player.cardCount += 1;

    if (action.type === 'buy_market') {
      next.market[action.tier][action.slot] = next.decks[action.tier].pop() ?? null;
    } else {
      player.reserved.splice(action.index, 1);
    }

    actionDesc = `${player.name} 购买了 ${card.tier} 级${GEM_META[card.bonus].name}卡${card.points > 0 ? ` (+${card.points}分)` : ''}`;
  } else if (action.type === 'reserve_market') {
    if (player.reserved.length >= 3) return state;
    const card = next.market[action.tier][action.slot];
    if (!card) return state;
    player.reserved.push(card);
    next.market[action.tier][action.slot] = next.decks[action.tier].pop() ?? null;
    let gotGold = false;
    if (next.bank.gold > 0) {
      next.bank.gold -= 1;
      player.tokens.gold += 1;
      gotGold = true;
      trimTokensToCap(player, next.bank);
    }
    actionDesc = `${player.name} 预留了 1 张 ${card.tier} 级卡${gotGold ? '并获得 1 枚黄金' : ''}`;
  }

  // Check noble visit
  const noble = checkNobles(player, next.nobles);
  if (noble) {
    actionDesc += ` · 贵族「${noble.name}」来访 (+3分)!`;
  }

  // Advance turn & check end of round win condition
  if (actorKey === 'human') {
    next.turn = 'ai';
  } else {
    next.turn = 'human';
    next.round += 1;
    // End of equal turns: check if anyone reached targetPoints
    const hPts = next.players.human.points;
    const aPts = next.players.ai.points;
    if (hPts >= next.targetPoints || aPts >= next.targetPoints) {
      if (hPts > aPts) next.winner = 'human';
      else if (aPts > hPts) next.winner = 'ai';
      else if (next.players.human.cardCount < next.players.ai.cardCount) next.winner = 'human';
      else if (next.players.ai.cardCount < next.players.human.cardCount) next.winner = 'ai';
      else next.winner = 'draw';
    }
  }

  next.lastAction = actionDesc;
  return next;
}
