import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Eye,
  Gift,
  RefreshCw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { sound } from '../../services/sound';
import { recordGameOutcome } from '../../services/stats';
import {
  CameraViewMode,
  ClawPhase,
  ClawSaveState,
  DOLL_CATALOG,
  DollTemplate,
  RARITY_STYLE,
} from './types';
import { ClawScene3D } from './ClawScene3D';

interface ClawMachineGameProps {
  onStatsUpdated?: () => void;
}

const SAVE_KEY = 'yijing_claw_machine_3d_v1';
const PLAY_COST = 2;

function loadClawSave(): ClawSaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ClawSaveState>;
      return {
        coins: typeof parsed.coins === 'number' ? parsed.coins : 30,
        totalCatches: parsed.totalCatches ?? 0,
        totalPlays: parsed.totalPlays ?? 0,
        luckyEnergy: parsed.luckyEnergy ?? 0,
        collection: parsed.collection ?? {},
      };
    }
  } catch {
    // ignore
  }
  return {
    coins: 30,
    totalCatches: 0,
    totalPlays: 0,
    luckyEnergy: 0,
    collection: {},
  };
}

export const ClawMachineGame: React.FC<ClawMachineGameProps> = ({ onStatsUpdated }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneCtrlRef = useRef<ClawScene3D | null>(null);

  const [save, setSave] = useState<ClawSaveState>(() => loadClawSave());
  const [phase, setPhase] = useState<ClawPhase>('idle');
  const [viewMode, setViewMode] = useState<CameraViewMode>('front');
  const [toast, setToast] = useState<string | null>(null);
  const [caughtModal, setCaughtModal] = useState<DollTemplate | null>(null);
  const [bookOpen, setBookOpen] = useState(false);

  const activeKeysRef = useRef<Set<string>>(new Set());
  const dpadDirRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });

  // Persist save state to browser localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      // ignore
    }
    sceneCtrlRef.current?.setGoldenGripVisual(save.luckyEnergy >= 100);
  }, [save]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const syncInputVector = useCallback(() => {
    let x = dpadDirRef.current.x;
    let z = dpadDirRef.current.z;
    const keys = activeKeysRef.current;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) z -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) z += 1;
    sceneCtrlRef.current?.setInputDirection(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z)));
  }, []);

  // Initialize Three.js 3D Claw Machine Scene
  useEffect(() => {
    if (!stageRef.current) return;
    const ctrl = new ClawScene3D(stageRef.current, {
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
      },
      onCatch: (doll) => {
        sound.playWin();
        recordGameOutcome('clawmachine', 'win');
        onStatsUpdated?.();
        setCaughtModal(doll);
        setSave((prev) => ({
          ...prev,
          coins: prev.coins + Math.max(2, Math.floor(doll.value / 4)),
          totalCatches: prev.totalCatches + 1,
          luckyEnergy: 0,
          collection: {
            ...prev.collection,
            [doll.id]: (prev.collection[doll.id] ?? 0) + 1,
          },
        }));
      },
      onMiss: (msg) => {
        sound.playStoneClick(-80);
        showToast(msg);
      },
    });

    ctrl.setGoldenGripVisual(save.luckyEnergy >= 100);
    sceneCtrlRef.current = ctrl;

    return () => {
      ctrl.dispose();
      sceneCtrlRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDrop = useCallback(() => {
    if (phase !== 'idle') return;
    if (save.coins < PLAY_COST) {
      showToast('游戏币不足！点击顶部「领币 +20」即可免费补充');
      return;
    }
    const isGolden = save.luckyEnergy >= 100;
    const started = sceneCtrlRef.current?.triggerDrop(isGolden);
    if (!started) return;

    sound.playStoneClick(180);
    setSave((prev) => ({
      ...prev,
      coins: prev.coins - PLAY_COST,
      totalPlays: prev.totalPlays + 1,
      luckyEnergy: isGolden ? 0 : Math.min(100, prev.luckyEnergy + 34),
    }));
  }, [phase, save.coins, save.luckyEnergy, showToast]);

  // Keyboard support (WASD / Arrow keys + Space to drop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        activeKeysRef.current.add(e.code);
        syncInputVector();
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleDrop();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (activeKeysRef.current.delete(e.code)) {
        syncInputVector();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [syncInputVector, handleDrop]);

  const handleViewChange = (mode: CameraViewMode) => {
    sound.playStoneClick(90);
    setViewMode(mode);
    sceneCtrlRef.current?.setViewMode(mode);
  };

  const handleRefillCoins = () => {
    sound.playDay();
    setSave((prev) => ({ ...prev, coins: prev.coins + 20 }));
    showToast('已免费补充 20 枚星梦游戏币！');
  };

  const handleRefreshDolls = () => {
    if (phase !== 'idle') return;
    sound.playPieceMove();
    sceneCtrlRef.current?.spawnDolls();
    showToast('已重新补货 15 只全新 3D 毛绒娃娃！');
  };

  const setDpad = (x: number, z: number) => {
    dpadDirRef.current = { x, z };
    syncInputVector();
  };

  const unlockedSpeciesCount = DOLL_CATALOG.filter((d) => (save.collection[d.id] ?? 0) > 0).length;
  const isGoldenReady = save.luckyEnergy >= 100;

  return (
    <div className="relative h-full w-full bg-sky-50 text-slate-900 flex flex-col overflow-hidden select-none">
      {/* Top Floating Arcade HUD (clears global Lobby & Mute buttons on left/right) */}
      <header className="shrink-0 pt-11 sm:pt-2.5 pb-2 px-2.5 sm:px-24 bg-white/90 backdrop-blur-md border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2 z-20 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            {save.coins} 币
          </span>
          {save.coins < 6 && (
            <button
              type="button"
              onClick={handleRefillCoins}
              className="px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm"
            >
              免费领币 +20
            </button>
          )}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-50 border border-sky-200 text-xs">
            <Zap className={`w-3.5 h-3.5 ${isGoldenReady ? 'text-amber-500 fill-amber-400' : 'text-sky-500'}`} />
            <span className="text-slate-600 font-medium">
              {isGoldenReady ? '满力金爪就绪！' : `幸运值 ${save.luckyEnergy}%`}
            </span>
            <div className="w-16 h-1.5 rounded-full bg-sky-200 overflow-hidden">
              <div
                className={`h-full transition-all ${isGoldenReady ? 'bg-amber-500' : 'bg-sky-500'}`}
                style={{ width: `${save.luckyEnergy}%` }}
              />
            </div>
          </div>
        </div>

        {/* Camera View Switcher & Collection */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-sky-100/80 p-0.5 rounded-xl border border-sky-200">
            {(
              [
                ['front', '正面'],
                ['side', '侧面'],
                ['top', '俯视'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => handleViewChange(m)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  viewMode === m
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:text-sky-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefreshDolls}
            disabled={phase !== 'idle'}
            title="重新摆满娃娃"
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-sky-200 bg-white text-slate-700 hover:bg-sky-50 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
            <span className="hidden md:inline">换一批</span>
          </button>

          <button
            type="button"
            onClick={() => setBookOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm"
          >
            <Gift className="w-3.5 h-3.5" />
            <span>图鉴 {unlockedSpeciesCount}/{DOLL_CATALOG.length}</span>
          </button>
        </div>
      </header>

      {/* Toast Message */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] px-4 py-2 rounded-2xl bg-slate-900/90 text-white text-xs sm:text-sm font-medium shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Main 3D WebGL Cabinet Viewport */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div ref={stageRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Subtle Hint Pill */}
        <div className="pointer-events-none absolute top-2.5 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 backdrop-blur border border-sky-200/80 text-[11px] font-medium text-slate-600 shadow-sm">
          <Eye className="w-3.5 h-3.5 text-sky-500" />
          <span>拖动屏幕可微调视角 · WASD/方向键移动 · 空格下爪</span>
        </div>

        {/* Golden Grip Floating Badge on Mobile */}
        {isGoldenReady && (
          <div className="pointer-events-none absolute top-2.5 right-3 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md animate-bounce">
            <Sparkles className="w-3.5 h-3.5" />
            满力金爪已激活！
          </div>
        )}
      </div>

      {/* Bottom Arcade Control Deck */}
      <footer className="shrink-0 bg-white/95 backdrop-blur-md border-t border-sky-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] z-20 shadow-[0_-4px_20px_rgba(14,165,233,0.08)]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-4">
          {/* Left: Tactile D-Pad Joystick */}
          <div className="grid grid-cols-3 gap-1.5 w-36 sm:w-40 shrink-0">
            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(0, -1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              disabled={phase !== 'idle'}
              className="h-11 rounded-xl bg-sky-100 hover:bg-sky-200 active:bg-sky-500 active:text-white text-sky-800 border border-sky-300 flex items-center justify-center shadow-sm disabled:opacity-40"
              aria-label="向后移动"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <div />

            <button
              type="button"
              onPointerDown={() => setDpad(-1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              disabled={phase !== 'idle'}
              className="h-11 rounded-xl bg-sky-100 hover:bg-sky-200 active:bg-sky-500 active:text-white text-sky-800 border border-sky-300 flex items-center justify-center shadow-sm disabled:opacity-40"
              aria-label="向左移动"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="h-11 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-[10px] font-bold text-sky-600">
              摇杆
            </div>
            <button
              type="button"
              onPointerDown={() => setDpad(1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              disabled={phase !== 'idle'}
              className="h-11 rounded-xl bg-sky-100 hover:bg-sky-200 active:bg-sky-500 active:text-white text-sky-800 border border-sky-300 flex items-center justify-center shadow-sm disabled:opacity-40"
              aria-label="向右移动"
            >
              <ArrowRight className="w-5 h-5" />
            </button>

            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(0, 1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              disabled={phase !== 'idle'}
              className="h-11 rounded-xl bg-sky-100 hover:bg-sky-200 active:bg-sky-500 active:text-white text-sky-800 border border-sky-300 flex items-center justify-center shadow-sm disabled:opacity-40"
              aria-label="向前移动"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <div />
          </div>

          {/* Center Status Info (Desktop/Tablet) */}
          <div className="hidden sm:flex flex-col items-center text-center gap-1 flex-1">
            <div className="text-xs font-bold text-slate-800">
              {phase === 'idle' && '移动天车对准心仪娃娃，按下右侧按钮下爪！'}
              {phase === 'dropping' && '机械爪正在下降...'}
              {phase === 'closing' && '三爪收紧抓取中...'}
              {phase === 'lifting' && '正在拉升，千万稳住！'}
              {phase === 'returning' && '正在运往左侧出物口...'}
              {phase === 'releasing' && '松爪落袋！'}
            </div>
            <div className="text-[11px] text-slate-500">
              累计抓获 <strong className="text-sky-700">{save.totalCatches}</strong> 只 · 抓到娃娃可返还游戏币
            </div>
          </div>

          {/* Right: Big Tactile Drop Claw Button */}
          <button
            type="button"
            onClick={handleDrop}
            disabled={phase !== 'idle'}
            className={`relative w-32 h-24 sm:w-36 sm:h-24 rounded-3xl font-black text-base shadow-lg transition-all active:scale-95 flex flex-col items-center justify-center gap-1 border-b-4 disabled:opacity-50 ${
              isGoldenReady
                ? 'bg-gradient-to-b from-amber-400 to-amber-500 border-amber-700 text-slate-950'
                : 'bg-gradient-to-b from-sky-500 to-sky-600 hover:from-sky-400 hover:to-sky-500 border-sky-800 text-white'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span>{phase === 'idle' ? '下爪抓取' : '抓取中...'}</span>
            <span className="text-[11px] font-semibold opacity-90">
              {isGoldenReady ? '满力金爪 · 2币' : `消耗 ${PLAY_COST} 币`}
            </span>
          </button>
        </div>
      </footer>

      {/* Catch Celebration Modal */}
      {caughtModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCaughtModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-sky-200 p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
              <Trophy className="w-3.5 h-3.5" />
              恭喜抓到娃娃！
            </div>

            <div
              className="mx-auto w-24 h-24 rounded-full flex items-center justify-center shadow-inner border-4 border-white ring-4 ring-sky-100"
              style={{
                background: `radial-gradient(circle at 30% 30%, #ffffff, ${caughtModal.primaryColor})`,
              }}
            >
              <Gift className="w-10 h-10" style={{ color: caughtModal.accentColor }} />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2">
                <h3 className="text-xl font-serif font-bold text-slate-900">{caughtModal.name}</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    RARITY_STYLE[caughtModal.rarity].badge
                  }`}
                >
                  {RARITY_STYLE[caughtModal.rarity].label}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed pt-1">{caughtModal.desc}</p>
            </div>

            <div className="text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-100 rounded-xl py-2">
              已收入娃娃图鉴 · 奖励 +{Math.max(2, Math.floor(caughtModal.value / 4))} 游戏币
            </div>

            <button
              type="button"
              onClick={() => setCaughtModal(null)}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-sm"
            >
              开心收下，继续抓！
            </button>
          </div>
        </div>
      )}

      {/* Collection Book Modal */}
      {bookOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setBookOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] rounded-3xl bg-white border border-sky-200 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-sky-100 bg-sky-50/70">
              <div className="flex items-center gap-2 font-serif font-bold text-base text-slate-900">
                <Gift className="w-4 h-4 text-sky-600" />
                星梦娃娃陈列柜 ({unlockedSpeciesCount}/{DOLL_CATALOG.length})
              </div>
              <button
                type="button"
                onClick={() => setBookOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DOLL_CATALOG.map((doll) => {
                const count = save.collection[doll.id] ?? 0;
                const unlocked = count > 0;
                return (
                  <div
                    key={doll.id}
                    className={`rounded-2xl p-3.5 border flex items-start gap-3 transition-all ${
                      unlocked
                        ? 'bg-white border-sky-200 shadow-sm'
                        : 'bg-slate-50 border-slate-200/80 opacity-70'
                    }`}
                  >
                    <div
                      className="w-12 h-12 rounded-2xl shrink-0 border-2 border-white shadow-sm flex items-center justify-center"
                      style={{
                        background: unlocked
                          ? `radial-gradient(circle at 30% 30%, #ffffff, ${doll.primaryColor})`
                          : '#e2e8f0',
                      }}
                    >
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: unlocked ? doll.accentColor : '#94a3b8' }}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {doll.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            RARITY_STYLE[doll.rarity].badge
                          }`}
                        >
                          {doll.rarity}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                        {doll.desc}
                      </p>
                      <div className="text-[11px] font-semibold text-sky-700">
                        {unlocked ? `已拥有 ×${count}` : '尚未抓获'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
