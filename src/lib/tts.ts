import { sound } from '../services/sound';

export interface TTSConfig {
  enabled: boolean;
  baseUrl: string;
  voice: string;
  rate: string;
  volume: number; // 0..1
  multiVoice: boolean;
  fallbackToWebSpeech: boolean;
}

export interface TTSVoiceOption {
  id: string;
  label: string;
  desc: string;
}

export const TTS_VOICES: TTSVoiceOption[] = [
  { id: 'zh-CN-XiaoxiaoNeural', label: '晓晓 (女)', desc: '自然亲切 · 默认通用' },
  { id: 'zh-CN-YunxiNeural', label: '云希 (男)', desc: '清朗年轻 · 角色对话' },
  { id: 'zh-CN-YunyangNeural', label: '云扬 (男)', desc: '沉稳播报 · 法官/裁判' },
  { id: 'zh-CN-XiaoyiNeural', label: '晓伊 (女)', desc: '灵动活泼 · 轻快桌游' },
  { id: 'zh-CN-YunjianNeural', label: '云健 (男)', desc: '激情解说 · 棋牌竞技' },
  { id: 'zh-HK-HiuMaanNeural', label: '曼怡 (粤语)', desc: '粤语女声 · 特色播报' },
  { id: 'zh-TW-HsiaoChenNeural', label: '曉臻 (台湾)', desc: '温柔台湾腔 · 治愈音色' },
];

const SEAT_VOICE_POOL = [
  'zh-CN-YunxiNeural',
  'zh-CN-XiaoyiNeural',
  'zh-CN-YunjianNeural',
  'zh-CN-XiaoxiaoNeural',
  'zh-CN-YunyangNeural',
  'zh-TW-HsiaoChenNeural',
  'zh-HK-HiuMaanNeural',
];

export const CHARACTER_VOICES = {
  narrator: 'zh-CN-YunyangNeural',
  host: 'zh-CN-XiaoxiaoNeural',
  commentator: 'zh-CN-YunjianNeural',
  landlord: 'zh-CN-YunjianNeural',
  farmerA: 'zh-CN-XiaoyiNeural',
  farmerB: 'zh-CN-YunxiNeural',
  spyRed: 'zh-CN-XiaoxiaoNeural',
  spyBlue: 'zh-CN-YunxiNeural',
  merchant: 'zh-CN-YunyangNeural',
  rummikubAI: 'zh-CN-YunxiNeural',
  princess: 'zh-TW-HsiaoChenNeural',
  noble: 'zh-CN-YunyangNeural',
  guard: 'zh-CN-YunjianNeural',
  seat: (index: number) => SEAT_VOICE_POOL[Math.abs(index) % SEAT_VOICE_POOL.length],
};

const STORAGE_KEY = 'yijing_web_games_tts_config_v1';
const DEFAULT_BASE_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_TTS_BASE_URL) ||
  'http://106.13.174.226:48807';

export const DEFAULT_TTS_CONFIG: TTSConfig = {
  enabled: true,
  baseUrl: DEFAULT_BASE_URL,
  voice: 'zh-CN-XiaoxiaoNeural',
  rate: '+8%',
  volume: 0.9,
  multiVoice: true,
  fallbackToWebSpeech: true,
};

let currentConfig: TTSConfig = loadTTSConfig();

export function loadTTSConfig(): TTSConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TTS_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_TTS_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_TTS_CONFIG };
  }
}

export function saveTTSConfig(config: TTSConfig): void {
  currentConfig = { ...config };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig));
  } catch {
    // ignore storage error
  }
  if (!currentConfig.enabled) {
    stopTTS();
  }
}

export function getTTSConfig(): TTSConfig {
  return currentConfig;
}

export interface SpeakOptions {
  voice?: string;
  rate?: string;
  /** Interrupt currently playing voice (default: true) */
  interrupt?: boolean;
  /** Bypass enabled check (for test button in config modal) */
  force?: boolean;
}

// In-memory Blob URL cache to avoid hitting the 30 req/min/IP rate limit for repeated phrases
const MAX_CACHE_ENTRIES = 120;
const audioBlobCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

interface QueueItem {
  text: string;
  voice: string;
  rate: string;
  force: boolean;
}

