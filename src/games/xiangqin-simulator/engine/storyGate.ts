import { HEROINES } from '../data/heroines';
import type {
  ChoiceCondition,
  DeliveryMenuItem,
  HeroineId,
  HeroineState,
  MoodType,
  PlayerStats,
  ProtagonistId,
  RelationshipStage,
  StoryChoiceDef,
  StoryNodeDef,
} from '../types';

export const STAGE_ORDER: Record<RelationshipStage, number> = {
  stranger: 0,
  online_chat: 1,
  icebreak: 2,
  dating: 3,
  cohabiting: 4,
  meet_parents: 5,
  married: 6,
  blocked: -1,
};

export const MAX_AI_TURNS_PER_NODE = 3;

export interface GateCheckResult {
  passed: boolean;
  reason?: string;
}

/**
 * 门禁 2：先聊后奔现门禁（Online-to-Offline Meet Gate）
 */
export function checkOfflineMeetGate(heroineId: HeroineId, hState: HeroineState): GateCheckResult {
  const def = HEROINES[heroineId];
  if (!hState.met) {
    return { passed: false, reason: `尚未在主线剧情中认识${def.name}` };
  }
  if (hState.stage === 'blocked' || hState.guard >= 85) {
    return { passed: false, reason: `${def.name}已将你拉黑，无法奔现` };
  }
  if (!def.requiresChatBeforeMeet) {
    return { passed: true };
  }
  const minHeart = def.meetMinHeart ?? 32;
  const maxGuard = def.meetMaxGuard ?? 45;
  if (hState.guard >= 65) {
    return {
      passed: false,
      reason: `前期聊崩戒心过高（当前戒心 ${hState.guard} ≥ 65），${def.name}婉拒见面，请先在微信补救或回溯`,
    };
  }
  if (hState.heart < minHeart || hState.guard > maxGuard) {
    return {
      passed: false,
      reason: `需先在手机微信聊出信任（心动 ≥ ${minHeart} 且 戒心 ≤ ${maxGuard}，当前 ${hState.heart}/${hState.guard}）才肯奔现`,
    };
  }
  return { passed: true };
}

/**
 * 门禁 3：状态机防跳级校验（禁止跨级跃迁、拉黑不可复活）
 */
export function canTransitionStage(from: RelationshipStage, to: RelationshipStage): boolean {
  if (to === 'blocked') return true;
  if (from === 'blocked') return false;
  const diff = STAGE_ORDER[to] - STAGE_ORDER[from];
  return diff >= 0 && diff <= 2;
}

/**
 * 统一选项与节点门禁检定（整合属性、存款、住房、前置/互斥事实、奔现、欠款与唯一伴侣锁）
 */
