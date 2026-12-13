export type Role = 'werewolf' | 'seer' | 'witch' | 'hunter' | 'villager';
export type Camp = 'wolf' | 'good';
export type WerewolfMode = '6p' | '9p';

export type GamePhase =
  | 'setup'
  | 'night_wolf'
  | 'night_seer'
  | 'night_witch'
  | 'day_announce'
  | 'day_hunter'
  | 'day_discuss'
  | 'day_vote'
  | 'game_over';

export type Personality = '冷静逻辑' | '犀利带节奏' | '温和观察' | '沉稳防御';

export interface Player {
  seat: number; // 1-indexed
  name: string;
  isHuman: boolean;
  role: Role;
  alive: boolean;
  personality: Personality;
  deathCause?: 'wolf' | 'poison' | 'vote' | 'hunter';
  deathDay?: number;
}

export interface LogEntry {
  id: string;
  day: number;
  channel: 'public' | 'wolf' | 'system' | 'private';
  speakerSeat?: number;
  speakerName: string;
  content: string;
  byLLM?: boolean;
}

export interface SeerCheck {
  day: number;
  targetSeat: number;
  isWolf: boolean;
}

export interface NightState {
  wolfTarget: number | null;
  seerTarget: number | null;
  witchSaved: boolean;
  witchPoisonTarget: number | null;
}

export const ROLE_INFO: Record<
  Role,
  { name: string; camp: Camp; desc: string; badgeClass: string }
> = {
  werewolf: {
    name: '狼人',
    camp: 'wolf',
    desc: '每晚与同伴协商袭击一名玩家，白天伪装身份误导好人。',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  seer: {
    name: '预言家',
    camp: 'good',
    desc: '每晚可查验一名玩家的阵营（好人/狼人），带领好人找狼。',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  witch: {
    name: '女巫',
    camp: 'good',
    desc: '拥有一瓶解药（救活当晚被刀者）和一瓶毒药（毒杀任意玩家），每晚限用一瓶。',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  hunter: {
    name: '猎人',
    camp: 'good',
    desc: '被狼人袭击或白天放逐出局时，可开枪带走一名玩家（被女巫毒杀不能开枪）。',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  villager: {
    name: '平民',
    camp: 'good',
    desc: '没有夜间技能，依靠倾听发言与逻辑推理找出狼人。',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
};

export const AI_NAMES = [
  '林深',
  '苏晚',
  '陈默',
  '顾念',
  '陆离',
  '沈清',
  '周衍',
  '许诺',
  '白芷',
];

export const PERSONALITIES: Personality[] = [
  '冷静逻辑',
  '犀利带节奏',
  '温和观察',
  '沉稳防御',
];

export function getRoleCamp(role: Role): Camp {
  return role === 'werewolf' ? 'wolf' : 'good';
}

export function getModeRoles(mode: WerewolfMode): Role[] {
  if (mode === '6p') {
    return ['werewolf', 'werewolf', 'seer', 'witch', 'villager', 'villager'];
  }
  return [
    'werewolf',
    'werewolf',
    'werewolf',
    'seer',
    'witch',
    'hunter',
    'villager',
    'villager',
    'villager',
  ];
}

export function checkWinner(players: Player[]): Camp | null {
  const aliveWolves = players.filter((p) => p.alive && p.role === 'werewolf').length;
  const aliveGood = players.filter((p) => p.alive && p.role !== 'werewolf').length;
  if (aliveWolves === 0) return 'good';
  if (aliveWolves >= aliveGood) return 'wolf';
  return null;
}
