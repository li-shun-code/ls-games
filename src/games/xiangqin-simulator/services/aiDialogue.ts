import { callLLMChat, isLLMReady, loadLLMConfig, type LLMConfig } from '../../../services/llm';
import { clampAiStateDeltas } from '../engine/storyGate';
import type {
  HeroineDef,
  HeroineState,
  MoodType,
  PlayerStats,
  ProtagonistDef,
  WeChatMessage,
} from '../types';

export interface AiDialogueResult {
  reply: string;
  heartDelta: number;
  guardDelta: number;
  awkwardDelta: number;
  mood: MoodType;
  moneyTransfer: number;
  unlockAddress: boolean;
  overrideBranchTag?: string;
  memoryNote?: string;
}

const DEFAULT_FALLBACK: AiDialogueResult = {
  reply: '她微微挑眉看了你一眼，没有立刻接话，只是端起面前的杯子抿了一口。',
  heartDelta: 0,
  guardDelta: 2,
  awkwardDelta: 3,
  mood: 'neutral',
  moneyTransfer: 0,
  unlockAddress: false,
};

const HOUSING_LABELS: Record<number, string> = {
  1: '合租单间',
  2: '精致一居室',
  3: '江景两居室',
  4: '市中心婚房',
};

function normalizeMood(val: unknown): MoodType {
  if (
    val === 'neutral' ||
    val === 'happy' ||
    val === 'shy' ||
    val === 'surprised' ||
    val === 'angry' ||
    val === 'sad'
  ) {
    return val;
  }
  return 'neutral';
}

function extractStateBlock<T>(raw: string, startMarker: string, endMarker: string): {
  narrative: string;
  state: T | null;
} {
  const startIdx = raw.indexOf(startMarker);
  if (startIdx === -1) {
    return { narrative: raw.trim(), state: null };
  }
  const narrative = raw.slice(0, startIdx).trim();
  const afterStart = raw.slice(startIdx + startMarker.length);
  const endIdx = afterStart.indexOf(endMarker);
  const jsonStr = (endIdx === -1 ? afterStart : afterStart.slice(0, endIdx)).trim();
  try {
    return { narrative, state: JSON.parse(jsonStr) as T };
  } catch {
    const first = jsonStr.indexOf('{');
    const last = jsonStr.lastIndexOf('}');
    if (first !== -1 && last > first) {
      try {
        return { narrative, state: JSON.parse(jsonStr.slice(first, last + 1)) as T };
      } catch {
        return { narrative, state: null };
      }
    }
    return { narrative, state: null };
  }
}

export async function runHeroineAiDialogue(params: {
  mode: 'stage' | 'wechat';
  heroine: HeroineDef;
  heroineState: HeroineState;
  protagonist: ProtagonistDef;
  stats: PlayerStats;
  committedHeroineName?: string | null;
  sceneContext: string;
  history?: WeChatMessage[];
  userInput: string;
  llmConfig?: LLMConfig;
  onStreamText?: (text: string) => void;
}): Promise<AiDialogueResult> {
  const cfg = params.llmConfig ?? loadLLMConfig();
  if (!isLLMReady(cfg)) {
    throw new Error('LLM_NOT_CONFIGURED');
  }

  const recentHistory = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.sender === 'player' ? '男主' : params.heroine.name}：${m.text}`)
    .join('\n');

  const h = params.heroineState;
  const remainingBorrowCap = Math.max(0, params.heroine.borrowCap - h.debt);

  const systemPrompt = `${params.heroine.aiSystemPrompt}

