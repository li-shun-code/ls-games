import React from 'react';

export type AvatarId =
  | 'player'
  | 'xiangqi_red'
  | 'xiangqi_black'
  | 'gomoku_black'
  | 'gomoku_white'
  | 'ddz_landlord'
  | 'ddz_farmer_a'
  | 'ddz_farmer_b'
  | 'role_werewolf'
  | 'role_seer'
  | 'role_witch'
  | 'role_hunter'
  | 'role_villager'
  | 'gem_merchant'
  | 'spy_red'
  | 'spy_blue'
  | 'avalon_merlin'
  | 'avalon_percival'
  | 'avalon_loyal'
  | 'avalon_morgana'
  | 'avalon_assassin'
  | 'rummikub_ai'
  | 'royal_guard'
  | 'royal_princess'
  | 'royal_noble'
  | 'xiuxian_sword'
  | 'xiuxian_fox'
  | 'claw_bunny'
  | 'claw_bear'
  | 'seat_1'
  | 'seat_2'
  | 'seat_3'
  | 'seat_4'
  | 'seat_5'
  | 'seat_6'
  | 'seat_7'
  | 'seat_8'
  | 'seat_9';

interface GameAvatarProps {
  id: AvatarId;
  className?: string;
}

const SEAT_PALETTES: Record<
  string,
  { bg: string; hair: string; shirt: string; accent: string; skin: string; glasses?: boolean; hat?: 'cap' | 'beret' | 'headband' }
> = {
  seat_1: { bg: '#FEF3C7', hair: '#1C1917', shirt: '#D97706', accent: '#F59E0B', skin: '#FDE6C9', hat: 'headband' },
  seat_2: { bg: '#DBEAFE', hair: '#292524', shirt: '#2563EB', accent: '#60A5FA', skin: '#FDE2C4', glasses: true },
  seat_3: { bg: '#FCE7F3', hair: '#4A2C2A', shirt: '#DB2777', accent: '#F472B6', skin: '#FFE4CC', hat: 'beret' },
  seat_4: { bg: '#D1FAE5', hair: '#1F2937', shirt: '#059669', accent: '#34D399', skin: '#FBD9B8', hat: 'cap' },
  seat_5: { bg: '#EDE9FE', hair: '#3B0764', shirt: '#7C3AED', accent: '#A78BFA', skin: '#FDE4C8', glasses: true },
  seat_6: { bg: '#FFEDD5', hair: '#431407', shirt: '#EA580C', accent: '#FB923C', skin: '#FAD5B0' },
  seat_7: { bg: '#E0F2FE', hair: '#0F172A', shirt: '#0284C7', accent: '#38BDF8', skin: '#FDE6CC', hat: 'cap' },
  seat_8: { bg: '#FEE2E2', hair: '#3F1D2B', shirt: '#DC2626', accent: '#F87171', skin: '#FFE2C6', hat: 'beret' },
  seat_9: { bg: '#F3F4F6', hair: '#374151', shirt: '#4B5563', accent: '#9CA3AF', skin: '#FBDDC0', glasses: true },
};

