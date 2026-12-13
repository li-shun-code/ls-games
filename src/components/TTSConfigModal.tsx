import React, { useState, useEffect } from 'react';
import {
  X,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  Users,
} from 'lucide-react';
import {
  TTSConfig,
  TTS_VOICES,
  DEFAULT_TTS_CONFIG,
  testTTSConnection,
} from '../lib/tts';

interface TTSConfigModalProps {
  isOpen: boolean;
  config: TTSConfig;
  onClose: () => void;
  onSave: (config: TTSConfig) => void;
}

const RATE_OPTIONS = [
  { value: '-10%', label: '舒缓 (-10%)' },
  { value: '+0%', label: '标准 (0%)' },
  { value: '+8%', label: '轻快 (+8%)' },
  { value: '+18%', label: '紧凑 (+18%)' },
  { value: '+30%', label: '极速 (+30%)' },
];

export const TTSConfigModal: React.FC<TTSConfigModalProps> = ({
  isOpen,
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<TTSConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testTTSConnection(draft);
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-100 text-sky-600">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900">语音播报 (Edge TTS) 设置</h2>
              <p className="text-xs text-stone-500">
                为全部 9 款游戏提供拟真中文角色配音与局势播报，内置音频缓存防限流
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70 transition-colors"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Master Toggle */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div>
              <div className="text-sm font-medium text-stone-900">开启游戏语音播报</div>
              <div className="text-xs text-stone-500 mt-0.5">
                开启后将播报狼人杀/阿瓦隆发言、斗地主出牌、象棋将军、行动代号暗号等关键事件
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                draft.enabled ? 'bg-sky-500' : 'bg-stone-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  draft.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Voice Picker */}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-2">
              默认播报音色
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TTS_VOICES.map((v) => {
                const active = draft.voice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, voice: v.id }))}
                    className={`px-3 py-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-sky-500 bg-sky-50 text-sky-900'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{v.label}</div>
                    <div className="text-[11px] opacity-70 mt-0.5">{v.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-voice Character Toggle */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.multiVoice}
              onChange={(e) => setDraft((prev) => ({ ...prev, multiVoice: e.target.checked }))}
              className="mt-0.5 rounded border-stone-300 accent-sky-500"
            />
            <div className="text-xs">
              <div className="font-medium text-stone-800 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                启用多角色专属音色
              </div>
              <div className="text-stone-500 mt-0.5">
                狼人杀/阿瓦隆各座位、斗地主地主/农民、行动代号红蓝队长自动分配不同男女音色
              </div>
            </div>
          </label>

          {/* Rate & Volume */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">语速</label>
              <select
                value={draft.rate}
                onChange={(e) => setDraft((prev) => ({ ...prev, rate: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:border-sky-500 focus:outline-none"
              >
                {RATE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                音量：<span className="text-sky-600 font-semibold">{Math.round(draft.volume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={draft.volume}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, volume: parseFloat(e.target.value) }))
                }
                className="w-full accent-sky-500 mt-2"
              />
            </div>
          </div>

          {/* Base URL + Web Speech Fallback */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-stone-700">TTS 代理服务地址</label>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, baseUrl: DEFAULT_TTS_CONFIG.baseUrl }))
                  }
                  className="text-[11px] text-sky-600 hover:underline"
                >
                  恢复默认
                </button>
              </div>
              <input
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder="http://106.13.174.226:48807"
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs text-stone-900 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-stone-600 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.fallbackToWebSpeech}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, fallbackToWebSpeech: e.target.checked }))
                }
                className="mt-0.5 rounded border-stone-300 accent-sky-500"
              />
              <span>
                当 HTTPS 混合内容拦截、限流 (429) 或网络波动时，自动回退到浏览器本地语音合成
              </span>
            </label>
          </div>

          {/* Test Result */}
          {testResult && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              )}
              <div>
                <div className="font-medium">
                  {testResult.ok ? `服务健康 (${testResult.latencyMs}ms)` : '检测提示'}
                </div>
                <div className="opacity-85 mt-0.5">{testResult.message}</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-stone-200 bg-stone-50/70">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !draft.baseUrl.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 text-sky-600 fill-current" />
            )}
            试听 & 检测连接
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-sm"
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
