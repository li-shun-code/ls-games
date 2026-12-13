import React from 'react';
import {
  Sparkles,
  Cpu,
  ArrowRight,
  Settings2,
  ShieldCheck,
  Swords,
  CircleDot,
  Moon,
  Spade,
  Trophy,
  RotateCcw,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../services/llm';
import { PlatformStats } from '../services/stats';

export type GameId = 'lobby' | 'xiangqi' | 'gomoku' | 'werewolf' | 'doudizhu';

interface LobbyProps {
  llmConfig: LLMConfig;
  stats: PlatformStats;
  onSelectGame: (game: GameId) => void;
  onOpenLLMConfig: () => void;
  onResetStats: () => void;
}

const GAMES: {
  id: Exclude<GameId, 'lobby'>;
  title: string;
  subtitle: string;
  description: string;
  programAI: string;
  llmAI: string;
  accent: string;
  badge: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'xiangqi',
    title: '中国象棋',
    subtitle: '楚河汉界 · 运筹帷幄',
    description:
      '完整遵循传统象棋规则（蹩马腿、塞象眼、炮翻山、将帅照面禁手、将军/绝杀判定），内置经典残局挑战、吃子子力差与中文棋谱。',
    programAI: 'Alpha-Beta 剪枝 + 子力位置评估 + MVV-LVA 排序（3档难度）',
    llmAI: '大模型从合法招法中全局审局决策并输出中文棋评',
    accent: 'hover:border-red-300 hover:shadow-red-500/10',
    badge: '红黑博弈',
    icon: <Swords className="w-6 h-6 text-red-600" />,
  },
  {
    id: 'gomoku',
    title: '五子棋',
    subtitle: '十五路纵横 · 五连制胜',
    description:
      '经典 15×15 木纹棋盘，配备实时局势胜率条、手数显示、落子战术提示、五连高亮、执黑/执白切换与随时悔棋。',
    programAI: '棋型威胁评估（活四/冲四/双活三）+ Alpha-Beta 极小极大搜索',
    llmAI: '大模型读取棋盘坐标与活跃候选点，输出攻守落子与解说',
    accent: 'hover:border-amber-300 hover:shadow-amber-500/10',
    badge: '极速对弈',
    icon: <CircleDot className="w-6 h-6 text-amber-600" />,
  },
  {
    id: 'werewolf',
    title: '狼人杀',
    subtitle: '月夜狼影 · 真假难辨',
    description:
      '支持 6 人速推局与 9 人标准局（狼人/预言家/女巫/猎人/平民），完整覆盖夜晚技能、白天发言推理、票型追踪与终局复盘。',
    programAI: '信念怀疑度推断 + 发言语义感知引擎，离线也能畅快推理',
    llmAI: '每位 AI 玩家独立私密视野，自然语言飙戏、伪装与逻辑辩论',
    accent: 'hover:border-indigo-300 hover:shadow-indigo-500/10',
    badge: '语言推理',
    icon: <Moon className="w-6 h-6 text-indigo-600" />,
  },
  {
    id: 'doudizhu',
    title: '斗地主',
    subtitle: '三人牌局 · 炸弹翻倍',
    description:
      '经典 54 张扑克三人斗地主，完整支持叫分抢地主、底牌展示、全牌型校验（顺子/连对/飞机/炸弹/王炸）、出牌提示与倍率翻倍。',
    programAI: '叫分评估 + 拆牌走牌策略 + 农民队友协同放行算法（3档难度）',
    llmAI: '大模型审视剩余牌数与阵营局势，智能决策跟牌、炸弹与过牌',
    accent: 'hover:border-emerald-300 hover:shadow-emerald-500/10',
    badge: '经典牌局',
    icon: <Spade className="w-6 h-6 text-emerald-600" />,
  },
];

export const Lobby: React.FC<LobbyProps> = ({
  llmConfig,
  stats,
  onSelectGame,
  onOpenLLMConfig,
  onResetStats,
}) => {
  const llmReady = isLLMReady(llmConfig);
  const totalGames =
    stats.xiangqi.wins +
    stats.xiangqi.losses +
    stats.xiangqi.draws +
    stats.gomoku.wins +
    stats.gomoku.losses +
    stats.gomoku.draws +
    stats.werewolf.wins +
    stats.werewolf.losses +
    stats.doudizhu.wins +
    stats.doudizhu.losses;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-10 space-y-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-stone-200 bg-white p-7 sm:p-9 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% 纯前端运行 · 零后端依赖 · 合成音效 · 双引擎 AI
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold text-stone-900 tracking-tight">
            弈境 · 智棋杀
          </h1>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            集成了<strong className="text-stone-900">中国象棋</strong>、
            <strong className="text-stone-900">五子棋</strong>、
            <strong className="text-stone-900">狼人杀</strong>与
            <strong className="text-stone-900">斗地主</strong>的纯 Web 端桌游平台。
            无需配置任何大模型即可通过内置程序算法离线畅玩；配置任意 OpenAI 兼容接口后，更可解锁大模型直连对弈与深度策略博弈。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenLLMConfig}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-stone-900 text-white hover:bg-stone-800 transition-colors shadow-sm"
            >
              <Settings2 className="w-4 h-4" />
              {llmReady ? `已连接大模型 (${llmConfig.model})` : '配置前端大模型接口'}
            </button>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-600">
              {llmReady ? (
                <>
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>当前模式：大模型 AI（失败时自动回退程序 AI）</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4 text-amber-600" />
                  <span>当前模式：内置程序 AI（离线即开即玩）</span>
                </>
              )}
            </div>
            {totalGames > 0 && (
              <button
                type="button"
                onClick={onResetStats}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-500 hover:text-stone-900 transition-colors"
                title="清空本地战绩记录"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置战绩 ({totalGames}局)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Game Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {GAMES.map((g) => {
          const rec = stats[g.id];
          const played = rec.wins + rec.losses + rec.draws;
          const winRate = played > 0 ? Math.round((rec.wins / played) * 100) : null;

          return (
            <div
              key={g.id}
              onClick={() => onSelectGame(g.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectGame(g.id);
              }}
              className={`group cursor-pointer rounded-3xl border border-stone-200 bg-white p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${g.accent}`}
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="p-2.5 rounded-2xl bg-stone-50 border border-stone-200/80">
                    {g.icon}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap justify-end">
                    {played > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        <Trophy className="w-3 h-3" />
                        {rec.wins}胜 {rec.losses}负 ({winRate}%)
                      </span>
                    )}
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600">
                      {g.badge}
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="text-lg font-serif font-bold text-stone-900 group-hover:text-amber-700 transition-colors">
                    {g.title}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">{g.subtitle}</p>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed">{g.description}</p>

                <div className="space-y-2 pt-3 border-t border-stone-100 text-[11px]">
                  <div className="flex items-start gap-2 text-stone-600">
                    <Cpu className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-800">程序 AI：</strong>
                      {g.programAI}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-stone-500">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-700">大模型：</strong>
                      {g.llmAI}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 flex items-center justify-between text-xs font-semibold text-amber-700 group-hover:text-amber-600">
                <span>进入对局</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
