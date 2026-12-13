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
import { DouDizhuGame } from './games/doudizhu/DouDizhuGame';

const NAV_ITEMS: { id: GameId; label: string }[] = [
  { id: 'lobby', label: '大厅' },
  { id: 'xiangqi', label: '中国象棋' },
  { id: 'gomoku', label: '五子棋' },
  { id: 'werewolf', label: '狼人杀' },
  { id: 'doudizhu', label: '斗地主' },
];

export default function App() {
  const [activeGame, setActiveGame] = useState<GameId>('lobby');
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() => loadLLMConfig());
  const [configOpen, setConfigOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [stats, setStats] = useState<PlatformStats>(() => loadStats());

  const llmReady = isLLMReady(llmConfig);
  const isPlayingGame = activeGame !== 'lobby';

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
    <div
      className={`bg-stone-50 text-stone-900 flex flex-col ${
        isPlayingGame ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Compact White Top Navbar */}
      <header className="shrink-0 h-[52px] z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-full flex items-center justify-between gap-2">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveGame('lobby')}
            className="flex items-center gap-2 text-left group"
          >
            <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 group-hover:bg-amber-100 transition-colors">
              <Gamepad2 className="w-4 h-4" />
            </div>
            <div className="font-serif font-bold text-sm sm:text-base text-stone-900 leading-none">
              弈境 · 智棋杀
            </div>
          </button>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-0.5 bg-stone-100 p-1 rounded-xl border border-stone-200/80">
            {NAV_ITEMS.map((item) => {
              const active = activeGame === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveGame(item.id)}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? 'bg-white text-stone-900 font-semibold shadow-sm border border-stone-200/80'
                      : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  {item.id === 'lobby' && <Home className="w-3.5 h-3.5" />}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? '开启音效' : '静音'}
              className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-amber-600 hover:border-amber-300 transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-stone-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                llmReady
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-amber-300 hover:text-amber-700'
              }`}
            >
              {llmReady ? (
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Cpu className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span className="hidden md:inline">
                {llmReady ? `大模型: ${llmConfig.model}` : '配置大模型'}
              </span>
              <Settings2 className="w-3.5 h-3.5 opacity-75" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={isPlayingGame ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1'}>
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
        {activeGame === 'doudizhu' && (
          <DouDizhuGame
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
