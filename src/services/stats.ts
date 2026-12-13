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
}

const STATS_KEY = 'yijing_web_games_stats_v1';

const EMPTY_RECORD: GameRecord = { wins: 0, losses: 0, draws: 0 };

export function loadStats(): PlatformStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) {
      return {
        xiangqi: { ...EMPTY_RECORD },
        gomoku: { ...EMPTY_RECORD },
        werewolf: { ...EMPTY_RECORD },
        doudizhu: { ...EMPTY_RECORD },
      };
    }
    const parsed = JSON.parse(raw);
    return {
      xiangqi: { ...EMPTY_RECORD, ...parsed.xiangqi },
      gomoku: { ...EMPTY_RECORD, ...parsed.gomoku },
      werewolf: { ...EMPTY_RECORD, ...parsed.werewolf },
      doudizhu: { ...EMPTY_RECORD, ...parsed.doudizhu },
    };
  } catch {
    return {
      xiangqi: { ...EMPTY_RECORD },
      gomoku: { ...EMPTY_RECORD },
      werewolf: { ...EMPTY_RECORD },
      doudizhu: { ...EMPTY_RECORD },
    };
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
  const fresh: PlatformStats = {
    xiangqi: { ...EMPTY_RECORD },
    gomoku: { ...EMPTY_RECORD },
    werewolf: { ...EMPTY_RECORD },
    doudizhu: { ...EMPTY_RECORD },
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}
