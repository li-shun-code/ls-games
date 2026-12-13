import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import { CodenamesCard, CodenamesClue, CodenamesState } from './engine';

export function generateProgramClue(state: CodenamesState, team: 'red' | 'blue'): CodenamesClue {
  const unrevealed = state.cards.filter((c) => !c.revealed);
  const myCards = unrevealed.filter((c) => c.team === team);

  const tagMap = new Map<string, { mine: CodenamesCard[]; opp: number; assassinHit: boolean; neutral: number }>();

  for (const c of unrevealed) {
    for (const tag of c.tags) {
      if (unrevealed.some((u) => u.word.includes(tag) || tag.includes(u.word))) continue;
      if (!tagMap.has(tag)) {
        tagMap.set(tag, { mine: [], opp: 0, assassinHit: false, neutral: 0 });
      }
      const entry = tagMap.get(tag)!;
      if (c.team === team) entry.mine.push(c);
      else if (c.team === 'assassin') entry.assassinHit = true;
      else if (c.team === 'neutral') entry.neutral += 1;
      else entry.opp += 1;
    }
  }

  let bestTag = '联想';
  let bestScore = -999;
  let bestMine: CodenamesCard[] = [];

  for (const [tag, info] of tagMap.entries()) {
    if (info.mine.length === 0) continue;
    const score =
      info.mine.length * 4.5 -
      (info.assassinHit ? 50 : 0) -
      info.opp * 4.2 -
      info.neutral * 1.4;
    if (score > bestScore) {
      bestScore = score;
      bestTag = tag;
      bestMine = info.mine;
    }
  }

  if (bestMine.length === 0 && myCards.length > 0) {
    const fallbackCard = myCards[0];
    bestTag = fallbackCard.tags[0] || '线索';
    bestMine = [fallbackCard];
  }

  const count = Math.min(bestMine.length, 3);
  return {
    team,
    word: bestTag,
    count: Math.max(1, count),
    by: 'program',
    intendedWords: bestMine.slice(0, count).map((c) => c.word),
  };
}

export async function generateSpymasterClue(
  state: CodenamesState,
  team: 'red' | 'blue',
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<CodenamesClue> {
  if (!useLLM || !isLLMReady(llmConfig)) {
    return generateProgramClue(state, team);
  }

  const unrevealed = state.cards.filter((c) => !c.revealed);
  const myWords = unrevealed.filter((c) => c.team === team).map((c) => c.word);
  const oppWords = unrevealed
    .filter((c) => c.team !== team && c.team !== 'neutral' && c.team !== 'assassin')
    .map((c) => c.word);
  const neutralWords = unrevealed.filter((c) => c.team === 'neutral').map((c) => c.word);
  const assassinWord = unrevealed.find((c) => c.team === 'assassin')?.word ?? '';
  const usedClues = state.clueHistory.map((c) => c.word);

  const systemPrompt = `你是桌游《行动代号(Codenames)》的顶尖${team === 'red' ? '红方' : '蓝方'}队长（Spymaster）。
出题铁律：
1. 给出一个 2~4 字的精准中文线索词，尽可能一次串联 2~3 个我方词；
2. 严禁包含场上任何未翻开词语中的相同字眼，也不要重复历史已用暗号；
3. 必须逐一检查【黑杀手词】和【敌方词】，确保你的线索绝对不会让队友联想到黑杀手词或敌方词！宁可稳妥给 1~2 词也绝不碰杀手词。
只输出严格 JSON：{"word":"线索词","count":数字}`;

  const userPrompt = `当前局势：红方剩余 ${state.redRemaining} 词，蓝方剩余 ${state.blueRemaining} 词。
我方待猜词：${myWords.join('、')}
敌方词（严禁误导）：${oppWords.join('、')}
路人词（尽量避开）：${neutralWords.join('、')}
黑杀手词（触碰即败！绝对远离）：${assassinWord}
历史已给暗号：${usedClues.join('、') || '无'}

请给出最佳暗号 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.45, maxTokens: 90, jsonMode: true }
    );
    const parsed = extractJSON<{ word?: string; count?: number }>(raw);
    const clueWord = parsed?.word?.trim();
    const count = Math.max(1, Math.min(myWords.length, Number(parsed?.count) || 1));
    const illegalOverlap =
      !clueWord ||
      clueWord.length > 6 ||
      unrevealed.some((u) => u.word.includes(clueWord) || clueWord.includes(u.word));
    if (clueWord && !illegalOverlap) {
      return {
        team,
        word: clueWord,
        count,
        by: 'llm',
      };
    }
  } catch {
    if (!llmConfig.fallbackToProgramAI) {
      throw new Error('大模型队长生成线索失败');
    }
  }

  return generateProgramClue(state, team);
}

export function chooseProgramOperativeGuess(
  state: CodenamesState,
  clue: CodenamesClue
): number | null {
  const unrevealed = state.cards.filter((c) => !c.revealed);
  if (unrevealed.length === 0) return null;

  const scored = unrevealed.map((card) => {
    let score = Math.random() * 0.4;
    if (card.tags.includes(clue.word)) score += 10;
    for (const t of card.tags) {
      if (t.includes(clue.word) || clue.word.includes(t)) score += 6;
    }
    if (clue.intendedWords?.includes(card.word)) score += 5;
    for (const ch of clue.word) {
      if (card.tags.some((t) => t.includes(ch))) score += 1.5;
    }
    return { id: card.id, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].id;
}

export async function chooseOperativeGuess(
  state: CodenamesState,
  clue: CodenamesClue,
  llmConfig: LLMConfig,
  useLLM: boolean
): Promise<number | null> {
  const unrevealed = state.cards.filter((c) => !c.revealed);
  if (unrevealed.length === 0) return null;

  if (!useLLM || !isLLMReady(llmConfig)) {
    return chooseProgramOperativeGuess(state, clue);
  }

  const revealedSummary = state.cards
    .filter((c) => c.revealed)
    .map((c) => `${c.word}(${c.team === 'red' ? '红' : c.team === 'blue' ? '蓝' : '路人'})`)
    .join('、');

  const systemPrompt = `你是桌游《行动代号(Codenames)》的顶尖${clue.team === 'red' ? '红方' : '蓝方'}特工队员。
请深度理解队长暗号的语义联想，结合已翻开词语排除干扰，从【未翻开词语列表】中选出与当前暗号语义关联最强、最确信的一个词。
只输出严格 JSON：{"word":"所选词语"}`;

  const userPrompt = `队长本轮暗号：「${clue.word}」（关联 ${clue.count} 个词，本轮剩余可猜 ${state.guessesLeft} 次）。
已翻开词语：${revealedSummary || '暂无'}
未翻开候选词语：${unrevealed.map((c) => c.word).join('、')}

请精准选出一个词语并输出 JSON：`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.2, maxTokens: 80, jsonMode: true }
    );
    const parsed = extractJSON<{ word?: string }>(raw);
    const match = unrevealed.find((c) => c.word === parsed?.word?.trim());
    if (match) return match.id;
  } catch {
    if (!llmConfig.fallbackToProgramAI) {
      throw new Error('大模型特工推理失败');
    }
  }

  return chooseProgramOperativeGuess(state, clue);
}
