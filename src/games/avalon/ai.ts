import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import { AVALON_ROLE_META, AvalonPlayer, AvalonState, QUEST_SIZES } from './engine';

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
    // Evil leader includes self + lowest suspicion good players to look innocent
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
  const prompt = `你是桌游《阿瓦隆》5人局中的${leader.name}（${leader.id + 1}号），你的真实身份是${AVALON_ROLE_META[leader.role].name}（${leader.faction === 'good' ? '好人' : '坏人'}）。
现在第 ${state.questIndex + 1} 轮任务需要选 ${size} 人出征。
玩家列表：${state.players.map((p) => `${p.id}号:${p.name}`).join('，')}。
程序建议队伍：${prog.team.join(',')}。
请返回你的提名队伍（必须是长度为 ${size} 的玩家id数组，范围0-4）以及一句不超过30字的发言（绝对不要直接暴露自己是坏人或梅林）。
只返回 JSON：{"team":[0,1],"speech":"发言"}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.6, maxTokens: 130, jsonMode: true }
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
  // Always approve on 5th proposal if Good to avoid auto-loss
  if (state.rejectCount >= 4 && player.faction === 'good') return true;
  if (player.id === state.leaderIndex) return true;

  const teamPlayers = state.proposedTeam.map((id) => state.players[id]);

  if (player.faction === 'evil') {
    const hasEvil = teamPlayers.some((p) => p.faction === 'evil');
    if (hasEvil) return true;
    // Sometimes approve early to blend in
    return state.questIndex === 0 && Math.random() < 0.45;
  }

  // Good player
  if (player.role === 'merlin') {
    const hasEvil = teamPlayers.some((p) => p.faction === 'evil');
    if (hasEvil) return Math.random() < 0.15; // occasionally hide identity
    return true;
  }

  const avgSuspicion =
    state.proposedTeam.reduce((sum, id) => sum + (state.suspicion[id] ?? 30), 0) /
    Math.max(1, state.proposedTeam.length);
  if (state.proposedTeam.includes(player.id)) return avgSuspicion < 58;
  return avgSuspicion < 45;
}

export function aiQuestActionProgram(state: AvalonState, player: AvalonPlayer): boolean {
  if (player.faction === 'good') return true; // Good MUST succeed
  // Evil: usually fail, occasionally succeed on round 1 to build trust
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
  // Heuristic: Merlin tends to have rejected evil teams most accurately
  const fallbackTarget = goodPlayers[Math.floor(Math.random() * goodPlayers.length)].id;

  if (!useLLM || !isLLMReady(llmConfig)) {
    return {
      targetId: fallbackTarget,
      reason: `刺客从亮刀与投票轨迹锁定了 ${state.players[fallbackTarget].name}！`,
    };
  }

  const recentLogs = state.logs
    .slice(-10)
    .map((l) => l.text)
    .join('\n');

  const prompt = `你是《阿瓦隆》的刺客，好人已赢3轮，你现在要行刺真梅林翻盘！
好人候选列表：${goodPlayers.map((p) => `${p.id}号:${p.name}`).join('，')}
近期记录：
${recentLogs}
请选出你最怀疑是梅林的玩家id，只返回 JSON：{"targetId":数字,"reason":"不超过25字理由"}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.4, maxTokens: 100, jsonMode: true }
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
