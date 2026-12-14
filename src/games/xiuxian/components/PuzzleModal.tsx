import React, { useState } from 'react';
import { Compass, HelpCircle, RotateCcw, CheckCircle2, X, Sparkles } from 'lucide-react';
import { PuzzleDef } from '../types';
import { getItemById, getLocationById } from '../data/world';
import { sound } from '../../../services/sound';

interface PuzzleModalProps {
  puzzle: PuzzleDef;
  onSolved: (puzzle: PuzzleDef) => void;
  onClose: () => void;
}

export const PuzzleModal: React.FC<PuzzleModalProps> = ({
  puzzle,
  onSolved,
  onClose,
}) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);

  const loc = getLocationById(puzzle.location);

  const handlePick = (symId: string) => {
    if (solved) return;
    if (selected.includes(symId)) return;
    setErrorMsg(null);
    const next = [...selected, symId];
    setSelected(next);
    sound.playStoneClick(120 + next.length * 15);

    if (next.length === puzzle.solution.length) {
      const ok = puzzle.solution.every((s, idx) => next[idx] === s);
      if (ok) {
        setSolved(true);
        sound.playStoneClick(180);
      } else {
        setErrorMsg('阵纹灵力相冲！请细读石碑铭文，点击重置后重新点亮阵眼。');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full max-w-xl rounded-3xl border border-sky-400/35 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {/* Top Real-World Location Header */}
        <div className="relative h-32 overflow-hidden">
          <img
            src={loc.bgPath}
            alt={loc.name}
            className="absolute inset-0 w-full h-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-950/45 to-slate-950/50" />
          <div className="relative z-10 h-full p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 border border-sky-400/30 text-xs font-semibold text-sky-200">
                <Compass className="w-3.5 h-3.5" />
                古阵解密 · {puzzle.subtitle}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full bg-slate-950/70 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-serif font-bold text-lg text-white drop-shadow">
              {puzzle.title}
            </h3>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            {puzzle.storyPrompt}
          </p>

          {/* Poetic Daoist Stone Tablet Clue */}
          <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 p-3.5 text-xs text-amber-100 leading-relaxed font-serif">
            {puzzle.clueText}
          </div>

          {/* Current Sequence Slots */}
          <div className="flex items-center justify-center gap-2">
            {puzzle.solution.map((_, idx) => {
              const chosenId = selected[idx];
              const sym = puzzle.symbols.find((s) => s.id === chosenId);
              return (
                <div
                  key={idx}
                  className={`w-16 h-14 rounded-2xl border-2 flex flex-col items-center justify-center transition-all ${
                    sym
                      ? solved
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                        : 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-dashed border-slate-600 bg-slate-950/60 text-slate-500'
                  }`}
                >
                  <span className="text-[10px] opacity-70">第{idx + 1}位</span>
                  <span className="font-serif font-bold text-sm">
                    {sym ? sym.label : '空'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Clickable Array Stones */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {puzzle.symbols.map((sym) => {
              const used = selected.includes(sym.id);
              return (
                <button
                  key={sym.id}
                  type="button"
                  disabled={used || solved}
                  onClick={() => handlePick(sym.id)}
                  className={`rounded-2xl border p-3 text-center transition-all ${
                    used
                      ? 'border-sky-500/40 bg-sky-950/40 opacity-50 cursor-not-allowed'
                      : 'border-white/15 bg-slate-800/80 hover:border-sky-400 hover:bg-sky-900/40'
                  }`}
                >
                  <div className="font-serif font-bold text-base text-white">
                    {sym.label}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{sym.sub}</div>
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <div className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/35 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}

          {showHint && !solved && (
            <div className="text-xs text-sky-200 bg-sky-950/50 border border-sky-400/30 rounded-xl px-3 py-2">
              {puzzle.hintText}
            </div>
          )}

          {solved ? (
            <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/45 p-4 text-center space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-emerald-300 font-serif font-bold text-base">
                <CheckCircle2 className="w-5 h-5" />
                古阵轰然破解 · 秘宝现世！
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-200">
                  修为 +{puzzle.rewardExp}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200">
                  灵石 +{puzzle.rewardStones}
                </span>
                {puzzle.rewardItems.map((it) => (
                  <span
                    key={it.id}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200"
                  >
                    {getItemById(it.id)?.name} ×{it.count}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSolved(puzzle)}
                className="px-6 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                收下机缘 · 推进剧情
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {showHint ? '隐藏提示' : '查看破阵提示'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected([]);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置阵眼
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
