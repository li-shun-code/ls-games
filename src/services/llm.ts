export interface LLMConfig {
  enabled: boolean;
  providerId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  timeoutMs: number;
  fallbackToProgramAI: boolean;
}

export interface LLMProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  requiresKey: boolean;
  note?: string;
}

export const LLM_PRESETS: LLMProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    requiresKey: true,
    note: '支持浏览器直连，性价比高，中文狼人杀与棋类推理表现优秀',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    requiresKey: true,
    note: '标准 OpenAI 接口格式',
  },
  {
    id: 'qwen',
    name: '通义千问 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    models: ['qwen-turbo', 'qwen-plus', 'qwen-max'],
    requiresKey: true,
    note: '阿里云百炼 OpenAI 兼容接口，国内直连稳定',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'],
    requiresKey: true,
    note: 'glm-4-flash 响应极快，适合狼人杀多轮发言',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 (SiliconFlow)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    models: ['Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3', 'THUDM/glm-4-9b-chat'],
    requiresKey: true,
    note: '聚合多种开源大模型，支持 CORS',
  },
  {
    id: 'moonshot',
    name: 'Moonshot (Kimi)',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
    requiresKey: true,
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    models: ['qwen2.5:7b', 'llama3.1:8b', 'deepseek-r1:8b'],
    requiresKey: false,
    note: '需本地启动 Ollama，若遇跨域请设置 OLLAMA_ORIGINS=*',
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容',
    baseUrl: '',
    defaultModel: '',
    models: [],
    requiresKey: true,
    note: '任意兼容 /v1/chat/completions 的服务端点',
  },
];

const STORAGE_KEY = 'yijing_web_games_llm_config_v1';

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  enabled: false,
  providerId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.7,
  timeoutMs: 25000,
  fallbackToProgramAI: true,
};

export function loadLLMConfig(): LLMConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LLM_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LLM_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_LLM_CONFIG };
  }
}

export function saveLLMConfig(config: LLMConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function isLLMReady(config: LLMConfig): boolean {
  if (!config.enabled) return false;
  if (!config.baseUrl.trim() || !config.model.trim()) return false;
  const preset = LLM_PRESETS.find((p) => p.id === config.providerId);
  if (preset && !preset.requiresKey) return true;
  return config.apiKey.trim().length > 0;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function buildCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export async function callLLMChat(
  config: LLMConfig,
  messages: ChatMessage[],
  options?: {
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
  }
): Promise<string> {
  if (!config.baseUrl.trim() || !config.model.trim()) {
    throw new Error('大模型 Base URL 或模型名称未配置');
  }

  const url = buildCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs || 25000);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
  }

  const body: Record<string, unknown> = {
    model: config.model.trim(),
    messages,
    temperature: options?.temperature ?? config.temperature,
    max_tokens: options?.maxTokens ?? 512,
  };

  if (options?.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      let errDetail = `${res.status} ${res.statusText}`;
      try {
        const errJson = await res.json();
        errDetail = errJson?.error?.message || errJson?.message || errDetail;
      } catch {
        // ignore parse error
      }
      // Retry without response_format if server rejected json_object mode
      if (options?.jsonMode && res.status === 400) {
        clearTimeout(timeout);
        return callLLMChat(config, messages, { ...options, jsonMode: false });
      }
      throw new Error(`接口请求失败 (${errDetail})`);
    }

    const data = await res.json();
    const content: string | undefined = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('模型返回内容为空');
    }
    return content.trim();
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`请求超时 (${Math.round((config.timeoutMs || 25000) / 1000)}s)`);
    }
    if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
      throw new Error('网络请求失败或接口不支持浏览器 CORS 跨域');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export function extractJSON<T = Record<string, unknown>>(text: string): T | null {
  // Strip <think>...</think> blocks from reasoning models if present
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // Direct parse
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try code fence
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1].trim()) as T;
      } catch {
        // continue
      }
    }
    // Try first { ... } block
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function testLLMConnection(
  config: LLMConfig
): Promise<{ ok: boolean; latencyMs: number; reply?: string; error?: string }> {
  const start = performance.now();
  try {
    const reply = await callLLMChat(
      { ...config, timeoutMs: Math.min(config.timeoutMs || 15000, 15000) },
      [{ role: 'user', content: '请只回复两个字：连接成功' }],
      { temperature: 0, maxTokens: 16 }
    );
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - start),
      reply,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
