export type ProtagonistId = 'lin_che' | 'lu_jingxing' | 'xu_jiayang' | 'gu_chengze';

export type HeroineId =
  | 'shen_shuyao'
  | 'ye_zhiqiu'
  | 'tang_siyu'
  | 'jiang_yingxue'
  | 'chen_suian'
  | 'wen_nanzhi'
  | 'zhou_wanning';

export type MoodType = 'neutral' | 'happy' | 'shy' | 'surprised' | 'angry' | 'sad';

export type OutfitType = 'work' | 'casual' | 'evening' | 'home' | 'wedding';

export type RelationshipStage =
  | 'stranger'
  | 'online_chat'
  | 'icebreak'
  | 'dating'
  | 'cohabiting'
  | 'meet_parents'
  | 'married'
  | 'blocked';

export type CityLocationId =
  | 'home'
  | 'office'
  | 'matchmaker'
  | 'cafe'
  | 'alley'
  | 'museum'
  | 'mall'
  | 'riverside'
  | 'hsr_station';

export interface PlayerStats {
  savings: number;
  monthlySalary: number;
  monthlyRent: number;
  livingCost: number;
  jobLevel: number; // 1 专员 -> 2 主管 -> 3 经理 -> 4 总监
  housingTier: number; // 1 城中村/合租 -> 2 精致一居 -> 3 两居室 -> 4 婚房
  eq: number; // 情商
  humor: number; // 幽默
  insight: number; // 洞察
  style: number; // 形象穿搭
  energy: number; // 0-100
  intelUsesLeft: number; // 陆景行专属：红娘情报透视次数
  familyDeadlineWeeks: number; // 顾承泽专属：家族催婚倒计时（周）
  cardFrozen: boolean; // 顾承泽专属：是否被断供冻结银行卡
}

export interface ProtagonistDef {
  id: ProtagonistId;
  name: string;
  tag: string;
  familyBackground: string;
  education: string;
  jobTitle: string;
  initialStats: PlayerStats;
  mechanicTitle: string;
  mechanicSummary: string;
  difficultyLabel: string;
  accentColor: string;
}

export interface HeroineState {
  id: HeroineId;
  met: boolean; // 门禁1：是否在主线中正式认识（未认识前不出现在微信/地图）
  offlineMet: boolean; // 门禁2：是否已线下奔现/见面
  addressUnlocked: boolean; // 门禁7：是否已获取收货地址（未解锁前美团外卖不可下单）
  stage: RelationshipStage;
  heart: number; // 心动值 0-100
  guard: number; // 戒心值 0-100（>=85 触发拉黑）
  awkward: number; // 尴尬度 0-100
  currentMood: MoodType;
  currentLocation: CityLocationId;
  intelRevealed: boolean; // 是否已用情报网看破一条雷区
  cohabiting: boolean;
  married: boolean;
  debt: number; // 当前欠该女主的未还借款金额
  weeklyDeliveryCount: number; // 本周已点外卖次数（防刷递减）
  weeksSinceContact: number; // 周晚宁异地冷淡追踪
  memoryNotes: string[];
}

export interface HeroineDef {
  id: HeroineId;
  name: string;
  age: number;
  profession: string;
  originTag: string; // 7种不同认识来源标签
  isLongDistance?: boolean; // 是否异城（周晚宁）
  requiresChatBeforeMeet?: boolean; // 是否启用「先聊后奔现」门禁
  meetMinHeart?: number;
  meetMaxGuard?: number;
  deliveryAddress: string; // 解锁后在美团外卖显示的收货地址
  preferredFoodCategory: 'milk_tea' | 'coffee' | 'meal';
  borrowCap: number; // 累计可借上限（防白嫖硬门禁）
  singleBorrowCap: number; // 单次可借上限
  borrowMinHeart: number; // 愿意借钱的最低心动门槛
  independentRedPacketSensitive?: boolean; // 破冰期发大额红包是否退回并涨戒心
  styleTag: string;
  difficulty: string;
  bio: string;
  minefield: string;
  breakthroughKey: string;
  preferredLocations: CityLocationId[];
  dislikedLocations: CityLocationId[];
  voiceName: string;
  voiceRate: string;
  voicePitch: string;
  portraits: Record<OutfitType, string>;
  exprSheetUrl: string;
  aiSystemPrompt: string;
}

export interface ChoiceCondition {
  minEq?: number;
  minHumor?: number;
  minInsight?: number;
  minStyle?: number;
  minSavings?: number;
  minJobLevel?: number;
  minHousingTier?: number;
  protagonistIn?: ProtagonistId[];
  /** 门禁条件：要求指定女主达到最低心动/最高戒心/已奔现/已认识 */
  heroineId?: HeroineId;
  minHeart?: number;
  maxGuard?: number;
  requireOfflineMet?: boolean;
  requireFlags?: string[];
  forbidFlags?: string[];
  requireNoUnpaidDebt?: boolean;
}

export interface ChoiceEffects {
  savingsDelta?: number;
  eqDelta?: number;
  humorDelta?: number;
  insightDelta?: number;
  styleDelta?: number;
  energyDelta?: number;
  heartDelta?: number;
  guardDelta?: number;
  awkwardDelta?: number;
  targetHeroineId?: HeroineId;
  stageChange?: RelationshipStage;
  markMetHeroine?: HeroineId;
  markOfflineMetHeroine?: HeroineId;
  unlockAddressHeroine?: HeroineId;
  commitHeroine?: HeroineId;
  unlockFlag?: string;
  triggerSmsTitle?: string;
  triggerSmsAmount?: number;
  memoryNote?: string;
}

