import { sound } from '../services/sound';

export interface TTSConfig {
  enabled: boolean;
  baseUrl: string;
  voice: string;
  rate: string;
  volume: number; // 0..1
  multiVoice: boolean;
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

const STORAGE_KEY = 'yijing_web_games_tts_config_v2';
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
};

let currentConfig: TTSConfig = loadTTSConfig();

export function loadTTSConfig(): TTSConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TTS_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_TTS_CONFIG,
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_TTS_CONFIG.enabled,
      baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : DEFAULT_TTS_CONFIG.baseUrl,
      voice: typeof parsed.voice === 'string' && parsed.voice ? parsed.voice : DEFAULT_TTS_CONFIG.voice,
      rate: typeof parsed.rate === 'string' && parsed.rate ? parsed.rate : DEFAULT_TTS_CONFIG.rate,
      volume: typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_TTS_CONFIG.volume,
      multiVoice: typeof parsed.multiVoice === 'boolean' ? parsed.multiVoice : DEFAULT_TTS_CONFIG.multiVoice,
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

interface QueueItem {
  text: string;
  voice: string;
  rate: string;
  force: boolean;
  onDone?: (played: boolean) => void;
}

let activeAudio: HTMLAudioElement | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activePresetCount = 0;
let activeAudioFinish: (() => void) | null = null;
let playQueue: QueueItem[] = [];
let isPlayingQueue = false;
let playbackToken = 0;
let idleWaiters: Array<() => void> = [];

function isTTSBusy(): boolean {
  return Boolean(activeAudio || activeBufferSource || activePresetCount > 0 || isPlayingQueue || playQueue.length > 0);
}

function notifyIdleIfDone(): void {
  if (!isTTSBusy()) {
    const waiters = idleWaiters.splice(0, idleWaiters.length);
    waiters.forEach((fn) => fn());
  }
}

/** Wait until all currently playing or queued TTS audio (preset or dynamic) finishes */
export function waitForTTSIdle(maxWaitMs = 18000): Promise<void> {
  if (!isTTSBusy()) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      const idx = idleWaiters.indexOf(finish);
      if (idx >= 0) idleWaiters.splice(idx, 1);
      finish();
    }, maxWaitMs);
    idleWaiters.push(finish);
  });
}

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

/** Play an HTMLAudioElement directly from the Edge TTS HTTP stream (no CORS required, no browser speechSynthesis) */
function playDirectAudio(url: string, volume: number, token: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (token !== playbackToken) {
      resolve(false);
      return;
    }

    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    activeAudio = audio;

    let settled = false;
    // Safety timeout in case upstream hangs (max 35s for long speech)
    const safetyTimer = setTimeout(() => {
      finish(false);
    }, 35000);

    const finish = (played: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      audio.onended = null;
      audio.onerror = null;
      if (activeAudio === audio) {
        activeAudio = null;
        activeAudioFinish = null;
      }
      resolve(played);
      notifyIdleIfDone();
    };

    activeAudioFinish = () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      finish(false);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    audio.play().catch(() => {
      finish(false);
    });
  });
}

async function playSingleItem(item: QueueItem, token: number): Promise<void> {
  if (token !== playbackToken) {
    item.onDone?.(false);
    return;
  }
  if (!item.force && (sound.isMuted() || !currentConfig.enabled)) {
    item.onDone?.(false);
    return;
  }

  const url = ttsUrl(item.text, { voice: item.voice, rate: item.rate });
  const played = await playDirectAudio(url, currentConfig.volume, token);
  item.onDone?.(played);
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
    notifyIdleIfDone();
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
  | 'ddz_two_left'
  | 'ddz_triple_one'
  | 'ddz_triple_pair'
  | 'ddz_straight'
  | 'ddz_pair_straight'
  | 'ddz_airplane'
  | 'ddz_airplane_single'
  | 'ddz_airplane_pair'
  | 'ddz_four_two_single'
  | 'ddz_four_two_pair'
  | `ddz_s_${3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17}`
  | `ddz_p_${3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15}`
  | `ddz_t_${3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15}`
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

const presetBufferCache = new Map<PresetVoiceKey, AudioBuffer>();
let presetAudioCtx: AudioContext | null = null;
let audioUnlocked = false;

function getPresetAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!presetAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    presetAudioCtx = new AudioCtx();
  }
  if (presetAudioCtx.state === 'suspended') {
    presetAudioCtx.resume().catch(() => {});
  }
  return presetAudioCtx;
}

/** Unlock Web Audio API on the very first user gesture so subsequent async AI turns never get blocked by autoplay policy */
function setupAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || audioUnlocked) return;
  const unlock = () => {
    audioUnlocked = true;
    const ctx = getPresetAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
}

setupAudioUnlockListeners();

function getPresetAudioUrl(key: PresetVoiceKey): string {
  const base =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env?.BASE_URL) ||
    '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/tts/${key}.mp3`;
}

async function loadPresetBuffer(key: PresetVoiceKey, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = presetBufferCache.get(key);
  if (cached) return cached;
  try {
    const resp = await fetch(getPresetAudioUrl(key));
    if (!resp.ok) return null;
    const arrayBuf = await resp.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    presetBufferCache.set(key, decoded);
    return decoded;
  } catch {
    return null;
  }
}

/** Play a pre-generated static MP3 voice clip bundled in public/audio/tts/ */
export function playPresetVoice(
  key: PresetVoiceKey,
  opts?: { interrupt?: boolean }
): void {
  void playPresetVoiceAsync(key, opts);
}