export function evaluateChoiceGate(params: {
  choice: StoryChoiceDef;
  stats: PlayerStats;
  protagonistId: ProtagonistId;
  heroines: Record<HeroineId, HeroineState>;
  flags: string[];
  committedHeroineId: HeroineId | null;
  targetNode?: StoryNodeDef;
}): GateCheckResult {
  const { choice, stats, protagonistId, heroines, flags, committedHeroineId, targetNode } = params;

  if (choice.costSavings && stats.savings < choice.costSavings) {
    return { passed: false, reason: `存款不足 ¥${choice.costSavings.toLocaleString()}` };
  }

  // 目标节点的前置事实锁 / 互斥事实锁
  if (targetNode?.requiredFlags?.length) {
    for (const f of targetNode.requiredFlags) {
      if (!flags.includes(f)) {
        return { passed: false, reason: `尚未满足前置剧情条件（${f}）` };
      }
    }
  }
  if (targetNode?.forbiddenFlags?.length) {
    for (const f of targetNode.forbiddenFlags) {
      if (flags.includes(f)) {
        return { passed: false, reason: `与已发生的剧情事实冲突，该路线已关闭` };
      }
    }
  }

  // 门禁 5：唯一伴侣收束锁（进入同居锁死后，不可切往其他女主的同居/见家长/结婚线）
  if (
    committedHeroineId &&
    targetNode?.heroineId &&
    targetNode.chapter >= 4 &&
    targetNode.heroineId !== committedHeroineId &&
    !targetNode.isEnding
  ) {
    return {
      passed: false,
      reason: `你已与${HEROINES[committedHeroineId].name}锁定唯一伴侣关系，其他专属线已关闭`,
    };
  }

  const c: ChoiceCondition | undefined = choice.condition;
  if (!c) return { passed: true };

  if (c.minEq !== undefined && stats.eq < c.minEq) {
    return { passed: false, reason: `需要情商 ≥ ${c.minEq}` };
  }
  if (c.minHumor !== undefined && stats.humor < c.minHumor) {
    return { passed: false, reason: `需要幽默 ≥ ${c.minHumor}` };
  }
  if (c.minInsight !== undefined && stats.insight < c.minInsight) {
    return { passed: false, reason: `需要洞察 ≥ ${c.minInsight}` };
  }
  if (c.minStyle !== undefined && stats.style < c.minStyle) {
    return { passed: false, reason: `需要形象 ≥ ${c.minStyle}` };
  }
  if (c.minSavings !== undefined && stats.savings < c.minSavings) {
    return { passed: false, reason: `需要存款 ≥ ¥${c.minSavings.toLocaleString()}` };
  }
  if (c.minJobLevel !== undefined && stats.jobLevel < c.minJobLevel) {
    return { passed: false, reason: `需要职级 ≥ ${c.minJobLevel}` };
  }
  if (c.minHousingTier !== undefined && stats.housingTier < c.minHousingTier) {
    return { passed: false, reason: `需先在「上班」面板升级居住至精致一居（当前合租单间）` };
  }
  if (c.protagonistIn && !c.protagonistIn.includes(protagonistId)) {
    return { passed: false, reason: '仅限特定男主身份解锁' };
  }

  if (c.requireFlags?.length) {
    for (const f of c.requireFlags) {
      if (!flags.includes(f)) {
        return { passed: false, reason: `需先完成对应前置事件` };
      }
    }
  }
  if (c.forbidFlags?.length) {
    for (const f of c.forbidFlags) {
      if (flags.includes(f)) {
        return { passed: false, reason: `当前剧情状态已互斥` };
      }
    }
  }

  if (c.heroineId) {
    const hs = heroines[c.heroineId];
    const hDef = HEROINES[c.heroineId];
    if (!hs || !hs.met) {
      return { passed: false, reason: `尚未正式认识${hDef.name}` };
    }
    if (hs.stage === 'blocked' || hs.guard >= 85) {
      return { passed: false, reason: `${hDef.name}已将你拉黑` };
    }
    if (c.requireOfflineMet && !hs.offlineMet) {
      const meetCheck = checkOfflineMeetGate(c.heroineId, hs);
      if (!meetCheck.passed) return meetCheck;
    }
    if (c.minHeart !== undefined && hs.heart < c.minHeart) {
      return { passed: false, reason: `需要${hDef.name}心动 ≥ ${c.minHeart}（当前 ${hs.heart}）` };
    }
    if (c.maxGuard !== undefined && hs.guard > c.maxGuard) {
      return { passed: false, reason: `需要${hDef.name}戒心 ≤ ${c.maxGuard}（当前 ${hs.guard}）` };
    }
    if (c.requireNoUnpaidDebt && hs.debt > 0) {
      return {
        passed: false,
        reason: `你仍欠${hDef.name} ¥${hs.debt.toLocaleString()} 未还，请先在手机微信/银行还清`,
      };
    }
  }

  return { passed: true };
}

/**
 * 门禁 7A：模拟「美团外卖」收货地址闭环 + 偏好与防刷递减判定
 */
