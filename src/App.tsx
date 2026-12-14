import React, { useState, useCallback } from 'react';
import {
  Gamepad2,
  Settings2,
  Sparkles,
  Cpu,
  Volume2,
  VolumeX,
  ArrowLeft,
  Mic,
  MicOff,
} from 'lucide-react';
import {
  LLMConfig,
  isLLMReady,
  loadLLMConfig,
  saveLLMConfig,
} from './services/llm';
import {
  TTSConfig,
  loadTTSConfig,
  saveTTSConfig,
  stopTTS,
} from './lib/tts';
import { sound } from './services/sound';
import { PlatformStats, loadStats, resetAllStats } from './services/stats';
import { LLMConfigModal } from './components/LLMConfigModal';
import { TTSConfigModal } from './components/TTSConfigModal';
import { GameId, Lobby } from './components/Lobby';
import { GomokuGame } from './games/gomoku/GomokuGame';
import { XiangqiGame } from './games/xiangqi/XiangqiGame';
import { WerewolfGame } from './games/werewolf/WerewolfGame';
import { DouDizhuGame } from './games/doudizhu/DouDizhuGame';
import { SplendorGame } from './games/splendor/SplendorGame';
import { CodenamesGame } from './games/codenames/CodenamesGame';
import { AvalonGame } from './games/avalon/AvalonGame';
import { RummikubGame } from './games/rummikub/RummikubGame';
import { LoveLetterGame } from './games/loveletter/LoveLetterGame';
import { XiuxianGame } from './games/xiuxian/XiuxianGame';
import { ClawMachineGame } from './games/clawmachine/ClawMachineGame';

export default function App() {
  const [activeGame, setActiveGame] = useState<GameId>('lobby');
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() => loadLLMConfig());
  const [ttsConfig, setTtsConfig] = useState<TTSConfig>(() => loadTTSConfig());
  const [configOpen, setConfigOpen] = useState(false);
  const [ttsConfigOpen, setTtsConfigOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [stats, setStats] = useState<PlatformStats>(() => loadStats());

  const llmReady = isLLMReady(llmConfig);
  const isPlayingGame = activeGame !== 'lobby';

  const handleSaveLLMConfig = (next: LLMConfig) => {
    setLlmConfig(next);
    saveLLMConfig(next);
  };

  const handleSaveTTSConfig = (next: TTSConfig) => {
    setTtsConfig(next);
    saveTTSConfig(next);
  };

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
    if (nextMuted) {
      stopTTS();
    } else {
      sound.playStoneClick(100);
    }
  };

  const handleExitGame = () => {
    stopTTS();
    setActiveGame('lobby');
  };

  const refreshStats = useCallback(() => {
    setStats(loadStats());
  }, []);

  const handleResetStats = () => {
    setStats(resetAllStats());
  };

  return (
    <div
      className={`text-stone-900 flex flex-col touch-manipulation overscroll-none ${
        isPlayingGame
          ? 'h-[100dvh] w-full overflow-hidden bg-white'
          : 'min-h-[100dvh] bg-stone-50'
      }`}
    >
      {/* Top Navbar: ONLY shown in Lobby so gameplay is 100% distraction-free */}
      {!isPlayingGame && (
        <header className="shrink-0 h-[58px] z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-4 h-full flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-600">
                <Gamepad2 className="w-5 h-5 sm:w-4 sm:h-4" />
              </div>
              <div className="font-serif font-bold text-base text-stone-900 leading-none">
                弈境 · 智棋杀
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                title={muted ? '开启音效与语音' : '静音'}
                className="p-2.5 sm:p-2 rounded-xl sm:rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-amber-600 hover:border-amber-300 transition-colors"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-stone-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-600" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setTtsConfigOpen(true)}
                title="配置语音播报 (TTS)"
                className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-medium border transition-colors ${
                  ttsConfig.enabled
                    ? 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
                    : 'border-stone-200 bg-white text-stone-500 hover:border-stone-300 hover:text-stone-700'
                }`}
              >
                {ttsConfig.enabled ? (
                  <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-600" />
                ) : (
                  <MicOff className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-stone-400" />
                )}
                <span className="hidden sm:inline">
                  {ttsConfig.enabled ? '语音: 开' : '语音: 关'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-xs font-medium border transition-colors ${
                  llmReady
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-amber-300 hover:text-amber-700'
                }`}
              >
                {llmReady ? (
                  <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                ) : (
                  <Cpu className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600" />
                )}
                <span className="hidden sm:inline">
                  {llmReady ? `大模型: ${llmConfig.model}` : '配置大模型'}
                </span>
                <Settings2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 opacity-75" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Minimal Floating Exit & Sound Controls in Game Mode */}
      {isPlayingGame && (
        <>
          <button
            type="button"
            onClick={handleExitGame}
            title="返回大厅"
            className="fixed top-2 left-2.5 sm:top-3 sm:left-3 z-30 inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-full text-xs font-semibold bg-white/90 backdrop-blur-md border border-stone-200/90 text-stone-700 hover:text-stone-900 hover:border-stone-300 shadow-sm transition-all"
          >
            <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span>大厅</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? '开启音效' : '静音'}
            className="fixed top-2 right-2.5 sm:top-3 sm:right-3 z-30 p-2.5 sm:p-2 rounded-full bg-white/90 backdrop-blur-md border border-stone-200/90 text-stone-600 hover:text-amber-600 hover:border-amber-300 shadow-sm transition-all"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-stone-400" />
            ) : (
              <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600" />
            )}
          </button>
        </>
      )}

      {/* Main Content */}
      <main className={isPlayingGame ? 'flex-1 h-full w-full min-h-0 overflow-hidden' : 'flex-1'}>
        {activeGame === 'lobby' && (
          <Lobby
            llmConfig={llmConfig}
            stats={stats}
            onSelectGame={setActiveGame}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onResetStats={handleResetStats}
          />
        )}
        {activeGame === 'clawmachine' && (
          <ClawMachineGame onStatsUpdated={refreshStats} />
        )}
        {activeGame === 'xiuxian' && (
          <XiuxianGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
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
        {activeGame === 'splendor' && (
          <SplendorGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'codenames' && (
          <CodenamesGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'avalon' && (
          <AvalonGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'rummikub' && (
          <RummikubGame
            llmConfig={llmConfig}
            onOpenLLMConfig={() => setConfigOpen(true)}
            onStatsUpdated={refreshStats}
          />
        )}
        {activeGame === 'loveletter' && (
          <LoveLetterGame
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

      {/* TTS Configuration Modal */}
      <TTSConfigModal
        isOpen={ttsConfigOpen}
        config={ttsConfig}
        onClose={() => setTtsConfigOpen(false)}
        onSave={handleSaveTTSConfig}
      />
    </div>
  );
}
