export type Expression = 'neutral' | 'happy' | 'shy' | 'angry';

export type OutfitId = 'default' | 'ceremony' | 'casual';

export type CharacterRoleType = 'heroine' | 'npc';

export interface OutfitMeta {
  id: OutfitId;
  name: string;
  desc: string;
  /** Path relative to public/, e.g. ./assets/xiuxian/characters/su_qingxue_default_sheet.png */
  spriteSheetPath: string;
  unlockHint: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  sect: string;
  realm: string;
  roleType: CharacterRoleType;
  gender: 'female' | 'male';
  archetype: string;
  personality: string;
  backstory: string;
  favoriteGifts: string[];
  homeLocation: LocationId;
  themeColor: string;
  accentGradient: string;
  /** For core heroines: true -> uses 2x2 expression sprite sheet per outfit */
  hasSpriteSheet: boolean;
  /** For supporting NPCs (single cutout PNG) */
  singlePortraitPath?: string;
  /** For core heroines (multiple outfits, each with a 2x2 expression sheet) */
  outfits?: Record<OutfitId, OutfitMeta>;
  /** Initial affection */
  initialAffection: number;
  /** Greeting lines for offline / first meet */
  greetings: Record<Expression, string>;
  /** Offline topic replies */
  offlineReplies: string[];
  /** Dual cultivation exclusive flavor text */
  dualCultivationFlavor?: string;
  /** Dao companion vow line */
  daoVowLine?: string;
}

export type LocationId =
  | 'sect_gate'
  | 'sword_peak'
  | 'alchemy_peak'
  | 'market'
  | 'secret_realm'
  | 'moon_valley'
  | 'demon_tower'
  | 'cave_abode';

export interface LocationDef {
  id: LocationId;
  name: string;
  subtitle: string;
  desc: string;
  bgPath: string;
  fallbackGradient: string;
  qiBonus: number;
  residentIds: string[];
}

export interface ItemDef {
  id: string;
  name: string;
  category: 'pill' | 'gift' | 'token' | 'manual';
  price: number;
  desc: string;
  expGain?: number;
  hpGain?: number;
  affectionGain?: number;
  breakthroughBonus?: number;
}

export interface DualTechnique {
  id: string;
  name: string;
  desc: string;
  minAffection: number;
  requireDaoCompanion?: boolean;
  expMultiplier: number;
  affectionGain: number;
  cgPath: string;
}

export interface RealmDef {
  index: number;
  name: string;
  stage: string;
  maxExp: number;
  lifespan: number;
  breakthroughRate: number;
  titleReward: string;
}

export interface StoryChoice {
  text: string;
  nextNodeId: string;
  affectionChanges?: Record<string, number>;
  expGain?: number;
  stonesGain?: number;
  giveItem?: { id: string; count: number };
  setFlag?: string;
  unlockOutfit?: { charId: string; outfit: OutfitId };
  requireRealmIndex?: number;
}

export interface StoryNode {
  id: string;
  chapter: number;
  chapterTitle: string;
  location: LocationId;
  speakerId?: string; // character id, or 'player', or undefined for narrator
  speakerName?: string;
  expression?: Expression;
  outfitOverride?: OutfitId;
  cgPath?: string;
  cgCaption?: string;
  text: string;
  nextNodeId?: string;
  choices?: StoryChoice[];
  isEnding?: boolean;
  endingTitle?: string;
}

export interface ChatTurn {
  id: string;
  role: 'player' | 'npc';
  text: string;
  expression?: Expression;
  timestamp: number;
}

export interface NPCMemoryItem {
  id: string;
  day: number;
  summary: string;
  importance: 'normal' | 'milestone';
}

export interface NPCState {
  affection: number;
  isDaoCompanion: boolean;
  dualCount: number;
  currentOutfit: OutfitId;
  unlockedOutfits: OutfitId[];
  currentExpression: Expression;
  memories: NPCMemoryItem[];
  chatHistory: ChatTurn[];
}

export interface ChronicleEntry {
  id: string;
  day: number;
  text: string;
  kind: 'story' | 'romance' | 'cultivation' | 'adventure';
}

export interface XiuxianSaveState {
  version: number;
  playerName: string;
  day: number;
  realmIndex: number;
  exp: number;
  spiritStones: number;
  stamina: number;
  maxStamina: number;
  breakthroughBonus: number;
  currentLocation: LocationId;
  currentStoryNodeId: string;
  completedStoryNodes: string[];
  flags: Record<string, boolean>;
  inventory: Record<string, number>;
  npcs: Record<string, NPCState>;
  chronicles: ChronicleEntry[];
  unlockedCGs: string[];
  lastSavedAt: number;
}
