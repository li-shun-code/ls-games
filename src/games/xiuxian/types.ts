export type Expression = 'neutral' | 'happy' | 'shy' | 'angry';

export type OutfitId = 'default' | 'ceremony' | 'casual';

export type CharacterRoleType = 'heroine' | 'npc';

export interface OutfitMeta {
  id: OutfitId;
  name: string;
  desc: string;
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
  hasSpriteSheet: boolean;
  singlePortraitPath?: string;
  outfits?: Record<OutfitId, OutfitMeta>;
  initialAffection: number;
  greetings: Record<Expression, string>;
  offlineReplies: string[];
  dualCultivationFlavor?: string;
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
  forageHerbs: string[];
  enemyIds: string[];
}

export interface ItemDef {
  id: string;
  name: string;
  category: 'pill' | 'gift' | 'token' | 'herb';
  price: number;
  desc: string;
  expGain?: number;
  hpGain?: number;
  mpGain?: number;
  affectionGain?: number;
  breakthroughBonus?: number;
  combatShield?: number;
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
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  lifespan: number;
  breakthroughRate: number;
  titleReward: string;
}

export interface AlchemyRecipe {
  id: string;
  pillId: string;
  name: string;
  tier: '一阶' | '二阶' | '三阶';
  desc: string;
  ingredients: Record<string, number>;
  idealHeatMin: number;
  idealHeatMax: number;
  expReward: number;
}

export type PillGrade = '下品' | '中品' | '上品' | '极品';

export interface PlayerSkill {
  id: string;
  name: string;
  mpCost: number;
  desc: string;
  multiplier: number;
  shieldGain?: number;
  healAmount?: number;
  minRealmIndex?: number;
  tag: '剑诀' | '护体' | '雷法' | '神通';
}

export interface EnemyDef {
  id: string;
  name: string;
  title: string;
  realmLabel: string;
  location: LocationId;
  imagePath: string;
  maxHp: number;
  atk: number;
  def: number;
  skills: { name: string; multiplier: number; desc: string }[];
  expReward: number;
  stonesReward: number;
  dropItems: { id: string; count: number }[];
  isBoss?: boolean;
}

export interface PetDef {
  id: string;
  name: string;
  species: string;
  rarity: '灵兽' | '异兽' | '仙兽';
  imagePath: string;
  adoptPrice: number;
  desc: string;
  passiveDesc: string;
  combatSkillName: string;
  combatSkillDesc: string;
  baseAtk: number;
  baseHeal?: number;
  baseShield?: number;
  seclusionBonus?: number;
  forageBonus?: number;
}

export interface OwnedPet {
  id: string;
  level: number;
  exp: number;
  bond: number;
}

export interface PuzzleDef {
  id: string;
  title: string;
  subtitle: string;
  location: LocationId;
  storyPrompt: string;
  clueText: string;
  hintText: string;
  symbols: { id: string; label: string; sub: string }[];
  solution: string[];
  rewardExp: number;
  rewardStones: number;
  rewardItems: { id: string; count: number }[];
  flagOnSolve: string;
}

export interface StoryRequirement {
  type: 'puzzle' | 'combat' | 'alchemy' | 'realm';
  targetId?: string; // puzzleId, enemyId, pillId
  minRealmIndex?: number;
  label: string;
  actionText: string;
}

export interface StoryChoice {
  text: string;
  nextNodeId: string;
  affectionChanges?: Record<string, number>;
  expGain?: number;
  stonesGain?: number;
  giveItem?: { id: string; count: number };
  givePetId?: string;
  setFlag?: string;
  unlockOutfit?: { charId: string; outfit: OutfitId };
  requireRealmIndex?: number;
}

export interface StoryNode {
  id: string;
  chapter: number;
  chapterTitle: string;
  location: LocationId;
  speakerId?: string;
  speakerName?: string;
  expression?: Expression;
  outfitOverride?: OutfitId;
  cgPath?: string;
  cgCaption?: string;
  text: string;
  requirement?: StoryRequirement;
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
  kind: 'story' | 'romance' | 'cultivation' | 'adventure' | 'combat' | 'alchemy';
}

export interface XiuxianSaveState {
  version: number;
  playerName: string;
  day: number;
  realmIndex: number;
  exp: number;
  hp: number;
  mp: number;
  spiritStones: number;
  stamina: number;
  maxStamina: number;
  breakthroughBonus: number;
  alchemyLevel: number;
  alchemyExp: number;
  craftedPills: Record<string, number>;
  defeatedEnemies: Record<string, number>;
  solvedPuzzles: string[];
  pets: OwnedPet[];
  activePetId: string | null;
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
