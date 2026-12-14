import React from 'react';
import { PawPrint, Sparkles, Check, ArrowUpCircle } from 'lucide-react';
import { OwnedPet } from '../types';
import { SPIRIT_PETS } from '../data/gameplay';

interface SpiritPetPanelProps {
  pets: OwnedPet[];
  activePetId: string | null;
  spiritStones: number;
  inventory: Record<string, number>;
  onAdoptPet: (petId: string) => void;
  onSetActivePet: (petId: string) => void;
  onFeedPet: (petId: string, itemId: 'spirit_grass' | 'demon_core') => void;
}

export const SpiritPetPanel: React.FC<SpiritPetPanelProps> = ({
  pets,
  activePetId,
  spiritStones,
  inventory,
  onAdoptPet,
  onSetActivePet,
  onFeedPet,
}) => {
  const grassCount = inventory['spirit_grass'] || 0;
  const coreCount = inventory['demon_core'] || 0;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-sky-400/25 bg-slate-900/80 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-serif font-bold text-white">
            <PawPrint className="w-4 h-4 text-sky-400" />
            <span>青冥灵兽阁 · 真实世界灵宠契约</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            出战灵宠将在回合制战斗中释放专属绝技，并提供闭关/采药/突破被动加持
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-white/10 text-emerald-300">
            青灵草 ×{grassCount}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-white/10 text-amber-300">
            妖兽内丹 ×{coreCount}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {SPIRIT_PETS.map((pet) => {
          const owned = pets.find((p) => p.id === pet.id);
          const isActive = activePetId === pet.id;

          return (
            <div
              key={pet.id}
              className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                isActive
                  ? 'border-sky-400 bg-sky-950/40 shadow-lg'
                  : 'border-white/10 bg-slate-900/75'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-20 h-20 rounded-2xl bg-slate-950/70 border border-white/10 p-1.5 shrink-0 flex items-center justify-center">
                  <img
                    src={pet.imagePath}
                    alt={pet.name}
                    className="w-full h-full object-contain drop-shadow-md"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-serif font-bold text-sm text-white">
                      {pet.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                      {pet.rarity}
                    </span>
                    {owned && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30">
                        Lv.{owned.level}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-sky-200/90">
                    绝技：{pet.combatSkillName}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {pet.passiveDesc}
                  </p>
                </div>
              </div>

              {owned ? (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>成长经验 {owned.exp} / {owned.level * 50}</span>
                    <span>羁绊 {owned.bond}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSetActivePet(pet.id)}
                      className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 ${
                        isActive
                          ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                          : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> 出战中
                        </>
                      ) : (
                        '设为出战'
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={grassCount <= 0}
                      onClick={() => onFeedPet(pet.id, 'spirit_grass')}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-emerald-400/30 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40"
                    >
                      喂灵草
                    </button>
                    <button
                      type="button"
                      disabled={coreCount <= 0}
                      onClick={() => onFeedPet(pet.id, 'demon_core')}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-amber-400/30 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 inline-flex items-center gap-0.5"
                    >
                      <ArrowUpCircle className="w-3 h-3" />
                      喂妖核
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={spiritStones < pet.adoptPrice}
                  onClick={() => onAdoptPet(pet.id)}
                  className={`w-full py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    spiritStones >= pet.adoptPrice
                      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  契约收服（{pet.adoptPrice} 灵石）
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
