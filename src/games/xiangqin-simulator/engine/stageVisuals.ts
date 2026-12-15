import type {
  HeroineId,
  HeroineState,
  MoodType,
  NpcAvatarId,
  OutfitType,
  StoryBeat,
  StoryNodeDef,
} from '../types';

export interface CustomStageDialogue {
  heroineId?: HeroineId;
  speakerName: string;
  text: string;
  mood?: MoodType;
}

export interface StageVisualState {
  /** 实体半身立绘要渲染的女主 ID；为 null 时绝不渲染女主立绘 */
  portraitHeroineId: HeroineId | null;
  /** 配角/父母立绘 ID（老妈、老爸、老陈、王姨） */
  npcAvatarId?: NpcAvatarId | null;
  /** 右上角微状态胶囊展示的女主 ID（面对面在场或远程通话对方） */
  statusHeroineId: HeroineId | null;
  /** 是否处于远程语音/微信通话态 */
  isRemoteCall: boolean;
  mood?: MoodType;
  outfit: OutfitType;
}

export const NPC_AVATAR_URLS: Record<NpcAvatarId, string> = {
  mom: './assets/games/xiangqin-simulator/characters/npc_mom.png',
  dad: './assets/games/xiangqin-simulator/characters/npc_dad.png',
  laochen: './assets/games/xiangqin-simulator/characters/npc_laochen.png',
  aunt_wang: './assets/games/xiangqin-simulator/characters/npc_aunt_wang.png',
};

/**
 * 严格按当前节拍在场逻辑解析立绘与状态胶囊：
 * - 旁白（narrator）、NPC（npc）默认隐藏女主立绘与状态胶囊，绝不用 node.heroineId 兜底
 * - 远程语音（isRemoteCall: true）隐藏实体全身立绘，仅保留通话状态胶囊
 * - 女主面对面发言（speaker === 'heroine' && !isRemoteCall）显示其立绘
 * - 玩家发言（speaker === 'player'）仅在显式声明 presentHeroineId 时保持对面女主立绘
 */
export function resolveStageVisuals(
  node: StoryNodeDef,
  beat: StoryBeat | undefined,
  customStageDialogue: CustomStageDialogue | null,
): StageVisualState {
  if (customStageDialogue) {
    const hId =
      customStageDialogue.heroineId ??
      beat?.heroineId ??
      beat?.presentHeroineId ??
      node.heroineId ??
      null;
    return {
      portraitHeroineId: hId,
      npcAvatarId: null,
      statusHeroineId: hId,
      isRemoteCall: false,
      mood: customStageDialogue.mood,
      outfit: beat?.outfit ?? 'work',
    };
  }

  if (!beat) {
    return {
      portraitHeroineId: null,
      npcAvatarId: null,
      statusHeroineId: null,
      isRemoteCall: false,
      mood: undefined,
      outfit: 'work',
    };
  }

  const resolvedNpcId = beat.npcAvatarId ?? beat.npcId ?? null;

  if (beat.isRemoteCall) {
    const callerId = beat.heroineId ?? null;
    return {
      portraitHeroineId: null,
      npcAvatarId: resolvedNpcId,
      statusHeroineId: callerId,
      isRemoteCall: true,
      mood: beat.mood,
      outfit: beat.outfit ?? 'work',
    };
  }

  if (beat.speaker === 'narrator') {
    return {
      portraitHeroineId: null,
      npcAvatarId: null,
      statusHeroineId: null,
      isRemoteCall: false,
      mood: undefined,
      outfit: beat.outfit ?? 'work',
    };
  }

  if (beat.speaker === 'npc') {
    return {
      portraitHeroineId: null,
      npcAvatarId: resolvedNpcId,
      statusHeroineId: null,
      isRemoteCall: false,
      mood: undefined,
      outfit: beat.outfit ?? 'work',
    };
  }

  if (beat.speaker === 'heroine') {
    const hId = beat.heroineId ?? null;
    return {
      portraitHeroineId: hId,
      npcAvatarId: null,
      statusHeroineId: hId,
      isRemoteCall: false,
      mood: beat.mood,
      outfit: beat.outfit ?? 'work',
    };
  }

  // speaker === 'player'
  const faceToFaceId = beat.presentHeroineId ?? null;
  return {
    portraitHeroineId: faceToFaceId,
    npcAvatarId: resolvedNpcId,
    statusHeroineId: faceToFaceId,
    isRemoteCall: false,
    mood: beat.mood,
    outfit: beat.outfit ?? 'work',
  };
}

/**
 * AC-3 未见面硬隔离门禁：
 * 任何尚未线下见面（offlineMet === false）、远程通话中或已拉黑的女主，
 * 严禁在主舞台开启「亲自开口（AI 自由对话）」，只能通过手机微信沟通。
 */
export function canUseStageAiChat(
  node: StoryNodeDef | undefined,
  heroines: Record<HeroineId, HeroineState>,
  visuals: StageVisualState,
): boolean {
  if (!node || !node.allowAiChat || node.isEnding) return false;
  if (visuals.isRemoteCall) return false;
  const targetId = visuals.portraitHeroineId ?? node.heroineId ?? null;
  if (!targetId) return false;
  const hs = heroines[targetId];
  if (!hs || !hs.offlineMet || hs.stage === 'blocked') return false;
  return true;
}

export function shouldAdvanceOnStageClick(params: {
  canAdvance: boolean;
  aiLoading: boolean;
  overlayOpen: boolean;
  isInteractiveTarget: boolean;
}): boolean {
  if (!params.canAdvance) return false;
  if (params.aiLoading) return false;
  if (params.overlayOpen) return false;
  if (params.isInteractiveTarget) return false;
  return true;
}

export function shouldAdvanceOnKeyDown(params: {
  key: string;
  canAdvance: boolean;
  aiLoading: boolean;
  overlayOpen: boolean;
  isEditableFocused: boolean;
}): boolean {
  if (params.key !== ' ' && params.key !== 'Spacebar' && params.key !== 'Enter') return false;
  if (!params.canAdvance) return false;
  if (params.aiLoading) return false;
  if (params.overlayOpen) return false;
  if (params.isEditableFocused) return false;
  return true;
}
