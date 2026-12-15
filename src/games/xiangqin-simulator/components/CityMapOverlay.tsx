import React, { useState } from 'react';
import {
  Building2,
  CalendarHeart,
  Clock,
  Coffee,
  Home,
  MapPin,
  Sparkles,
  Train,
  X,
} from 'lucide-react';
import {
  CITY_DISTRICTS,
  CITY_LOCATION_LIST,
  type CityDistrictId,
} from '../data/cityMap';
import { HEROINES } from '../data/heroines';
import { formatSlotClock } from '../engine/scheduleEngine';
import { useXiangqinStore } from '../store/useXiangqinStore';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const CityMapOverlay: React.FC<Props> = ({ open, onClose }) => {
  const [activeDistrict, setActiveDistrict] = useState<CityDistrictId | 'all'>('all');

  const week = useXiangqinStore((s) => s.week);
  const timeSlot = useXiangqinStore((s) => s.timeSlot);
  const stats = useXiangqinStore((s) => s.stats);
  const appointments = useXiangqinStore((s) => s.appointments);
  const performCityAction = useXiangqinStore((s) => s.performCityAction);
  const attendAppointment = useXiangqinStore((s) => s.attendAppointment);
  const upgradeHousing = useXiangqinStore((s) => s.upgradeHousing);

  if (!open) return null;

  const activeAppointments = appointments.filter((a) => a.status === 'scheduled');
  const visibleLocations =
    activeDistrict === 'all'
      ? CITY_LOCATION_LIST
      : CITY_LOCATION_LIST.filter((loc) => loc.district === activeDistrict);

  const housingNames: Record<number, string> = {
    1: '合租单间',
    2: '精致一居室',
    3: '江景两居室',
    4: '市中心婚房',
  };
  const nextHouseCost: Record<number, number> = { 1: 6000, 2: 15000, 3: 45000 };

  const districtIcon = (id: CityDistrictId) => {
    if (id === 'living') return <Building2 className="h-3.5 w-3.5" />;
    if (id === 'dating') return <Coffee className="h-3.5 w-3.5" />;
    return <Train className="h-3.5 w-3.5" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:p-4">
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-slate-50 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:border sm:border-slate-200">
        {/* 顶部栏 */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">都市生活与约会指南</h2>
              <p className="text-xs text-slate-500">
                当前时段：<span className="font-semibold text-sky-700">{formatSlotClock(week, timeSlot)}</span>
                {' · '}存款 ¥{stats.savings.toLocaleString()} · 精力 {stats.energy}/100
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label="关闭城市指南"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 待赴约高亮条 */}
        {activeAppointments.length > 0 && (
          <div className="shrink-0 border-b border-rose-200 bg-rose-50/90 px-4 py-2.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-rose-800">
              <CalendarHeart className="h-4 w-4 shrink-0 text-rose-600" />
              <span className="font-bold">你的待赴约行程：</span>
              {activeAppointments.map((apt) => {
                const isNow = apt.week === week && apt.slot === timeSlot;
                const h = HEROINES[apt.heroineId];
                return (
                  <span
                    key={apt.id}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${
                      isNow
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'border border-rose-200 bg-white text-rose-700'
                    }`}
                  >
                    {h.name} · {formatSlotClock(apt.week, apt.slot)}
                    {isNow && '（就是现在！）'}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 分区筛选 Tab */}
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveDistrict('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              activeDistrict === 'all'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            全部地点（{CITY_LOCATION_LIST.length}）
          </button>
          {CITY_DISTRICTS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setActiveDistrict(d.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeDistrict === d.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {districtIcon(d.id)}
              {d.title}
            </button>
          ))}
        </div>

        {/* 响应式实景卡片网格 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {timeSlot === 'workweek' && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              <Clock className="mr-1.5 inline h-3.5 w-3.5" />
              当前为<strong>工作日（周一~周五）</strong>，请先在主界面选择本周工作策略（稳健/冲绩效/下班社交）后，即可在周三晚及周末前往以下地点赴约或行动。
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleLocations.map((loc) => {
              const aptHere = activeAppointments.find((a) => a.locationId === loc.id);
              const isAptNow = aptHere && aptHere.week === week && aptHere.slot === timeSlot;
              const aptHeroine = aptHere ? HEROINES[aptHere.heroineId] : null;

              return (
                <div
                  key={loc.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-md ${
                    isAptNow
                      ? 'border-rose-400 ring-2 ring-rose-200'
                      : aptHere
                        ? 'border-sky-300'
                        : 'border-slate-200'
                  }`}
                >
                  {/* 实景头图 */}
                  <div className="relative h-32 w-full overflow-hidden bg-slate-200">
                    <img
                      src={loc.bgUrl}
                      alt={loc.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
                    <span className="absolute left-3 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 backdrop-blur-sm">
                      {loc.districtLabel}
                    </span>
                    {aptHere && aptHeroine && (
                      <span
                        className={`absolute right-3 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow ${
                          isAptNow ? 'animate-pulse bg-rose-600' : 'bg-sky-600'
                        }`}
                      >
                        {isAptNow ? `立即赴约 · ${aptHeroine.name}` : `已约 · ${aptHeroine.name}`}
                      </span>
                    )}
                    <div className="absolute bottom-2.5 left-3 right-3 text-white">
                      <h3 className="text-sm font-bold">{loc.name}</h3>
                      <p className="text-[11px] text-slate-200">{loc.tag}</p>
                    </div>
                  </div>

                  {/* 描述与行动区 */}
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <p className="text-xs leading-relaxed text-slate-600">{loc.description}</p>
                      <p className="mt-2 text-[11px] text-slate-400">适合：{loc.suitableFor}</p>
                    </div>

                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      {/* 如果有当前时段的预约，优先展示醒目赴约按钮 */}
                      {aptHere && aptHeroine && (
                        <button
                          type="button"
                          disabled={!isAptNow}
                          onClick={() => {
                            attendAppointment(aptHere.id);
                            onClose();
                          }}
                          className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                            isAptNow
                              ? 'bg-rose-600 text-white shadow-sm hover:bg-rose-700'
                              : 'cursor-not-allowed bg-sky-50 text-sky-700'
                          }`}
                        >
                          <CalendarHeart className="h-4 w-4" />
                          {isAptNow
                            ? `立刻赴约：与 ${aptHeroine.name} 见面`
                            : `待赴约（${formatSlotClock(aptHere.week, aptHere.slot)}）`}
                        </button>
                      )}

                      {/* 租住小屋附带升级住房按钮 */}
                      {loc.id === 'home' && stats.housingTier < 4 && (
                        <button
                          type="button"
                          onClick={() => upgradeHousing()}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <Home className="h-3.5 w-3.5" />
                          升级住房（当前：{housingNames[stats.housingTier]} → 需 ¥
                          {nextHouseCost[stats.housingTier]?.toLocaleString()}）
                        </button>
                      )}

                      {/* 日常行动按钮 */}
                      <button
                        type="button"
                        disabled={timeSlot === 'workweek'}
                        onClick={() => {
                          performCityAction(loc.id);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-sky-300 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-sky-600" />
                            {loc.actionTitle}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{loc.actionDesc}</div>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
