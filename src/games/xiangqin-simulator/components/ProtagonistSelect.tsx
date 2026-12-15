import React from 'react';
import { Briefcase, CalendarClock, Coins, Heart, Sparkles, UserCheck } from 'lucide-react';
import { PROTAGONIST_LIST } from '../data/protagonists';
import type { ProtagonistId } from '../types';

interface Props {
  onSelect: (id: ProtagonistId) => void;
  unlockedEndingsCount: number;
}

export const ProtagonistSelect: React.FC<Props> = ({ onSelect, unlockedEndingsCount }) => {
  return (
    <div className="min-h-screen w-full overflow-y-auto bg-gradient-to-b from-slate-50 via-sky-50/60 to-white px-4 py-6 text-slate-800 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-6xl">
        {/* 顶部标题区 */}
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
              <Sparkles className="h-3.5 w-3.5" />
              都市现实相亲 · 8 周春节脱单计划
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              相亲模拟器
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              十二月中旬，距离春节还有八周。从手机微信「新的朋友」自主筛选缘分，先线上聊出信任，再约去合适地点见面、见家长——在工作、存款与父母催婚之间，走出属于你的都市轻喜剧结局。
            </p>
          </div>
          {unlockedEndingsCount > 0 && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
              <Heart className="h-4 w-4 fill-emerald-500 text-emerald-500" />
              已解锁结局：{unlockedEndingsCount} / 11
            </div>
          )}
        </div>

        {/* 四位男主写实立绘选角卡片 */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {PROTAGONIST_LIST.map((p) => (
            <div
              key={p.id}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg sm:flex-row"
            >
              {/* 左侧男主写实立绘 */}
              <div className="relative flex h-56 shrink-0 items-end justify-center overflow-hidden bg-gradient-to-b from-sky-50 via-slate-50 to-slate-100 sm:h-auto sm:w-44">
                <img
                  src={p.portraitUrl}
                  alt={p.name}
                  className="h-full w-auto max-w-none object-contain object-bottom transition-transform duration-300 group-hover:scale-105"
                />
                <span
                  className={`absolute left-3 top-3 rounded-full bg-gradient-to-r ${p.accentColor} px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm`}
                >
                  {p.difficultyLabel}
                </span>
              </div>

              {/* 右侧人设与开局属性 */}
              <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{p.name}</h2>
                    <span className="text-xs font-medium text-sky-700">{p.education}</span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">{p.tag}</p>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-700">
                      <Coins className="h-3.5 w-3.5 text-amber-500" />
                      <span>存款 ¥{p.initialStats.savings.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-700">
                      <Briefcase className="h-3.5 w-3.5 text-sky-600" />
                      <span>月薪 ¥{p.initialStats.monthlySalary.toLocaleString()}</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600">
                    <span className="font-semibold text-slate-800">{p.mechanicTitle}：</span>
                    {p.mechanicSummary}
                  </p>
                  <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] text-slate-500">
                    “{p.openingHook}”
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                      情商 {p.initialStats.eq} · 幽默 {p.initialStats.humor} · 形象 {p.initialStats.style}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r ${p.accentColor} px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 active:scale-95`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    以他开局
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