export function evaluateFoodDeliveryGate(
  heroineId: HeroineId,
  hState: HeroineState,
  item: DeliveryMenuItem,
  savings: number,
): {
  allowed: boolean;
  reason?: string;
  heartDelta: number;
  guardDelta: number;
  mood: MoodType;
  replyText: string;
} {
  const def = HEROINES[heroineId];
  if (!hState.met) {
    return { allowed: false, reason: `尚未认识${def.name}`, heartDelta: 0, guardDelta: 0, mood: 'neutral', replyText: '' };
  }
  if (hState.stage === 'blocked') {
    return { allowed: false, reason: `${def.name}已将你拉黑`, heartDelta: 0, guardDelta: 0, mood: 'angry', replyText: '' };
  }
  if (!hState.addressUnlocked) {
    return {
      allowed: false,
      reason: `尚未拿到${def.name}的收货地址！请先在微信聊天里问她要地址或推进剧情解锁`,
      heartDelta: 0,
      guardDelta: 0,
      mood: 'neutral',
      replyText: '',
    };
  }
  if (savings < item.price) {
    return {
      allowed: false,
      reason: `余额不足 ¥${item.price}，先去上班赚点钱吧`,
      heartDelta: 0,
      guardDelta: 0,
      mood: 'neutral',
      replyText: '',
    };
  }

  // 防刷递减：本周第1次满收益，第2次减半，第3次及以上几乎不涨好感
  const decay = hState.weeklyDeliveryCount === 0 ? 1 : hState.weeklyDeliveryCount === 1 ? 0.5 : 0.15;
  const preferredBonus = def.preferredFoodCategory === item.category ? 1.35 : 1;

  // 唐思语自己开甜品店，点普通奶茶效果打折
  const specialPenalty = heroineId === 'tang_siyu' && item.category === 'milk_tea' ? 0.45 : 1;

  const heartDelta = Math.max(1, Math.round(item.baseHeart * decay * preferredBonus * specialPenalty));
  const guardDelta = Math.min(-1, Math.round(item.baseGuardDelta * decay * preferredBonus));

  let replyText = `外卖收到啦，${item.name}刚好是我喜欢的，谢谢你这么细心！`;
  if (heroineId === 'zhou_wanning') {
    replyText = `天哪，隔着一座城你居然给我点了${item.name}！骑手刚送到公司前台，心里突然暖暖的。`;
  } else if (heroineId === 'tang_siyu' && item.category === 'milk_tea') {
    replyText = `哈哈我自己就开甜品店呀，下次给我点份热饭就行啦～不过还是谢谢你惦记！`;
  } else if (hState.weeklyDeliveryCount >= 2) {
    replyText = `你这周都给我点好几次外卖啦，快省着点花，别太破费了。`;
  }

  return {
    allowed: true,
    heartDelta,
    guardDelta,
    mood: heartDelta >= 10 ? 'shy' : 'happy',
    replyText,
  };
}

/**
 * 门禁 7B：微信发红包 / 余额转账得分与独立女主退回反噬判定
 */
export function evaluateGiftMoneyGate(params: {
  kind: 'red_packet' | 'transfer';
  heroineId: HeroineId;
  hState: HeroineState;
  amount: number;
  savings: number;
}): {
  allowed: boolean;
  reason?: string;
  refunded: boolean;
  heartDelta: number;
  guardDelta: number;
  mood: MoodType;
  replyText: string;
} {
  const { kind, heroineId, hState, amount, savings } = params;
  const def = HEROINES[heroineId];
  if (!hState.met || hState.stage === 'blocked') {
    return {
      allowed: false,
      reason: '当前无法向对方发送',
      refunded: false,
      heartDelta: 0,
      guardDelta: 0,
      mood: 'neutral',
      replyText: '',
    };
  }
  if (savings < amount) {
    return {
      allowed: false,
      reason: `余额不足 ¥${amount.toLocaleString()}`,
      refunded: false,
      heartDelta: 0,
      guardDelta: 0,
      mood: 'neutral',
      replyText: '',
    };
  }

  // 独立型女主在破冰/未恋爱期收到大额红包/转账（>=520）会退回并涨戒心！
  const isEarlyStage = STAGE_ORDER[hState.stage] < STAGE_ORDER.dating;
  if (def.independentRedPacketSensitive && isEarlyStage && amount >= 520) {
    return {
      allowed: true,
      refunded: true,
      heartDelta: -6,
      guardDelta: 16,
      mood: 'angry',
      replyText:
        heroineId === 'tang_siyu'
          ? `红包我退回了！咱俩才刚熟，别拿钱砸我，我最讨厌这种感觉。`
          : `转账已退回。我们还没熟到这个份上，感情不是靠直接打钱衡量的。`,
    };
  }

  // 不同金额对应不同好感度得分
  const baseScore =
    amount >= 2000 ? 18 : amount >= 1314 ? 15 : amount >= 520 ? 11 : amount >= 200 ? 7 : 4;
  const heartDelta = Math.min(20, Math.round(baseScore * (isEarlyStage ? 0.75 : 1.1)));
  const guardDelta = -Math.min(12, Math.max(2, Math.round(heartDelta * 0.6)));

  const replyText =
    kind === 'red_packet'
      ? amount >= 520
        ? `哇，这么大个红包！那我就不客气收下啦，算你有心～`
        : `谢谢你的小红包，刚好去买杯喝的，今天心情变好了！`
      : amount >= 1314
        ? `你转这么多干嘛呀……不过谢谢你的诚意，我都记在心里了。`
        : `收到转账啦，别老这么破费，以后咱俩好好攒钱。`;

  return {
    allowed: true,
    refunded: false,
    heartDelta,
    guardDelta,
    mood: heartDelta >= 10 ? 'shy' : 'happy',
    replyText,
  };
}

