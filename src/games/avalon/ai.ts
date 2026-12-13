import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import { AVALON_ROLE_META, AvalonPlayer, AvalonState, QUEST_SIZES } from './engine';

function buildAvalonRoleVision(state: AvalonState, player: AvalonPlayer): string {
  if (player.role === 'merlin') {
    const evils = state.players
      .filter((p) => p.faction === 'evil')
      .map((p) => `${p.id}号(${p.name})`)
      .join('、');
    return `【梅林专属视野】：你知道坏人是 ${evils}！组队时尽量避开坏人，但发言切忌过于直白以免被刺客认出你是梅林！`;
  }
  if (player.role === 'percival') {
    const cands = state.players
      .filter((p) => p.role === 'merlin' || p.role === 'morgana')
      .map((p) => `${p.id}号(${p.name})`)
      .join('、');
    return `【派西维尔专属视野】：${cands} 中一位是真梅林、一位是假梅林莫甘娜，请结合投票和任务结果分辨并保护真梅林！`;
  }
  if (player.faction === 'evil') {
    const mate = state.players
      .filter((p) => p.faction === 'evil' && p.id !== player.id)
      .map((p) => `${p.id}号(${p.name}·${AVALON_ROLE_META[p.role].name})`)
      .join('、');
    return `【红方坏人视野】：你的坏人队友是 ${mate}。你必须伪装成好人，尽量让自己或队友进队破坏任务，同时暗中观察谁是真梅林！`;
  }
  return `【忠臣视野】：你没有夜晚视野，必须通过历轮任务成败和大家的赞成/反对投票记录推理出坏人，把他们排除在队伍之外！`;
}

export function aiProposeTeamProgram(state: AvalonState, leader: AvalonPlayer): { team: number[]; speech: string } {
  const size = QUEST_SIZES[state.questIndex];
  const team = new Set<number>([leader.id]);

  if (leader.faction === 'good') {
    const others = state.players
      .filter((p) => p.id !== leader.id)
      .map((p) => {
        let risk = state.suspicion[p.id] ?? 30;
        if (leader.role === 'merlin' && p.faction === 'evil') risk += 60;
        if (leader.role === 'percival' && (p.role === 'merlin' || p.role === 'morgana')) risk -= 5;
        return { id: p.id, risk: risk + Math.random() * 10 };
      })
      .sort((a, b) => a.risk - b.risk);

    for (const o of others) {
      if (team.size < size) team.add(o.id);
    }
    const arr = Array.from(team).sort((a, b) => a - b);
    const names = arr.map((id) => state.players[id].name).join('、');
    return {
      team: arr,
      speech: `我提名 ${names} 出征第 ${state.questIndex + 1} 轮任务，这个组合目前最稳妥。`,
    };
  } else {
    const goods = state.players
      .filter((p) => p.id !== leader.id && p.faction === 'good')
      .sort((a, b) => (state.suspicion[a.id] ?? 30) - (state.suspicion[b.id] ?? 30));
    for (const g of goods) {
      if (team.size < size) team.add(g.id);
    }
    const arr = Array.from(team).sort((a, b) => a - b);
    const names = arr.map((id) => state.players[id].name).join('、');
    return {
      team: arr,
      speech: `我建议由 ${names} 执行本次任务，大家可以投票表决。`,
    };
  }
}

