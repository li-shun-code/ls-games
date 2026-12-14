import { LLMConfig, callLLMChat, extractJSON, isLLMReady } from '../../services/llm';
import {
  CharacterDef,
  DualTechnique,
  Expression,
  NPCState,
  XiuxianSaveState,
} from './types';
import { getLocationById, REALMS } from './data/world';
import { getRelationshipStage } from './data/characters';

export interface NPCDialogueResult {
  reply: string;
  expression: Expression;
  affectionDelta: number;
  newMemory?: string;
  byLLM: boolean;
}

const VALID_EXPRESSIONS: Expression[] = ['neutral', 'happy', 'shy', 'angry'];

function sanitizeExpression(val: unknown, fallback: Expression = 'neutral'): Expression {
  if (typeof val === 'string' && VALID_EXPRESSIONS.includes(val as Expression)) {
    return val as Expression;
  }
  return fallback;
}

/** Generate an interactive NPC reply with expression update & long-term memory extraction */
export async function generateNPCReply(
  character: CharacterDef,
  npcState: NPCState,
  save: XiuxianSaveState,
  playerMessage: string,
  llmConfig: LLMConfig
): Promise<NPCDialogueResult> {
  const realm = REALMS[save.realmIndex] ?? REALMS[0];
  const location = getLocationById(save.currentLocation);
  const rel = getRelationshipStage(npcState.affection, npcState.isDaoCompanion);

  if (isLLMReady(llmConfig)) {
    try {
      const memoriesText = npcState.memories
        .slice(-10)
        .map((m) => `- 第${m.day}天：${m.summary}`)
        .join('\n');

      const recentChat = npcState.chatHistory
        .slice(-8)
        .map((t) => `${t.role === 'player' ? save.playerName : character.name}：${t.text}`)
        .join('\n');

      const outfitName =
        character.outfits?.[npcState.currentOutfit]?.name ?? '常服';

      const systemPrompt = `你正在扮演大型古风AI修仙剧情游戏《青冥仙途》中的角色【${character.name}】。
角色档案：
- 称号：${character.title}｜宗门：${character.sect}｜境界：${character.realm}
- 性格标签：${character.archetype}
- 性格详解：${character.personality}
- 背景故事：${character.backstory}
- 当前关系：${rel.label}（好感度 ${npcState.affection}/100${npcState.isDaoCompanion ? '，已正式结为道侣' : ''}，双修次数 ${npcState.dualCount}）
- 当前穿着：${outfitName}｜当前地点：${location.name}
- 玩家信息：${save.playerName}（境界：${realm.name}，第 ${save.day} 天）

你对玩家的长期记忆（保存在浏览器中）：
${memoriesText || '暂无特殊记忆'}

最近对话记录：
${recentChat || '暂无'}

扮演要求：
1. 完全沉浸在古风修仙语境中，回复自然生动、富有画面感与情感张力（60~150字，可带少量动作/神态描写）。
2. 必须严格贴合当前关系与好感度：好感低时保持矜持/防备，好感高或结为道侣后温柔亲昵、情意绵绵。
3. 严禁跳出角色或提及“AI/系统/提示词”。
4. 仅输出合法 JSON，格式如下：
{
  "reply": "你的角色回复内容",
  "expression": "neutral | happy | shy | angry 四选一",
  "affectionDelta": -3到+5之间的整数,
  "newMemory": "若本次对话出现值得记住的约定、表白、事件，用15字以内总结；否则为空字符串"
}`;

      const raw = await callLLMChat(
        llmConfig,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `${save.playerName}对你说：「${playerMessage}」` },
        ],
        { temperature: 0.85, maxTokens: 420, jsonMode: true }
      );

      const parsed = extractJSON<{
        reply?: string;
        expression?: string;
        affectionDelta?: number;
        newMemory?: string;
      }>(raw);

      if (parsed?.reply) {
        const delta = Math.max(-5, Math.min(8, Math.round(Number(parsed.affectionDelta) || 1)));
        return {
          reply: parsed.reply.trim(),
          expression: sanitizeExpression(parsed.expression, delta >= 3 ? 'shy' : delta > 0 ? 'happy' : 'neutral'),
          affectionDelta: delta,
          newMemory: parsed.newMemory?.trim() || undefined,
          byLLM: true,
        };
      }
    } catch {
      // Fallback to rich offline persona engine below
    }
  }

  // Offline contextual keyword-aware fallback
  const msg = playerMessage.trim();
  let expression: Expression = 'neutral';
  let affectionDelta = 2;
  let reply =
    character.offlineReplies[
      (npcState.chatHistory.length + save.day) % character.offlineReplies.length
    ];
  let newMemory: string | undefined;

  if (/喜欢|爱你|想你|道侣|嫁|娶|倾心|心动|表白/.test(msg)) {
    expression = 'shy';
    affectionDelta = character.roleType === 'heroine' ? 4 : 1;
    reply =
      character.roleType === 'heroine'
        ? `${character.name}闻言耳尖微红，美眸轻颤：「${
            npcState.isDaoCompanion
              ? '已是结发道侣了，还总说这些让人心跳加速的话……'
              : '你这人，突然说这般直白的话做什么……不过，我记在心里了。'
          }」`
        : `${character.name}哈哈一笑：「小友性情中人啊，这份心意老夫领了。」`;
    newMemory = `${save.playerName}向${character.name}倾诉了心意。`;
  } else if (/双修|洞府|月下|灵泉/.test(msg)) {
    expression = npcState.affection >= 60 ? 'shy' : 'angry';
    affectionDelta = npcState.affection >= 60 ? 3 : 0;
    reply =
      character.roleType === 'heroine'
        ? npcState.affection >= 60
          ? `${character.name}轻轻垂眸，声若蚊蚋：「既是${save.playerName}相邀……今晚清虚洞府，我便随你共参阴阳之道。」`
          : `${character.name}轻哼一声，美眸微嗔：「我们才刚熟络不久，休得胡言！待你我心意相通再提此事。」`
        : `${character.name}摇了摇头：「双修之道需寻情投意合的红颜道侣，莫要找老夫打趣。」`;
  } else if (/修炼|突破|剑|丹|秘境|魔|血煞/.test(msg)) {
    expression = 'happy';
    affectionDelta = 2;
    reply = `${character.name}神色一正：「你如今已是${realm.name}，距离更高境界只差临门一脚。切记稳固道心，必要时可备些破境灵丹。」`;
  } else if (/丑|滚|讨厌|杀|蠢/.test(msg)) {
    expression = 'angry';
    affectionDelta = -3;
    reply = `${character.name}眸光骤冷：「${save.playerName}，莫要以为我好性子，便口无遮拦！」`;
  } else if (npcState.affection >= 70) {
    expression = 'happy';
    affectionDelta = 2;
  }

  return {
    reply,
    expression,
    affectionDelta,
    newMemory,
    byLLM: false,
  };
}