【绝对不可违背的当前事实账本（严禁失忆或编造违背事实的设定）】
- 互动模式：${params.mode === 'wechat' ? '手机微信私聊（自然口语、短句为主）' : '面对面约会对话（带微表情和神态）'}
- 当前场景：${params.sceneContext}
- 你们的认识来源：${params.heroine.originTag}
- 男主真实身份：${params.protagonist.name}（${params.protagonist.education}，${params.protagonist.jobTitle}，月薪 ¥${params.stats.monthlySalary}，当前存款 ¥${params.stats.savings}，现居「${HOUSING_LABELS[params.stats.housingTier] ?? '租房'}」）
- 当前关系阶段：${h.stage}（是否已线下奔现：${h.offlineMet ? '已见面' : '仅微信聊天尚未奔现'}；是否已告诉他你的收货地址：${h.addressUnlocked ? '已告诉' : '尚未告诉'}）
- 你当前对他的数值：心动值 ${h.heart}/100，戒心值 ${h.guard}/100
- 他目前欠你未还的钱：¥${h.debt}（你最多还愿意借出额度上限：¥${remainingBorrowCap}；若心动 < ${params.heroine.borrowMinHeart} 或戒心 > 40，严禁借钱，直接拒绝并提高戒心！）
- 记忆备注：${h.memoryNotes.slice(-4).join('；') || '刚认识不久'}
- 你的核心雷区：${params.heroine.minefield}

【输出规范】
1. 先输出你的真实回应正文（40-95字），绝不跳戏或输出系统解释。
2. 特殊机制裁决：
   - 如果男主向你要收货地址（想点外卖给你）且你对他足够信任（心动≥24且戒心≤55），可以在回应里把地址告诉他，并在 JSON 中设 "unlockAddress": true。
   - 如果男主向你借钱/周转/要钱：关系不够深（心动<${params.heroine.borrowMinHeart}或戒心>40）时必须严词拒绝并大涨戒心（"moneyTransfer": 0）；若关系已深且理由打动你，可酌情转账（"moneyTransfer" 为整数金额，不超过 ¥${Math.min(params.heroine.singleBorrowCap, remainingBorrowCap)}）。
3. 末尾必须严格附带如下状态区块：
<<<STATE>>>
{"heartDelta": 6, "guardDelta": -4, "awkwardDelta": 0, "mood": "happy", "moneyTransfer": 0, "unlockAddress": false, "overrideBranchTag": "", "memoryNote": "一句话印象"}
<<<END_STATE>>>
其中 mood 只能是 neutral/happy/shy/surprised/angry/sad；若你在当前危急节点被他救场说服，可设 overrideBranchTag 为 "salvaged_from_block"；若忍无可忍决定拉黑离开，设为 "triggered_angry_leave"；其余留空 ""。`;

  const userPrompt = recentHistory
    ? `最近聊天记录：\n${recentHistory}\n\n男主刚刚发来：「${params.userInput}」`
    : `男主刚刚当面对你说：「${params.userInput}」`;

  const raw = await callLLMChat(
    cfg,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { maxTokens: 480 },
  );

  const parsed = extractStateBlock<{
    heartDelta?: number;
    guardDelta?: number;
    awkwardDelta?: number;
    mood?: string;
    moneyTransfer?: number;
    unlockAddress?: boolean;
    overrideBranchTag?: string;
    memoryNote?: string;
  }>(raw, '<<<STATE>>>', '<<<END_STATE>>>');

  if (params.onStreamText && parsed.narrative) {
    params.onStreamText(parsed.narrative);
  }

  const st = parsed.state;
  const clamped = clampAiStateDeltas({
    heroineId: params.heroine.id,
    hState: params.heroineState,
    heartDelta: st?.heartDelta,
    guardDelta: st?.guardDelta,
    awkwardDelta: st?.awkwardDelta,
    moneyTransfer: st?.moneyTransfer,
    unlockAddress: st?.unlockAddress,
  });

  return {
    reply: parsed.narrative || DEFAULT_FALLBACK.reply,
    heartDelta: clamped.heartDelta,
    guardDelta: clamped.guardDelta,
    awkwardDelta: clamped.awkwardDelta,
    mood: normalizeMood(st?.mood),
    moneyTransfer: clamped.moneyTransfer,
    unlockAddress: clamped.unlockAddress,
    overrideBranchTag:
      typeof st?.overrideBranchTag === 'string' && st.overrideBranchTag.trim()
        ? st.overrideBranchTag.trim()
        : undefined,
    memoryNote:
      typeof st?.memoryNote === 'string' && st.memoryNote.trim()
        ? st.memoryNote.trim().slice(0, 60)
        : undefined,
  };
}