export async function aiProposeTeam(
  state: AvalonState,
  leader: AvalonPlayer,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<{ team: number[]; speech: string }> {
  const prog = aiProposeTeamProgram(state, leader);
  if (!useLLM || !isLLMReady(llmConfig)) return prog;

  const size = QUEST_SIZES[state.questIndex];
  const questHistory = state.questResults
    .map((r, i) => `第${i + 1}轮:${r === 'success' ? '蓝胜' : r === 'fail' ? '红破' : '未开始'}`)
    .join(' | ');
  const recentLogs = state.logs
    .slice(-12)
    .map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text))
    .join('\n');

  const systemPrompt = `你是桌游《阿瓦隆》5人局高阶玩家「${leader.name}」（玩家id: ${leader.id}），真实身份是【${AVALON_ROLE_META[leader.role].name}】（${leader.faction === 'good' ? '蓝方好人' : '红方坏人'}）。
${buildAvalonRoleVision(state, leader)}
绝对不要在发言中直接暴露自己的真实身份（尤其是梅林和坏人）！
只输出严格 JSON：{"team":[0,1],"speech":"不超过35字的圆桌发言"}`;

  const userPrompt = `当前进度：第 ${state.questIndex + 1} 轮任务（需选 ${size} 人出征），当前连续流局 ${state.rejectCount}/5。
任务比分：${questHistory}
全体玩家：${state.players.map((p) => `${p.id}号:${p.name}`).join('，')}。
近期议会与投票记录：
${recentLogs || '开局第一轮'}

参考稳妥组合：${prog.team.join(',')}
请结合你的专属视野和近期记录，提名长度为 ${size} 的不重复玩家id数组（范围0-4）并发表一句有说服力的发言，输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.45, maxTokens: 150, jsonMode: true }
    );
    const parsed = extractJSON<{ team?: number[]; speech?: string }>(raw);
    if (Array.isArray(parsed?.team)) {
      const uniq = Array.from(new Set(parsed.team.map(Number))).filter((id) => id >= 0 && id < 5);
      if (uniq.length === size) {
        return {
          team: uniq.sort((a, b) => a - b),
          speech: parsed.speech?.trim() || prog.speech,
        };
      }
    }
  } catch {
    // fallback silently
  }
  return prog;
}

export function aiVoteProgram(state: AvalonState, player: AvalonPlayer): boolean {
  if (state.rejectCount >= 4 && player.faction === 'good') return true;
  if (player.id === state.leaderIndex) return true;

  const teamPlayers = state.proposedTeam.map((id) => state.players[id]);

  if (player.faction === 'evil') {
    const hasEvil = teamPlayers.some((p) => p.faction === 'evil');
    if (hasEvil) return true;
    return state.questIndex === 0 && Math.random() < 0.45;
  }

  if (player.role === 'merlin') {
    const hasEvil = teamPlayers.some((p) => p.faction === 'evil');
    if (hasEvil) return Math.random() < 0.15;
    return true;
  }

  const avgSuspicion =
    state.proposedTeam.reduce((sum, id) => sum + (state.suspicion[id] ?? 30), 0) /
    Math.max(1, state.proposedTeam.length);
  if (state.proposedTeam.includes(player.id)) return avgSuspicion < 58;
  return avgSuspicion < 45;
}

export function aiQuestActionProgram(state: AvalonState, player: AvalonPlayer): boolean {
  if (player.faction === 'good') return true;
  const failCountSoFar = state.questResults.filter((r) => r === 'fail').length;
  const successCountSoFar = state.questResults.filter((r) => r === 'success').length;
  if (successCountSoFar >= 2 || failCountSoFar >= 2) return false;
  if (state.questIndex === 0 && Math.random() < 0.25) return true;
  return false;
}

export async function aiAssassinateMerlin(
  state: AvalonState,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<{ targetId: number; reason: string }> {
  const goodPlayers = state.players.filter((p) => p.faction === 'good');
  const fallbackTarget = goodPlayers[Math.floor(Math.random() * goodPlayers.length)].id;

  if (!useLLM || !isLLMReady(llmConfig)) {
    return {
      targetId: fallbackTarget,
      reason: `刺客从亮刀与投票轨迹锁定了 ${state.players[fallbackTarget].name}！`,
    };
  }

  const evilPlayers = state.players
    .filter((p) => p.faction === 'evil')
    .map((p) => `${p.id}号:${p.name}`)
    .join('、');
  const recentLogs = state.logs
    .slice(-18)
    .map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text))
    .join('\n');

  const systemPrompt = `你是《阿瓦隆》红方刺客。蓝方已赢 3 轮任务，现在是你唯一翻盘机会：精准刺杀真梅林！
分析技巧：回顾全局记录，谁在每次有坏人（${evilPlayers}）进队时都精准反对？谁提名队伍最干净、像开了天眼？但也要防备派西维尔故意替梅林挡刀。
只输出严格 JSON：{"targetId": 好人玩家id数字, "reason": "不超过28字的刺杀推理"}`;

  const userPrompt = `好人候选列表：${goodPlayers.map((p) => `${p.id}号:${p.name}`).join('，')}
全局议会与投票记录：
${recentLogs}

请指认你最确信的真梅林 id 并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.3, maxTokens: 120, jsonMode: true }
    );
    const parsed = extractJSON<{ targetId?: number; reason?: string }>(raw);
    const tid = Number(parsed?.targetId);
    if (goodPlayers.some((p) => p.id === tid)) {
      return {
        targetId: tid,
        reason: parsed?.reason?.trim() || `刺客冷笑一声，直指 ${state.players[tid].name}！`,
      };
    }
  } catch {
    // fallback
  }

  return {
    targetId: fallbackTarget,
    reason: `刺客综合局势推理，果断刺向 ${state.players[fallbackTarget].name}！`,
  };
}
