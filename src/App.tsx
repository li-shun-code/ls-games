import React, { useState, useCallback } from 'react';
import {
  Gamepad2,
  Settings2,
  Sparkles,
  Cpu,
  Home,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  LLMConfig,
  isLLMReady,
  loadLLMConfig,
  saveLLMConfig,
} from './services/llm';
import { sound } from './services/sound';
import { PlatformStats, loadStats, resetAllStats } from './services/stats';
import { LLMConfigModal } from './components/LLMConfigModal';
import { GameId, Lobby } from './components/Lobby';
import { GomokuGame } from './games/gomoku/GomokuGame';
import { XiangqiGame } from './games/xiangqi/XiangqiGame';
import { WerewolfGame } from './games/werewolf/WerewolfGame';

const NAV_ITEMS: { id: GameId; label: string }[] = [
  { id: 'lobby', label: '大厅' },
  { id: 'xiangqi', label: '中国象棋' },
  { id: 'gomoku', label: '五子棋' },
  { id: 'werewolf', label: '狼人杀' },
];

export default function App() {
  const [activeGame, setActiveGame] = useState<GameId>('lobby');
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() => loadLLMConfig());
  const [configOpen, setConfigOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [stats, setStats] = useState<PlatformStats>(() => loadStats());

  const llmReady = isLLMReady(llmConfig);

  const handleSaveLLMConfig = (next: LLMConfig) => {
    setLlmConfig(next);
    saveLLMConfig(next);
  };

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) {
      sound.playStoneClick(100);
    }
  };

  const refreshStats = useCallback(() => {
    setStats(loadStats());
  }, []);

  const handleResetStats = () => {
    setStats(resetAllStats());
  };

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-stone-800/90 bg-stone-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveGame('lobby')}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 group-hover:bg-amber-500/25 transition-colors">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif font-bold text-base text-stone-100 leading-none">
                弈境 · 智棋杀
              </div>
              <div className="text-[11px] text-stone-400 mt-1 hidden sm:block">
                纯前端双引擎 AI 桌游平台
              </div>
            </div>
          </button>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-stone-900/90 p-1 rounded-xl border border-stone-800">
            {NAV_ITEMS.map((item) => {
              const active = activeGame === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveGame(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? 'bg-amber-500 text-stone-950 font-semibold shadow'
                      : 'text-stone-400 hover:text-stone-100 hover:bg-stone-800/60'
                  }`}
                >
                  {item.id === 'lobby' && <Home className="w-3.5 h-3.5" />}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Sound Toggle + LLM Config */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? '开启音效' : '静音'}
              className="p-2 rounded-xl border border-stone-700/80 bg-stone-900 text-stone-300 hover:text-amber-300 hover:border-amber-500/50 transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-stone-500" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>

            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                llmReady
                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-950/70'
                  : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-500/60 hover:text-amber-200'
              }`}
            >
              {llmReady ? (
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className="hidden md:inline">
                {llmReady ? `大模型: ${llmConfig.model}` : '程序 AI · 配置大模型'}
              </span>
              <Settings2 className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeGame === 'lobby' && (
          <Lobby
            llmConfig={llmConfig}
            stats={stats}
            onSelectGame={setActiveGame}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onResetStats={handleResetStats}
          />
        )}
        {activeGame === 'xiangqi' && (
          <XiangqiGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'gomoku' && (
          <GomokuGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'werewolf' && (
          <WerewolfGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
      </main>

      {/* LLM Configuration Modal */}
      <LLMConfigModal
        isOpen={configOpen}
        config={llmConfig}
        onClose={() => setConfigOpen(false)}
        onSave={handleSaveLLMConfig}
      />
    </div>
  );
}