export const GameAvatar: React.FC<GameAvatarProps> = ({ id, className = 'w-10 h-10' }) => {
  // Werewolf seat character portraits (1..9)
  if (id in SEAT_PALETTES) {
    const p = SEAT_PALETTES[id];
    return (
      <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
        <circle cx="32" cy="32" r="32" fill={p.bg} />
        {/* Shoulders */}
        <path d="M12 64 C14 49 22 45 32 45 C42 45 50 49 52 64 Z" fill={p.shirt} />
        <path d="M26 45 L32 53 L38 45 Z" fill="#FFFFFF" opacity="0.85" />
        {/* Neck */}
        <rect x="28" y="38" width="8" height="9" rx="3" fill={p.skin} />
        {/* Head */}
        <circle cx="32" cy="29" r="13.5" fill={p.skin} />
        {/* Hair */}
        <path d="M18 28 C18 16 25 13 32 13 C39 13 46 16 46 28 C43 22 39 20 32 20 C25 20 21 22 18 28 Z" fill={p.hair} />
        {/* Optional accessories */}
        {p.hat === 'cap' && (
          <g>
            <path d="M18 23 C19 14 25 11 32 11 C39 11 45 14 46 23 Z" fill={p.shirt} />
            <path d="M16 22 Q32 19 50 23 L48 25 Q32 22 17 24 Z" fill={p.accent} />
          </g>
        )}
        {p.hat === 'beret' && (
          <ellipse cx="34" cy="15" rx="14" ry="5.5" transform="rotate(-8 34 15)" fill={p.shirt} />
        )}
        {p.hat === 'headband' && (
          <path d="M19 22 Q32 19 45 22 L45 25 Q32 22 19 25 Z" fill={p.accent} />
        )}
        {/* Eyes */}
        <circle cx="27" cy="30" r="1.8" fill="#1C1917" />
        <circle cx="37" cy="30" r="1.8" fill="#1C1917" />
        {p.glasses && (
          <g stroke="#1C1917" strokeWidth="1.4" fill="none">
            <circle cx="27" cy="30" r="4.2" />
            <circle cx="37" cy="30" r="4.2" />
            <line x1="31.2" y1="30" x2="32.8" y2="30" />
          </g>
        )}
        {/* Smile & Blush */}
        <circle cx="23" cy="33.5" r="2" fill="#FDA4AF" opacity="0.5" />
        <circle cx="41" cy="33.5" r="2" fill="#FDA4AF" opacity="0.5" />
        <path d="M28.5 35.5 Q32 38.5 35.5 35.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  switch (id) {
    case 'player':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id="av-player-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#FDE68A" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="32" fill="url(#av-player-bg)" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#1C1917" />
          <path d="M25 46 L32 54 L39 46" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
          <rect x="28" y="38" width="8" height="8" rx="3" fill="#FDE2C4" />
          <circle cx="32" cy="29" r="13.5" fill="#FDE2C4" />
          <path d="M18 28 C18 15 24 12 32 12 C40 12 46 15 46 28 C42 21 38 19 32 19 C26 19 22 21 18 28 Z" fill="#1C1917" />
          {/* Golden Crown / Crest */}
          <path d="M23 15 L26 9 L32 13 L38 9 L41 15 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="27" cy="30" r="1.9" fill="#1C1917" />
          <circle cx="37" cy="30" r="1.9" fill="#1C1917" />
          <path d="M28 35.5 Q32 39 36 35.5" stroke="#9A3412" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'xiangqi_red':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEE2E2" />
          {/* Red General Robe */}
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#B91C1C" />
          <path d="M24 45 L32 56 L40 45" stroke="#FCD34D" strokeWidth="2.5" fill="none" />
          <circle cx="32" cy="30" r="13" fill="#FDE4C8" />
          {/* Traditional General Helmet */}
          <path d="M18 25 C19 15 25 12 32 12 C39 12 45 15 46 25 Z" fill="#DC2626" />
          <rect x="17" y="22" width="30" height="4" rx="2" fill="#F59E0B" />
          <circle cx="32" cy="12" r="3.5" fill="#F59E0B" />
          {/* Determined Eyes & Brows */}
          <path d="M24 28 L29 29" stroke="#1C1917" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M40 28 L35 29" stroke="#1C1917" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="27" cy="31.5" r="1.7" fill="#1C1917" />
          <circle cx="37" cy="31.5" r="1.7" fill="#1C1917" />
          <path d="M29 37 Q32 39 35 37" stroke="#7F1D1D" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'xiangqi_black':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E7E5E4" />
          {/* Dark Strategist Robe */}
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#1C1917" />
          <path d="M24 45 L32 56 L40 45" stroke="#A8A29E" strokeWidth="2.2" fill="none" />
          <circle cx="32" cy="30" r="13" fill="#F9DFC2" />
          {/* Strategist Crown Hat */}
          <path d="M19 24 C20 15 25 12 32 12 C39 12 44 15 45 24 Z" fill="#292524" />
          <rect x="27" y="10" width="10" height="6" rx="2" fill="#44403C" />
          <circle cx="32" cy="18" r="2.2" fill="#D6D3D1" />
          {/* Beard & Eyes */}
          <circle cx="27" cy="31" r="1.7" fill="#1C1917" />
          <circle cx="37" cy="31" r="1.7" fill="#1C1917" />
          <path d="M26 39 Q32 45 38 39 Q35 41 32 41 Q29 41 26 39 Z" fill="#292524" />
        </svg>
      );

    case 'gomoku_black':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#292524" />
          <path d="M26 45 L32 55 L38 45 Z" fill="#F5F5F4" />
          <circle cx="32" cy="29" r="13" fill="#FDE4C8" />
          <path d="M18 28 C18 15 24 12 32 12 C40 12 46 15 46 28 C42 21 37 19 32 19 C26 19 21 22 18 28 Z" fill="#1C1917" />
          <circle cx="27" cy="30" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="30" r="1.8" fill="#1C1917" />
          <path d="M29 36 Q32 38.5 35 36" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* Black Stone Badge */}
          <circle cx="50" cy="50" r="7" fill="#1C1917" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );

    case 'gomoku_white':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#0F766E" />
          <path d="M26 45 L32 55 L38 45 Z" fill="#FFFFFF" />
          <circle cx="32" cy="29" r="13" fill="#FFE6CC" />
          <path d="M18 29 C18 16 25 13 32 13 C39 13 46 16 46 29 C43 22 39 20 32 20 C25 20 21 22 18 29 Z" fill="#475569" />
          <circle cx="27" cy="30" r="1.8" fill="#0F172A" />
          <circle cx="37" cy="30" r="1.8" fill="#0F172A" />
          <path d="M28.5 35.5 Q32 38.5 35.5 35.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* White Stone Badge */}
          <circle cx="50" cy="50" r="7" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
        </svg>
      );

    case 'ddz_landlord':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          {/* Rich Landlord Brocade Robe */}
          <path d="M10 64 C12 47 22 44 32 44 C42 44 52 47 54 64 Z" fill="#B45309" />
          <path d="M26 45 L32 57 L38 45" stroke="#FDE68A" strokeWidth="2.5" fill="none" />
          <circle cx="32" cy="31" r="13.5" fill="#FDE0BE" />
          {/* Landlord Melon-Cap Hat (瓜皮帽) */}
          <path d="M19 24 C19 14 25 11 32 11 C39 11 45 14 45 24 Z" fill="#1C1917" />
          <rect x="18" y="21" width="28" height="3.5" rx="1.5" fill="#F59E0B" />
          <circle cx="32" cy="10.5" r="3" fill="#DC2626" />
          {/* Cheeky Mustache & Eyes */}
          <circle cx="27" cy="30" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="30" r="1.8" fill="#1C1917" />
          <path d="M25 36 Q28.5 34 32 36 Q35.5 34 39 36" stroke="#1C1917" strokeWidth="2" strokeLinecap="round" fill="none" />
          <circle cx="23" cy="33" r="2.2" fill="#FB7185" opacity="0.45" />
          <circle cx="41" cy="33" r="2.2" fill="#FB7185" opacity="0.45" />
        </svg>
      );

    case 'ddz_farmer_a':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#0284C7" />
          <path d="M25 46 L32 54 L39 46 Z" fill="#E0F2FE" />
          <circle cx="32" cy="31" r="13" fill="#FDE2C4" />
          {/* Straw Hat (草帽) */}
          <ellipse cx="32" cy="21" rx="22" ry="4.5" fill="#FCD34D" stroke="#D97706" strokeWidth="1.2" />
          <path d="M21 20 C22 12 26 10 32 10 C38 10 42 12 43 20 Z" fill="#FBBF24" stroke="#D97706" strokeWidth="1.2" />
          <circle cx="27" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31" r="1.8" fill="#1C1917" />
          <path d="M28 36.5 Q32 40 36 36.5" stroke="#9A3412" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'ddz_farmer_b':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#DCFCE7" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#16A34A" />
          <path d="M26 45 L32 54 L38 45 Z" fill="#FFFFFF" />
          <circle cx="32" cy="30" r="13" fill="#FFE4CA" />
          <path d="M18 28 C18 16 25 13 32 13 C39 13 46 16 46 28 C42 22 37 20 32 20 C26 20 22 22 18 28 Z" fill="#431407" />
          {/* Red Headband */}
          <path d="M19 22 Q32 18 45 22 L45 25 Q32 21 19 25 Z" fill="#EF4444" />
          <circle cx="27" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31" r="1.8" fill="#1C1917" />
          <path d="M28.5 36.5 Q32 39.5 35.5 36.5" stroke="#9A3412" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'role_werewolf':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FFE4E6" />
          {/* Wolf Ears */}
          <polygon points="16,28 19,10 29,21" fill="#475569" />
          <polygon points="48,28 45,10 35,21" fill="#475569" />
          <polygon points="19,25 21,15 26,21" fill="#FDA4AF" />
          <polygon points="45,25 43,15 38,21" fill="#FDA4AF" />
          {/* Wolf Head */}
          <path d="M16 32 C16 20 23 17 32 17 C41 17 48 20 48 32 C48 43 41 51 32 51 C23 51 16 43 16 32 Z" fill="#334155" />
          <path d="M23 36 C25 32 39 32 41 36 C41 44 37 49 32 49 C27 49 23 44 23 36 Z" fill="#CBD5E1" />
          {/* Glowing Eyes */}
          <ellipse cx="25.5" cy="30" rx="2.6" ry="2" fill="#F43F5E" />
          <ellipse cx="38.5" cy="30" rx="2.6" ry="2" fill="#F43F5E" />
          {/* Nose & Fangs */}
          <polygon points="29,37 35,37 32,41" fill="#0F172A" />
          <path d="M27 43 L29 46 L31 43 M33 43 L35 46 L37 43" fill="#FFFFFF" />
        </svg>
      );

    case 'role_seer':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <path d="M11 64 C13 46 21 43 32 43 C43 43 51 46 53 64 Z" fill="#0369A1" />
          {/* Hood */}
          <path d="M15 34 C15 16 22 10 32 10 C42 10 49 16 49 34 L46 44 L18 44 Z" fill="#0284C7" />
          <circle cx="32" cy="30" r="12" fill="#FDE4C8" />
          {/* Third Eye / Star */}
          <polygon points="32,16 33.5,20 37,20 34,22 35,25.5 32,23.5 29,25.5 30,22 27,20 30.5,20" fill="#FDE047" />
          <circle cx="27.5" cy="31" r="1.8" fill="#0C4A6E" />
          <circle cx="36.5" cy="31" r="1.8" fill="#0C4A6E" />
          <circle cx="32" cy="52" r="6" fill="#7DD3FC" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    case 'role_witch':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#F3E8FF" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#6B21A8" />
          <circle cx="32" cy="32" r="12.5" fill="#FDE4C8" />
          {/* Witch Pointy Hat */}
          <ellipse cx="32" cy="23" rx="20" ry="4" fill="#581C87" />
          <polygon points="20,22 32,5 44,22" fill="#7E22CE" />
          <rect x="22" y="19" width="20" height="3" rx="1" fill="#F59E0B" />
          <circle cx="27.5" cy="33" r="1.8" fill="#3B0764" />
          <circle cx="36.5" cy="33" r="1.8" fill="#3B0764" />
          <path d="M29 38 Q32 40.5 35 38" stroke="#6B21A8" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'role_hunter':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#78350F" />
          <circle cx="32" cy="31" r="13" fill="#FBDAB8" />
          {/* Hunter Hat */}
          <ellipse cx="32" cy="21" rx="19" ry="3.5" fill="#92400E" />
          <path d="M21 21 L24 12 L40 12 L43 21 Z" fill="#B45309" />
          <circle cx="27" cy="31.5" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31.5" r="1.8" fill="#1C1917" />
          {/* Crosshair badge */}
          <circle cx="49" cy="49" r="7" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.8" />
          <line x1="49" y1="44" x2="49" y2="54" stroke="#D97706" strokeWidth="1.4" />
          <line x1="44" y1="49" x2="54" y2="49" stroke="#D97706" strokeWidth="1.4" />
        </svg>
      );

    case 'gem_merchant':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#7C2D12" />
          <path d="M25 45 L32 56 L39 45" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
          <circle cx="32" cy="30" r="13" fill="#FDE4C8" />
          <path d="M16 24 C17 13 24 10 32 10 C40 10 47 13 48 24 Z" fill="#9A3412" />
          <polygon points="32,12 36,17 32,22 28,17" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="27" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31" r="4.5" stroke="#D97706" strokeWidth="1.4" fill="none" />
          <path d="M28 36.5 Q32 39.5 36 36.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'spy_red':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FFE4E6" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#BE123C" />
          <path d="M24 44 L32 54 L40 44" fill="#1C1917" />
          <circle cx="32" cy="30" r="13" fill="#FDE2C4" />
          <ellipse cx="32" cy="21" rx="20" ry="3.8" fill="#1C1917" />
          <path d="M20 21 L23 11 L41 11 L44 21 Z" fill="#292524" />
          <rect x="21" y="18" width="22" height="2.5" fill="#F43F5E" />
          <rect x="21" y="27.5" width="9.5" height="5" rx="2" fill="#1C1917" />
          <rect x="33.5" y="27.5" width="9.5" height="5" rx="2" fill="#1C1917" />
          <line x1="30.5" y1="29.5" x2="33.5" y2="29.5" stroke="#1C1917" strokeWidth="1.5" />
          <path d="M29 37 Q32 38.5 35 37" stroke="#7F1D1D" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'spy_blue':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#DBEAFE" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#1D4ED8" />
          <path d="M24 44 L32 54 L40 44" fill="#0F172A" />
          <circle cx="32" cy="30" r="13" fill="#FFE4CA" />
          <ellipse cx="32" cy="21" rx="20" ry="3.8" fill="#0F172A" />
          <path d="M20 21 L23 11 L41 11 L44 21 Z" fill="#1E293B" />
          <rect x="21" y="18" width="22" height="2.5" fill="#38BDF8" />
          <rect x="21" y="27.5" width="9.5" height="5" rx="2" fill="#0F172A" />
          <rect x="33.5" y="27.5" width="9.5" height="5" rx="2" fill="#0F172A" />
          <line x1="30.5" y1="29.5" x2="33.5" y2="29.5" stroke="#0F172A" strokeWidth="1.5" />
          <path d="M29 37 Q32 38.5 35 37" stroke="#1E3A8A" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'avalon_merlin':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <path d="M11 64 C13 47 22 44 32 44 C42 44 51 47 53 64 Z" fill="#0369A1" />
          <circle cx="32" cy="30" r="12.5" fill="#FDE4C8" />
          <polygon points="18,23 32,6 46,23" fill="#0284C7" />
          <ellipse cx="32" cy="23" rx="18" ry="3.5" fill="#0369A1" />
          <circle cx="32" cy="15" r="2.2" fill="#FDE047" />
          <circle cx="27.5" cy="30" r="1.7" fill="#0C4A6E" />
          <circle cx="36.5" cy="30" r="1.7" fill="#0C4A6E" />
          <path d="M22 36 Q32 51 42 36 Q36 39 32 39 Q28 39 22 36 Z" fill="#F8FAFC" />
        </svg>
      );

    case 'avalon_percival':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#DBEAFE" />
          <path d="M11 64 C13 47 22 44 32 44 C42 44 51 47 53 64 Z" fill="#2563EB" />
          <circle cx="32" cy="30" r="13" fill="#FDE2C4" />
          <path d="M18 25 C19 14 25 11 32 11 C39 11 45 14 46 25 Z" fill="#94A3B8" />
          <rect x="29.5" y="11" width="5" height="14" fill="#F59E0B" />
          <circle cx="27" cy="31" r="1.8" fill="#1E3A8A" />
          <circle cx="37" cy="31" r="1.8" fill="#1E3A8A" />
          <path d="M28.5 36.5 Q32 39 35.5 36.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'avalon_loyal':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#ECFDF5" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#059669" />
          <circle cx="32" cy="30" r="13" fill="#FDE4C8" />
          <path d="M18 28 C18 15 25 12 32 12 C39 12 46 15 46 28 C42 21 37 19 32 19 C26 19 22 21 18 28 Z" fill="#78350F" />
          <circle cx="27" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="31" r="1.8" fill="#1C1917" />
          <path d="M28.5 36.5 Q32 39 35.5 36.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M46 44 L54 44 L54 51 C54 55 50 57 50 57 C50 57 46 55 46 51 Z" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    case 'avalon_morgana':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#F3E8FF" />
          <path d="M11 64 C13 47 22 44 32 44 C42 44 51 47 53 64 Z" fill="#581C87" />
          <circle cx="32" cy="30" r="12.5" fill="#FFE4D6" />
          <path d="M17 30 C17 15 24 12 32 12 C40 12 47 15 47 30 L45 43 L40 34 C38 23 35 20 32 20 C29 20 26 23 24 34 L19 43 Z" fill="#3B0764" />
          <path d="M22 17 L26 11 L32 15 L38 11 L42 17 Z" fill="#C084FC" />
          <circle cx="27.5" cy="30.5" r="1.8" fill="#9333EA" />
          <circle cx="36.5" cy="30.5" r="1.8" fill="#9333EA" />
          <path d="M28.5 36.5 Q32 38.5 35.5 36.5" stroke="#9F1239" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'avalon_assassin':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FFE4E6" />
          <path d="M11 64 C13 47 22 44 32 44 C42 44 51 47 53 64 Z" fill="#1C1917" />
          <path d="M16 33 C16 15 23 10 32 10 C41 10 48 15 48 33 L45 45 L19 45 Z" fill="#292524" />
          <circle cx="32" cy="30" r="11.5" fill="#FDE2C4" />
          <path d="M20.5 33 L43.5 33 L42 41 L22 41 Z" fill="#9F1239" />
          <circle cx="27.5" cy="29.5" r="1.8" fill="#E11D48" />
          <circle cx="36.5" cy="29.5" r="1.8" fill="#E11D48" />
        </svg>
      );

    case 'rummikub_ai':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF9C3" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#EA580C" />
          <circle cx="32" cy="30" r="13.5" fill="#FDE4C8" />
          <path d="M18 28 C18 15 24 12 32 12 C40 12 46 15 46 28 C42 21 38 19 32 19 C26 19 22 21 18 28 Z" fill="#0F172A" />
          <g stroke="#0F172A" strokeWidth="1.5" fill="#FFFFFF" fillOpacity="0.6">
            <rect x="21.5" y="26.5" width="9" height="6.5" rx="2" />
            <rect x="33.5" y="26.5" width="9" height="6.5" rx="2" />
          </g>
          <circle cx="26" cy="29.8" r="1.6" fill="#0F172A" />
          <circle cx="38" cy="29.8" r="1.6" fill="#0F172A" />
          <path d="M28 36.5 Q32 40 36 36.5" stroke="#9A3412" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'royal_guard':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0E7FF" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#4338CA" />
          <circle cx="32" cy="30" r="13" fill="#FDE2C4" />
          <path d="M18 24 C19 14 25 11 32 11 C39 11 45 14 46 24 Z" fill="#64748B" />
          <path d="M30 8 L34 8 L36 14 L28 14 Z" fill="#EF4444" />
          <circle cx="27" cy="31" r="1.8" fill="#1E293B" />
          <circle cx="37" cy="31" r="1.8" fill="#1E293B" />
          <path d="M29 36.5 L35 36.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'royal_princess':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FCE7F3" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#DB2777" />
          <circle cx="32" cy="30" r="12.5" fill="#FFE6D5" />
          <path d="M18 30 C18 16 24 13 32 13 C40 13 46 16 46 30 L45 42 L40 35 C38 24 35 21 32 21 C29 21 26 24 24 35 L19 42 Z" fill="#B45309" />
          <path d="M23 16 L26 10 L32 14 L38 10 L41 16 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1" />
          <circle cx="27.5" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="36.5" cy="31" r="1.8" fill="#1C1917" />
          <circle cx="23.5" cy="34" r="2" fill="#FB7185" opacity="0.45" />
          <circle cx="40.5" cy="34" r="2" fill="#FB7185" opacity="0.45" />
          <path d="M28.5 36 Q32 39 35.5 36" stroke="#BE185D" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'royal_noble':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#EDE9FE" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#6D28D9" />
          <path d="M26 45 L32 54 L38 45 Z" fill="#FFFFFF" />
          <circle cx="32" cy="30" r="13" fill="#FDE4C8" />
          <path d="M18 27 C19 15 25 12 32 12 C39 12 45 15 46 27 C42 20 37 19 32 19 C27 19 22 20 18 27 Z" fill="#57534E" />
          <circle cx="27" cy="30.5" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="30.5" r="1.8" fill="#1C1917" />
          <path d="M28.5 36.5 Q32 39 35.5 36.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'xiuxian_sword':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#0369A1" />
          <path d="M24 45 L32 57 L40 45" stroke="#BAE6FD" strokeWidth="2.2" fill="none" />
          <circle cx="32" cy="30" r="12.5" fill="#FFF0E5" />
          <path d="M17 30 C17 15 24 12 32 12 C40 12 47 15 47 30 L45 43 L40 35 C38 23 35 20 32 20 C29 20 26 23 24 35 L19 43 Z" fill="#0F172A" />
          <circle cx="32" cy="15" r="3" fill="#38BDF8" />
          <circle cx="27.5" cy="30.5" r="1.7" fill="#0F172A" />
          <circle cx="36.5" cy="30.5" r="1.7" fill="#0F172A" />
          <path d="M29 36.5 Q32 38 35 36.5" stroke="#9F1239" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'xiuxian_fox':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FCE7F3" />
          <polygon points="18,22 22,9 29,18" fill="#F8FAFC" stroke="#F472B6" strokeWidth="1.5" />
          <polygon points="46,22 42,9 35,18" fill="#F8FAFC" stroke="#F472B6" strokeWidth="1.5" />
          <path d="M11 64 C13 48 22 44 32 44 C42 44 51 48 53 64 Z" fill="#BE185D" />
          <circle cx="32" cy="30" r="12.5" fill="#FFF1E8" />
          <path d="M18 30 C18 16 24 13 32 13 C40 13 46 16 46 30 L44 42 L39 34 C37 23 35 21 32 21 C29 21 27 23 25 34 L20 42 Z" fill="#F1F5F9" />
          <circle cx="27.5" cy="30.5" r="1.8" fill="#DB2777" />
          <circle cx="36.5" cy="30.5" r="1.8" fill="#DB2777" />
          <path d="M28.5 36.5 Q32 39 35.5 36.5" stroke="#BE185D" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'claw_bunny':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#E0F2FE" />
          <ellipse cx="21" cy="18" rx="5.5" ry="12" transform="rotate(-14 21 18)" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.5" />
          <ellipse cx="43" cy="18" rx="5.5" ry="12" transform="rotate(14 43 18)" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.5" />
          <ellipse cx="21" cy="19" rx="2.6" ry="7.5" transform="rotate(-14 21 19)" fill="#FBCFE8" />
          <ellipse cx="43" cy="19" rx="2.6" ry="7.5" transform="rotate(14 43 19)" fill="#FBCFE8" />
          <circle cx="32" cy="37" r="16" fill="#FFFFFF" stroke="#FDE2E8" strokeWidth="1.5" />
          <circle cx="26" cy="35" r="2.4" fill="#1E293B" />
          <circle cx="38" cy="35" r="2.4" fill="#1E293B" />
          <circle cx="26.8" cy="34.1" r="0.8" fill="#FFFFFF" />
          <circle cx="38.8" cy="34.1" r="0.8" fill="#FFFFFF" />
          <circle cx="21.5" cy="39" r="2.6" fill="#FDA4AF" opacity="0.65" />
          <circle cx="42.5" cy="39" r="2.6" fill="#FDA4AF" opacity="0.65" />
          <polygon points="30,38.5 34,38.5 32,41" fill="#FB7185" />
          <path d="M29 42.5 Q32 45 35 42.5" stroke="#9F1239" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'claw_bear':
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#FEF3C7" />
          <circle cx="19" cy="21" r="7" fill="#C28451" />
          <circle cx="45" cy="21" r="7" fill="#C28451" />
          <circle cx="19" cy="21" r="3.8" fill="#FDE6C4" />
          <circle cx="45" cy="21" r="3.8" fill="#FDE6C4" />
          <circle cx="32" cy="36" r="16.5" fill="#D99B66" />
          <ellipse cx="32" cy="40.5" rx="7.5" ry="5.5" fill="#FFF3E0" />
          <circle cx="25.5" cy="33" r="2.3" fill="#1C1917" />
          <circle cx="38.5" cy="33" r="2.3" fill="#1C1917" />
          <circle cx="26.3" cy="32.2" r="0.8" fill="#FFFFFF" />
          <circle cx="39.3" cy="32.2" r="0.8" fill="#FFFFFF" />
          <ellipse cx="32" cy="38.2" rx="2.6" ry="1.9" fill="#5C3419" />
          <path d="M29.2 41.8 Q32 44.2 34.8 41.8" stroke="#5C3419" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'role_villager':
    default:
      return (
        <svg viewBox="0 0 64 64" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="32" cy="32" r="32" fill="#DCFCE7" />
          <path d="M12 64 C14 48 22 45 32 45 C42 45 50 48 52 64 Z" fill="#15803D" />
          <path d="M26 45 L32 54 L38 45 Z" fill="#FEF9C3" />
          <circle cx="32" cy="29" r="13" fill="#FDE4C8" />
          <path d="M18 28 C18 16 25 13 32 13 C39 13 46 16 46 28 C42 22 37 20 32 20 C26 20 22 22 18 28 Z" fill="#57534E" />
          <circle cx="27" cy="30" r="1.8" fill="#1C1917" />
          <circle cx="37" cy="30" r="1.8" fill="#1C1917" />
          <path d="M28.5 35.5 Q32 38.5 35.5 35.5" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
};

