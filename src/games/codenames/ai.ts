import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import { CodenamesCard, CodenamesClue, CodenamesState } from './engine';

export function generateProgramClue(state: CodenamesState, team: 'red' | 'blue'): CodenamesClue {
  const unrevealed = state.cards.filter((c) => !c.revealed);
  const myCards = unrevealed.filter((c) => c.team === team);
  const oppCards = unrevealed.filter((c) => c.team !== team && c.team !== 'neutral' && c.team !== 'assassin');
  const assassin = unrevealed.find((c) => c.team === 'assassin');

  const tagMap = new Map<string, { mine: CodenamesCard[]; opp: number; assassinHit: boolean; neutral: number }>();

  for (const c of unrevealed) {
    for (const tag of c.tags) {
      // Avoid clue that is a substring of any unrevealed board word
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

  // Avoid giving count > 3 unless super clean
  const count = Math.min(bestMine.length, 3);
  void oppCards;
  void assassin;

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

  const prompt = `你是桌游《行动代号》的${team === 'red' ? '红方' : '蓝方'}队长（Spymaster）。
我方待猜词：${myWords.join('、')}
敌方词（避免关联）：${oppWords.join('、')}
路人词：${neutralWords.join('、')}
杀手词（绝对不能关联）：${assassinWord}
请给出一个2~4字的中文线索词（不能包含场上任何词的字眼）和关联数量(1~3)。
只返回 JSON：{"word":"线索词","count":数字}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.5, maxTokens: 90, jsonMode: true }
    );
    const parsed = extractJSON<{ word?: string; count?: number }>(raw);
    const clueWord = parsed?.word?.trim();
    const count = Math.max(1, Math.min(myWords.length, Number(parsed?.count) || 1));
    if (clueWord && clueWord.length <= 6) {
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

  // Score cards by tag match + character similarity
  const scored = unrevealed.map((card) => {
    let score = Math.random() * 0.4;
    if (card.tags.includes(clue.word)) score += 10;
    for (const t of card.tags) {
      if (t.includes(clue.word) || clue.word.includes(t)) score += 6;
    }
    if (clue.intendedWords?.includes(card.word)) score += 5;
    // Slight realism: don't cheat 100%, just use tags/semantic overlap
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

  const prompt = `你是桌游《行动代号》的${clue.team === 'red' ? '红方' : '蓝方'}特工队员。
队长给出了线索：「${clue.word}」（关联 ${clue.count} 个词）。
场上未翻开的词：${unrevealed.map((c) => c.word).join('、')}
请选出你认为最符合线索「${clue.word}」的一个词，只返回 JSON：{"word":"所选词语"}`;

  try {
    const raw = await callLLMChat(
      llmConfig,
      [{ role: 'user', content: prompt }],
      { temperature: 0.3, maxTokens: 80, jsonMode: true }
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
