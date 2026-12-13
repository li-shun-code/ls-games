export type Suit = '♠' | '♥' | '♣' | '♦' | 'J';

export interface Card {
  id: string;
  suit: Suit;
  rank: number; // 3..10, 11=J, 12=Q, 13=K, 14=A, 15=2, 16=小王, 17=大王
  label: string;
}

export type HandType =
  | 'single'
  | 'pair'
  | 'triple'
  | 'triple_one'
  | 'triple_pair'
  | 'straight'
  | 'pair_straight'
  | 'airplane'
  | 'airplane_single'
  | 'airplane_pair'
  | 'four_two_single'
  | 'four_two_pair'
  | 'bomb'
  | 'rocket';

export interface HandCombo {
  type: HandType;
  mainRank: number; // primary comparison rank
  length: number; // total card count (or sequence length for straights/airplanes)
  cards: Card[];
  name: string;
}

export const RANK_LABEL: Record<number, string> = {
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
  16: '小王',
  17: '大王',
};

export function createDeck(): Card[] {
  const suits: Suit[] = ['♠', '♥', '♣', '♦'];
  const deck: Card[] = [];
  for (let rank = 3; rank <= 15; rank++) {
    for (const suit of suits) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        label: RANK_LABEL[rank],
      });
    }
  }
  deck.push({ id: 'J-16', suit: 'J', rank: 16, label: '小王' });
  deck.push({ id: 'J-17', suit: 'J', rank: 17, label: '大王' });
  return deck;
}

export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return a.suit.localeCompare(b.suit);
  });
}

export function dealDeck(): { hands: [Card[], Card[], Card[]]; bottom: Card[] } {
  const deck = createDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    hands: [
      sortCards(deck.slice(0, 17)),
      sortCards(deck.slice(17, 34)),
      sortCards(deck.slice(34, 51)),
    ],
    bottom: sortCards(deck.slice(51, 54)),
  };
}

function getRankCounts(cards: Card[]): Map<number, Card[]> {
  const map = new Map<number, Card[]>();
  for (const c of cards) {
    const arr = map.get(c.rank) || [];
    arr.push(c);
    map.set(c.rank, arr);
  }
  return map;
}

