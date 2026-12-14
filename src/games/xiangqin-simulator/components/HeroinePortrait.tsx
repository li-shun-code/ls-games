import { useState } from 'react';
import { HEROINES } from '../data/heroines';
import type { HeroineId, MoodType, OutfitType } from '../types';

const MOOD_POS: Record<MoodType, string> = {
  neutral: '0% 0%',
  happy: '50% 0%',
  shy: '100% 0%',
  surprised: '0% 100%',
  angry: '50% 100%',
  sad: '100% 100%',
};

export const MOOD_LABEL: Record<MoodType, string> = {
  neutral: '平静',
  happy: '欣喜',
  shy: '微醺/羞赧',
  surprised: '惊讶',
  angry: '冷脸/恼火',
  sad: '失落/疲惫',
};

interface HeroinePortraitProps {
  heroineId: HeroineId;
  outfit?: OutfitType;
  mood?: MoodType;
  className?: string;
}

export function HeroinePortrait({
  heroineId,
  outfit = 'work',
  mood = 'neutral',
  className = '',
}: HeroinePortraitProps) {
  const heroine = HEROINES[heroineId];
  const [failed, setFailed] = useState(false);

  const src = heroine.portraits[outfit] || heroine.portraits.work;

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-white/15 bg-black/50 px-6 py-10 text-sm text-white/75 backdrop-blur-md ${className}`}
      >
        {heroine.name} · {MOOD_LABEL[mood]}
      </div>
    );
  }

  return (
    <div className={`relative select-none pointer-events-none ${className}`}>
      <img
        key={`${heroineId}_${outfit}`}
        src={src}
        alt={`${heroine.name}（${outfit}）`}
        onError={() => setFailed(true)}
        className="h-full w-auto max-w-none object-contain object-bottom drop-shadow-[0_14px_32px_rgba(0,0,0,0.75)] transition-all duration-300"
      />
    </div>
  );
}

interface HeroineExprAvatarProps {
  heroineId: HeroineId;
  mood?: MoodType;
  sizeClass?: string;
  className?: string;
}

/**
 * 从 3x2 透明表情组图中精确裁切对应情绪头像
 */
export function HeroineExprAvatar({
  heroineId,
  mood = 'neutral',
  sizeClass = 'h-10 w-10',
  className = '',
}: HeroineExprAvatarProps) {
  const heroine = HEROINES[heroineId];
  return (
    <div
      title={`${heroine.name} · ${MOOD_LABEL[mood]}`}
      className={`shrink-0 rounded-full border border-white/25 bg-slate-800/80 bg-no-repeat shadow-sm ${sizeClass} ${className}`}
      style={{
        backgroundImage: `url(${heroine.exprSheetUrl})`,
        backgroundSize: '300% 200%',
        backgroundPosition: MOOD_POS[mood] ?? '0% 0%',
      }}
    />
  );
}