/**
 * 门禁 7C：向女主借钱 / AI 转账防白嫖信用门禁（严格钳制上限与低好感反噬）
 */
export function evaluateBorrowMoneyGate(params: {
  heroineId: HeroineId;
  hState: HeroineState;
  requestedAmount: number;
  style: 'sincere' | 'humor' | 'shameless' | 'ai';
  eq: number;
  aiProposedTransfer?: number;
}): {
  approved: boolean;
  transferAmount: number;
  heartDelta: number;
  guardDelta: number;
  mood: MoodType;
  replyText: string;
} {
  const { heroineId, hState, requestedAmount, style, eq, aiProposedTransfer } = params;
  const def = HEROINES[heroineId];
  const remainingCap = Math.max(0, def.borrowCap - hState.debt);

  // 雷区拦截：低心动或高戒心直接拒绝并暴涨戒心
  if (hState.heart < def.borrowMinHeart || hState.guard > 40) {
    const extraGuard = heroineId === 'tang_siyu' ? 38 : heroineId === 'shen_shuyao' ? 28 : 22;
    const reply =
      heroineId === 'tang_siyu'
        ? '呵，我就知道！刚认识没多久就开口借钱，你跟我那个渣男前任有什么区别？！'
        : heroineId === 'shen_shuyao'
          ? '抱歉，我们才到哪一步你就开口周转？这种杀猪盘话术还是省省吧。'
          : '不好意思，我们现在还不太熟，钱的事我实在帮不上忙。';
    return {
      approved: false,
      transferAmount: 0,
      heartDelta: -12,
      guardDelta: extraGuard,
      mood: 'angry',
      replyText: reply,
    };
  }

  if (remainingCap <= 0) {
    return {
      approved: false,
      transferAmount: 0,
      heartDelta: -4,
      guardDelta: 10,
      mood: 'sad',
      replyText: `你上次借的 ¥${hState.debt.toLocaleString()} 还没还呢，手头实在周转不过来了。`,
    };
  }

  if (style === 'shameless' && hState.heart < 80) {
    return {
      approved: false,
      transferAmount: 0,
      heartDelta: -10,
      guardDelta: 24,
      mood: 'angry',
      replyText: '厚着脸皮理直气壮要钱？你把我当提款机了吗？',
    };
  }

  if (style === 'humor' && eq < 3 && hState.heart < 70) {
    return {
      approved: false,
      transferAmount: 0,
      heartDelta: -4,
      guardDelta: 12,
      mood: 'neutral',
      replyText: '别开玩笑了，真有急事就认真说，嘻嘻哈哈的我可不敢借。',
    };
  }

  const rawAmt =
    style === 'ai'
      ? Math.max(0, Math.round(aiProposedTransfer ?? 0))
      : Math.max(200, Math.round(requestedAmount));

  const clampedAmount = Math.min(rawAmt, def.singleBorrowCap, remainingCap);
  if (clampedAmount <= 0) {
    return {
      approved: false,
      transferAmount: 0,
      heartDelta: -2,
      guardDelta: 4,
      mood: 'neutral',
      replyText: '这笔钱我现在不方便转，你再想想别的办法吧。',
    };
  }

  const reply =
    heroineId === 'jiang_yingxue'
      ? `先转你 ¥${clampedAmount.toLocaleString()} 应急，微信记录就算电子借条了，记得请我吃顿好的抵利息。`
      : heroineId === 'wen_nanzhi'
        ? `真是拿你没办法，¥${clampedAmount.toLocaleString()} 转过去了，别让人觉得跟我在一起还委屈着自己。`
        : heroineId === 'zhou_wanning'
          ? `一个人在外面打拼不容易，先转你 ¥${clampedAmount.toLocaleString()} 顶一顶，别硬扛着。`
          : `看你是真遇到急事，先转你 ¥${clampedAmount.toLocaleString()} 周转，记得按时还我哦。`;

  return {
    approved: true,
    transferAmount: clampedAmount,
    heartDelta: style === 'shameless' ? -2 : 0,
    guardDelta: style === 'sincere' ? 3 : 6,
    mood: 'neutral',
    replyText: reply,
  };
}

/**
 * 门禁 8：AI 对话结构化数值硬钳制（防 AI 越权或提示词注入刷钱/刷满好感）
 */
