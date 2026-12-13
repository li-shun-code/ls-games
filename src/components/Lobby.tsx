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
  Trophy,
  RotateCcw,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../services/llm';
import { PlatformStats } from '../services/stats';

export type GameId = 'lobby' | 'xiangqi' | 'gomoku' | 'werewolf';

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
    accent: 'from-red-600/20 via-amber-600/10 to-stone-900 border-red-900/50 hover:border-amber-500/70',
    badge: '红黑博弈',
    icon: <Swords className="w-6 h-6 text-red-400" />,
  },
  {
    id: 'gomoku',
    title: '五子棋',
    subtitle: '十五路纵横 · 五连制胜',
    description:
      '经典 15×15 木纹棋盘，配备实时局势胜率条、手数显示、落子战术提示、五连高亮、执黑/执白切换与随时悔棋。',
    programAI: '棋型威胁评估（活四/冲四/双活三）+ Alpha-Beta 极小极大搜索',
    llmAI: '大模型读取棋盘坐标与活跃候选点，输出攻守落子与解说',
    accent: 'from-amber-600/20 via-yellow-600/10 to-stone-900 border-amber-900/50 hover:border-amber-500/70',
    badge: '极速对弈',
    icon: <CircleDot className="w-6 h-6 text-amber-400" />,
  },
  {
    id: 'werewolf',
    title: '狼人杀',
    subtitle: '月夜狼影 · 真假难辨',
    description:
      '支持 6 人速推局与 9 人标准局（狼人/预言家/女巫/猎人/平民），完整覆盖夜晚技能、白天发言推理、票型追踪与终局复盘。',
    programAI: '信念怀疑度推断 + 发言语义感知引擎，离线也能畅快推理',
    llmAI: '每位 AI 玩家独立私密视野，自然语言飙戏、伪装与逻辑辩论',
    accent: 'from-indigo-600/20 via-purple-600/10 to-stone-900 border-indigo-900/50 hover:border-indigo-400/70',
    badge: '语言推理',
    icon: <Moon className="w-6 h-6 text-indigo-400" />,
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
    stats.werewolf.losses;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-12 space-y-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-stone-800 bg-gradient-to-br from-stone-900 via-stone-900/95 to-amber-950/30 p-7 sm:p-10">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% 纯前端运行 · 零后端依赖 · 合成音效 · 双引擎 AI
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold text-stone-50 tracking-tight">
            弈境 · 智棋杀
          </h1>
          <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
            集成了<strong>中国象棋</strong>、<strong>五子棋</strong>与<strong>狼人杀</strong>的纯 Web 端桌游平台。
            无需配置任何大模型即可通过内置程序算法离线畅玩；配置任意 OpenAI 兼容接口后，更可解锁大模型直连对弈与狼人杀深度辩论。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenLLMConfig}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20"
            >
              <Settings2 className="w-4 h-4" />
              {llmReady ? `已连接大模型 (${llmConfig.model})` : '配置前端大模型接口'}
            </button>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-stone-700/80 bg-stone-950/60 text-xs text-stone-300">
              {llmReady ? (
                <>
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>当前模式：大模型 AI（失败时自动回退程序 AI）</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4 text-amber-400" />
                  <span>当前模式：内置程序 AI（离线即开即玩）</span>
                </>
              )}
            </div>
            {totalGames > 0 && (
              <button
                type="button"
                onClick={onResetStats}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-800 bg-stone-900/80 text-xs text-stone-400 hover:text-stone-200 transition-colors"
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
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
              className={`group cursor-pointer rounded-3xl border bg-gradient-to-b p-6 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl ${g.accent}`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="p-3 rounded-2xl bg-stone-950/70 border border-stone-800">
                    {g.icon}
                  </div>
                  <div className="flex items-center gap-2">
                    {played > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        <Trophy className="w-3 h-3" />
                        {rec.wins}胜 {rec.losses}负 ({winRate}%)
                      </span>
                    )}
                    <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-stone-950/70 text-stone-300 border border-stone-800">
                      {g.badge}
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="text-xl font-serif font-bold text-stone-100 group-hover:text-amber-200 transition-colors">
                    {g.title}
                  </h2>
                  <p className="text-xs text-stone-400 mt-0.5">{g.subtitle}</p>
                </div>

                <p className="text-xs text-stone-300 leading-relaxed">{g.description}</p>

                <div className="space-y-2 pt-2 border-t border-stone-800/80 text-[11px]">
                  <div className="flex items-start gap-2 text-stone-300">
                    <Cpu className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-200">程序 AI：</strong>
                      {g.programAI}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-stone-400">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-300">大模型：</strong>
                      {g.llmAI}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 flex items-center justify-between text-xs font-semibold text-amber-300 group-hover:text-amber-200">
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
