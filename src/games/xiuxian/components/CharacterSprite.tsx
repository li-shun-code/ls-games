import React, { useState, useEffect } from 'react';
import { Sparkles, Heart, Flame, Smile, Meh, Angry } from 'lucide-react';
import { CharacterDef, Expression, OutfitId } from '../types';

export const EXPRESSION_META: Record<
  Expression,
  { label: string; badgeClass: string; glowClass: string }
> = {
  neutral: {
    label: '平静',
    badgeClass: 'bg-slate-900/80 text-slate-100 border-slate-400/40',
    glowClass: 'drop-shadow-[0_14px_26px_rgba(15,23,42,0.75)]',
  },
  happy: {
    label: '欣喜',
    badgeClass: 'bg-amber-900/85 text-amber-100 border-amber-400/50',
    glowClass: 'drop-shadow-[0_14px_28px_rgba(245,158,11,0.38)]',
  },
  shy: {
    label: '动情',
    badgeClass: 'bg-rose-900/85 text-rose-100 border-rose-400/50',
    glowClass: 'drop-shadow-[0_14px_28px_rgba(244,63,94,0.42)]',
  },
  angry: {
    label: '凌厉',
    badgeClass: 'bg-red-950/90 text-red-100 border-red-500/60',
    glowClass: 'drop-shadow-[0_14px_28px_rgba(239,68,68,0.48)]',
  },
};

interface CharacterSpriteProps {
  character: CharacterDef;
  expression?: Expression;
  outfit?: OutfitId;
  className?: string;
  compact?: boolean;
}

/**
 * Renders the live-action photorealistic transparent character portrait.
 * Shows natural cinematic framing with subtle mood glow & expression badge.
 */
export const CharacterSprite: React.FC<CharacterSpriteProps> = ({
  character,
  expression = 'neutral',
  outfit = 'default',
  className = 'w-44 h-60 sm:w-56 sm:h-72',
  compact = false,
}) => {
  const activeOutfit = character.outfits?.[outfit] ?? character.outfits?.default;
  const imgSrc =
    character.singlePortraitPath || activeOutfit?.spriteSheetPath || '';

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imgSrc]);

  const expr = EXPRESSION_META[expression] ?? EXPRESSION_META.neutral;

  if (imgSrc && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden select-none flex items-end justify-center ${className}`}
      >
        <img
          src={imgSrc}
          alt={character.name}
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-contain object-bottom pointer-events-none transition-all duration-300 ${expr.glowClass}`}
        />
        {!compact && (
          <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border backdrop-blur-md ${expr.badgeClass}`}
            >
              {expr.label}
            </span>
          </div>
        )}
      </div>
    );
  }

  const ExprIcon =
    expression === 'happy'
      ? Smile
      : expression === 'shy'
      ? Heart
      : expression === 'angry'
      ? Angry
      : Meh;

  return (
    <div
      className={`relative rounded-3xl border border-white/20 bg-gradient-to-b ${character.accentGradient} shadow-2xl overflow-hidden flex flex-col items-center justify-between p-3 text-white select-none ${className}`}
    >
      <div className="relative z-10 w-full flex items-center justify-between gap-1">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-sm ${expr.badgeClass}`}
        >
          <ExprIcon className="w-3 h-3" />
          {expr.label}
        </span>
      </div>
      <div className="relative z-10 flex flex-col items-center justify-center my-auto text-center">
        <div
          className={`${
            compact ? 'w-14 h-14 text-2xl' : 'w-20 h-20 sm:w-24 sm:h-24 text-4xl'
          } rounded-full bg-white/15 border-2 border-white/35 backdrop-blur-md flex items-center justify-center font-serif font-bold shadow-inner`}
        >
          {character.name.slice(0, 1)}
        </div>
        {!compact && (
          <div className="mt-2 space-y-0.5">
            <div className="text-base font-serif font-bold">{character.name}</div>
            <div className="text-[11px] text-white/80">{character.title}</div>
            <div className="inline-flex items-center gap-1 text-[10px] text-amber-200 bg-black/25 px-2 py-0.5 rounded-full mt-1">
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
          className="absolute inset-0 w-full h-full object-cover opacity-90 transition-opacity duration-500"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/45" />
      {children}
    </div>
  );
};
