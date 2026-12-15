export type ProtagonistId = 'lin_che' | 'lu_jingxing' | 'xu_jiayang' | 'gu_chengze';

export type HeroineId =
  | 'shen_shuyao'
  | 'ye_zhiqiu'
  | 'tang_siyu'
  | 'jiang_yingxue'
  | 'chen_suian'
  | 'wen_nanzhi'
  | 'zhou_wanning';

export type NpcAvatarId = 'mom' | 'dad' | 'laochen' | 'aunt_wang';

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

export type WeChatStage = 'icebreak' | 'warming' | 'dating' | 'familiar' | 'intimate';

export type TimeSlot = 'workweek' | 'wed_night' | 'sat_day' | 'sat_night' | 'sun_day';

export type WorkweekStrategy = 'balanced' | 'overtime' | 'afterwork_social';

export type PhoneAppId = 'home' | 'wechat' | 'meituan' | 'stock' | 'moments' | 'bank';

export interface PhoneRouteTarget {
  app: PhoneAppId;
  wechatView?: 'list' | 'new_friends' | 'chat' | 'mom_chat' | 'profile';
  heroineId?: HeroineId;
}

export interface FriendRequest {
  heroineId: HeroineId;
  fromName: string;
  introducer: string;
  verificationNote: string;
  receivedClock: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface DateAppointment {
  id: string;
  heroineId: HeroineId;
  week: number;
  slot: Exclude<TimeSlot, 'workweek'>;
  locationId: CityLocationId;
  dateIndex: 1 | 2 | 3;
  sceneNodeId: string;
  status: 'scheduled' | 'attended' | 'missed' | 'apologized';
}

export interface PhoneBannerNotice {
  id: number;
  kind: 'friend_request' | 'wechat_message' | 'mom_message' | 'date_reminder';
  heroineId?: HeroineId;
  title: string;
  preview: string;
}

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
  intelUsesLeft: number; // 红娘情报透视次数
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
  portraitUrl: string;
  openingHook: string;
  momOpeningLine: string;
  initialStats: PlayerStats;
  mechanicTitle: string;
  mechanicSummary: string;
  difficultyLabel: string;
  accentColor: string;
}

export interface HeroineState {
  id: HeroineId;
  met: boolean; // 是否已通过微信好友申请
  offlineMet: boolean; // 是否已完成首次线下约会
  addressUnlocked: boolean; // 是否已获取收货地址（美团外卖门禁）
  stage: RelationshipStage;
  heart: number; // 心动值 0-100
  guard: number; // 戒心值 0-100（>=85 拉黑）
  awkward: number; // 尴尬度 0-100
  currentMood: MoodType;
  currentLocation: CityLocationId;
  intelRevealed: boolean; // 是否已向王姨打听底细
  cohabiting: boolean;
  married: boolean;
  debt: number; // 当前欠该女主的未还借款
  weeklyDeliveryCount: number; // 本周已点外卖次数
  weeklyGiftCount?: number; // 本周红包/转账次数（上限 2）
  datesCompleted?: number; // 已完成线下约会次数（0 -> 1 -> 2 -> 3）
  dailyAiWechatCount?: number; // 当前时段 AI 微信计分次数（防刷）
  weeksSinceContact: number; // 异地/久未联系追踪
  memoryNotes: string[];
}

export interface HeroineDef {
  id: HeroineId;
  name: string;
  age: number;
  profession: string;
  originTag: string;
  wave?: 1 | 2 | 3 | 4; // 推荐波次（第 1~4 周分批推送）
  introducer?: string; // 介绍人
  verificationNote?: string; // 好友申请验证消息
  isLongDistance?: boolean;
  requiresChatBeforeMeet?: boolean;
  meetMinHeart?: number;
  meetMaxGuard?: number;
  deliveryAddress: string;
  preferredFoodCategory: 'milk_tea' | 'coffee' | 'meal';
  borrowCap: number;
  singleBorrowCap: number;
  borrowMinHeart: number;
  independentRedPacketSensitive?: boolean;
  styleTag: string;
  difficulty: string;
  bio: string;
  minefield: string;
  breakthroughKey: string;
  preferredLocations: CityLocationId[];
  dislikedLocations: CityLocationId[];
  dislikedLocationReply?: string;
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
  costSavings?: number;
  eqDelta?: number;
  eq?: number;
  humorDelta?: number;
  humor?: number;
  insightDelta?: number;
  insight?: number;
  styleDelta?: number;
  style?: number;
  energyDelta?: number;
  energy?: number;
  heartDelta?: number;
  heart?: number;
  guardDelta?: number;
  guard?: number;
  awkwardDelta?: number;
  targetHeroineId?: HeroineId;
  heroineId?: HeroineId;
  stageChange?: RelationshipStage;
  stage?: RelationshipStage;
  markMetHeroine?: HeroineId;
  markOfflineMetHeroine?: HeroineId;
  unlockAddressHeroine?: HeroineId;
  commitHeroine?: HeroineId | boolean;
  unlockFlag?: string;
  triggerSmsTitle?: string;
  triggerSmsAmount?: number;
  memoryNote?: string;
}

export interface StoryChoiceDef {
  id: string;
  label: string;
  checkLabel?: string;
  condition?: ChoiceCondition;
  costSavings?: number;
  effects?: ChoiceEffects;
  reactionBeats?: StoryBeat[];
  nextNodeId: string;
  audioKey?: string;
}

export interface StoryBeat {
  speaker: 'narrator' | 'player' | 'heroine' | 'npc';
  speakerName: string;
  heroineId?: HeroineId;
  npcId?: NpcAvatarId;
  npcAvatarId?: NpcAvatarId;
  presentHeroineId?: HeroineId;
  isRemoteCall?: boolean;
  mood?: MoodType;
  outfit?: OutfitType;
  text: string;
  audioKey?: string;
}

export interface StoryNodeDef {
  id: string;
  chapter: number;
  chapterTitle: string;
  title: string;
  heroineId?: HeroineId;
  locationId: CityLocationId;
  bgUrl: string;
  isEnding?: boolean;
  endingType?: 'HE' | 'NE' | 'BE' | 'FUNNY';
  endingTitle?: string;
  endingSummary?: string;
  /** 标记约会结束后回到都市日常中枢（而不是强制跳下一线性节点） */
  returnsToHub?: boolean;
  allowAiChat?: boolean;
  aiHint?: string;
  aiOverrideRoutes?: Record<string, string>;
  requiredFlags?: string[];
  forbiddenFlags?: string[];
  onEnterMetHeroine?: HeroineId;
  onEnterOfflineMetHeroine?: HeroineId;
  onEnterUnlockAddressHeroine?: HeroineId;
  onEnterFlag?: string;
  beats: StoryBeat[];
  choices: StoryChoiceDef[];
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
  | 'delivery'
  | 'date_invite';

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
  stage?: WeChatStage;
  requireMomentLikedId?: string;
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
  requireOfflineMet?: boolean;
  unlocksTopicHint?: string;
}

export interface BankSms {
  id: string;
  time: string;
  title: string;
  amount: number;
  balance: number;
}

export interface NodeSnapshot {
  nodeId: string;
  savedAt: string;
  protagonistId: ProtagonistId;
  week: number;
  weekday: number;
  slot?: TimeSlot;
  committedHeroineId: HeroineId | null;
  stats: PlayerStats;
  heroines: Record<HeroineId, HeroineState>;
  flags: string[];
}

export interface PendingTransition {
  targetNodeId: string;
  reactionBeats: StoryBeat[];
  beatIndex: number;
  returnToHubAfter?: boolean;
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
