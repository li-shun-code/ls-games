import { MapPin, Navigation, X } from 'lucide-react';
import { CITY_LOCATION_LIST, CITY_MAP_BG } from '../data/cityMap';
import { HEROINE_LIST } from '../data/heroines';
import { useXiangqinStore } from '../store/useXiangqinStore';
import { HeroineExprAvatar } from './HeroinePortrait';

interface CityMapOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function CityMapOverlay({ open, onClose }: CityMapOverlayProps) {
  const { locationId, heroines, travelToLocation } = useXiangqinStore();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#080d16]/95 text-white backdrop-blur-md pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 顶部栏 */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
            <Navigation className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold sm:text-base">城市实时地图 · 全城 9 大场景</h2>
            <p className="text-[11px] text-white/60">
              仅显示已认识女嘉宾的出没位置与人均消费（手机竖屏可左右滑动查看）
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 交互地图主体：支持手机竖屏横向拖拽滚动，不挤成一团 */}
      <div className="relative flex-1 overflow-auto touch-pan-x touch-pan-y">
        <div className="relative h-full min-h-[480px] min-w-[780px] w-full">
          <img
            src={CITY_MAP_BG}
            alt="城市地图"
            className="h-full w-full object-cover opacity-80"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/45" />

          {CITY_LOCATION_LIST.map((loc) => {
            const isHere = loc.id === locationId;
            // 门禁 1：仅展示已认识且未拉黑的女主头像
            const presentHeroines = HEROINE_LIST.filter(
              (h) =>
                heroines[h.id]?.met &&
                heroines[h.id]?.currentLocation === loc.id &&
                heroines[h.id]?.stage !== 'blocked',
            );

            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  travelToLocation(loc.id);
                  onClose();
                }}
                style={{ left: `${loc.mapX}%`, top: `${loc.mapY}%` }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 transition hover:scale-105 cursor-pointer"
              >
                {presentHeroines.length > 0 && (
                  <div className="flex -space-x-2">
                    {presentHeroines.map((h) => (
                      <HeroineExprAvatar
                        key={h.id}
                        heroineId={h.id}
                        mood={heroines[h.id].currentMood}
                        sizeClass="h-7 w-7 ring-2 ring-amber-300/80"
                      />
                    ))}
                  </div>
                )}

                <div
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-lg backdrop-blur-md transition ${
                    isHere
                      ? 'border-[#E2C275] bg-sky-600/90 text-white ring-2 ring-[#E2C275]/50'
                      : 'border-white/25 bg-slate-950/85 text-white/90 group-hover:border-sky-400'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5 text-[#E2C275]" />
                  <span className="whitespace-nowrap">{loc.name}</span>
                  {loc.avgCost > 0 && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-amber-200">
                      ¥{loc.avgCost}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
