import React, { useState, useEffect } from 'react';
import {
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  LLMConfig,
  LLM_PRESETS,
  testLLMConnection,
} from '../services/llm';

interface LLMConfigModalProps {
  isOpen: boolean;
  config: LLMConfig;
  onClose: () => void;
  onSave: (config: LLMConfig) => void;
}

export const LLMConfigModal: React.FC<LLMConfigModalProps> = ({
  isOpen,
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<LLMConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    reply?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const currentPreset = LLM_PRESETS.find((p) => p.id === draft.providerId);

  const handlePresetSelect = (presetId: string) => {
    const preset = LLM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      providerId: preset.id,
      baseUrl: preset.id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: preset.id === 'custom' ? prev.model : preset.defaultModel,
    }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testLLMConnection(draft);
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-100 text-amber-600">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900">前端大模型直连配置</h2>
              <p className="text-xs text-stone-500">
                纯浏览器直连 OpenAI 兼容接口，无需后端；未配置时自动使用内置程序 AI
              </p>
            </div>
          </div>
          <button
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
              <div className="text-sm font-medium text-stone-900">启用大模型 AI 对手</div>
              <div className="text-xs text-stone-500 mt-0.5">
                开启后可在各游戏内选择大模型作为对手或狼人杀玩家；关闭则全局使用纯程序算法 AI
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                draft.enabled ? 'bg-amber-500' : 'bg-stone-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  draft.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Provider Presets */}
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-2">
              服务商预设 (OpenAI 兼容)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LLM_PRESETS.map((preset) => {
                const active = draft.providerId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetSelect(preset.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition-all ${
                      active
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            {currentPreset?.note && (
              <p className="text-xs text-amber-700 mt-2">{currentPreset.note}</p>
            )}
          </div>

          {/* Endpoint & Key */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                API Base URL
              </label>
              <input
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder="https://api.deepseek.com/v1"
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                API Key{' '}
                {currentPreset && !currentPreset.requiresKey && (
                  <span className="text-stone-400">(本地服务可留空)</span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={draft.apiKey}
                  onChange={(e) => setDraft((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder="sk-..."
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 pr-10 text-sm text-stone-900 placeholder-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                模型名称 (Model)
              </label>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
                placeholder="deepseek-chat"
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              {currentPreset && currentPreset.models.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {currentPreset.models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, model: m }))}
                      className={`text-[11px] px-2 py-0.5 rounded border transition-colors ${
                        draft.model === m
                          ? 'border-amber-500 bg-amber-50 text-amber-800'
                          : 'border-stone-200 bg-stone-50 text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                随机度 (Temperature):{' '}
                <span className="text-amber-600 font-semibold">{draft.temperature.toFixed(1)}</span>
              </label>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.1}
                value={draft.temperature}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, temperature: parseFloat(e.target.value) }))
                }
                className="w-full accent-amber-500 mt-2"
              />
              <div className="flex justify-between text-[11px] text-stone-400 mt-1">
                <span>严谨理智 (棋类)</span>
                <span>富有创意 (狼人杀)</span>
              </div>
            </div>
          </div>

          {/* Fallback Option */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.fallbackToProgramAI}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, fallbackToProgramAI: e.target.checked }))
              }
              className="mt-0.5 rounded border-stone-300 accent-amber-500"
            />
            <div className="text-xs">
              <div className="font-medium text-stone-800">请求失败或落子非法时自动回退到程序 AI</div>
              <div className="text-stone-500 mt-0.5">
                强烈建议开启：当接口超时、CORS 报错或模型输出非法招法时，自动由本地算法接管，保证对局不中断
              </div>
            </div>
          </label>

          {/* Security Note */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              本平台无任何后端服务器。您的 API Key 仅保存在当前浏览器的{' '}
              <code className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-900">localStorage</code>{' '}
              中，仅在发起对话时直连您填写的 Base URL。
            </span>
          </div>

          {/* Test Result */}
          {testResult && (
            <div
              className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <div>
                <div className="font-medium">
                  {testResult.ok
                    ? `连接成功！耗时 ${testResult.latencyMs}ms`
                    : `连接失败 (${testResult.latencyMs}ms)`}
                </div>
                <div className="opacity-85 mt-0.5 break-all">
                  {testResult.ok ? `模型回复：${testResult.reply}` : testResult.error}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-stone-200 bg-stone-50/70">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !draft.baseUrl.trim() || !draft.model.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-50 transition-colors"
          >
            {testing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4 text-amber-500" />
            )}
            测试连接
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors shadow-sm"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
