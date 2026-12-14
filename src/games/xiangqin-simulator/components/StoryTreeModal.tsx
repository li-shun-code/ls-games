import { useState } from 'react';
import { GitBranch, Lock, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { HEROINES } from '../data/heroines';
import { STORY_NODE_LIST, STORY_NODES } from '../data/storyTree';
import { useXiangqinStore } from '../store/useXiangqinStore';

interface StoryTreeModalProps {
  open: boolean;
  onClose: () => void;
}

const NODE_W = 190;
const NODE_H = 74;
const CANVAS_W = 3120;
const CANVAS_H = 1140;

export function StoryTreeModal({ open, onClose }: StoryTreeModalProps) {
  const {
    currentNodeId,
    unlockedNodeIds,
    unlockedEndingIds,
    nodeSnapshots,
    jumpToNode,
  } = useXiangqinStore();

  const [selectedId, setSelectedId] = useState<string>(currentNodeId);

  if (!open) return null;

  const selectedNode = STORY_NODES[selectedId] ?? STORY_NODES[currentNodeId];
  const isSelectedUnlocked = unlockedNodeIds.includes(selectedNode.id);
  const selectedSnap = nodeSnapshots[selectedNode.id];
  const totalEndings = STORY_NODE_LIST.filter((n) => n.isEnding).length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#080d16]/95 text-white backdrop-blur-md pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* 顶部栏 */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold tracking-wide sm:text-base">
              单时间线剧情分支树 · 6幕全图谱
            </h2>
            <p className="text-[11px] text-white/60">
              单指/鼠标拖拽平移浏览，点击任意已解锁节点可重温或从快照改写
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-1.5 rounded-full border border-[#C5A46D]/40 bg-[#C5A46D]/10 px-3 py-1 text-xs text-[#E2C275] sm:flex">
            <Trophy className="h-3.5 w-3.5" />
            <span>
              节点 {unlockedNodeIds.length}/{STORY_NODE_LIST.length} · 结局{' '}
              {unlockedEndingIds.length}/{totalEndings}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 中间：支持触摸平移滚动的大画布交互流程图 */}
      <div className="relative flex-1 overflow-auto touch-pan-x touch-pan-y bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] p-5">
        <div
          className="relative"
          style={{ width: `${CANVAS_W}px`, height: `${CANVAS_H}px` }}
        >
          {/* SVG 连线 */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          >
            {STORY_NODE_LIST.map((node) =>
              (node.treeParentIds ?? []).map((pid) => {
                const parent = STORY_NODES[pid];
                if (!parent) return null;
                const x1 = parent.treeX + NODE_W;
                const y1 = parent.treeY + NODE_H / 2;
                const x2 = node.treeX;
                const y2 = node.treeY + NODE_H / 2;
                const cx = (x1 + x2) / 2;
                const active =
                  unlockedNodeIds.includes(pid) && unlockedNodeIds.includes(node.id);
                return (
                  <path
                    key={`${pid}->${node.id}`}
                    d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={active ? '#38bdf8' : 'rgba(148,163,184,0.22)'}
                    strokeWidth={active ? 2.4 : 1.5}
                    strokeDasharray={active ? undefined : '5 5'}
                  />
                );
              }),
            )}
          </svg>

          {/* 节点卡片 */}
          {STORY_NODE_LIST.map((node) => {
            const unlocked = unlockedNodeIds.includes(node.id);
            const isCurrent = node.id === currentNodeId;
            const isSelected = node.id === selectedNode.id;
            const heroine = node.heroineId ? HEROINES[node.heroineId] : undefined;

            let borderCls = 'border-white/15 bg-slate-900/80 text-white/50';
            if (unlocked) {
              borderCls = node.isEnding
                ? node.endingType === 'HE'
                  ? 'border-[#E2C275] bg-amber-950/60 text-white'
                  : 'border-rose-400/60 bg-rose-950/50 text-white'
                : 'border-sky-400/50 bg-slate-800/90 text-white';
            }
            if (isSelected) {
              borderCls += ' ring-2 ring-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.35)]';
            }

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedId(node.id)}
                style={{
                  left: `${node.treeX}px`,
                  top: `${node.treeY}px`,
                  width: `${NODE_W}px`,
                  height: `${NODE_H}px`,
                }}
                className={`absolute flex flex-col justify-between rounded-xl border p-2.5 text-left transition hover:scale-[1.03] cursor-pointer ${borderCls}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-medium text-sky-300/90">
                    第{node.chapter}幕{heroine ? ` · ${heroine.name}` : ''}
                  </span>
                  {isCurrent && (
                    <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      当前
                    </span>
                  )}
                  {!unlocked && <Lock className="h-3 w-3 text-white/40" />}
                </div>
                <div className="line-clamp-2 text-xs font-semibold leading-snug">
                  {unlocked ? node.title : '？？？未解锁分支'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 底部节点详情与跳转操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-950/90 px-4 py-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[11px] text-sky-300">
              {selectedNode.chapterTitle}
            </span>
            <span className="truncate text-sm font-bold text-white">
              {isSelectedUnlocked ? selectedNode.title : '未解锁剧情节点'}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-white/65">
            {isSelectedUnlocked
              ? selectedSnap
                ? `快照：${selectedSnap.savedAt} ｜ 存款 ¥${selectedSnap.stats.savings.toLocaleString()}`
                : '已解锁剧情节点，可随时点击右侧重温或改写'
              : '推进前序剧情或满足门禁条件后即可解锁此节点'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!isSelectedUnlocked}
            onClick={() => {
              jumpToNode(selectedNode.id, 'replay_only');
              onClose();
            }}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            仅重温
          </button>
          <button
            type="button"
            disabled={!isSelectedUnlocked}
            onClick={() => {
              jumpToNode(selectedNode.id, 'rebranch');
              onClose();
            }}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            从此改写
          </button>
        </div>
      </div>
    </div>
  );
}
