export type Team = 'player' | 'enemy';

export type CardType = 'troop' | 'spell' | 'building';
export type TargetPreference = 'all' | 'ground' | 'buildings';
export type MovementType = 'ground' | 'air';
export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type CardCategory = 'tank' | 'ranged' | 'swarm' | 'air' | 'spell' | 'building';

export type OpponentMode = 'bot' | 'llm';
export type BotDifficulty = 'casual' | 'standard' | 'master';

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  type: CardType;
  category: CardCategory;
  rarity: CardRarity;
  emoji: string;
  color: string;
  accent: string;
  summary: string;
  // Troop / Building stats
  hp?: number;
  damage?: number;
  hitSpeed?: number; // seconds per attack
  range?: number; // world units (arena is 18 x 30)
  speed?: number; // world units per second
  count?: number; // number of units spawned
  movement?: MovementType;
  targets?: TargetPreference;
  splashRadius?: number;
  radius?: number; // collision/render radius
  // Special mechanics
  chargeSpeed?: number; // Prince charge speed
  chargeMult?: number; // Prince charge damage multiplier
  slowDuration?: number; // Ice wizard chill
  stunDuration?: number; // Zap stun
  spawnCardId?: string; // Witch spawns skeletons
  spawnInterval?: number;
  rampMaxMult?: number; // Inferno Dragon / Inferno Tower max damage multiplier
  deathDamage?: number; // Balloon death bomb
  deathRadius?: number;
  buildingLifetime?: number; // seconds for defensive buildings
  projectileColor?: string;
  projectileSpeed?: number;
  // Spell stats
  spellRadius?: number;
  spellDamage?: number;
  crownTowerMult?: number; // Spells deal reduced damage to towers
  knockback?: number;
}

export interface Tower {
  id: string;
  team: Team;
  kind: 'king' | 'princess';
  lane: 'left' | 'right' | 'center';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  range: number;
  damage: number;
  hitSpeed: number;
  cooldown: number;
  radius: number;
  active: boolean; // King tower activates when damaged or a princess tower falls
  destroyed: boolean;
  hitFlash: number;
}

export interface Unit {
  id: string;
  cardId: string;
  team: Team;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  hitSpeed: number;
  range: number;
  speed: number;
  movement: MovementType;
  targets: TargetPreference;
  splashRadius: number;
  radius: number;
  isBuilding: boolean;
  lifetime?: number;
  maxLifetime?: number;
  cooldown: number;
  deployTimer: number; // brief spawn delay (0.6s)
  stunTimer: number;
  slowTimer: number;
  hitFlash: number;
  facing: number; // -1 up, 1 down
  // Charge (Prince)
  chargeTimer: number;
  charging: boolean;
  chargeSpeed?: number;
  chargeMult?: number;
  // Ramp beam (Inferno)
  rampTargetId?: string | null;
  rampTime: number;
  rampMaxMult?: number;
  // Spawner (Witch)
  spawnCardId?: string;
  spawnInterval?: number;
  spawnTimer: number;
  // Death bomb (Balloon)
  deathDamage?: number;
  deathRadius?: number;
  // Visual helpers
  attackAnim: number;
  walkPhase: number;
}

export interface Projectile {
  id: string;
  team: Team;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetId?: string; // homing if unit/tower
  speed: number;
  damage: number;
  splashRadius: number;
  color: string;
  radius: number;
  isSpell?: boolean;
  crownTowerMult?: number;
  stunDuration?: number;
  slowDuration?: number;
  knockback?: number;
  arcHeight?: number;
  progress: number;
}

export interface VisualEffect {
  id: string;
  kind: 'ring' | 'explosion' | 'zap' | 'freeze' | 'spawn' | 'text' | 'beam' | 'slash';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius: number;
  color: string;
  text?: string;
  age: number;
  duration: number;
}

export interface DeckRuntime {
  hand: string[]; // 4 card IDs
  queue: string[]; // remaining 4 card IDs (queue[0] is Next)
}

export interface GameState {
  phase: 'ready' | 'playing' | 'paused' | 'ended';
  timeRemaining: number; // starts at 180s
  overtime: boolean;
  elixirRate: number; // 1, 2, or 3
  playerElixir: number;
  enemyElixir: number;
  playerCrowns: number;
  enemyCrowns: number;
  towers: Tower[];
  units: Unit[];
  projectiles: Projectile[];
  effects: VisualEffect[];
  playerDeck: DeckRuntime;
  enemyDeck: DeckRuntime;
  winner: Team | 'draw' | null;
  endReason: string;
  botCooldown: number;
  playerCardsPlayed: number;
  enemyCardsPlayed: number;
  elapsedTime: number;
}

export interface LLMTacticalMove {
  cardId: string;
  lane: 'left' | 'right';
  zone: 'back' | 'bridge' | 'defense';
  taunt?: string;
}
