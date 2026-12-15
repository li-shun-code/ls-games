import { Briefcase, Flame, Home, Sparkles, X } from 'lucide-react';
import { PROTAGONISTS } from '../data/protagonists';
import { useXiangqinStore } from '../store/useXiangqinStore';

interface WeekdayPanelProps {
  open: boolean;
  onClose: () => void;
}

const HOUSING_NAMES: Record<number, string> = {
  1: '合租单间',
  2: '精致一居室',
  3: '江景两居室（适合同居）',
  4: '市中心精装婚房',
};

export function WeekdayPanel({ open, onClose }: WeekdayPanelProps) {
  const { protagonistId, week, stats, selectWorkweekStrategy, upgradeHousing } =
    useXiangqinStore();

  if (!open) return null;

  const proto = PROTAGONISTS[protagonistId];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/90 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-white">
              工作日策略与自我提升 · 第{week}周
            </h2>
            <p className="text-xs text-white/60">
              {proto.name}（{proto.jobTitle}）｜ {proto.mechanicTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => { selectWorkweekStrategy('balanced'); onClose(); }}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-sky-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">稳健通勤</div>
              <div className="mt-0.5 text-xs text-white/65">稳拿周薪、消耗适中，推进至周三晚间自由时段</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { selectWorkweekStrategy('overtime'); onClose(); }}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-amber-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">年底冲刺加班</div>
              <div className="mt-0.5 text-xs text-white/65">多赚绩效奖金与洞察，精力消耗较大</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { selectWorkweekStrategy('afterwork_social'); onClose(); }}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-emerald-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">下班社交自我提升</div>
              <div className="mt-0.5 text-xs text-white/65">提升情商、形象与幽默感，为周末约会做准备</div>
            </div>
          </button>

          <button
            type="button"
            onClick={upgradeHousing}
            className="flex items-start gap-3 rounded-2xl border border-sky-400/35 bg-sky-950/25 p-3.5 text-left hover:border-sky-300 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Home className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-sky-200">
                居住升级（当前：{HOUSING_NAMES[stats.housingTier]}）
              </div>
              <div className="mt-0.5 text-xs text-white/65">
                {stats.housingTier >= 4
                  ? '已购入精装婚房！'
                  : `升级下一档居住条件（¥${({ 1: 6000, 2: 15000, 3: 45000 }[stats.housingTier] ?? 0).toLocaleString()}）`}
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