function isConsecutive(ranks: number[]): boolean {
  if (ranks.length === 0) return false;
  for (const r of ranks) {
    if (r >= 15) return false; // 2 and Jokers cannot be in straights/airplanes
  }
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

export function classifyHand(cards: Card[]): HandCombo | null {
  const n = cards.length;
  if (n === 0) return null;

  const sorted = sortCards(cards);
  const counts = getRankCounts(sorted);
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return a[0] - b[0];
  });

  // Rocket
  if (n === 2 && counts.has(16) && counts.has(17)) {
    return { type: 'rocket', mainRank: 17, length: 2, cards: sorted, name: '王炸' };
  }

  // Single
  if (n === 1) {
    return {
      type: 'single',
      mainRank: sorted[0].rank,
      length: 1,
      cards: sorted,
      name: `单张 ${sorted[0].label}`,
    };
  }

  // Pair
  if (n === 2 && groups.length === 1) {
    return {
      type: 'pair',
      mainRank: groups[0][0],
      length: 2,
      cards: sorted,
      name: `对${RANK_LABEL[groups[0][0]]}`,
    };
  }

  // Triple
  if (n === 3 && groups.length === 1) {
    return {
      type: 'triple',
      mainRank: groups[0][0],
      length: 3,
      cards: sorted,
      name: `三个${RANK_LABEL[groups[0][0]]}`,
    };
  }

  // Bomb
  if (n === 4 && groups.length === 1) {
    return {
      type: 'bomb',
      mainRank: groups[0][0],
      length: 4,
      cards: sorted,
      name: `炸弹 ${RANK_LABEL[groups[0][0]]}`,
    };
  }

  // Triple + 1
  if (n === 4 && groups.length === 2 && groups[0][1].length === 3) {
    return {
      type: 'triple_one',
      mainRank: groups[0][0],
      length: 4,
      cards: sorted,
      name: `三带一`,
    };
  }

  // Triple + Pair
  if (n === 5 && groups.length === 2 && groups[0][1].length === 3 && groups[1][1].length === 2) {
    return {
      type: 'triple_pair',
      mainRank: groups[0][0],
      length: 5,
      cards: sorted,
      name: `三带一对`,
    };
  }

  // Straight (5+ singles)
  if (n >= 5 && groups.length === n && groups.every((g) => g[1].length === 1)) {
    const ranks = groups.map((g) => g[0]).sort((a, b) => a - b);
    if (isConsecutive(ranks)) {
      return {
        type: 'straight',
        mainRank: ranks[0],
        length: n,
        cards: sorted,
        name: `${n}连顺`,
      };
    }
  }

  // Consecutive Pairs (3+ pairs)
  if (n >= 6 && n % 2 === 0 && groups.every((g) => g[1].length === 2)) {
    const ranks = groups.map((g) => g[0]).sort((a, b) => a - b);
    if (ranks.length >= 3 && isConsecutive(ranks)) {
      return {
        type: 'pair_straight',
        mainRank: ranks[0],
        length: n,
        cards: sorted,
        name: `${ranks.length}连对`,
      };
    }
  }

  // Four + Two Singles
  if (n === 6 && groups[0][1].length === 4) {
    return {
      type: 'four_two_single',
      mainRank: groups[0][0],
      length: 6,
      cards: sorted,
      name: '四带二',
    };
  }

  // Four + Two Pairs
  if (
    n === 8 &&
    groups.length === 3 &&
    groups[0][1].length === 4 &&
    groups[1][1].length === 2 &&
    groups[2][1].length === 2
  ) {
    return {
      type: 'four_two_pair',
      mainRank: groups[0][0],
      length: 8,
      cards: sorted,
      name: '四带两对',
    };
  }

  // Airplanes (2+ consecutive triples)
  const tripleRanks = Array.from(counts.entries())
    .filter(([, arr]) => arr.length >= 3)
    .map(([r]) => r)
    .filter((r) => r < 15)
    .sort((a, b) => a - b);

  if (tripleRanks.length >= 2) {
    // Check all consecutive runs of triples of length k >= 2
    for (let k = tripleRanks.length; k >= 2; k--) {
      for (let start = 0; start <= tripleRanks.length - k; start++) {
        const seq = tripleRanks.slice(start, start + k);
        if (!isConsecutive(seq)) continue;

        if (n === k * 3) {
          return {
            type: 'airplane',
            mainRank: seq[0],
            length: n,
            cards: sorted,
            name: '飞机',
          };
        }
        if (n === k * 4) {
          return {
            type: 'airplane_single',
            mainRank: seq[0],
            length: n,
            cards: sorted,
            name: '飞机带单',
          };
        }
        if (n === k * 5) {
          // Remaining cards must form k pairs
          const seqSet = new Set(seq);
          let pairCount = 0;
          let validPairs = true;
          for (const [r, arr] of counts.entries()) {
            const rem = seqSet.has(r) ? arr.length - 3 : arr.length;
            if (rem === 0) continue;
            if (rem === 2) pairCount += 1;
            else if (rem === 4) pairCount += 2;
            else {
              validPairs = false;
              break;
            }
          }
          if (validPairs && pairCount === k) {
            return {
              type: 'airplane_pair',
              mainRank: seq[0],
              length: n,
              cards: sorted,
              name: '飞机带对',
            };
          }
        }
      }
    }
  }

  return null;
}

export function canBeat(candidate: HandCombo, target: HandCombo): boolean {
  if (candidate.type === 'rocket') return true;
  if (target.type === 'rocket') return false;
  if (candidate.type === 'bomb') {
    if (target.type !== 'bomb') return true;
    return candidate.mainRank > target.mainRank;
  }
  if (candidate.type !== target.type) return false;
  if (candidate.length !== target.length) return false;
  return candidate.mainRank > target.mainRank;
}

