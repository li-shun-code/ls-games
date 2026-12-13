import {
  LogEntry,
  Player,
  ROLE_INFO,
  SeerCheck,
  getRoleCamp,
} from './types';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export interface WerewolfAIContext {
  day: number;
  players: Player[];
  publicLogs: LogEntry[];
  seerChecks: SeerCheck[];
  witchAntidoteAvailable: boolean;
  witchPoisonAvailable: boolean;
  suspicion: Record<number, number>;
  lastNightDeadSeats: number[];
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getAliveOthers(players: Player[], excludeSeat?: number): Player[] {
  return players.filter((p) => p.alive && p.seat !== excludeSeat);
}

/** Build a compact public transcript for LLM prompts */
function summarizePublicLogs(logs: LogEntry[], maxLines = 24): string {
  const relevant = logs
    .filter((l) => l.channel === 'public' || l.channel === 'system')
    .slice(-maxLines);
  if (relevant.length === 0) return '（暂无公共记录）';
  return relevant
    .map((l) => `[第${l.day}天] ${l.speakerName}: ${l.content}`)
    .join('\n');
}

function buildPrivateRoleBrief(actor: Player, ctx: WerewolfAIContext): string {
  const roleInfo = ROLE_INFO[actor.role];
  const lines = [
    `你是高阶狼人杀玩家，座位 ${actor.seat}号「${actor.name}」，性格风格：${actor.personality}。`,
    `你的真实底牌：【${roleInfo.name}】（${roleInfo.camp === 'wolf' ? '狼人阵营' : '好人阵营'}）。`,
    `技能：${roleInfo.desc}`,
  ];

  if (actor.role === 'werewolf') {
    const mates = ctx.players
      .filter((p) => p.role === 'werewolf' && p.seat !== actor.seat)
      .map((p) => `${p.seat}号(${p.name}${p.alive ? '·存活' : '·已出局'})`);
    lines.push(`你的狼队友：${mates.join('、') || '无'}。`);
    lines.push(
      `【狼人高阶战术】：绝不暴露狼人身份；避免无脑互踩存活队友，要找好人发言里的逻辑破绽带节奏抗推；若无人跳预言家可考虑悍跳发金水/查杀抢话语权，若真预言家已起跳可打其逻辑漏洞或煽动平民站错边。`
    );
  } else if (actor.role === 'seer') {
    if (ctx.seerChecks.length > 0) {
      const checks = ctx.seerChecks
        .map((c) => `第${c.day}夜查验 ${c.targetSeat}号 = ${c.isWolf ? '狼人(查杀)' : '好人(金水)'}`)
        .join('；');
      lines.push(`你的真实查验记录：${checks}。`);
    }
    lines.push(
      `【预言家高阶战术】：必须清晰报出每晚查验结果（金水/查杀）并留警徽流，带队全票出查杀；若有人对跳预言家，直接指出对方是悍跳狼，对比双方发言诚意与视角争取好人站边。`
    );
  } else if (actor.role === 'witch') {
    lines.push(
      `药水状态：解药(${ctx.witchAntidoteAvailable ? '可用' : '已用'})，毒药(${
        ctx.witchPoisonAvailable ? '可用' : '已用'
      })。`
    );
    lines.push(
      `【女巫高阶战术】：前期尽量隐藏身份避免被首刀，结合昨晚平安夜/倒牌信息暗中带队；若关键轮次需要拍身份排狼坑，可果断亮明银水与毒药威慑。`
    );
  } else if (actor.role === 'hunter') {
    lines.push(
      `【猎人高阶战术】：前期藏好底牌表水像民，重点盘出发言划水、逻辑前后矛盾或跟风冲票的狼人，关键时刻亮枪带队。`
    );
  } else {
    lines.push(
      `【平民高阶战术】：认真复盘前面所有人的发言与历史投票，对比对跳预言家的逻辑漏洞，绝不划水，明确给出自己的怀疑目标和理由。`
    );
  }

  const aliveList = ctx.players
    .filter((p) => p.alive)
    .map((p) => `${p.seat}号(${p.name})`)
    .join('、');
  const deadList = ctx.players
    .filter((p) => !p.alive)
    .map((p) => `${p.seat}号(${p.name}-${p.deathCause === 'vote' ? '放逐' : '倒牌'})`)
    .join('、');
  lines.push(`当前存活：${aliveList}。`);
  if (deadList) lines.push(`已出局：${deadList}。`);
  return lines.join('\n');
}

/* ==================== PROGRAMMATIC AI ==================== */

export function programWolfTarget(ctx: WerewolfAIContext): number {
  const aliveGood = ctx.players.filter((p) => p.alive && p.role !== 'werewolf');
  if (aliveGood.length === 0) return ctx.players.find((p) => p.alive)?.seat ?? 1;

  const seerClaimers = aliveGood.filter((p) =>
    ctx.publicLogs.some(
      (l) =>
        l.speakerSeat === p.seat &&
        (l.content.includes('预言家') || l.content.includes('查验') || l.content.includes('金水'))
    )
  );
  if (seerClaimers.length > 0) {
    return pickRandom(seerClaimers).seat;
  }

  const sorted = [...aliveGood].sort(
    (a, b) => (ctx.suspicion[a.seat] ?? 0) - (ctx.suspicion[b.seat] ?? 0)
  );
  const topPool = sorted.slice(0, Math.min(2, sorted.length));
  return pickRandom(topPool).seat;
}

export function programSeerTarget(actor: Player, ctx: WerewolfAIContext): number {
  const checkedSet = new Set(ctx.seerChecks.map((c) => c.targetSeat));
  const candidates = getAliveOthers(ctx.players, actor.seat).filter(
    (p) => !checkedSet.has(p.seat)
  );
  const pool = candidates.length > 0 ? candidates : getAliveOthers(ctx.players, actor.seat);
  if (pool.length === 0) return actor.seat;

  const sorted = [...pool].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  return sorted[0].seat;
}

export function programWitchAction(
  actor: Player,
  wolfTarget: number | null,
  ctx: WerewolfAIContext
): { save: boolean; poisonTarget: number | null } {
  if (ctx.witchAntidoteAvailable && wolfTarget !== null) {
    if (ctx.day === 1 || wolfTarget === actor.seat) {
      return { save: true, poisonTarget: null };
    }
    if ((ctx.suspicion[wolfTarget] ?? 0) <= 1) {
      return { save: true, poisonTarget: null };
    }
  }

  if (ctx.witchPoisonAvailable && ctx.day >= 2) {
    const others = getAliveOthers(ctx.players, actor.seat);
    const sorted = [...others].sort(
      (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
    );
    if (sorted.length > 0 && (ctx.suspicion[sorted[0].seat] ?? 0) >= 3) {
      return { save: false, poisonTarget: sorted[0].seat };
    }
  }

  return { save: false, poisonTarget: null };
}

export function programHunterShoot(actor: Player, ctx: WerewolfAIContext): number | null {
  const others = getAliveOthers(ctx.players, actor.seat);
  if (others.length === 0) return null;
  const sorted = [...others].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  return sorted[0].seat;
}

export function programDaySpeech(
  actor: Player,
  ctx: WerewolfAIContext
): { speech: string; accusedSeat?: number } {
  const aliveOthers = getAliveOthers(ctx.players, actor.seat);
  const deadText =
    ctx.lastNightDeadSeats.length === 0
      ? '昨晚是个平安夜'
      : `昨晚 ${ctx.lastNightDeadSeats.map((s) => `${s}号`).join('、')} 倒牌了`;

  if (actor.role === 'seer') {
    const latestCheck = ctx.seerChecks[ctx.seerChecks.length - 1];
    if (latestCheck) {
      const targetPlayer = ctx.players.find((p) => p.seat === latestCheck.targetSeat);
      if (latestCheck.isWolf) {
        return {
          speech: `我直接跳预言家！${deadText}，我昨晚查验了 ${latestCheck.targetSeat}号（${targetPlayer?.name}），是查杀！请好人今天全票把 ${latestCheck.targetSeat}号 推出去，女巫和猎人注意保护我。`,
          accusedSeat: latestCheck.targetSeat,
        };
      } else {
        const suspect = aliveOthers.find((p) => p.seat !== latestCheck.targetSeat);
        return {
          speech: `我起跳预言家报信息：昨晚查验了 ${latestCheck.targetSeat}号（${targetPlayer?.name}），是我的金水，可以放进好人坑。目前我重点怀疑 ${
            suspect ? `${suspect.seat}号` : '后置位划水玩家'
          }，大家仔细听他发言。`,
          accusedSeat: suspect?.seat,
        };
      }
    }
  }

  if (actor.role === 'werewolf') {
    const goodTargets = aliveOthers.filter((p) => p.role !== 'werewolf');
    const target = goodTargets.length > 0 ? pickRandom(goodTargets) : aliveOthers[0];
    const templates = [
      `${deadText}，我是个纯平民。刚才听了一圈，我觉得 ${target?.seat}号 的发言逻辑有点奇怪，像是刻意在带节奏，我倾向今天先出 ${target?.seat}号。`,
      `我先表个水，好人一枚。${deadText}说明狼人刀法挺谨慎的，我个人对 ${target?.seat}号 观感不好，状态太紧绷了，建议大家重点关注他。`,
      `这轮信息还不算太多，但我觉得 ${target?.seat}号 一直在划水避重就轻，如果没有真预言家发查杀，我这票大概率挂在 ${target?.seat}号 身上。`,
    ];
    return {
      speech: pickRandom(templates),
      accusedSeat: target?.seat,
    };
  }

  if (actor.role === 'witch') {
    const sorted = [...aliveOthers].sort(
      (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
    );
    const topSuspect = sorted[0];
    if (ctx.lastNightDeadSeats.length === 0 && !ctx.witchAntidoteAvailable && ctx.day === 1) {
      return {
        speech: `昨晚平安夜，我是好人阵营的，银水信息我心里有数，暂时不裸奔报身份。目前看 ${topSuspect?.seat}号 发言有点虚，先听完后置位再决定投票。`,
        accusedSeat: topSuspect?.seat,
      };
    }
    return {
      speech: `${deadText}，局势需要大家稳住。我会仔细分辨真假预言家，目前我觉得 ${topSuspect?.seat}号 的逻辑站不住脚，重点怀疑他。`,
      accusedSeat: topSuspect?.seat,
    };
  }

  const wolfClaimLog = ctx.publicLogs.slice(-12).find((l) => l.content.includes('查杀'));
  const sorted = [...aliveOthers].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  const topSuspect = sorted[0] ?? aliveOthers[0];

  if (wolfClaimLog && topSuspect) {
    return {
      speech: `刚才有人跳预言家发查杀了，我觉得发言还算诚恳。我是一张闭眼好人牌，这轮我准备跟着逻辑走，重点盯着 ${topSuspect.seat}号。`,
      accusedSeat: topSuspect.seat,
    };
  }

  const goodTemplates = [
    `${deadText}，我是平民，没什么视野，但听下来感觉 ${topSuspect?.seat}号 的发言有点刻意回避焦点，我这轮先怀疑 ${topSuspect?.seat}号。`,
    `大家好，我是一张干净的好人牌。${actor.personality === '冷静逻辑' ? '从发言和座位结构来看' : '凭直觉来看'}，${topSuspect?.seat}号 最可疑，先给他上点压力。`,
    `目前场上信息还比较少，我先表水站好人边。大家注意盘一下 ${topSuspect?.seat}号 的投票和立场，我暂时把票倾向放他身上。`,
  ];
  return {
    speech: pickRandom(goodTemplates),
    accusedSeat: topSuspect?.seat,
  };
}

export function programVote(actor: Player, ctx: WerewolfAIContext): number | null {
  const aliveOthers = getAliveOthers(ctx.players, actor.seat);
  if (aliveOthers.length === 0) return null;

  if (actor.role === 'seer') {
    const knownWolf = ctx.seerChecks.find(
      (c) => c.isWolf && aliveOthers.some((p) => p.seat === c.targetSeat)
    );
    if (knownWolf) return knownWolf.targetSeat;
  }

  if (actor.role === 'werewolf') {
    const aliveGood = aliveOthers.filter((p) => p.role !== 'werewolf');
    const pool = aliveGood.length > 0 ? aliveGood : aliveOthers;
    const sorted = [...pool].sort(
      (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
    );
    return sorted[0].seat;
  }

  const pool =
    actor.role === 'seer'
      ? aliveOthers.filter(
          (p) => !ctx.seerChecks.some((c) => c.targetSeat === p.seat && !c.isWolf)
        )
      : aliveOthers;

  const finalPool = pool.length > 0 ? pool : aliveOthers;
  const sorted = [...finalPool].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  return sorted[0].seat;
}

/* ==================== LLM-POWERED AI WRAPPERS ==================== */

export async function decideWolfTarget(
  actor: Player,
  ctx: WerewolfAIContext,
  useLLM: boolean,
  llmConfig: LLMConfig
): Promise<{ targetSeat: number; reason: string; byLLM: boolean }> {
  if (!useLLM || !isLLMReady(llmConfig)) {
    const seat = programWolfTarget(ctx);
    return { targetSeat: seat, reason: '综合场上发言威胁度选择目标。', byLLM: false };
  }

  const aliveTargets = ctx.players.filter((p) => p.alive && p.role !== 'werewolf');
  const systemPrompt = `${buildPrivateRoleBrief(actor, ctx)}
现在是第 ${ctx.day} 夜狼人袭击阶段。请从存活的好人中选择最具威胁的目标（优先刀明跳的预言家、女巫或带队能力强的好人，绝不自刀或刀队友）。
只输出严格 JSON：{"targetSeat": 座位号数字, "reason": "15字以内理由"}`;

  const userPrompt = `近期公共记录：
${summarizePublicLogs(ctx.publicLogs, 16)}

可选好人袭击目标：${aliveTargets.map((p) => `${p.seat}号(${p.name})`).join('、')}
请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.35, maxTokens: 120, jsonMode: true }
    );
    const parsed = extractJSON<{ targetSeat?: number; reason?: string }>(raw);
    if (
      parsed?.targetSeat &&
      aliveTargets.some((p) => p.seat === parsed.targetSeat)
    ) {
      return {
        targetSeat: parsed.targetSeat,
        reason: parsed.reason || '锁定核心神职/带队好人',
        byLLM: true,
      };
    }
    throw new Error('无效座位号');
  } catch {
    const seat = programWolfTarget(ctx);
    return { targetSeat: seat, reason: '程序算法兜底选刀。', byLLM: false };
  }
}

export async function generateDaySpeech(
  actor: Player,
  ctx: WerewolfAIContext,
  useLLM: boolean,
  llmConfig: LLMConfig
): Promise<{ speech: string; accusedSeat?: number; byLLM: boolean }> {
  if (!useLLM || !isLLMReady(llmConfig)) {
    const prog = programDaySpeech(actor, ctx);
    return { ...prog, byLLM: false };
  }

  const systemPrompt = `${buildPrivateRoleBrief(actor, ctx)}
现在是第 ${ctx.day} 天白天自由发言环节。
请结合前方所有人的发言细节与逻辑漏洞，用自然、锐利、有真人口语感的中文发言（50~110字）。
要求：
1. 必须有实质推理或明确立场（点出具体座位号及原因），不要说空洞套话；
2. 绝对不要暴露你是 AI，不要输出动作描写或括号旁白；
3. 严禁虚构不存在的座位号或已经出局的玩家作为当前投票对象。
只输出严格 JSON：{"speech": "你的发言内容", "accusedSeat": 最怀疑的存活座位号数字或null}`;

  const userPrompt = `近期对局实况与发言记录：
${summarizePublicLogs(ctx.publicLogs, 22)}

现在轮到 ${actor.seat}号（你）发言，请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.72, maxTokens: 240, jsonMode: true }
    );
    const parsed = extractJSON<{ speech?: string; accusedSeat?: number | null }>(raw);
    if (parsed?.speech && parsed.speech.trim().length > 2) {
      const validAccused =
        typeof parsed.accusedSeat === 'number' &&
        ctx.players.some((p) => p.seat === parsed.accusedSeat && p.alive && p.seat !== actor.seat)
          ? parsed.accusedSeat
          : undefined;
      return {
        speech: parsed.speech.trim(),
        accusedSeat: validAccused,
        byLLM: true,
      };
    }
    throw new Error('发言为空');
  } catch {
    const prog = programDaySpeech(actor, ctx);
    return { ...prog, byLLM: false };
  }
}

export async function decideVote(
  actor: Player,
  ctx: WerewolfAIContext,
  useLLM: boolean,
  llmConfig: LLMConfig
): Promise<{ targetSeat: number | null; byLLM: boolean }> {
  const others = getAliveOthers(ctx.players, actor.seat);
  if (others.length === 0) return { targetSeat: null, byLLM: false };

  // Hard sanity guard for Seer: if a verified wolf is alive, always vote them!
  if (actor.role === 'seer') {
    const knownWolf = ctx.seerChecks.find(
      (c) => c.isWolf && others.some((p) => p.seat === c.targetSeat)
    );
    if (knownWolf) {
      return { targetSeat: knownWolf.targetSeat, byLLM: useLLM && isLLMReady(llmConfig) };
    }
  }

  if (!useLLM || !isLLMReady(llmConfig)) {
    return { targetSeat: programVote(actor, ctx), byLLM: false };
  }

  const systemPrompt = `${buildPrivateRoleBrief(actor, ctx)}
现在是第 ${ctx.day} 天放逐投票阶段。请根据今天的发言逻辑与阵营利益决定投票放逐哪位存活玩家（不能投自己；尽量不要轻易弃票）。
${actor.role === 'werewolf' ? '注意：你是狼人，优先冲票投出威胁最大的好人，不要把票投给存活的狼队友！' : ''}
只输出严格 JSON：{"targetSeat": 座位号数字或null}`;

  const userPrompt = `近期对局实况与发言记录：
${summarizePublicLogs(ctx.publicLogs, 24)}

可投票存活玩家：${others.map((p) => `${p.seat}号(${p.name})`).join('、')}
请输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, maxTokens: 80, jsonMode: true }
    );
    const parsed = extractJSON<{ targetSeat?: number | null }>(raw);
    if (parsed && parsed.targetSeat === null) {
      return { targetSeat: null, byLLM: true };
    }
    if (
      typeof parsed?.targetSeat === 'number' &&
      others.some((p) => p.seat === parsed.targetSeat)
    ) {
      // Prevent werewolf from accidentally voting out their own alive teammate when good players exist
      if (actor.role === 'werewolf') {
        const chosen = others.find((p) => p.seat === parsed.targetSeat);
        if (chosen?.role === 'werewolf' && others.some((p) => p.role !== 'werewolf')) {
          return { targetSeat: programVote(actor, ctx), byLLM: true };
        }
      }
      return { targetSeat: parsed.targetSeat, byLLM: true };
    }
    throw new Error('无效投票');
  } catch {
    return { targetSeat: programVote(actor, ctx), byLLM: false };
  }
}

export function getCampLabel(role: Player['role']): string {
  return getRoleCamp(role) === 'wolf' ? '狼人阵营' : '好人阵营';
}
