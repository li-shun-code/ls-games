import { AvatarId } from '../../components/GameAvatars';

export type AvalonRole = 'merlin' | 'percival' | 'loyal' | 'morgana' | 'assassin';
export type AvalonFaction = 'good' | 'evil';

export const AVALON_ROLE_META: Record<
  AvalonRole,
  { name: string; faction: AvalonFaction; avatar: AvatarId; desc: string }
> = {
  merlin: {
    name: '梅林',
    faction: 'good',
    avatar: 'avalon_merlin',
    desc: '好人阵营。你能看到所有坏人，但绝不能暴露自己，否则刺客会在最后行刺翻盘！',
  },
  percival: {
    name: '派西维尔',
    faction: 'good',
    avatar: 'avalon_percival',
    desc: '好人阵营。你能看到两位疑似梅林的人（其中一人是假扮的莫甘娜），需保护真梅林。',
  },
  loyal: {
    name: '亚瑟忠臣',
    faction: 'good',
    avatar: 'avalon_loyal',
    desc: '好人阵营。没有特殊视野，通过观察投票与任务成败找出坏人。',
  },
  morgana: {
    name: '莫甘娜',
    faction: 'evil',
    avatar: 'avalon_morgana',
    desc: '坏人阵营。在派西维尔视野中伪装成梅林，与刺客互知身份，破坏 3 次任务即可获胜。',
  },
  assassin: {
    name: '刺客',
    faction: 'evil',
    avatar: 'avalon_assassin',
    desc: '坏人阵营。即便好人赢下 3 次任务，你仍有一次机会行刺梅林实现逆转！',
  },
};

export const QUEST_SIZES = [2, 3, 2, 3, 3];

export interface AvalonPlayer {
  id: number;
  name: string;
  isHuman: boolean;
  role: AvalonRole;
  faction: AvalonFaction;
  seatAvatar: AvatarId;
}

export interface AvalonLog {
  id: number;
  round: number;
  speaker?: string;
  text: string;
  kind: 'system' | 'speech' | 'vote' | 'quest';
}

export type AvalonPhase = 'propose' | 'vote' | 'quest' | 'assassinate' | 'gameover';

export interface AvalonState {
  players: AvalonPlayer[];
  leaderIndex: number;
  questIndex: number; // 0..4
  questResults: ('success' | 'fail' | null)[];
  rejectCount: number; // 5 consecutive rejects -> Evil wins
  proposedTeam: number[];
  votes: Record<number, boolean>;
  phase: AvalonPhase;
  winner: AvalonFaction | null;
  winReason: string;
  logs: AvalonLog[];
  suspicion: Record<number, number>; // AI suspicion score 0..100 for each player
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const KNIGHT_NAMES = ['你', '兰斯洛特', '高文爵士', '加拉哈德', '贝狄威尔'];
const SEAT_AVATARS: AvatarId[] = ['player', 'seat_2', 'seat_3', 'seat_4', 'seat_5'];

export function createAvalonGame(preferredRole?: AvalonRole | 'random'): AvalonState {
  const allRoles: AvalonRole[] = ['merlin', 'percival', 'loyal', 'morgana', 'assassin'];
  let assignedRoles: AvalonRole[];

  if (preferredRole && preferredRole !== 'random') {
    const rest = shuffle(allRoles.filter((r) => r !== preferredRole));
    assignedRoles = [preferredRole, ...rest];
  } else {
    assignedRoles = shuffle(allRoles);
  }

  const players: AvalonPlayer[] = assignedRoles.map((role, idx) => ({
    id: idx,
    name: KNIGHT_NAMES[idx],
    isHuman: idx === 0,
    role,
    faction: AVALON_ROLE_META[role].faction,
    seatAvatar: SEAT_AVATARS[idx],
  }));

  const leaderIndex = Math.floor(Math.random() * 5);
  const human = players[0];
  const visionHint = getVisionForPlayer(players, 0);

  return {
    players,
    leaderIndex,
    questIndex: 0,
    questResults: [null, null, null, null, null],
    rejectCount: 0,
    proposedTeam: [],
    votes: {},
    phase: 'propose',
    winner: null,
    winReason: '',
    logs: [
      {
        id: 1,
        round: 1,
        kind: 'system',
        text: `你的身份是【${AVALON_ROLE_META[human.role].name}】(${human.faction === 'good' ? '蓝方好人' : '红方坏人'})。${visionHint}`,
      },
      {
        id: 2,
        round: 1,
        kind: 'system',
        text: `第 1 轮任务需要 ${QUEST_SIZES[0]} 名骑士出征，当前队长：${players[leaderIndex].name}`,
      },
    ],
    suspicion: { 0: 30, 1: 30, 2: 30, 3: 30, 4: 30 },
  };
}

export function getVisionForPlayer(players: AvalonPlayer[], playerId: number): string {
  const me = players[playerId];
  if (!me) return '';
  if (me.role === 'merlin') {
    const evils = players.filter((p) => p.faction === 'evil').map((p) => `${p.id + 1}号${p.name}`);
    return `视野提示：你识破了坏人阵营是 ${evils.join('、')}。`;
  }
  if (me.role === 'percival') {
    const suspects = players
      .filter((p) => p.role === 'merlin' || p.role === 'morgana')
      .map((p) => `${p.id + 1}号${p.name}`);
    return `视野提示：${suspects.join(' 与 ')} 中有一位真梅林、一位莫甘娜。`;
  }
  if (me.faction === 'evil') {
    const ally = players.find((p) => p.faction === 'evil' && p.id !== playerId);
    return ally ? `视野提示：你的坏人同伴是 ${ally.id + 1}号${ally.name}。` : '';
  }
  return '视野提示：你没有特殊视野，请通过发言与投票记录推理真相。';
}

export function getKnownBadgeForHuman(players: AvalonPlayer[], targetId: number): string | null {
  const human = players[0];
  const target = players[targetId];
  if (!human || !target || targetId === 0) return null;
  if (human.role === 'merlin' && target.faction === 'evil') return '红方坏人';
  if (human.role === 'percival' && (target.role === 'merlin' || target.role === 'morgana')) {
    return '梅林/莫甘娜';
  }
  if (human.faction === 'evil' && target.faction === 'evil') return '坏人同伴';
  return null;
}