export function clampAiStateDeltas(params: {
  heroineId: HeroineId;
  hState: HeroineState;
  heartDelta?: number;
  guardDelta?: number;
  awkwardDelta?: number;
  moneyTransfer?: number;
  unlockAddress?: boolean;
}) {
  const def = HEROINES[params.heroineId];
  const clamp = (v: unknown, min: number, max: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0;
    return Math.max(min, Math.min(max, n));
  };

  const heartDelta = clamp(params.heartDelta, -20, 18);
  const guardDelta = clamp(params.guardDelta, -18, 35);
  const awkwardDelta = clamp(params.awkwardDelta, -15, 30);

  // 严格钳制 AI 转账金额（必须满足借钱门槛且不得超过单次与累计上限）
  let moneyTransfer = 0;
  if (typeof params.moneyTransfer === 'number' && params.moneyTransfer > 0) {
    const check = evaluateBorrowMoneyGate({
      heroineId: params.heroineId,
      hState: params.hState,
      requestedAmount: params.moneyTransfer,
      style: 'ai',
      eq: 4,
      aiProposedTransfer: params.moneyTransfer,
    });
    if (check.approved) {
      moneyTransfer = check.transferAmount;
    }
  }

  // 地址解锁需满足基本信任门槛（心动 >= 24 且 戒心 <= 55）
  const unlockAddress =
    Boolean(params.unlockAddress) &&
    params.hState.heart + heartDelta >= 24 &&
    params.hState.guard + guardDelta <= 55;

  return {
    heartDelta,
    guardDelta,
    awkwardDelta,
    moneyTransfer,
    unlockAddress,
    remainingBorrowCap: Math.max(0, def.borrowCap - params.hState.debt - moneyTransfer),
  };
}

/**
 * 门禁 9：编译期/测试期静态图谱防崩坏巡检器
 */
export function validateStoryGraphStatic(nodes: Record<string, StoryNodeDef>): string[] {
  const errors: string[] = [];
  const allNodes = Object.values(nodes);

  // 1. 收集所有可产出的 flags
  const producedFlags = new Set<string>();
  for (const n of allNodes) {
    if (n.onEnterFlag) producedFlags.add(n.onEnterFlag);
    for (const c of n.choices) {
      if (c.effects?.unlockFlag) producedFlags.add(c.effects.unlockFlag);
    }
  }

  for (const n of allNodes) {
    // 2. 自然节拍下限校验（废除死板 8 轮注水；枢纽节点 hub_daily 与结局节点豁免）
    if (!n.isEnding && n.id !== 'hub_daily' && n.beats.length < 2) {
      errors.push(`节点 ${n.id} 对话节拍不足（仅 ${n.beats.length} 轮，至少需要 2 轮）`);
    }
    // 2B. 旁白与 NPC 节拍严禁绑定 heroineId（防止舞台穿帮弹出女主立绘）
    for (let i = 0; i < n.beats.length; i++) {
      const b = n.beats[i];
      if ((b.speaker === 'narrator' || b.speaker === 'npc') && b.heroineId) {
        errors.push(`节点 ${n.id} 第 ${i + 1} 拍（${b.speaker}）错误绑定了 heroineId="${b.heroineId}"，会导致舞台立绘穿帮`);
      }
    }
    // 3. 断头路校验（returnsToHub 节点允许回到日程中心）
    if (!n.isEnding && !n.returnsToHub && n.choices.length === 0) {
      errors.push(`非结局节点 ${n.id} 缺少分支选项`);
    }
    // 4. 死锁 flag 校验
    for (const req of n.requiredFlags ?? []) {
      if (!producedFlags.has(req)) {
        errors.push(`节点 ${n.id} 依赖的 requiredFlag "${req}" 没有任何前序节点产出`);
      }
    }
    // 5. 跳转目标与父节点存在性校验 + 第4-6幕防跨女主串线校验
    for (const c of n.choices) {
      if (c.nextNodeId === '__HUB__') continue;
      const target = nodes[c.nextNodeId];
      if (!target) {
        errors.push(`节点 ${n.id} 的选项 ${c.id} 指向不存在的节点 ${c.nextNodeId}`);
        continue;
      }
      if (
        n.chapter >= 4 &&
        target.chapter >= 4 &&
        n.heroineId &&
        target.heroineId &&
        !target.isEnding &&
        n.heroineId !== target.heroineId
      ) {
        errors.push(
          `跨女主串线警告：第${n.chapter}幕节点 ${n.id}(${n.heroineId}) 错误连向 ${target.id}(${target.heroineId})`,
        );
      }
    }
    for (const pid of n.treeParentIds ?? []) {
      if (!nodes[pid]) {
        errors.push(`节点 ${n.id} 的 treeParentId "${pid}" 不存在`);
      }
    }
  }

  return errors;
}