let activeAudio: HTMLAudioElement | null = null;
let playQueue: QueueItem[] = [];
let isPlayingQueue = false;
let playbackToken = 0;

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function ttsUrl(text: string, opts?: { voice?: string; rate?: string; baseUrl?: string }): string {
  const base = normalizeBaseUrl(opts?.baseUrl || currentConfig.baseUrl || DEFAULT_BASE_URL);
  const q = new URLSearchParams({
    text: text.slice(0, 600),
    voice: opts?.voice || currentConfig.voice || 'zh-CN-XiaoxiaoNeural',
    rate: opts?.rate || currentConfig.rate || '+0%',
    format: 'mp3',
  });
  return `${base}/tts?${q.toString()}`;
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/[🎉👑🔥✨⚔️🛡️💀🃏]/g, '')
    .replace(/【|】/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMixedContentBlocked(url: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'https:' && url.startsWith('http://');
}

async function fetchTTSBlobUrl(text: string, voice: string, rate: string): Promise<string | null> {
  const base = normalizeBaseUrl(currentConfig.baseUrl || DEFAULT_BASE_URL);
  if (!base) return null;

  const cacheKey = `${base}|${voice}|${rate}|${text}`;
  const cached = audioBlobCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    audioBlobCache.delete(cacheKey);
    audioBlobCache.set(cacheKey, cached);
    return cached;
  }

  const url = ttsUrl(text, { voice, rate, baseUrl: base });
  if (isMixedContentBlocked(url)) {
    return null;
  }

  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size < 100) return null;
      const objUrl = URL.createObjectURL(blob);

      if (audioBlobCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = audioBlobCache.keys().next().value;
        if (oldestKey) {
          const oldUrl = audioBlobCache.get(oldestKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          audioBlobCache.delete(oldestKey);
        }
      }
      audioBlobCache.set(cacheKey, objUrl);
      return objUrl;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

function playWebSpeechFallback(text: string, rate: string, token: number): Promise<void> {
  return new Promise((resolve) => {
    if (
      !currentConfig.fallbackToWebSpeech ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.volume = Math.max(0, Math.min(1, currentConfig.volume));
      const pct = parseInt(rate.replace('%', ''), 10);
      utter.rate = Number.isNaN(pct) ? 1.05 : Math.max(0.6, Math.min(1.8, 1 + pct / 100));
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      if (token !== playbackToken) {
        resolve();
        return;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      resolve();
    }
  });
}

async function playSingleItem(item: QueueItem, token: number): Promise<void> {
  if (token !== playbackToken) return;
  if (!item.force && (sound.isMuted() || !currentConfig.enabled)) return;

  const blobUrl = await fetchTTSBlobUrl(item.text, item.voice, item.rate);
  if (token !== playbackToken) return;
  if (!item.force && (sound.isMuted() || !currentConfig.enabled)) return;

  if (!blobUrl) {
    await playWebSpeechFallback(item.text, item.rate, token);
    return;
  }

  await new Promise<void>((resolve) => {
    const audio = new Audio(blobUrl);
    audio.volume = Math.max(0, Math.min(1, currentConfig.volume));
    activeAudio = audio;

    const cleanup = () => {
      if (activeAudio === audio) activeAudio = null;
      resolve();
    };

    audio.onended = cleanup;
    audio.onerror = () => {
      cleanup();
      if (token === playbackToken) {
        void playWebSpeechFallback(item.text, item.rate, token);
      }
    };

    audio.play().catch(() => {
      cleanup();
    });
  });
}

async function drainQueue(token: number): Promise<void> {
  if (isPlayingQueue) return;
  isPlayingQueue = true;
  try {
    while (playQueue.length > 0 && token === playbackToken) {
      const next = playQueue.shift()!;
      await playSingleItem(next, token);
    }
  } finally {
    isPlayingQueue = false;
  }
}

export type PresetVoiceKey =
  | 'win'
  | 'lose'
  | 'draw'
  | 'xq_check'
  | 'xq_capture'
  | 'xq_checkmate'
  | 'gm_win'
  | 'ddz_bid_0'
  | 'ddz_bid_1'
  | 'ddz_bid_2'
  | 'ddz_bid_3'
  | 'ddz_pass'
  | 'ddz_bomb'
  | 'ddz_rocket'
  | 'ddz_one_left'
  | 'ww_night'
  | 'ww_day'
  | 'ww_peace'
  | 'ww_vote'
  | 'sp_noble'
  | 'cn_hit'
  | 'cn_assassin'
  | 'av_quest_ok'
  | 'av_quest_fail'
  | 'av_assassinate'
  | 'rm_meld';

const presetAudioCache = new Map<PresetVoiceKey, HTMLAudioElement>();

function getPresetAudioUrl(key: PresetVoiceKey): string {
  const base =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env?.BASE_URL) ||
    '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/tts/${key}.mp3`;
}

/** Play a pre-generated static MP3 voice clip bundled in public/audio/tts/ */
export function playPresetVoice(
  key: PresetVoiceKey,
  opts?: { interrupt?: boolean }
): void {
  if (sound.isMuted() || !currentConfig.enabled) return;
  const interrupt = opts?.interrupt ?? true;
  if (interrupt) {
    stopTTS();
  }
  let audio = presetAudioCache.get(key);
  if (!audio) {
    audio = new Audio(getPresetAudioUrl(key));
    audio.preload = 'auto';
    presetAudioCache.set(key, audio);
  }
  try {
    audio.pause();
    audio.currentTime = 0;
    audio.volume = Math.max(0, Math.min(1, currentConfig.volume));
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
    };
    audio.play().catch(() => {
      if (activeAudio === audio) activeAudio = null;
    });
  } catch {
    // ignore playback error
  }
}

