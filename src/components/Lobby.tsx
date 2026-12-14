import React, { useState } from 'react';
import {
  Sparkles,
  Cpu,
  Play,
  Settings2,
  Trophy,
  RotateCcw,
  Crown,
  Flame,
  Users,
  Search,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../services/llm';
import { PlatformStats } from '../services/stats';
import { AvatarId, GameAvatar, GameCoverArt } from './GameAvatars';

export type GameId =
  | 'lobby'
  | 'xiangqin'
  | 'clashroyale'
  | 'clawmachine'
  | 'xiuxian'
  | 'xiangqi'
  | 'gomoku'
  | 'werewolf'
  | 'doudizhu'
  | 'splendor'
  | 'codenames'
  | 'avalon'
  | 'rummikub'
  | 'loveletter';

type CategoryFilter = 'all' | 'arcade' | 'rpg' | 'chess' | 'cards' | 'strategy' | 'deduction';

interface LobbyProps {
  llmConfig: LLMConfig;
  stats: PlatformStats;
  onSelectGame: (game: GameId) => void;
  onOpenLLMConfig: () => void;
  onResetStats: () => void;
}

interface GameRoomMeta {
  id: Exclude<GameId, 'lobby'>;
  category: Exclude<CategoryFilter, 'all'>;
  title: string;
  tagline: string;
  playersLabel: string;
  modeTag: string;
  hot?: boolean;
  isNew?: boolean;
  avatars: AvatarId[];
  accentBorder: string;
  btnColor: string;
}

const GAME_ROOMS: GameRoomMeta[] = [
  {
    id: 'xiangqin',
    category: 'rpg',
    title: '相亲模拟器 · 实景都市恋爱',
    tagline: '4大男主 × 7位独立来源实景女主 · 单时间线6幕45节点分支回溯 · 微信红包/转账/借钱/美团外卖全闭环',
    playersLabel: '单人沉浸互动剧',
    modeTag: '剧情恋爱',
    hot: true,
    isNew: true,
    avatars: ['royal_princess', 'xiuxian_fox', 'player'],
    accentBorder: 'hover:border-sky-300',
    btnColor: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    id: 'clashroyale',
    category: 'strategy',
    title: '皇室战纪 · 圣水对决',
    tagline: '24名经典兵种法术自由构筑8卡组 · 双路实时推塔 · 支持三档人机与大模型AI指挥官',
    playersLabel: '1v1 实时卡牌推塔',
    modeTag: '策略桌游',
    hot: true,
    isNew: true,
    avatars: ['royal_guard', 'avalon_percival', 'royal_princess'],
    accentBorder: 'hover:border-sky-300',
    btnColor: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    id: 'clawmachine',
    category: 'arcade',
    title: '星梦抓娃娃机 · 3D',
    tagline: 'Three.js 3D实景机台 · 10款精美毛绒盲盒娃娃 · 多视角精准控爪 & 黄金强力保底',
    playersLabel: '单人3D电玩',
    modeTag: '休闲电玩',
    hot: true,
    isNew: true,
    avatars: ['claw_bunny', 'claw_bear'],
    accentBorder: 'hover:border-sky-300',
    btnColor: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    id: 'xiuxian',
    category: 'rpg',
    title: '青冥仙途 · 真人实景修仙',
    tagline: '真人古装与实景山川 · 控火炼丹、回合制斗法、闭关破境、灵宠协战、古阵解密 & 红颜道侣双修',
    playersLabel: '单人沉浸式RPG',
    modeTag: '剧情修仙',
    hot: true,
    isNew: true,
    avatars: ['xiuxian_sword', 'xiuxian_fox', 'royal_princess'],
    accentBorder: 'hover:border-sky-300',
    btnColor: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    id: 'xiangqi',
    category: 'chess',
    title: '中国象棋',
    tagline: '楚河汉界 · 残局挑战 & Alpha-Beta 国手',
    playersLabel: '1v1 人机博弈',
    modeTag: '棋类博弈',
    hot: true,
    avatars: ['xiangqi_red', 'xiangqi_black'],
    accentBorder: 'hover:border-red-300',
    btnColor: 'bg-red-600 hover:bg-red-700 text-white',
  },
  {
    id: 'gomoku',
    category: 'chess',
    title: '五子棋',
    tagline: '十五路纵横 · 胜率分析 & 极速五连',
    playersLabel: '1v1 极速开局',
    modeTag: '棋类博弈',
    avatars: ['gomoku_black', 'gomoku_white'],
    accentBorder: 'hover:border-amber-300',
    btnColor: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  {
    id: 'doudizhu',
    category: 'cards',
    title: '欢乐斗地主',
    tagline: '叫分抢地主 · 炸弹翻倍 & 农民配合 AI',
    playersLabel: '3人牌局',
    modeTag: '扑克牌局',
    hot: true,
    avatars: ['ddz_landlord', 'ddz_farmer_a', 'ddz_farmer_b'],
    accentBorder: 'hover:border-emerald-300',
    btnColor: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  {
    id: 'loveletter',
    category: 'cards',
    title: '情书',
    tagline: '16张经典宫廷记牌 · 步步惊心 & 心理博弈',
    playersLabel: '4人宫廷牌局',
    modeTag: '扑克牌局',
    isNew: true,
    avatars: ['royal_princess', 'royal_noble', 'royal_guard'],
    accentBorder: 'hover:border-pink-300',
    btnColor: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  {
    id: 'splendor',
    category: 'strategy',
    title: '璀璨宝石',
    tagline: '收集宝石筑建引擎 · 抢占贵族声望 15 分',
    playersLabel: '1v1 引擎构筑',
    modeTag: '策略桌游',
    hot: true,
    isNew: true,
    avatars: ['player', 'gem_merchant'],
    accentBorder: 'hover:border-amber-300',
    btnColor: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  {
    id: 'rummikub',
    category: 'strategy',
    title: '拉密数字牌',
    tagline: '以色列麻将 · 数字顺子刻子重组 & 百搭牌',
    playersLabel: '1v1 数字重组',
    modeTag: '策略桌游',
    isNew: true,
    avatars: ['player', 'rummikub_ai'],
    accentBorder: 'hover:border-orange-300',
    btnColor: 'bg-orange-600 hover:bg-orange-700 text-white',
  },
  {
    id: 'werewolf',
    category: 'deduction',
    title: '月夜狼人杀',
    tagline: '6人/9人局 · 身份飙戏 & AI 逻辑辩论',
    playersLabel: '6~9人语音/文字局',
    modeTag: '推理聚会',
    hot: true,
    avatars: ['role_werewolf', 'role_seer', 'role_witch', 'role_hunter'],
    accentBorder: 'hover:border-indigo-300',
    btnColor: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  },
  {
    id: 'avalon',
    category: 'deduction',
    title: '阿瓦隆',
    tagline: '梅林与莫甘娜 · 无淘汰高能圆桌推理 & 刺客逆转',
    playersLabel: '5人圆桌骑士',
    modeTag: '推理聚会',
    hot: true,
    isNew: true,
    avatars: ['avalon_merlin', 'avalon_percival', 'avalon_morgana', 'avalon_assassin'],
    accentBorder: 'hover:border-sky-300',
    btnColor: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    id: 'codenames',
    category: 'deduction',
    title: '行动代号',
    tagline: '红蓝特工脑洞联想 · 一词串联多义 & 避开黑杀手',
    playersLabel: '红蓝特工对抗',
    modeTag: '推理聚会',
    isNew: true,
    avatars: ['spy_red', 'spy_blue'],
    accentBorder: 'hover:border-rose-300',
    btnColor: 'bg-stone-900 hover:bg-stone-800 text-white',
  },
];

function getPlayerRank(totalWins: number): { title: string; color: string } {
  if (totalWins >= 25) return { title: '传奇弈圣', color: 'bg-amber-100 text-amber-800 border-amber-300' };
  if (totalWins >= 12) return { title: '金牌大师', color: 'bg-purple-100 text-purple-800 border-purple-200' };
  if (totalWins >= 5) return { title: '进阶棋士', color: 'bg-sky-100 text-sky-800 border-sky-200' };
  return { title: '初入弈境', color: 'bg-stone-100 text-stone-700 border-stone-200' };
}

export const Lobby: React.FC<LobbyProps> = ({
  llmConfig,
  stats,
  onSelectGame,
  onOpenLLMConfig,
  onResetStats,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const llmReady = isLLMReady(llmConfig);

  const allRecords = Object.values(stats);
  const totalWins = allRecords.reduce((s, r) => s + r.wins, 0);
  const totalLosses = allRecords.reduce((s, r) => s + r.losses, 0);
  const totalDraws = allRecords.reduce((s, r) => s + r.draws, 0);
  const totalGames = totalWins + totalLosses + totalDraws;
  const overallWinRate = totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0;
  const rank = getPlayerRank(totalWins);

  const categoryCounts: Record<CategoryFilter, number> = {
    all: GAME_ROOMS.length,
    arcade: GAME_ROOMS.filter((r) => r.category === 'arcade').length,
    rpg: GAME_ROOMS.filter((r) => r.category === 'rpg').length,
    chess: GAME_ROOMS.filter((r) => r.category === 'chess').length,
    cards: GAME_ROOMS.filter((r) => r.category === 'cards').length,
    strategy: GAME_ROOMS.filter((r) => r.category === 'strategy').length,
    deduction: GAME_ROOMS.filter((r) => r.category === 'deduction').length,
  };

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const visibleRooms = GAME_ROOMS.filter((r) => {
    const matchCategory = category === 'all' || r.category === category;
    const matchSearch =
      !trimmedSearch ||
      r.title.toLowerCase().includes(trimmedSearch) ||
      r.tagline.toLowerCase().includes(trimmedSearch) ||
      r.modeTag.toLowerCase().includes(trimmedSearch);
    return matchCategory && matchSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-5 sm:space-y-6">
      {/* Player Hall Header Banner */}
      <section className="rounded-3xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Player Profile & Rank */}
        <div className="flex items-center gap-3.5 sm:gap-4">
          <div className="relative">
            <GameAvatar id="player" className="w-14 h-14 sm:w-16 sm:h-16 ring-2 ring-amber-300 shadow-sm" />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-white" />
            </span>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-serif font-bold text-stone-900">
                弈境玩家
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${rank.color}`}
              >
                <Crown className="w-3 h-3" />
                {rank.title}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
              <span>
                总对局 <strong className="text-stone-900">{totalGames}</strong>
              </span>
              <span>
                胜场 <strong className="text-emerald-600">{totalWins}</strong>
              </span>
              <span>
                胜率 <strong className="text-amber-600">{overallWinRate}%</strong>
              </span>
              {totalGames > 0 && (
                <button
                  type="button"
                  onClick={onResetStats}
                  className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-700 transition-colors"
                  title="重置战绩"
                >
                  <RotateCcw className="w-3 h-3" />
                  重置
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: AI Engine Quick Status & LLM Config */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium ${
              llmReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50/80 text-amber-800'
            }`}
          >
            {llmReady ? (
              <>
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[160px] sm:max-w-none">
                  大模型在线 · {llmConfig.model}
                </span>
              </>
            ) : (
              <>
                <Cpu className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>本地程序 AI 就绪（免配置畅玩）</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenLLMConfig}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 transition-colors shadow-sm"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{llmReady ? '模型设置' : '配置大模型'}</span>
          </button>
        </div>
      </section>

      {/* Hall Category Tabs + Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-white p-1 rounded-2xl border border-stone-200 shadow-sm overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `全部游戏 (${categoryCounts.all})` },
              { id: 'arcade', label: `休闲电玩 (${categoryCounts.arcade})` },
              { id: 'rpg', label: `剧情修仙 (${categoryCounts.rpg})` },
              { id: 'chess', label: `棋类博弈 (${categoryCounts.chess})` },
              { id: 'cards', label: `扑克牌局 (${categoryCounts.cards})` },
              { id: 'strategy', label: `策略桌游 (${categoryCounts.strategy})` },
              { id: 'deduction', label: `推理聚会 (${categoryCounts.deduction})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`shrink-0 px-3.5 py-2 sm:py-1.5 rounded-xl text-sm sm:text-xs font-semibold transition-all ${
                category === tab.id
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-56 shrink-0">
          <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索游戏名称或玩法..."
            className="w-full pl-9 sm:pl-8 pr-3 py-2.5 sm:py-2 rounded-xl border border-stone-200 bg-white text-base sm:text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 shadow-sm"
          />
        </div>
      </div>

      {/* Game Hall Room Cards Grid */}
      {visibleRooms.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white py-12 text-center text-sm text-stone-400">
          没有找到匹配「{searchQuery}」的游戏房间
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {visibleRooms.map((room) => {
            const rec = stats[room.id];
            const played = rec.wins + rec.losses + rec.draws;
            const winRate = played > 0 ? Math.round((rec.wins / played) * 100) : null;

            return (
              <div
                key={room.id}
                onClick={() => onSelectGame(room.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectGame(room.id);
                }}
                className={`group cursor-pointer rounded-3xl border border-stone-200 bg-white overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${room.accentBorder}`}
              >
                {/* Top Illustrated Cover Banner */}
                <div className="relative overflow-hidden border-b border-stone-100">
                  <GameCoverArt
                    game={room.id}
                    className="w-full h-36 sm:h-40 transition-transform duration-300 group-hover:scale-105"
                  />
                  {/* Top-left Mode / Hot / New Badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 backdrop-blur text-stone-800 border border-stone-200/80 shadow-sm">
                      {room.modeTag}
                    </span>
                    {room.hot && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500 text-white shadow-sm">
                        <Flame className="w-3 h-3" />
                        热门
                      </span>
                    )}
                    {room.isNew && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500 text-white shadow-sm">
                        上新
                      </span>
                    )}
                  </div>

                  {/* Top-right Personal Win Badge */}
                  {played > 0 && (
                    <div className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 backdrop-blur text-amber-700 border border-amber-200 shadow-sm">
                      <Trophy className="w-3 h-3" />
                      {winRate}% 胜率
                    </div>
                  )}

                  {/* Bottom-left Overlapping Character SVG Avatars */}
                  <div className="absolute bottom-2.5 left-3 flex items-center -space-x-2">
                    {room.avatars.map((av) => (
                      <GameAvatar
                        key={av}
                        id={av}
                        className="w-8 h-8 ring-2 ring-white shadow-sm"
                      />
                    ))}
                  </div>
                </div>

                {/* Room Info & Action Button */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-serif font-bold text-stone-900">
                        {room.title}
                      </h2>
                      <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                        <Users className="w-3 h-3" />
                        {room.playersLabel}
                      </span>
                    </div>
                    <p className="text-sm sm:text-xs text-stone-500 leading-relaxed">{room.tagline}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                    <div className="text-xs sm:text-[11px] text-stone-400">
                      {played > 0 ? `${rec.wins}胜 ${rec.losses}负` : '尚未开局'}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-sm sm:text-xs font-semibold shadow-sm transition-colors ${room.btnColor}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      进入房间
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
