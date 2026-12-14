export interface GameRecord {
  wins: number;
  losses: number;
  draws: number;
}

export interface PlatformStats {
  xiangqi: GameRecord;
  gomoku: GameRecord;
  werewolf: GameRecord;
  doudizhu: GameRecord;
  splendor: GameRecord;
  codenames: GameRecord;
  avalon: GameRecord;
  rummikub: GameRecord;
  loveletter: GameRecord;
  xiuxian: GameRecord;
  clawmachine: GameRecord;
  clashroyale: GameRecord;
  xiangqin: GameRecord;
}

const STATS_KEY = 'yijing_web_games_stats_v1';

const EMPTY_RECORD: GameRecord = { wins: 0, losses: 0, draws: 0 };

function makeEmptyStats(): PlatformStats {
  return {
    xiangqi: { ...EMPTY_RECORD },
    gomoku: { ...EMPTY_RECORD },
    werewolf: { ...EMPTY_RECORD },
    doudizhu: { ...EMPTY_RECORD },
    splendor: { ...EMPTY_RECORD },
    codenames: { ...EMPTY_RECORD },
    avalon: { ...EMPTY_RECORD },
    rummikub: { ...EMPTY_RECORD },
    loveletter: { ...EMPTY_RECORD },
    xiuxian: { ...EMPTY_RECORD },
    clawmachine: { ...EMPTY_RECORD },
    clashroyale: { ...EMPTY_RECORD },
    xiangqin: { ...EMPTY_RECORD },
  };
}

export function loadStats(): PlatformStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return makeEmptyStats();
    const parsed = JSON.parse(raw);
    const base = makeEmptyStats();
    (Object.keys(base) as (keyof PlatformStats)[]).forEach((k) => {
      if (parsed[k]) base[k] = { ...EMPTY_RECORD, ...parsed[k] };
    });
    return base;
  } catch {
    return makeEmptyStats();
  }
}

export function recordGameOutcome(
  game: keyof PlatformStats,
  outcome: 'win' | 'loss' | 'draw'
): PlatformStats {
  const stats = loadStats();
  if (outcome === 'win') stats[game].wins += 1;
  else if (outcome === 'loss') stats[game].losses += 1;
  else stats[game].draws += 1;

  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
  return stats;
}

export function resetAllStats(): PlatformStats {
  const fresh = makeEmptyStats();
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}