export function stopTTS(): void {
  playbackToken += 1;
  playQueue = [];
  isPlayingQueue = false;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/** Speak text via edge-tts proxy (with Blob cache + automatic Web Speech fallback) */
export function speak(rawText: string, opts?: SpeakOptions): void {
  const force = Boolean(opts?.force);
  if (!force && (sound.isMuted() || !currentConfig.enabled)) return;

  const text = cleanSpeechText(rawText);
  if (!text) return;

  const voice =
    currentConfig.multiVoice && opts?.voice ? opts.voice : currentConfig.voice || 'zh-CN-XiaoxiaoNeural';
  const rate = opts?.rate || currentConfig.rate || '+8%';
  const interrupt = opts?.interrupt ?? true;

  if (interrupt) {
    stopTTS();
  } else if (playQueue.length >= 3) {
    // Keep queue bounded so delayed dialogue doesn't pile up
    playQueue.shift();
  }

  const token = playbackToken;
  playQueue.push({ text, voice, rate, force });
  void drainQueue(token);
}

/** Pre-fetch a short line into cache without playing */
export function preloadTTS(rawText: string, opts?: { voice?: string; rate?: string }): void {
  if (!currentConfig.enabled) return;
  const text = cleanSpeechText(rawText);
  if (!text) return;
  const voice =
    currentConfig.multiVoice && opts?.voice ? opts.voice : currentConfig.voice || 'zh-CN-XiaoxiaoNeural';
  const rate = opts?.rate || currentConfig.rate || '+8%';
  void fetchTTSBlobUrl(text, voice, rate);
}

export async function testTTSConnection(
  config: TTSConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = performance.now();
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) {
    return { ok: false, latencyMs: 0, message: '请填写 TTS 服务地址' };
  }
  if (isMixedContentBlocked(base)) {
    return {
      ok: false,
      latencyMs: 0,
      message: '当前为 HTTPS 页面，浏览器会拦截 HTTP 音频接口；将自动回退浏览器本地语音（或为代理配置 HTTPS）',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      return { ok: false, latencyMs, message: `服务返回状态码 ${res.status}` };
    }
    const data = (await res.json().catch(() => null)) as { status?: string; service?: string } | null;
    if (data?.status === 'ok') {
      // Also trigger a quick sample playback
      const prev = currentConfig;
      currentConfig = { ...config };
      speak('语音播报连接成功，祝您游戏愉快！', { force: true, interrupt: true });
      currentConfig = prev;
      return {
        ok: true,
        latencyMs,
        message: `连接正常 (${data.service || 'edge-tts-proxy'})，正在试播语音`,
      };
    }
    return { ok: true, latencyMs, message: '接口可访问' };
  } catch (err: unknown) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: false,
      latencyMs,
      message: err instanceof Error ? `连接失败：${err.message}` : '连接失败或被网络拦截',
    };
  } finally {
    clearTimeout(timeout);
  }
}
