import {
  LogEntry,
  Player,
  ROLE_INFO,
  SeerCheck,
  getRoleCamp,
} from './types';
import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';

export interface VoteRoundRecord {
  day: number;
  votes: Record<number, number | null>;
  exiledSeat: number | null;
}

export interface NightActionRecord {
  day: number;
  targetSeat: number;
}

export interface WerewolfAIContext {
  day: number;
  players: Player[];
  publicLogs: LogEntry[];
  seerChecks: SeerCheck[];
  witchAntidoteAvailable: boolean;
  witchPoisonAvailable: boolean;
  suspicion: Record<number, number>;
  lastNightDeadSeats: number[];
  /** 女巫救人（银水）记录 */
  witchSavedHistory?: NightActionRecord[];
  /** 女巫毒人记录 */
  witchPoisonHistory?: NightActionRecord[];
  /** 狼人每夜刀口记录 */
  wolfKillHistory?: NightActionRecord[];
  /** 每日完整放逐投票历史 */
  voteHistory?: VoteRoundRecord[];
  /** 今日白天发言顺序（存活座位号列表） */
  speakOrder?: number[];
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getAliveOthers(players: Player[], excludeSeat?: number): Player[] {
  return players.filter((p) => p.alive && p.seat !== excludeSeat);
}

/** 性格 -> 真人口语风格指导 */
const PERSONALITY_VOICE_GUIDE: Record<string, string> = {
  冷静逻辑:
    '说话条理清晰但口语化，喜欢抓前面发言里的前后矛盾和投票逻辑，常用“等会儿我捋一下”、“你前面说…后面又…这不冲突吗”、“从票型上看”。',
  犀利带节奏:
    '嘴毒有压迫感，像老网杀玩家直接给焦点位上压力，常用“好家伙，你这发言我听完直接裂开了”、“话放这儿了，今天必须出他”、“咱别装了行不”、“你给我把话说清楚”。',
  温和观察:
    '接地气、好商量，先听大家聊再站边，常用“我觉得X号说得挺有道理的”、“咱别急着下结论”、“我听完感觉X号诚恳点”、“先听听后面怎么说”。',
  沉稳防御:
    '沉稳克制、逻辑稳健，护住自己视角同时稳步排坑，常用“我先表个态啊”、“别被带偏了，先把焦点锁死”、“这轮我偏向稳一点出X号”。',
};

/** 整理近期公共发言与法官记录 */
function summarizePublicLogs(logs: LogEntry[], maxLines = 32): string {
  const relevant = logs
    .filter((l) => l.channel === 'public' || l.channel === 'system')
    .slice(-maxLines);
  if (relevant.length === 0) return '（暂无公共记录）';
  return relevant
    .map((l) => `[第${l.day}天] ${l.speakerName}: ${l.content}`)
    .join('\n');
}

/** 整理历史票型记录（狼人杀最关键的逻辑依据） */
function summarizeVoteHistory(voteHistory?: VoteRoundRecord[]): string {
  if (!voteHistory || voteHistory.length === 0) return '（暂无历史投票记录）';
  return voteHistory
    .map((round) => {
      const pairs = Object.entries(round.votes)
        .map(([voter, target]) => (target === null ? `${voter}号弃票` : `${voter}号→${target}号`))
        .join('、');
      const result = round.exiledSeat !== null ? `${round.exiledSeat}号被放逐` : '平票无人出局';
      return `第${round.day}天票型：${pairs}（结果：${result}）`;
    })
    .join('\n');
}

/** 提取今天已经发言的记录与关键信号 */
function analyzeTodaySpeeches(ctx: WerewolfAIContext, selfSeat: number) {
  const todayPublic = ctx.publicLogs.filter(
    (l) => l.day === ctx.day && l.channel === 'public' && l.speakerSeat !== undefined
  );

  const seerClaims: { seat: number; content: string; accused?: number; gold?: number }[] = [];
  const accusedMe: number[] = [];

  for (const log of todayPublic) {
    const s = log.speakerSeat!;
    const txt = log.content;

    // 检测预言家起跳
    if (/预言家|跳预|报验人|查验了|金水|查杀/.test(txt) && !/不是预言家|我平民|闭眼/.test(txt)) {
      const killMatch = txt.match(/(\d+)\s*号[^，。！？]{0,12}(查杀|是狼)/);
      const goldMatch = txt.match(/(\d+)\s*号[^，。！？]{0,12}(金水|好人)/);
      seerClaims.push({
        seat: s,
        content: txt,
        accused: killMatch ? parseInt(killMatch[1], 10) : undefined,
        gold: goldMatch ? parseInt(goldMatch[1], 10) : undefined,
      });
    }

    // 检测是否有人踩了自己
    const myTag = new RegExp(`${selfSeat}\\s*号`);
    if (s !== selfSeat && myTag.test(txt) && /怀疑|查杀|狼|投|出|踩|可疑|假|划水|不对劲|压力/.test(txt)) {
      if (!accusedMe.includes(s)) accusedMe.push(s);
    }
  }

  return { todayPublic, seerClaims, accusedMe };
}

function buildPrivateRoleBrief(actor: Player, ctx: WerewolfAIContext): string {
  const roleInfo = ROLE_INFO[actor.role];
  const voiceStyle =
    PERSONALITY_VOICE_GUIDE[actor.personality] ||
    '像真人语音房玩家一样自然口语化地表达观点。';

  const lines = [
    `你是正在打一局狼人杀的真人玩家，座位 ${actor.seat}号「${actor.name}」。`,
    `你的说话性格【${actor.personality}】：${voiceStyle}`,
    `你的真实底牌：【${roleInfo.name}】（${roleInfo.camp === 'wolf' ? '狼人阵营' : '好人阵营'}），技能：${roleInfo.desc}`,
  ];

  // 发言位置信息
  if (ctx.speakOrder && ctx.speakOrder.length > 0) {
    const myIdx = ctx.speakOrder.indexOf(actor.seat);
    if (myIdx >= 0) {
      const spokenBefore = ctx.speakOrder.slice(0, myIdx);
      const speakAfter = ctx.speakOrder.slice(myIdx + 1);
      const posLabel =
        myIdx === 0
          ? '首置位（第一个发言）'
          : myIdx === ctx.speakOrder.length - 1
          ? '末置位/归票位（最后一个发言）'
          : `中置位（第 ${myIdx + 1}/${ctx.speakOrder.length} 个发言）`;
      lines.push(
        `你的发言位置：${posLabel}。前面刚发过言：${
          spokenBefore.length > 0 ? spokenBefore.map((s) => `${s}号`).join('、') : '无'
        }；后面还没发言：${
          speakAfter.length > 0 ? speakAfter.map((s) => `${s}号`).join('、') : '无（你是归票位）'
        }。`
      );
    }
  }

  // 昨晚死讯
  lines.push(
    ctx.lastNightDeadSeats.length === 0
      ? '昨晚局势：平安夜（无人倒牌）。'
      : `昨晚局势：${ctx.lastNightDeadSeats.map((s) => `${s}号`).join('、')} 倒牌出局。`
  );

  // 角色私有情报与高阶战术
  if (actor.role === 'werewolf') {
    const mates = ctx.players
      .filter((p) => p.role === 'werewolf' && p.seat !== actor.seat)
      .map((p) => `${p.seat}号(${p.name}${p.alive ? '·存活' : '·已出局'})`);
    lines.push(`你的狼队友：${mates.join('、') || '无'}。`);
    if (ctx.wolfKillHistory && ctx.wolfKillHistory.length > 0) {
      const kills = ctx.wolfKillHistory.map((k) => `第${k.day}夜刀了${k.targetSeat}号`).join('；');
      lines.push(`狼队历史刀口（仅狼队知晓，切勿说漏嘴）：${kills}。`);
    }
    lines.push(
      `【狼人高阶玩法】：
- 绝不暴露底牌，也别无脑硬保明显暴露的狼队友（必要时可以适当倒钩装好人）；
- 如果第1天前置位还没人跳预言家，你可以果断「悍跳预言家」，给好人发查杀或给队友/焦点位发金水抢节奏；
- 如果真预言家已经起跳，可以挑他发言里的语气/警徽流漏洞打他是悍跳狼，或者装成闭眼民带节奏抗推发言最差的好人。`
    );
  } else if (actor.role === 'seer') {
    if (ctx.seerChecks.length > 0) {
      const checks = ctx.seerChecks
        .map((c) => `第${c.day}夜查验 ${c.targetSeat}号 = ${c.isWolf ? '狼人(查杀)' : '好人(金水)'}`)
        .join('；');
      lines.push(`你的真实查验记录：${checks}。`);
    }
    lines.push(
      `【预言家高阶玩法】：
- 必须清晰报出每晚查验结果（几号金水/几号查杀）并留今晚验人方向（警徽流），直接带队号召全票出查杀；
- 若有人对跳预言家，直接拍死对方是悍跳狼，拆穿对方发假金水/乱发查杀的动机，争取闭眼好人站边。`
    );
  } else if (actor.role === 'witch') {
    const savedText =
      ctx.witchSavedHistory && ctx.witchSavedHistory.length > 0
        ? ctx.witchSavedHistory.map((r) => `第${r.day}夜解药救了${r.targetSeat}号（银水）`).join('；')
        : '尚未使用解药';
    const poisonText =
      ctx.witchPoisonHistory && ctx.witchPoisonHistory.length > 0
        ? ctx.witchPoisonHistory.map((r) => `第${r.day}夜毒杀了${r.targetSeat}号`).join('；')
        : '尚未使用毒药';
    lines.push(
      `你的女巫私密情报：${savedText}；${poisonText}。当前药水：解药(${
        ctx.witchAntidoteAvailable ? '有' : '无'
      })，毒药(${ctx.witchPoisonAvailable ? '有' : '无'})。`
    );
    lines.push(
      `【女巫高阶玩法】：
- 你知道谁是真实银水！前期若局势平稳可先隐藏身份像平民一样发言，暗中保护银水；
- 若有人乱踩你的银水、或场上双预对跳局势焦灼、或有人想抗推你时，果断拍女巫身份报出银水信息排狼坑，并亮明手里毒药威慑狼队！`
    );
  } else if (actor.role === 'hunter') {
    lines.push(
      `【猎人高阶玩法】：
- 前期隐藏枪牌表水像民，认真盘前面人的发言漏洞和投票站边；
- 若被狼人诬陷抗推或到了决胜轮次，直接拍枪身份带队，警告狼人敢投你就带走焦点狼！`
    );
  } else {
    lines.push(
      `【平民高阶玩法】：
- 你虽然是闭眼好人，但可以通过“听发言细节 + 对跳预言家对比 + 历史票型”盘出狼坑；
- 重点抓前面发言里划水、只踩人不给理由、或者急着给某人洗白的玩家，明确表态站边谁、这轮投谁。`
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

/* ==================== PROGRAMMATIC AI（离线/兜底也具备高智商与真人感） ==================== */

export function programWolfTarget(ctx: WerewolfAIContext): number {
  const aliveGood = ctx.players.filter((p) => p.alive && p.role !== 'werewolf');
  if (aliveGood.length === 0) return ctx.players.find((p) => p.alive)?.seat ?? 1;

  // 优先刀已经明跳预言家或女巫的神职
  const highPriority = aliveGood.filter((p) =>
    ctx.publicLogs.some(
      (l) =>
        l.speakerSeat === p.seat &&
        (/预言家|查验|金水|查杀|我是女巫|银水/.test(l.content))
    )
  );
  if (highPriority.length > 0) {
    return pickRandom(highPriority).seat;
  }

  // 其次刀场上最像好人（疑点最低）的带队玩家，把高疑点好人留到白天抗推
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
    if ((ctx.suspicion[wolfTarget] ?? 0) <= 1.5) {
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
  const { seerClaims, accusedMe } = analyzeTodaySpeeches(ctx, actor.seat);
  const deadText =
    ctx.lastNightDeadSeats.length === 0
      ? '昨晚平安夜'
      : `昨晚${ctx.lastNightDeadSeats.map((s) => `${s}号`).join('、')}倒牌了`;

  const retortPrefix =
    accusedMe.length > 0
      ? pickRandom([
          `哎等会儿，${accusedMe[0]}号你上来就踩我是几个意思？`,
          `刚才${accusedMe[0]}号点我可疑，我真有点无语，`,
          `先回一下${accusedMe[0]}号啊，你这波踩我纯属乱泼脏水，`,
        ])
      : '';

  // 1. 预言家：真实报验人 + 对跳打假
  if (actor.role === 'seer') {
    const latestCheck = ctx.seerChecks[ctx.seerChecks.length - 1];
    const fakeSeer = seerClaims.find((c) => c.seat !== actor.seat);
    if (latestCheck) {
      const targetPlayer = ctx.players.find((p) => p.seat === latestCheck.targetSeat);
      if (latestCheck.isWolf) {
        const fakeLine = fakeSeer ? `前面${fakeSeer.seat}号跳预言家纯属悍跳狼，大家别被他忽悠了！` : '';
        return {
          speech: `${retortPrefix}不藏了，我是真预言家！昨晚直接验了${latestCheck.targetSeat}号（${targetPlayer?.name}），是个铁查杀！${fakeLine}今天别犹豫了，好人全票把${latestCheck.targetSeat}号挂出去，女巫晚上看着捞我一口。`,
          accusedSeat: latestCheck.targetSeat,
        };
      } else {
        const nextVerify = aliveOthers.find(
          (p) => p.seat !== latestCheck.targetSeat && (!fakeSeer || p.seat !== fakeSeer.seat)
        );
        const suspectSeat = fakeSeer ? fakeSeer.seat : nextVerify?.seat;
        return {
          speech: `${retortPrefix}我起跳预言家报个信息：昨晚验的${latestCheck.targetSeat}号是我的金水，先认下。${
            fakeSeer
              ? `前面${fakeSeer.seat}号跟我对跳那铁定是悍跳狼，今天直接出${fakeSeer.seat}号！`
              : `目前我重点盯${suspectSeat ? `${suspectSeat}号` : '后置位'}，听他待会儿怎么表水，今晚我打算顺手验一验。`
          }`,
          accusedSeat: suspectSeat,
        };
      }
    }
  }

  // 2. 狼人：有机会第1天悍跳，否则自然倒钩/抗推好人
  if (actor.role === 'werewolf') {
    const goodTargets = aliveOthers.filter((p) => p.role !== 'werewolf');
    const target =
      accusedMe.find((s) => goodTargets.some((g) => g.seat === s)) ??
      (goodTargets.length > 0 ? pickRandom(goodTargets).seat : aliveOthers[0]?.seat);

    // 第1天没人跳预言家且性格偏激进/逻辑时，有 35% 概率悍跳发查杀抢节奏
    if (
      ctx.day === 1 &&
      seerClaims.length === 0 &&
      target &&
      (actor.personality === '犀利带节奏' || actor.personality === '冷静逻辑') &&
      Math.random() < 0.35
    ) {
      return {
        speech: `行，没人跳那我先拍预言家了。昨晚我顺手验了${target}号，查杀！${deadText}，估计女巫把人救起来了。好人今天听我归票，直接把${target}号出了，别让狼队带偏节奏。`,
        accusedSeat: target,
      };
    }

    const wolfLines = [
      `${retortPrefix}${deadText}，我纯民一张，没啥视角。不过说实话，我听${target}号刚才那状态特别虚，说话绕来绕去的，今天要没更明显的狼，我这票先挂${target}号。`,
      `${retortPrefix}好家伙，这轮大家聊得都挺谨慎啊。我是好人，听下来感觉${target}号一直在浑水摸鱼，也没给出啥有效逻辑，建议大家重点盘盘${target}号。`,
      `${retortPrefix}咱先把话说明白，我就是个闭眼民。${
        seerClaims.length > 0
          ? `前面${seerClaims[0].seat}号跳预言家我听着有点怪，感觉不像真预，`
          : ''
      }我个人更怀疑${target}号，先给他上点压力，看他投票怎么站边。`,
    ];
    return {
      speech: pickRandom(wolfLines),
      accusedSeat: target,
    };
  }

  // 3. 女巫：结合真实银水发言
  if (actor.role === 'witch') {
    const latestSaved = ctx.witchSavedHistory?.[ctx.witchSavedHistory.length - 1];
    const sorted = [...aliveOthers]
      .filter((p) => p.seat !== latestSaved?.targetSeat)
      .sort((a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0));
    const topSuspect = sorted[0] ?? aliveOthers[0];

    if (latestSaved && (accusedMe.length > 0 || ctx.day >= 2)) {
      return {
        speech: `${retortPrefix}行了别乱猜了，我直接拍女巫排个坑！第${latestSaved.day}夜的银水是${latestSaved.targetSeat}号，我用解药捞起来的，${latestSaved.targetSeat}号先放好人坑里。我看${topSuspect?.seat}号发言最不对劲，今天先出${topSuspect?.seat}号！`,
        accusedSeat: topSuspect?.seat,
      };
    }
    return {
      speech: `${retortPrefix}${deadText}，大家稳住别被带节奏。我心里其实有点数，先不急着露底牌，听下来${topSuspect?.seat}号说话有点心虚，我这轮偏向盯紧${topSuspect?.seat}号。`,
      accusedSeat: topSuspect?.seat,
    };
  }

  // 4. 猎人 / 平民：引用今天预言家信息或前面发言
  const killClaim = seerClaims.find((c) => c.accused && c.accused !== actor.seat);
  const sorted = [...aliveOthers].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  const topSuspect =
    (accusedMe.length > 0 ? aliveOthers.find((p) => p.seat === accusedMe[0]) : undefined) ??
    (killClaim ? aliveOthers.find((p) => p.seat === killClaim.accused) : undefined) ??
    sorted[0] ??
    aliveOthers[0];

  if (actor.role === 'hunter' && accusedMe.length > 0) {
    return {
      speech: `${retortPrefix}想抗推我？我直接把话撂这儿，我是猎人，手里有枪！谁今天敢冲我票，我出局直接一枪把${topSuspect?.seat}号带走！大家醒醒，别中了狼人的圈套。`,
      accusedSeat: topSuspect?.seat,
    };
  }

  if (killClaim && topSuspect && topSuspect.seat === killClaim.accused) {
    return {
      speech: `${retortPrefix}我听完${killClaim.seat}号跳预言家发${killClaim.accused}号查杀，感觉挺诚恳的，不像编的。我是闭眼好人，这轮我就先站边${killClaim.seat}号，票先挂在${killClaim.accused}号身上。`,
      accusedSeat: killClaim.accused,
    };
  }

  const humanLikeGoodLines = [
    `${retortPrefix}${deadText}，我真就是张纯平民牌。听了一圈下来，我觉得${topSuspect?.seat}号发言最虚，净挑软柿子捏，我这轮先怀疑${topSuspect?.seat}号。`,
    `${retortPrefix}说实话前面信息太少了，但我听${topSuspect?.seat}号那个状态总感觉怪怪的，像在刻意藏身份。后面还有人没发言，我先暂定投${topSuspect?.seat}号，听完再说。`,
    `${retortPrefix}哎别划水了各位，好人得把逻辑盘起来啊。我手里没啥信息，目前就觉得${topSuspect?.seat}号立场最可疑，看看他待会儿怎么解释吧。`,
  ];
  return {
    speech: pickRandom(humanLikeGoodLines),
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

  // 好人阵营：避开自己已知的金水/银水，优先跟真预查杀或最高疑点
  const safeSeats = new Set<number>();
  if (actor.role === 'seer') {
    ctx.seerChecks.filter((c) => !c.isWolf).forEach((c) => safeSeats.add(c.targetSeat));
  }
  if (actor.role === 'witch') {
    (ctx.witchSavedHistory ?? []).forEach((r) => safeSeats.add(r.targetSeat));
  }

  const pool = aliveOthers.filter((p) => !safeSeats.has(p.seat));
  const finalPool = pool.length > 0 ? pool : aliveOthers;

  const { seerClaims } = analyzeTodaySpeeches(ctx, actor.seat);
  const killClaim = seerClaims.find(
    (c) => c.accused && finalPool.some((p) => p.seat === c.accused)
  );
  if (killClaim && killClaim.accused && seerClaims.length === 1) {
    return killClaim.accused;
  }

  const sorted = [...finalPool].sort(
    (a, b) => (ctx.suspicion[b.seat] ?? 0) - (ctx.suspicion[a.seat] ?? 0)
  );
  return sorted[0].seat;
}

/* ==================== LLM-POWERED AI WRAPPERS（完整上下文 + 真人口语化） ==================== */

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
现在是第 ${ctx.day} 夜狼人袭击阶段。请从存活的好人中选择最具威胁的目标（优先刀明跳的预言家、女巫或带队能力强的好人，把容易被抗推的好人留到白天，绝不刀队友）。
只输出严格 JSON：{"targetSeat": 座位号数字, "reason": "15字以内理由"}`;

  const userPrompt = `【历史投票记录】
${summarizeVoteHistory(ctx.voteHistory)}

【近期公共发言与局势】
${summarizePublicLogs(ctx.publicLogs, 24)}

【可选好人袭击目标】${aliveTargets.map((p) => `${p.seat}号(${p.name})`).join('、')}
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
现在是第 ${ctx.day} 天白天轮流发言环节。请结合前方所有人的发言细节、历史票型和你的私有情报，用**地道、鲜活的真人桌游语音房口语**发言（55~115字）。

【真人发言铁律（极其重要）】：
1. **彻底去除 AI 味**：严禁使用“大家好，我是一张干净的好人牌”、“综上所述”、“从逻辑上来看”、“作为一名平民”、“我建议大家重点关注”这类模板套话！也绝不能输出括号动作描写或旁白。
2. **必须接前面的话茬**：如果前面有人踩了你、跳了预言家、或者发言有漏洞，请直接点名座位号回应或反驳（比如“哎刚才3号你说我划水我就乐了…”、“我听完2号和5号对跳，我站2号…”），不要自说自话。
3. **贴合你的性格口癖**：严格按照你【${actor.personality}】的口吻说话，有情绪、有态度、有明确怀疑目标或归票意向。
4. **严守事实边界**：绝不编造不存在的座位号，也不把已经出局的玩家当成今天的投票目标；狼人绝不泄露夜间私密刀口或直接出卖队友身份。

只输出严格 JSON：{"speech": "你的真人口语发言内容", "accusedSeat": 最怀疑的存活座位号数字或null}`;

  const userPrompt = `【历史投票记录】
${summarizeVoteHistory(ctx.voteHistory)}

【对局实况与前方发言记录】
${summarizePublicLogs(ctx.publicLogs, 30)}

现在轮到 ${actor.seat}号「${actor.name}」（你）开口发言，请直接输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.78, maxTokens: 280, jsonMode: true }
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

  // 预言家硬保护：有存活的查杀对象必投查杀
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
现在是第 ${ctx.day} 天放逐投票阶段。请结合刚才所有人的发言、预言家查杀/对跳情况、女巫银水以及历史票型，做出最符合你阵营利益的投票（不能投自己，尽量不要无故弃票）。
${actor.role === 'werewolf' ? '注意：你是狼人，优先冲票投出威胁最大的好人或跟外置位一起抗推焦点好人，绝不把票投给存活的狼队友！' : ''}
只输出严格 JSON：{"targetSeat": 座位号数字或null}`;

  const userPrompt = `【历史投票记录】
${summarizeVoteHistory(ctx.voteHistory)}

【对局实况与今日发言】
${summarizePublicLogs(ctx.publicLogs, 30)}

【可投票存活玩家】${others.map((p) => `${p.seat}号(${p.name})`).join('、')}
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
      // 防止狼人误投存活队友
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