/** Generate valid plays from `hand` that beat `target` (ordered from smallest/cheapest to bombs) */
export function findBeatingPlays(hand: Card[], target: HandCombo): HandCombo[] {
  if (target.type === 'rocket') return [];

  const counts = getRankCounts(hand);
  const ranksAsc = Array.from(counts.keys()).sort((a, b) => a - b);
  const results: HandCombo[] = [];

  const addIfValid = (cards: Card[]) => {
    const combo = classifyHand(cards);
    if (combo && canBeat(combo, target)) {
      results.push(combo);
    }
  };

  if (target.type === 'single') {
    for (const r of ranksAsc) {
      if (r > target.mainRank) {
        addIfValid([counts.get(r)![0]]);
      }
    }
  } else if (target.type === 'pair') {
    for (const r of ranksAsc) {
      const arr = counts.get(r)!;
      if (r > target.mainRank && arr.length >= 2) {
        addIfValid(arr.slice(0, 2));
      }
    }
  } else if (target.type === 'triple') {
    for (const r of ranksAsc) {
      const arr = counts.get(r)!;
      if (r > target.mainRank && arr.length >= 3) {
        addIfValid(arr.slice(0, 3));
      }
    }
  } else if (target.type === 'triple_one') {
    for (const r of ranksAsc) {
      const arr = counts.get(r)!;
      if (r > target.mainRank && arr.length >= 3) {
        // Pick smallest single kicker
        const kickerRank = ranksAsc.find((kr) => kr !== r);
        if (kickerRank !== undefined) {
          addIfValid([...arr.slice(0, 3), counts.get(kickerRank)![0]]);
        }
      }
    }
  } else if (target.type === 'triple_pair') {
    for (const r of ranksAsc) {
      const arr = counts.get(r)!;
      if (r > target.mainRank && arr.length >= 3) {
        const kickerRank = ranksAsc.find((kr) => kr !== r && counts.get(kr)!.length >= 2);
        if (kickerRank !== undefined) {
          addIfValid([...arr.slice(0, 3), ...counts.get(kickerRank)!.slice(0, 2)]);
        }
      }
    }
  } else if (target.type === 'straight') {
    const len = target.length;
    for (let start = target.mainRank + 1; start <= 15 - len; start++) {
      let ok = true;
      const picked: Card[] = [];
      for (let r = start; r < start + len; r++) {
        const arr = counts.get(r);
        if (!arr || arr.length === 0) {
          ok = false;
          break;
        }
        picked.push(arr[0]);
      }
      if (ok) addIfValid(picked);
    }
  } else if (target.type === 'pair_straight') {
    const pairLen = target.length / 2;
    for (let start = target.mainRank + 1; start <= 15 - pairLen; start++) {
      let ok = true;
      const picked: Card[] = [];
      for (let r = start; r < start + pairLen; r++) {
        const arr = counts.get(r);
        if (!arr || arr.length < 2) {
          ok = false;
          break;
        }
        picked.push(...arr.slice(0, 2));
      }
      if (ok) addIfValid(picked);
    }
  } else if (
    target.type === 'airplane' ||
    target.type === 'airplane_single' ||
    target.type === 'airplane_pair'
  ) {
    const k =
      target.type === 'airplane'
        ? target.length / 3
        : target.type === 'airplane_single'
        ? target.length / 4
        : target.length / 5;

    for (let start = target.mainRank + 1; start <= 15 - k; start++) {
      let ok = true;
      const core: Card[] = [];
      const seqSet = new Set<number>();
      for (let r = start; r < start + k; r++) {
        const arr = counts.get(r);
        if (!arr || arr.length < 3) {
          ok = false;
          break;
        }
        core.push(...arr.slice(0, 3));
        seqSet.add(r);
      }
      if (!ok) continue;

      if (target.type === 'airplane') {
        addIfValid(core);
      } else if (target.type === 'airplane_single') {
        const kickers: Card[] = [];
        for (const r of ranksAsc) {
          if (seqSet.has(r)) continue;
          for (const c of counts.get(r)!) {
            if (kickers.length < k) kickers.push(c);
          }
        }
        if (kickers.length === k) addIfValid([...core, ...kickers]);
      } else {
        const kickers: Card[] = [];
        for (const r of ranksAsc) {
          if (seqSet.has(r)) continue;
          const arr = counts.get(r)!;
          if (arr.length >= 2 && kickers.length < k * 2) {
            kickers.push(...arr.slice(0, 2));
          }
        }
        if (kickers.length === k * 2) addIfValid([...core, ...kickers]);
      }
    }
  }

  // Always check bombs
  for (const r of ranksAsc) {
    const arr = counts.get(r)!;
    if (arr.length === 4) {
      if (target.type !== 'bomb' || r > target.mainRank) {
        addIfValid(arr);
      }
    }
  }

  // Check rocket
  if (counts.has(16) && counts.has(17)) {
    addIfValid([counts.get(16)![0], counts.get(17)![0]]);
  }

  return results;
}

