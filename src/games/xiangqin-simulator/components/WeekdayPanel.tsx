import { Briefcase, Coffee, Dices, Flame, Home, Sparkles, TrendingUp, X } from 'lucide-react';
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
  const { protagonistId, week, weekday, stats, performWeekdayAction, upgradeHousing } =
    useXiangqinStore();

  if (!open) return null;

  const proto = PROTAGONISTS[protagonistId];
  const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl">
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/90 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-white">
              职场打拼与自我提升 · 第{week}周 {dayNames[(weekday - 1) % 7]}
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

        {/* 核心数值条 */}
        <div className="grid grid-cols-3 gap-2 border-b border-white/10 bg-slate-900/40 px-5 py-3 text-xs sm:grid-cols-6">
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">可用存款</div>
            <div className="font-bold text-amber-300">¥{stats.savings.toLocaleString()}</div>
          </div>
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">精力</div>
            <div className="font-bold text-emerald-300">{stats.energy}/100</div>
          </div>
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">情商 EQ</div>
            <div className="font-bold text-sky-300">{stats.eq}</div>
          </div>
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">幽默</div>
            <div className="font-bold text-sky-300">{stats.humor}</div>
          </div>
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">洞察</div>
            <div className="font-bold text-sky-300">{stats.insight}</div>
          </div>
          <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
            <div className="text-[10px] text-white/50">形象</div>
            <div className="font-bold text-sky-300">{stats.style}</div>
          </div>
        </div>

        {/* 操作网格 */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => performWeekdayAction('work')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-sky-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">踏实上班（-20 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">
                稳健入账日薪约 ¥{Math.round(stats.monthlySalary / 22).toLocaleString()}，推进 1 天
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('overtime')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-amber-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">狠命 996 加班（-35 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">
                多赚绩效 ¥{Math.round(stats.monthlySalary / 14 + 350).toLocaleString()}，洞察 +1
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('sideGig')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-emerald-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">接外包副业（-25 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">
                稳定赚取 ¥{(650 + stats.eq * 120).toLocaleString()}（随情商提升）
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('freelanceRisk')}
            className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-950/20 p-3.5 text-left hover:border-amber-300 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Dices className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-amber-200">高风险大额商单（-30 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">
                62% 概率大赚 ¥{(8500 + stats.humor * 800).toLocaleString()}，38% 概率被甲方坑 ¥1,800
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('studyEq')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-sky-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">沟通情商复盘（-¥200 / -20 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">情商 +1、幽默 +1，解锁高情商选项</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('gymStyle')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-sky-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
              <Coffee className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">健身穿搭形象（-¥450 / -20 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">形象 +1，约会初印象更稳</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => performWeekdayAction('rest')}
            className="flex items-start gap-3 rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 text-left hover:border-emerald-400 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Coffee className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">调休躺平睡觉（+45 精力）</div>
              <div className="mt-0.5 text-xs text-white/65">恢复精力，顺便推进 1 天</div>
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