/** Illustrated SVG Room Cover Art for the Game Hall Lobby */
export const GameCoverArt: React.FC<{
  game:
    | 'xiangqi'
    | 'gomoku'
    | 'werewolf'
    | 'doudizhu'
    | 'splendor'
    | 'codenames'
    | 'avalon'
    | 'rummikub'
    | 'loveletter'
    | 'xiuxian'
    | 'clawmachine'
    | 'clashroyale'
    | 'xiangqin';
  className?: string;
}> = ({ game, className = 'w-full h-36' }) => {
  if (game === 'xiangqin') {
    return (
      <img
        src="./assets/games/xiangqin-simulator/cover.webp"
        alt="相亲模拟器封面"
        className={`${className} object-cover object-center`}
      />
    );
  }
  if (game === 'clashroyale') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-cr" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="50%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#F0F9FF" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-cr)" />
        <rect x="0" y="61" width="320" height="18" fill="#0284C7" opacity="0.85" />
        <rect x="70" y="56" width="38" height="28" rx="3" fill="#B47B46" stroke="#78350F" strokeWidth="1.5" />
        <rect x="212" y="56" width="38" height="28" rx="3" fill="#B47B46" stroke="#78350F" strokeWidth="1.5" />
        <g transform="translate(160, 26)">
          <rect x="-20" y="-14" width="40" height="28" rx="6" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
          <rect x="-14" y="-9" width="28" height="18" rx="4" fill="#DC2626" />
          <path d="M-8 3 L-6 -5 L0 0 L6 -5 L8 3 Z" fill="#FDE047" />
        </g>
        <g transform="translate(160, 114)">
          <rect x="-20" y="-14" width="40" height="28" rx="6" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
          <rect x="-14" y="-9" width="28" height="18" rx="4" fill="#0284C7" />
          <path d="M-8 3 L-6 -5 L0 0 L6 -5 L8 3 Z" fill="#FDE047" />
        </g>
        <circle cx="89" cy="70" r="13" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
        <text x="89" y="75" textAnchor="middle" fontSize="14">🛡️</text>
        <circle cx="231" cy="70" r="13" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2" />
        <text x="231" y="75" textAnchor="middle" fontSize="14">🐉</text>
      </svg>
    );
  }
  if (game === 'clawmachine') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-claw" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="55%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
          <linearGradient id="cov-claw-metal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-claw)" />
        {/* Soft sky clouds */}
        <g fill="#FFFFFF" opacity="0.78">
          <circle cx="56" cy="42" r="16" />
          <circle cx="74" cy="46" r="13" />
          <circle cx="264" cy="38" r="18" />
          <circle cx="244" cy="43" r="12" />
        </g>
        {/* Cabinet Floor */}
        <rect x="0" y="108" width="320" height="32" fill="#F8FAFC" />
        <line x1="0" y1="108" x2="320" y2="108" stroke="#7DD3FC" strokeWidth="2" />
        {/* Gantry Rail & Metallic 3-Prong Claw */}
        <rect x="48" y="10" width="224" height="6" rx="3" fill="#0284C7" />
        <rect x="148" y="8" width="24" height="12" rx="4" fill="#0369A1" />
        <line x1="160" y1="20" x2="160" y2="44" stroke="#64748B" strokeWidth="3" />
        <circle cx="160" cy="48" r="7" fill="url(#cov-claw-metal)" stroke="#475569" strokeWidth="1.5" />
        <path d="M154 52 L138 69 L144 82" fill="none" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M166 52 L182 69 L176 82" fill="none" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M160 55 L160 77" fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="144" cy="82" r="2.8" fill="#0284C7" />
        <circle cx="176" cy="82" r="2.8" fill="#0284C7" />
        {/* Plush Bunny in Center */}
        <g transform="translate(160, 102)">
          <ellipse cx="-9" cy="-21" rx="4.5" ry="10" transform="rotate(-12 -9 -21)" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.2" />
          <ellipse cx="9" cy="-21" rx="4.5" ry="10" transform="rotate(12 9 -21)" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.2" />
          <circle cx="0" cy="-5" r="16" fill="#FFFFFF" stroke="#FBCFE8" strokeWidth="1.5" />
          <circle cx="-5.5" cy="-7" r="2.1" fill="#1E293B" />
          <circle cx="5.5" cy="-7" r="2.1" fill="#1E293B" />
          <circle cx="-9" cy="-3" r="2.4" fill="#FDA4AF" opacity="0.7" />
          <circle cx="9" cy="-3" r="2.4" fill="#FDA4AF" opacity="0.7" />
          <polygon points="-2,-3 2,-3 0,-1" fill="#FB7185" />
        </g>
        {/* Plush Bear Left */}
        <g transform="translate(96, 108)">
          <circle cx="-11" cy="-16" r="5.5" fill="#C28451" />
          <circle cx="11" cy="-16" r="5.5" fill="#C28451" />
          <circle cx="0" cy="-5" r="15" fill="#D99B66" />
          <ellipse cx="0" cy="-1" rx="6" ry="4.5" fill="#FFF3E0" />
          <circle cx="-5" cy="-7" r="1.9" fill="#1C1917" />
          <circle cx="5" cy="-7" r="1.9" fill="#1C1917" />
          <circle cx="0" cy="-2.5" r="1.8" fill="#5C3419" />
        </g>
        {/* Plush Shiba Right */}
        <g transform="translate(224, 108)">
          <polygon points="-13,-14 -7,-25 -1,-16" fill="#F59E0B" />
          <polygon points="13,-14 7,-25 1,-16" fill="#F59E0B" />
          <circle cx="0" cy="-5" r="15" fill="#FBBF24" />
          <ellipse cx="0" cy="0" rx="10" ry="7.5" fill="#FFFBEB" />
          <circle cx="-5" cy="-7" r="1.9" fill="#1C1917" />
          <circle cx="5" cy="-7" r="1.9" fill="#1C1917" />
          <circle cx="0" cy="-3" r="1.8" fill="#1C1917" />
        </g>
        {/* Golden Star Sparkles */}
        <circle cx="124" cy="54" r="2.5" fill="#F59E0B" />
        <circle cx="196" cy="48" r="3" fill="#F59E0B" />
        <circle cx="210" cy="68" r="2" fill="#0EA5E9" />
      </svg>
    );
  }
  if (game === 'xiuxian') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-xx" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="55%" stopColor="#312E81" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-xx)" />
        <circle cx="244" cy="42" r="26" fill="#FEF08A" opacity="0.9" />
        <path d="M0 140 L72 78 L138 118 L210 66 L320 140 Z" fill="#1E1B4B" opacity="0.85" />
        <path d="M30 140 L110 92 L180 124 L268 88 L320 140 Z" fill="#0F172A" opacity="0.7" />
        <g transform="translate(160, 70) rotate(-32)">
          <rect x="-3" y="-42" width="6" height="64" rx="3" fill="#E0F2FE" />
          <rect x="-14" y="16" width="28" height="5" rx="2" fill="#F59E0B" />
          <rect x="-2.5" y="21" width="5" height="14" rx="2" fill="#B45309" />
        </g>
        <circle cx="160" cy="70" r="42" fill="none" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.65" />
        <text x="160" y="126" textAnchor="middle" fill="#FDE68A" fontSize="13" fontFamily="serif" fontWeight="bold" letterSpacing="4">
          青冥仙途 · 问情问道
        </text>
      </svg>
    );
  }
  if (game === 'xiangqi') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-xq" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF7ED" />
            <stop offset="100%" stopColor="#FEE2E2" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-xq)" />
        {/* Board Grid Lines */}
        <g stroke="#B45309" strokeOpacity="0.22" strokeWidth="1.2">
          {[28, 56, 84, 112].map((y) => (
            <line key={y} x1="20" y1={y} x2="300" y2={y} />
          ))}
          {[40, 80, 120, 160, 200, 240, 280].map((x) => (
            <line key={x} x1={x} y1="12" x2={x} y2="128" />
          ))}
        </g>
        {/* Red Piece 帥 */}
        <g transform="translate(108, 72)">
          <circle r="34" fill="#FFFBEB" stroke="#B91C1C" strokeWidth="3.5" />
          <circle r="27" fill="none" stroke="#B91C1C" strokeWidth="1.2" strokeOpacity="0.4" />
          <text y="11" textAnchor="middle" fill="#B91C1C" fontSize="30" fontFamily="serif" fontWeight="bold">
            帥
          </text>
        </g>
        {/* Black Piece 將 */}
        <g transform="translate(212, 68)">
          <circle r="34" fill="#FAF8F4" stroke="#1C1917" strokeWidth="3.5" />
          <circle r="27" fill="none" stroke="#1C1917" strokeWidth="1.2" strokeOpacity="0.35" />
          <text y="11" textAnchor="middle" fill="#1C1917" fontSize="30" fontFamily="serif" fontWeight="bold">
            將
          </text>
        </g>
        <text x="160" y="75" textAnchor="middle" fill="#9A3412" fontSize="13" fontWeight="bold" opacity="0.7">
          VS
        </text>
      </svg>
    );
  }

  if (game === 'gomoku') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-gm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEFCE8" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-gm)" />
        <g stroke="#78350F" strokeOpacity="0.25" strokeWidth="1.2">
          {[24, 48, 72, 96, 120].map((y) => (
            <line key={y} x1="20" y1={y} x2="300" y2={y} />
          ))}
          {[40, 80, 120, 160, 200, 240, 280].map((x) => (
            <line key={x} x1={x} y1="10" x2={x} y2="130" />
          ))}
        </g>
        {/* Winning 5-in-a-row line */}
        <line x1="92" y1="104" x2="228" y2="36" stroke="#EF4444" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.55" />
        {[
          [92, 104],
          [126, 87],
          [160, 70],
          [194, 53],
          [228, 36],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="13" fill="#1C1917" stroke="#F59E0B" strokeWidth={i === 2 ? 2.5 : 0} />
        ))}
        {[
          [120, 48],
          [160, 106],
          [200, 96],
          [126, 118],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="12" fill="#FFFFFF" stroke="#A8A29E" strokeWidth="1.5" />
        ))}
      </svg>
    );
  }

  if (game === 'werewolf') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-ww" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EEF2FF" />
            <stop offset="100%" stopColor="#E0E7FF" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-ww)" />
        {/* Moon */}
        <circle cx="242" cy="48" r="30" fill="#FEF08A" />
        <circle cx="255" cy="42" r="24" fill="#E0E7FF" />
        {/* Pine Trees Silhouette */}
        <polygon points="35,140 58,82 81,140" fill="#6366F1" opacity="0.22" />
        <polygon points="68,140 96,68 124,140" fill="#4F46E5" opacity="0.25" />
        <polygon points="245,140 272,80 299,140" fill="#6366F1" opacity="0.2" />
        {/* Central Wolf Crest */}
        <g transform="translate(155, 72)">
          <circle r="38" fill="#FFFFFF" stroke="#6366F1" strokeWidth="2.5" />
          <polygon points="-16,-4 -12,-24 -2,-11" fill="#334155" />
          <polygon points="16,-4 12,-24 2,-11" fill="#334155" />
          <circle r="18" cy="4" fill="#334155" />
          <circle cx="-6" cy="2" r="2.8" fill="#F43F5E" />
          <circle cx="6" cy="2" r="2.8" fill="#F43F5E" />
          <polygon points="-3,9 3,9 0,13" fill="#CBD5E1" />
        </g>
      </svg>
    );
  }

  if (game === 'splendor') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-sp" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-sp)" />
        <polygon points="160,26 196,62 160,110 124,62" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="2.5" />
        <polygon points="160,26 196,62 160,62" fill="#7DD3FC" opacity="0.8" />
        <polygon points="92,52 114,74 92,102 70,74" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
        <polygon points="228,52 250,74 228,102 206,74" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="66" cy="42" r="10" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="254" cy="42" r="10" fill="#334155" stroke="#FFFFFF" strokeWidth="2" />
      </svg>
    );
  }

  if (game === 'codenames') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-cn" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-cn)" />
        <rect x="64" y="26" width="60" height="38" rx="7" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2" />
        <text x="94" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="bold">特工</text>
        <rect x="130" y="26" width="60" height="38" rx="7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
        <text x="160" y="49" textAnchor="middle" fill="#334155" fontSize="12" fontWeight="bold">密码</text>
        <rect x="196" y="26" width="60" height="38" rx="7" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
        <text x="226" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="bold">雷达</text>
        <rect x="64" y="74" width="60" height="38" rx="7" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
        <text x="94" y="97" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="bold">潜艇</text>
        <rect x="130" y="74" width="60" height="38" rx="7" fill="#1E293B" stroke="#F59E0B" strokeWidth="2" />
        <text x="160" y="97" textAnchor="middle" fill="#FDE047" fontSize="12" fontWeight="bold">杀手</text>
        <rect x="196" y="74" width="60" height="38" rx="7" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2" />
        <text x="226" y="97" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="bold">卫星</text>
      </svg>
    );
  }

  if (game === 'avalon') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-av" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EFF6FF" />
            <stop offset="100%" stopColor="#DBEAFE" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-av)" />
        <circle cx="160" cy="72" r="48" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="2.5" strokeDasharray="6 4" />
        <path d="M134 44 L186 44 L186 76 C186 96 160 108 160 108 C160 108 134 96 134 76 Z" fill="#1D4ED8" stroke="#F59E0B" strokeWidth="2.5" />
        <line x1="160" y1="34" x2="160" y2="92" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
        <line x1="146" y1="56" x2="174" y2="56" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  if (game === 'rummikub') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-rm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF7ED" />
            <stop offset="100%" stopColor="#FFEDD5" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-rm)" />
        {[
          { x: 76, n: '7', c: '#DC2626', r: -6 },
          { x: 132, n: '8', c: '#2563EB', r: -2 },
          { x: 188, n: '9', c: '#D97706', r: 2 },
          { x: 244, n: '★', c: '#0F172A', r: 6 },
        ].map((t, i) => (
          <g key={i} transform={`translate(${t.x}, 72) rotate(${t.r})`}>
            <rect x="-22" y="-32" width="44" height="64" rx="8" fill="#FFFFFF" stroke="#FED7AA" strokeWidth="2.5" />
            <text y="9" textAnchor="middle" fill={t.c} fontSize="26" fontWeight="bold">{t.n}</text>
          </g>
        ))}
      </svg>
    );
  }

  if (game === 'loveletter') {
    return (
      <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cov-ll" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF1F2" />
            <stop offset="100%" stopColor="#FCE7F3" />
          </linearGradient>
        </defs>
        <rect width="320" height="140" fill="url(#cov-ll)" />
        <rect x="94" y="34" width="132" height="78" rx="10" fill="#FFFFFF" stroke="#F9A8D4" strokeWidth="2.5" />
        <path d="M94 38 L160 80 L226 38" fill="none" stroke="#F472B6" strokeWidth="2.5" />
        <circle cx="160" cy="76" r="16" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
        <text x="160" y="82" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="bold">♥</text>
      </svg>
    );
  }

  // doudizhu
  return (
    <svg viewBox="0 0 320 140" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="cov-ddz" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ECFDF5" />
          <stop offset="100%" stopColor="#D1FAE5" />
        </linearGradient>
      </defs>
      <rect width="320" height="140" fill="url(#cov-ddz)" />
      {/* 3 Fanned Poker Cards */}
      <g transform="translate(118, 76) rotate(-16)">
        <rect x="-26" y="-38" width="52" height="76" rx="8" fill="#FFFFFF" stroke="#A7F3D0" strokeWidth="2" />
        <text x="-16" y="-18" fill="#1C1917" fontSize="14" fontWeight="bold">♠</text>
        <text x="0" y="12" textAnchor="middle" fill="#1C1917" fontSize="22" fontWeight="bold">2</text>
      </g>
      <g transform="translate(160, 68)">
        <rect x="-28" y="-42" width="56" height="84" rx="8" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2.5" />
        <text x="0" y="-12" textAnchor="middle" fill="#DC2626" fontSize="13" fontWeight="bold">大王</text>
        <text x="0" y="18" textAnchor="middle" fill="#DC2626" fontSize="26" fontWeight="bold">★</text>
      </g>
      <g transform="translate(202, 76) rotate(16)">
        <rect x="-26" y="-38" width="52" height="76" rx="8" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="2" />
        <text x="-16" y="-18" fill="#DC2626" fontSize="14" fontWeight="bold">♥</text>
        <text x="0" y="12" textAnchor="middle" fill="#DC2626" fontSize="22" fontWeight="bold">A</text>
      </g>
    </svg>
  );
};