/** Generate sensible leading plays when starting a new trick */
export function findLeadingPlays(hand: Card[]): HandCombo[] {
  // If entire hand is a valid single combo, return it first!
  const allCombo = classifyHand(hand);
  if (allCombo) return [allCombo];

  const counts = getRankCounts(hand);
  const ranksAsc = Array.from(counts.keys()).sort((a, b) => a - b);
  const plays: HandCombo[] = [];

  const pushValid = (cards: Card[]) => {
    const c = classifyHand(cards);
    if (c) plays.push(c);
  };

  // 1. Longest straight (5+)
  for (let start = 3; start <= 10; start++) {
    const seq: Card[] = [];
    for (let r = start; r <= 14; r++) {
      const arr = counts.get(r);
      if (!arr || arr.length === 0) break;
      seq.push(arr[0]);
      if (seq.length >= 5) {
        pushValid([...seq]);
      }
    }
  }

  // 2. Pair straight (3+ pairs)
  for (let start = 3; start <= 12; start++) {
    const seq: Card[] = [];
    for (let r = start; r <= 14; r++) {
      const arr = counts.get(r);
      if (!arr || arr.length < 2) break;
      seq.push(...arr.slice(0, 2));
      if (seq.length >= 6) {
        pushValid([...seq]);
      }
    }
  }

  // 3. Triples (prefer triple + 1 or triple + pair)
  for (const r of ranksAsc) {
    const arr = counts.get(r)!;
    if (arr.length === 3) {
      const singleKicker = ranksAsc.find((kr) => kr !== r && counts.get(kr)!.length === 1);
      if (singleKicker !== undefined) {
        pushValid([...arr, counts.get(singleKicker)![0]]);
      }
      const pairKicker = ranksAsc.find((kr) => kr !== r && counts.get(kr)!.length === 2);
      if (pairKicker !== undefined) {
        pushValid([...arr, ...counts.get(pairKicker)!.slice(0, 2)]);
      }
      pushValid(arr);
    }
  }

  // 4. Pairs (non-bomb)
  for (const r of ranksAsc) {
    const arr = counts.get(r)!;
    if (arr.length === 2) pushValid(arr);
  }

  // 5. Singles
  for (const r of ranksAsc) {
    const arr = counts.get(r)!;
    if (arr.length < 4) pushValid([arr[0]]);
  }

  // 6. Bombs / Rocket last
  for (const r of ranksAsc) {
    const arr = counts.get(r)!;
    if (arr.length === 4) pushValid(arr);
  }
  if (counts.has(16) && counts.has(17)) {
    pushValid([counts.get(16)![0], counts.get(17)![0]]);
  }

  return plays;
}

export function formatCardsCompact(cards: Card[]): string {
  return sortCards(cards)
    .map((c) => c.label)
    .join(' ');
}