export interface StoryChoiceDef {
  id: string;
  label: string;
  checkLabel?: string; // 内联检定标签
  condition?: ChoiceCondition;
  costSavings?: number;
  effects?: ChoiceEffects;
  /** 选择后先在当前场景播放的即时反应台词，播完再转场至 nextNodeId */
  reactionBeats?: StoryBeat[];
  nextNodeId: string;
  audioKey?: string;
}

export interface StoryBeat {
  speaker: 'narrator' | 'player' | 'heroine' | 'npc';
  speakerName: string;
  heroineId?: HeroineId;
  /** 玩家发言时若某位女主正面对面在场，显式声明以保持立绘不闪烁 */
  presentHeroineId?: HeroineId;
  /** 标记微信语音/电话等远程通话，不渲染线下全身立绘 */
  isRemoteCall?: boolean;
  mood?: MoodType;
  outfit?: OutfitType;
  text: string;
  audioKey?: string;
}

export interface StoryNodeDef {
  id: string;
  chapter: number; // 1 初遇交叉 2 都市交错网 3 奔现与修罗场 4 专属恋爱与同居 5 见家长 6 终局结局
  chapterTitle: string;
  title: string;
  heroineId?: HeroineId;
  locationId: CityLocationId;
  bgUrl: string;
  isEnding?: boolean;
  endingType?: 'HE' | 'BE' | 'FUNNY';
  endingTitle?: string;
  endingSummary?: string;
  allowAiChat?: boolean;
  aiHint?: string;
  /** 当 AI 对话触发特定标签时可直接改写跳转节点（白名单门禁） */
  aiOverrideRoutes?: Record<string, string>;
  /** 门禁声明：进入该节点必须已具备的前置事实与互斥事实 */
  requiredFlags?: string[];
  forbiddenFlags?: string[];
  /** 进入该节点自动触发的认识/地址/标记效果 */
  onEnterMetHeroine?: HeroineId;
  onEnterOfflineMetHeroine?: HeroineId;
  onEnterUnlockAddressHeroine?: HeroineId;
  onEnterFlag?: string;
  beats: StoryBeat[];
  choices: StoryChoiceDef[];
  /** 仅用于分支树页面展示的预设连接线 */
  treeParentIds?: string[];
  treeX: number;
  treeY: number;
}

export type WeChatCardType =
  | 'text'
  | 'red_packet'
  | 'red_packet_refund'
  | 'transfer_out'
  | 'transfer_in'
  | 'delivery';

export interface WeChatMessage {
  id: string;
  sender: 'player' | 'heroine' | 'system';
  text: string;
  time: string;
  audioKey?: string;
  heartDelta?: number;
  cardType?: WeChatCardType;
  cardTitle?: string;
  cardAmount?: number;
}

export interface WeChatQuickReply {
  id: string;
  label: string;
  checkLabel?: string;
  condition?: ChoiceCondition;
  replyText: string;
  heroineReply: string;
  heartDelta: number;
  guardDelta: number;
  mood: MoodType;
  audioKey?: string;
  unlockAddress?: boolean;
  inviteLocation?: CityLocationId;
  unlockNodeId?: string;
}

export interface DeliveryMenuItem {
  id: string;
  category: 'milk_tea' | 'coffee' | 'meal';
  categoryLabel: string;
  name: string;
  shopName: string;
  price: number;
  desc: string;
  baseHeart: number;
  baseGuardDelta: number;
}

export interface DeliveryOrder {
  id: string;
  heroineId: HeroineId;
  heroineName: string;
  address: string;
  itemName: string;
  price: number;
  time: string;
  status: '已送达';
}

export interface MomentPost {
  id: string;
  heroineId: HeroineId;
  authorName: string;
  avatarUrl: string;
  content: string;
  timeAgo: string;
  liked: boolean;
  commented?: string;
  likeHeartBonus: number;
}

export interface BankSms {
  id: string;
  time: string;
  title: string;
  amount: number; // 正数收入，负数支出
  balance: number;
}

export interface NodeSnapshot {
  nodeId: string;
  savedAt: string;
  protagonistId: ProtagonistId;
  week: number;
  weekday: number; // 1-7
  committedHeroineId: HeroineId | null;
  stats: PlayerStats;
  heroines: Record<HeroineId, HeroineState>;
  flags: string[];
}

export interface PendingTransition {
  targetNodeId: string;
  reactionBeats: StoryBeat[];
  beatIndex: number;
}

export interface StockItem {
  id: string;
  code: string;
  name: string;
  sector: string;
  price: number;
  prevPrice: number;
  history: number[];
  volatility: number;
  desc: string;
}

export interface StockHolding {
  stockId: string;
  shares: number;
  avgCost: number;
}

export interface StockMarketHint {
  stockId: string;
  stockName: string;
  direction: 'up' | 'down';
  reason: string;
}

export interface StockMarketState {
  day: number;
  headline: string;
  stocks: StockItem[];
  nextHint: StockMarketHint | null;
}
