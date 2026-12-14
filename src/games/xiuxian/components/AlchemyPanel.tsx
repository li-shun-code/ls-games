import React, { useState } from 'react';
import { Flame, Sparkles, Leaf, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AlchemyRecipe, PillGrade } from '../types';
import { ALCHEMY_RECIPES } from '../data/gameplay';
import { getItemById } from '../data/world';
import { sound } from '../../../services/sound';

interface AlchemyPanelProps {
  alchemyLevel: number;
  alchemyExp: number;
  inventory: Record<string, number>;
  onCraftComplete: (result: {
    recipe: AlchemyRecipe;
    grade: PillGrade;
    yieldCount: number;
    alchemyExpGain: number;
  }) => void;
  onForageHerbs: () => void;
}

export const AlchemyPanel: React.FC<AlchemyPanelProps> = ({
  alchemyLevel,
  alchemyExp,
  inventory,
  onCraftComplete,
  onForageHerbs,
}) => {
  const [selectedId, setSelectedId] = useState<string>(ALCHEMY_RECIPES[0].id);
  const [brewing, setBrewing] = useState(false);
  const [step, setStep] = useState(0); // 0..3
  const [heat, setHeat] = useState(35);
  const [lastResult, setLastResult] = useState<{
    pillName: string;
    grade: PillGrade;
    count: number;
    note: string;
  } | null>(null);

  const recipe =
    ALCHEMY_RECIPES.find((r) => r.id === selectedId) ?? ALCHEMY_RECIPES[0];

  const hasEnough = Object.entries(recipe.ingredients).every(
    ([id, need]) => (inventory[id] || 0) >= need
  );

  const startBrewing = () => {
    if (!hasEnough) return;
    setLastResult(null);
    setBrewing(true);
    setStep(1);
    setHeat(32 + Math.floor(Math.random() * 14));
    sound.playStoneClick(110);
  };

  const adjustFire = (mode: 'low' | 'high' | 'stabilize') => {
    if (!brewing) return;
    const jitter = Math.floor(Math.random() * 7) - 3;
    let nextHeat = heat;
    if (mode === 'low') nextHeat = Math.max(10, heat - 14 + jitter);
    else if (mode === 'high') nextHeat = Math.min(100, heat + 19 + jitter);
    else nextHeat = Math.max(10, Math.min(100, heat + Math.round((recipe.idealHeatMin + recipe.idealHeatMax) / 2 - heat) * 0.35 + jitter));

    nextHeat = Math.round(nextHeat);
    setHeat(nextHeat);
    sound.playStoneClick(mode === 'high' ? 140 : 95);

    if (step >= 3) {
      finishBrewing(nextHeat);
    } else {
      setStep((s) => s + 1);
    }
  };

  const finishBrewing = (finalHeat: number) => {
    const mid = (recipe.idealHeatMin + recipe.idealHeatMax) / 2;
    const inBand = finalHeat >= recipe.idealHeatMin && finalHeat <= recipe.idealHeatMax;
    const dist = Math.abs(finalHeat - mid);

    let grade: PillGrade = '下品';
    let yieldCount = 1;
    let note = '火候稍有偏差，幸好稳住炉鼎，炼成下品灵丹 1 枚。';

    if (inBand && dist <= 6) {
      grade = '极品';
      yieldCount = 2;
      note = '炉火纯青、丹纹圆满！一次凝出【极品】灵丹 2 枚！';
    } else if (inBand) {
      grade = '上品';
      yieldCount = 2;
      note = '火候恰到好处，清香四溢，成丹【上品】2 枚！';
    } else if (dist <= 20) {
      grade = '中品';
      yieldCount = 1;
      note = '灵气融合尚可，炼成【中品】灵丹 1 枚。';
    }

    setBrewing(false);
    setStep(0);
    setLastResult({
      pillName: recipe.name,
      grade,
      count: yieldCount,
      note,
    });
    onCraftComplete({
      recipe,
      grade,
      yieldCount,
      alchemyExpGain: recipe.expReward + (grade === '极品' ? 20 : grade === '上品' ? 10 : 0),
    });
  };

  const herbs = ['spirit_grass', 'frost_dew', 'crimson_lotus', 'demon_core', 'star_essence'];

  return (
    <div className="space-y-4">
      {/* Header & Herb Stock */}
      <div className="rounded-2xl border border-sky-400/25 bg-slate-900/80 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-serif font-bold text-white">
            <Flame className="w-4 h-4 text-amber-400" />
            <span>丹霞青铜丹鼎 · 炼丹 Lv.{alchemyLevel}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            丹道经验 {alchemyExp} · 控火入黄金区间可双倍出丹
          </div>
        </div>
        <button
          type="button"
          onClick={onForageHerbs}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
        >
          <Leaf className="w-3.5 h-3.5" />
          山野采药 (-10精力)
        </button>
      </div>

      {/* Herb Inventory Pills */}
      <div className="flex flex-wrap gap-1.5">
        {herbs.map((hid) => {
          const item = getItemById(hid);
          return (
            <span
              key={hid}
              className="px-2.5 py-1 rounded-full bg-slate-900 border border-white/10 text-[11px] text-slate-200"
            >
              {item?.name}：<strong className="text-emerald-300">{inventory[hid] || 0}</strong>
            </span>
          );
        })}
      </div>

      {/* Recipe Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ALCHEMY_RECIPES.map((r) => {
          const active = r.id === recipe.id;
          const ok = Object.entries(r.ingredients).every(
            ([id, need]) => (inventory[id] || 0) >= need
          );
          return (
            <button
              key={r.id}
              type="button"
              disabled={brewing}
              onClick={() => {
                setSelectedId(r.id);
                setLastResult(null);
              }}
              className={`text-left rounded-2xl border p-3 transition-all ${
                active
                  ? 'border-sky-400 bg-sky-950/50 shadow-md'
                  : 'border-white/10 bg-slate-900/60 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-white">{r.name}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  {r.tier}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{r.desc}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(r.ingredients).map(([id, need]) => {
                  const own = inventory[id] || 0;
                  return (
                    <span
                      key={id}
                      className={`text-[10px] px-2 py-0.5 rounded-md border ${
                        own >= need
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-950/60 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {getItemById(id)?.name} {own}/{need}
                    </span>
                  );
                })}
                {!ok && (
                  <span className="text-[10px] text-rose-300 ml-auto">药材不足</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Furnace Heat Control */}
      <div className="rounded-2xl border border-amber-400/30 bg-slate-950/80 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-amber-200">
            目标丹方：{recipe.name}（最佳炉温 {recipe.idealHeatMin}° ~ {recipe.idealHeatMax}°）
          </span>
          <span className="text-slate-300">
            当前炉温：<strong className="text-amber-300">{heat}°</strong>
          </span>
        </div>

        {/* Visual Heat Bar with Golden Sweet Spot */}
        <div className="relative h-5 rounded-full bg-slate-800 overflow-hidden border border-white/10">
          {/* Sweet spot */}
          <div
            className="absolute top-0 bottom-0 bg-emerald-500/35 border-x-2 border-emerald-300"
            style={{
              left: `${recipe.idealHeatMin}%`,
              width: `${recipe.idealHeatMax - recipe.idealHeatMin}%`,
            }}
          />
          {/* Current Heat Indicator */}
          <div
            className="absolute top-0.5 bottom-0.5 w-3 rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)] transition-all duration-300"
            style={{ left: `calc(${Math.min(96, Math.max(2, heat))}% - 6px)` }}
          />
        </div>

        {!brewing ? (
          <button
            type="button"
            disabled={!hasEnough}
            onClick={startBrewing}
            className={`w-full py-2.5 rounded-xl text-sm font-bold transition-colors ${
              hasEnough
                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {hasEnough ? `投入药材 · 开炉炼制「${recipe.name}」` : '药材不足（可点击上方「山野采药」或前往坊市购买）'}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-sky-200 text-center">
              控火阶段 <strong>{step} / 3</strong> — 请调整炉火，使指针落入绿色黄金区间！
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => adjustFire('low')}
                className="py-2.5 rounded-xl bg-sky-900/70 hover:bg-sky-800 border border-sky-400/40 text-sky-100 text-xs font-bold"
              >
                文火降温 (-14°)
              </button>
              <button
                type="button"
                onClick={() => adjustFire('stabilize')}
                className="py-2.5 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-400/40 text-emerald-100 text-xs font-bold"
              >
                灵力稳炉 (微调)
              </button>
              <button
                type="button"
                onClick={() => adjustFire('high')}
                className="py-2.5 rounded-xl bg-amber-600/80 hover:bg-amber-500 border border-amber-300/50 text-white text-xs font-bold"
              >
                武火升温 (+19°)
              </button>
            </div>
          </div>
        )}

        {lastResult && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-3 flex items-start gap-2 text-xs text-emerald-100">
            {lastResult.grade === '下品' ? (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                成丹：【{lastResult.grade}】{lastResult.pillName} ×{lastResult.count}
              </div>
              <div className="text-slate-300 mt-0.5">{lastResult.note}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
