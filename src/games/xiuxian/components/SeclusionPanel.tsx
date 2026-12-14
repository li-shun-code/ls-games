import React, { useState } from 'react';
import { Sparkles, Flame, ShieldCheck, Zap, Clock } from 'lucide-react';
import { LocationDef, OwnedPet, RealmDef } from '../types';
import { getPetById } from '../data/gameplay';
import { REALMS } from '../data/world';

interface SeclusionPanelProps {
  realm: RealmDef;
  exp: number;
  stamina: number;
  location: LocationDef;
  breakthroughBonus: number;
  inventory: Record<string, number>;
  activePet: OwnedPet | null;
  daoCompanionCount: number;
  onMeditate: (days: number, useJuliPill: boolean) => {
    expGained: number;
    eventTitle: string;
    eventDesc: string;
  };
  onBreakthrough: () => { success: boolean; message: string };
}

export const SeclusionPanel: React.FC<SeclusionPanelProps> = ({
  realm,
  exp,
  stamina,
  location,
  breakthroughBonus,
  inventory,
  activePet,
  daoCompanionCount,
  onMeditate,
  onBreakthrough,
}) => {
  const [days, setDays] = useState<1 | 3 | 7>(3);
  const [useJuliPill, setUseJuliPill] = useState(false);
  const [report, setReport] = useState<{ title: string; desc: string; tone: 'sky' | 'emerald' | 'rose' } | null>(null);

  const petDef = activePet ? getPetById(activePet.id) : null;
  const petSeclusionBonus = petDef?.seclusionBonus ?? 0;
  const petBreakBonus = activePet?.id === 'jade_tiger' ? 0.06 : 0;
  const companionBreakBonus = Math.min(0.15, daoCompanionCount * 0.05);
  const totalBreakRate = Math.min(
    0.98,
    realm.breakthroughRate + breakthroughBonus + petBreakBonus + companionBreakBonus
  );

  const canBreakthrough = exp >= realm.maxExp && realm.index < REALMS.length - 1;
  const juliCount = inventory['juli_pill'] || 0;

  const handleStartSeclusion = () => {
    const res = onMeditate(days, useJuliPill && juliCount > 0);
    setReport({
      title: res.eventTitle,
      desc: `${res.eventDesc}（共增进修为 +${res.expGained}，气血与灵力已调息回满）`,
      tone: 'sky',
    });
  };

  const handleTryBreak = () => {
    const res = onBreakthrough();
    setReport({
      title: res.success ? '渡劫破境成功！' : '破境受阻 · 心魔微动',
      desc: res.message,
      tone: res.success ? 'emerald' : 'rose',
    });
  };

  return (
    <div className="space-y-4">
      {/* Spiritual Vein & Realm Summary */}
      <div className="rounded-2xl border border-sky-400/25 bg-slate-900/80 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-base font-serif font-bold text-white">
              {realm.name} <span className="text-xs text-sky-300 font-normal">· {realm.titleReward}</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              当前闭关地：{location.name}（灵脉倍率 ×{location.qiBonus.toFixed(2)}）
              {petDef && petSeclusionBonus > 0 ? ` · ${petDef.name}护法 +${Math.round(petSeclusionBonus * 100)}%` : ''}
            </div>
          </div>
          <div className="text-right text-xs">
            <div className="text-sky-300 font-bold">
              修为 {exp} / {realm.maxExp}
            </div>
            <div className="text-slate-400">精力 {stamina}/100</div>
          </div>
        </div>
        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.round((exp / realm.maxExp) * 100))}%` }}
          />
        </div>
      </div>

      {/* Seclusion Controls */}
      <div className="rounded-2xl border border-white/10 bg-slate-950/75 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Clock className="w-4 h-4 text-sky-400" />
          选择闭关时长
        </div>
        <div className="grid grid-cols-3 gap-2">
          {([1, 3, 7] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`py-2.5 rounded-xl border text-xs font-bold transition-all ${
                days === d
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-slate-900/60 text-slate-400 hover:text-white'
              }`}
            >
              闭关 {d} 日
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/10 bg-slate-900/60 text-xs cursor-pointer">
          <span className="text-slate-200">
            辅以【聚灵丹】引气入体（收益 +65%，当前拥有 {juliCount} 枚）
          </span>
          <input
            type="checkbox"
            disabled={juliCount <= 0}
            checked={useJuliPill && juliCount > 0}
            onChange={(e) => setUseJuliPill(e.target.checked)}
            className="accent-sky-500 w-4 h-4"
          />
        </label>

        <button
          type="button"
          onClick={handleStartSeclusion}
          className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4" />
          入定闭关 {days} 日（同步回满气血灵力与精力）
        </button>
      </div>

      {/* Breakthrough Card */}
      <div className="rounded-2xl border border-amber-400/30 bg-slate-950/80 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-bold text-amber-200">
            <Zap className="w-4 h-4 text-amber-400" />
            渡劫突破 · 晋升下一重天
          </div>
          <span className="text-xs font-bold text-emerald-300">
            成功率 {Math.round(totalBreakRate * 100)}%
          </span>
        </div>
        <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
          <span>基础 {Math.round(realm.breakthroughRate * 100)}%</span>
          {breakthroughBonus > 0 && (
            <span className="text-amber-300">丹药/双修 +{Math.round(breakthroughBonus * 100)}%</span>
          )}
          {petBreakBonus > 0 && <span className="text-sky-300">灵宠护法 +6%</span>}
          {companionBreakBonus > 0 && (
            <span className="text-rose-300">道侣气运 +{Math.round(companionBreakBonus * 100)}%</span>
          )}
        </div>
        <button
          type="button"
          disabled={!canBreakthrough}
          onClick={handleTryBreak}
          className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all ${
            canBreakthrough
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          {canBreakthrough ? (
            <>
              <Flame className="w-4 h-4" />
              立刻渡劫突破至「{REALMS[realm.index + 1]?.name}」
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              {realm.index >= REALMS.length - 1
                ? '已达大乘飞升之境'
                : `修为需满 ${realm.maxExp} 方可渡劫（还差 ${Math.max(0, realm.maxExp - exp)}）`}
            </>
          )}
        </button>
      </div>

      {report && (
        <div
          className={`rounded-2xl border p-3.5 text-xs space-y-1 ${
            report.tone === 'emerald'
              ? 'border-emerald-400/40 bg-emerald-950/40 text-emerald-100'
              : report.tone === 'rose'
              ? 'border-rose-400/40 bg-rose-950/40 text-rose-100'
              : 'border-sky-400/40 bg-sky-950/40 text-sky-100'
          }`}
        >
          <div className="font-bold text-sm">{report.title}</div>
          <p className="leading-relaxed opacity-90">{report.desc}</p>
        </div>
      )}
    </div>
  );
};