/** Play a pre-generated static MP3 via unlocked Web Audio API (reliable during async AI turns) and resolve when playback completes */
export function playPresetVoiceAsync(
  key: PresetVoiceKey,
  opts?: { interrupt?: boolean }
): Promise<boolean> {
  if (sound.isMuted() || !currentConfig.enabled) return Promise.resolve(false);
  const interrupt = opts?.interrupt ?? true;
  if (interrupt) {
    stopTTS();
  }

  const token = playbackToken;
  const ctx = getPresetAudioContext();
  activePresetCount += 1;

  const releaseSlot = () => {
    activePresetCount = Math.max(0, activePresetCount - 1);
    notifyIdleIfDone();
  };

  // Primary path: Web Audio API (immune to per-element HTMLAudioElement autoplay blocks on async AI turns)
  if (ctx) {
    return (async () => {
      try {
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            // ignore
          }
        }
        const buffer = await loadPresetBuffer(key, ctx);
        if (!buffer || token !== playbackToken) {
          return false;
        }

        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          source.buffer = buffer;
          gain.gain.value = Math.max(0, Math.min(1, currentConfig.volume));
          source.connect(gain);
          gain.connect(ctx.destination);

          const finish = (played: boolean) => {
            if (settled) return;
            settled = true;
            source.onended = null;
            if (activeBufferSource === source) {
              activeBufferSource = null;
              activeAudioFinish = null;
            }
            resolve(played);
          };

          activeBufferSource = source;
          activeAudioFinish = () => {
            try {
              source.stop();
            } catch {
              // ignore
            }
            finish(false);
          };

          source.onended = () => finish(true);
          try {
            source.start(0);
          } catch {
            finish(false);
          }
        });
      } finally {
        releaseSlot();
      }
    })();
  }

  // Fallback path: HTMLAudioElement
  const audio = new Audio(getPresetAudioUrl(key));
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (played: boolean) => {
      if (settled) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudio === audio) {
        activeAudio = null;
        activeAudioFinish = null;
      }
      releaseSlot();
      resolve(played);
    };

    try {
      audio.volume = Math.max(0, Math.min(1, currentConfig.volume));
      activeAudio = audio;
      activeAudioFinish = () => {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // ignore
        }
        finish(false);
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.play().catch(() => finish(false));
    } catch {
      finish(false);
    }
  });
}

export function stopTTS(): void {
  playbackToken += 1;
  const pending = playQueue.splice(0, playQueue.length);
  pending.forEach((item) => item.onDone?.(false));
  isPlayingQueue = false;
  if (activeAudioFinish) {
    const fn = activeAudioFinish;
    activeAudioFinish = null;
    fn();
  } else {
    if (activeBufferSource) {
      try {
        activeBufferSource.stop();
      } catch {
        // ignore
      }
      activeBufferSource = null;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudio = null;
    }
  }
  notifyIdleIfDone();
}

/** Speak text via the user's Edge TTS proxy (fire-and-forget) */
export function speak(rawText: string, opts?: SpeakOptions): void {
  void speakAsync(rawText, opts);
}

/** Speak text via the user's Edge TTS proxy and await completion (resolves true if played, false if skipped/muted/failed) */
export function speakAsync(rawText: string, opts?: SpeakOptions): Promise<boolean> {
  const force = Boolean(opts?.force);
  if (!force && (sound.isMuted() || !currentConfig.enabled)) {
    return Promise.resolve(false);
  }

  const text = cleanSpeechText(rawText);
  if (!text) return Promise.resolve(false);

  const voice =
    currentConfig.multiVoice && opts?.voice ? opts.voice : currentConfig.voice || 'zh-CN-XiaoxiaoNeural';
  const rate = opts?.rate || currentConfig.rate || '+8%';
  const interrupt = opts?.interrupt ?? true;

  if (interrupt) {
    stopTTS();
  }

  const token = playbackToken;
  return new Promise<boolean>((resolve) => {
    playQueue.push({ text, voice, rate, force, onDone: resolve });
    void drainQueue(token);
  });
}

/** Pre-warm a dynamic line via browser Audio cache */
export function preloadTTS(rawText: string, opts?: { voice?: string; rate?: string }): void {
  if (!currentConfig.enabled) return;
  const text = cleanSpeechText(rawText);
  if (!text) return;
  const voice =
    currentConfig.multiVoice && opts?.voice ? opts.voice : currentConfig.voice || 'zh-CN-XiaoxiaoNeural';
  const rate = opts?.rate || currentConfig.rate || '+8%';
  const audio = new Audio(ttsUrl(text, { voice, rate }));
  audio.preload = 'auto';
  audio.load();
}

export async function testTTSConnection(
  config: TTSConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = performance.now();
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) {
    return { ok: false, latencyMs: 0, message: '请填写 TTS 服务地址' };
  }

  stopTTS();
  const url = ttsUrl('语音播报连接成功，祝您游戏愉快！', {
    voice: config.voice,
    rate: config.rate,
    baseUrl: base,
  });

  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, config.volume));
    activeAudio = audio;

    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        message: '音频加载超时，请确认 TTS 服务地址可访问（HTTPS 页面需 HTTPS 代理地址）',
      });
    }, 10000);

    audio.onplaying = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({
        ok: true,
        latencyMs: Math.round(performance.now() - start),
        message: 'Edge TTS 接口连接正常，正在试播语音',
      });
    };

    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      notifyIdleIfDone();
    };

    audio.onerror = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (activeAudio === audio) activeAudio = null;
      notifyIdleIfDone();
      resolve({
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        message: '无法播放 TTS 接口音频，请检查服务地址或网络（如当前是 HTTPS 页面需配置 HTTPS 代理）',
      });
    };

    audio.play().catch((err: unknown) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      notifyIdleIfDone();
      resolve({
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        message: err instanceof Error ? `播放失败：${err.message}` : '浏览器阻止了音频播放',
      });
    });
  });
}
