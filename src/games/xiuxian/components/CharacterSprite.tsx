import React, { useState, useEffect } from 'react';
import { Sparkles, Heart, Flame, Smile, Meh, Angry } from 'lucide-react';
import { CharacterDef, Expression, OutfitId } from '../types';

export const EXPRESSION_META: Record<
  Expression,
  { label: string; col: 0 | 1; row: 0 | 1; badgeClass: string }
> = {
  neutral: { label: '平静', col: 0, row: 0, badgeClass: 'bg-slate-800/80 text-slate-200 border-slate-500/40' },
  happy: { label: '欣喜', col: 1, row: 0, badgeClass: 'bg-amber-900/80 text-amber-200 border-amber-400/50' },
  shy: { label: '害羞', col: 0, row: 1, badgeClass: 'bg-rose-900/80 text-rose-200 border-rose-400/50' },
  angry: { label: '嗔怒', col: 1, row: 1, badgeClass: 'bg-red-950/90 text-red-200 border-red-500/50' },
};

interface CharacterSpriteProps {
  character: CharacterDef;
  expression?: Expression;
  outfit?: OutfitId;
  className?: string;
  compact?: boolean;
}

/**
 * Renders a transparent cutout character portrait.
 * - For core heroines (`hasSpriteSheet: true`): slices a 2x2 expression sprite sheet PNG
 *   into the exact quadrant (top-left: neutral, top-right: happy, bottom-left: shy, bottom-right: angry).
 * - For supporting NPCs: renders a single transparent cutout PNG.
 * - If the PNG file is not yet placed in `public/assets/xiuxian/characters/`, renders an elegant
 *   Xianxia ink-wash fallback card showing character info, active outfit, expression, and expected path.
 */
export const CharacterSprite: React.FC<CharacterSpriteProps> = ({
  character,
  expression = 'neutral',
  outfit = 'default',
  className = 'w-44 h-60 sm:w-56 sm:h-72',
  compact = false,
}) => {
  const activeOutfit = character.outfits?.[outfit] ?? character.outfits?.default;
  const imgSrc = character.hasSpriteSheet
    ? activeOutfit?.spriteSheetPath || ''
    : character.singlePortraitPath || '';

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imgSrc]);

  const expr = EXPRESSION_META[expression] ?? EXPRESSION_META.neutral;
  const translateX = expr.col === 0 ? '0%' : '-50%';
  const translateY = expr.row === 0 ? '0%' : '-50%';

  if (imgSrc && !imgFailed) {
    if (character.hasSpriteSheet) {
      return (
        <div className={`relative overflow-hidden select-none ${className}`}>
          <img
            src={imgSrc}
            alt={`${character.name} - ${activeOutfit?.name ?? ''} - ${expr.label}`}
            onError={() => setImgFailed(true)}
            className="w-[200%] h-[200%] max-w-none object-contain pointer-events-none transition-transform duration-300 ease-out"
            style={{
              transform: `translate(${translateX}, ${translateY})`,
            }}
          />
        </div>
      );
    }

    return (
      <div className={`relative overflow-hidden select-none flex items-end justify-center ${className}`}>
        <img
          src={imgSrc}
          alt={character.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain object-bottom pointer-events-none"
        />
      </div>
    );
  }

  // Graceful Xianxia ink-wash placeholder until the user drops in the generated transparent PNG
  const ExprIcon =
    expression === 'happy'
      ? Smile
      : expression === 'shy'
      ? Heart
      : expression === 'angry'
      ? Angry
      : Meh;

  const shortFileName = imgSrc.split('/').pop() || '';

  return (
    <div
      className={`relative rounded-3xl border border-white/20 bg-gradient-to-b ${character.accentGradient} shadow-2xl overflow-hidden flex flex-col items-center justify-between p-3 text-white select-none ${className}`}
    >
      {/* Subtle aura rings */}
      <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-white/15 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-10 w-36 h-36 rounded-full bg-black/25 blur-2xl" />

      {/* Top badges: Expression + Outfit */}
      <div className="relative z-10 w-full flex items-center justify-between gap-1">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-sm ${expr.badgeClass}`}
        >
          <ExprIcon className="w-3 h-3" />
          {expr.label}
        </span>
        {!compact && activeOutfit && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/35 border border-white/20 text-white/90 truncate max-w-[110px]">
            {activeOutfit.name}
          </span>
        )}
      </div>

      {/* Stylized Xianxia Emblem Silhouette */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto text-center">
        <div
          className={`${
            compact ? 'w-14 h-14 text-2xl' : 'w-20 h-20 sm:w-24 sm:h-24 text-4xl'
          } rounded-full bg-white/15 border-2 border-white/35 backdrop-blur-md flex items-center justify-center font-serif font-bold shadow-inner`}
        >
          {character.name.slice(0, 1)}
        </div>
        {!compact && (
          <div className="mt-2.5 space-y-0.5">
            <div className="text-base sm:text-lg font-serif font-bold tracking-wider drop-shadow">
              {character.name}
            </div>
            <div className="text-[11px] text-white/80 font-medium">{character.title}</div>
            <div className="inline-flex items-center gap-1 text-[10px] text-amber-200/95 bg-black/25 px-2 py-0.5 rounded-full mt-1">
              {character.roleType === 'heroine' ? (
                <Sparkles className="w-2.5 h-2.5" />
              ) : (
                <Flame className="w-2.5 h-2.5" />
              )}
              {character.realm}
            </div>
          </div>
        )}
      </div>

      {/* Bottom expected sprite filename hint */}
      {!compact && (
        <div className="relative z-10 w-full text-center">
          <div className="text-[9px] text-white/65 bg-black/30 rounded-lg px-2 py-1 truncate font-mono">
            {character.hasSpriteSheet ? '2×2 切图位: ' : '立绘位: '}
            {shortFileName}
          </div>
        </div>
      )}
    </div>
  );
};

interface SceneBackdropProps {
  bgPath: string;
  fallbackGradient: string;
  locationName: string;
  children: React.ReactNode;
}

export const SceneBackdrop: React.FC<SceneBackdropProps> = ({
  bgPath,
  fallbackGradient,
  locationName,
  children,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [bgPath]);

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br ${fallbackGradient}`}
    >
      {!failed && (
        <img
          src={bgPath}
          alt={locationName}
          onError={() => setFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-80 transition-opacity duration-500"
        />
      )}
      {/* Atmospheric vignette overlay for crisp text readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/55" />
      {children}
    </div>
  );
};