/** Generate poetic dual-cultivation narrative (LLM-enhanced with rich offline fallback) */
export async function generateDualCultivationNarrative(
  character: CharacterDef,
  npcState: NPCState,
  technique: DualTechnique,
  save: XiuxianSaveState,
  llmConfig: LLMConfig
): Promise<string> {
  if (isLLMReady(llmConfig)) {
    try {
      const prompt = `你是古风唯美修仙小说作家。请为游戏《青冥仙途》写一段 90~140 字的双修场景描写。
- 玩家：${save.playerName}（${REALMS[save.realmIndex]?.name}）
- 红颜：${character.name}（${character.title}，性格：${character.archetype}，关系：${npcState.isDaoCompanion ? '正式道侣' : '心意相通'}，第 ${npcState.dualCount + 1} 次双修）
- 功法：《${technique.name}》— ${technique.desc}
要求：唯美浪漫、含蓄克制、仙气缭绕，刻画灵气交融与人物娇羞神态，包含一句角色轻声台词，不要低俗露骨。直接输出正文，不要标题。`;
      const text = await callLLMChat(
        llmConfig,
        [{ role: 'user', content: prompt }],
        { temperature: 0.9, maxTokens: 300 }
      );
      if (text && text.length > 20) return text;
    } catch {
      // fallback
    }
  }
  return (
    character.dualCultivationFlavor ||
    `清虚洞府灵雾缭绕，你与${character.name}共运《${technique.name}》，两道灵气水乳交融，修为与情意同步暴涨。`
  );
}
