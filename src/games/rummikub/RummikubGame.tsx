import React, { useState, useEffect, useRef } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Sparkles,
  Cpu,
  ArrowUpDown,
  Lightbulb,
  Check,
  Plus,
  Loader2,
  Layers,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { CHARACTER_VOICES, playPresetVoice, speak, waitForTTSIdle } from '../../lib/tts';
import { recordGameOutcome } from '../../services/stats';
import { GameAvatar } from '../../components/GameAvatars';
import {
  RummiTile,
  RummikubState,
  TILE_COLOR_META,
  createRummikubGame,
  findBestMeldInHand,
  handPenaltySum,
  sortTilesByColor,
  sortTilesByNumber,
  validateMeld,
} from './engine';
import { runRummikubAITurn } from './ai';

interface RummikubGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

export const RummikubGame: React.FC<RummikubGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [require30, setRequire30] = useState<boolean>(false);
  const [state, setState] = useState<RummikubState>(() => createRummikubGame(false));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'number' | 'color'>('number');
  const [playedThisTurn, setPlayedThisTurn] = useState<boolean>(false);
  const [useLLM, setUseLLM] = useState<boolean>(false);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [aiComment, setAiComment] = useState<string>('');
  const [hintMsg, setHintMsg] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const recordedRef = useRef<boolean>(false);
  const llmReady = isLLMReady(llmConfig);
  const effectiveLLM = useLLM && llmReady;

  const resetGame = (req30 = require30) => {
    setRequire30(req30);
    setState(createRummikubGame(req30));
    setSelectedIds([]);
    setPlayedThisTurn(false);
    setAiBusy(false);
    setAiComment('');
    setHintMsg('');
    recordedRef.current = false;
    sound.playStoneClick(80);
  };

  useEffect(() => {
    if (state.winner && !recordedRef.current) {
      recordedRef.current = true;
      if (state.winner === 'human') {
        sound.playWin();
        playPresetVoice('win');
        recordGameOutcome('rummikub', 'win');
      } else if (state.winner === 'ai') {
        sound.playLose();
        playPresetVoice('lose');
        recordGameOutcome('rummikub', 'loss');
      } else {
        playPresetVoice('draw');
        recordGameOutcome('rummikub', 'draw');
      }
      onStatsUpdated?.();
    }
  }, [state.winner, onStatsUpdated]);

  // AI Turn
  useEffect(() => {
    if (state.winner || state.turn !== 'ai') return;
    let cancelled = false;
    setAiBusy(true);

    const runAI = async () => {
      try {
        await waitForTTSIdle();
        if (cancelled) return;
        const aiDelay = 950 + Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, aiDelay));
        if (cancelled) return;
        const res = await runRummikubAITurn(state, llmConfig, effectiveLLM);
        if (cancelled) return;
        sound.playPieceMove();
        setAiComment(res.comment);
        if (effectiveLLM && res.comment && !res.nextState.winner) {
          speak(res.comment, { voice: CHARACTER_VOICES.rummikubAI, interrupt: false });
        }
        setState(res.nextState);
        setPlayedThisTurn(false);
      } finally {
        if (!cancelled) setAiBusy(false);
      }
    };

    runAI();
    return () => {
      cancelled = true;
    };
  }, [state, llmConfig, effectiveLLM]);

  const isHumanTurn = state.turn === 'human' && !state.winner && !aiBusy;
  const displayedHand =
    sortMode === 'number' ? sortTilesByNumber(state.humanHand) : sortTilesByColor(state.humanHand);
  const selectedTiles = state.humanHand.filter((t) => selectedIds.includes(t.id));
  const selectedCheck = validateMeld(selectedTiles);

  const toggleSelect = (id: string) => {
    if (!isHumanTurn) return;
    sound.playStoneClick(30);
    setHintMsg('');
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePlayMeld = () => {
    if (!isHumanTurn || !selectedCheck.valid) return;
    if (!state.humanMelded && selectedCheck.points < 30) {
      setHintMsg(`破冰失败：当前所选仅 ${selectedCheck.points} 点，首次出牌需 ≥ 30 点`);
      return;
    }

    const idSet = new Set(selectedIds);
    const nextHand = state.humanHand.filter((t) => !idSet.has(t.id));
    const newMeld = {
      id: `m_h_${Date.now()}`,
      tiles: selectedCheck.ordered,
    };

    sound.playStoneClick(180);
    if (nextHand.length > 0) {
      playPresetVoice('rm_meld');
    }
    setSelectedIds([]);
    setHintMsg('');
    setPlayedThisTurn(true);

    setState((prev) => ({
      ...prev,
      table: [...prev.table, newMeld],
      humanHand: nextHand,
      humanMelded: true,
      winner: nextHand.length === 0 ? 'human' : null,
      lastAction:
        nextHand.length === 0
          ? '🎉 恭喜你打空所有数字牌，赢得胜利！'
          : `你打出了 ${selectedCheck.ordered.length} 张牌组 (${selectedCheck.points}点)，可继续出牌或结束回合`,
    }));
  };

  const handleAppendToMeld = (meldIndex: number) => {
    if (!isHumanTurn || selectedTiles.length === 0) return;
    if (!state.humanMelded) {
      setHintMsg('请先完成首次破冰出牌（≥30点），再向桌面牌组补牌');
      return;
    }

    const target = state.table[meldIndex];
    const check = validateMeld([...target.tiles, ...selectedTiles]);
    if (!check.valid) {
      setHintMsg('无法并入该牌组：合并后不符合顺子或同数字异色刻子规则');
      return;
    }

    const idSet = new Set(selectedIds);
    const nextHand = state.humanHand.filter((t) => !idSet.has(t.id));
    const nextTable = state.table.map((m, idx) =>
      idx === meldIndex ? { ...m, tiles: check.ordered } : m
    );

    sound.playStoneClick(150);
    setSelectedIds([]);
    setHintMsg('');
    setPlayedThisTurn(true);

    setState((prev) => ({
      ...prev,
      table: nextTable,
      humanHand: nextHand,
      winner: nextHand.length === 0 ? 'human' : null,
      lastAction:
        nextHand.length === 0
          ? '🎉 漂亮补牌清手，恭喜获胜！'
          : `你将 ${selectedTiles.length} 张牌并入了桌面牌组`,
    }));
  };

  const handleEndOrDraw = () => {
    if (!isHumanTurn) return;
    setSelectedIds([]);
    setHintMsg('');

    if (playedThisTurn) {
      sound.playDay();
      setPlayedThisTurn(false);
      setState((prev) => ({
        ...prev,
        turn: 'ai',
        lastAction: '你结束了回合，轮到数字大师',
      }));
      return;
    }

    // Haven't played: draw 1 tile from pool and pass
    if (state.pool.length > 0) {
      const nextPool = [...state.pool];
      const drawn = nextPool.pop()!;
      sound.playCapture();
      setState((prev) => ({
        ...prev,
        pool: nextPool,
        humanHand: [...prev.humanHand, drawn],
        turn: 'ai',
        lastAction: `你摸了 1 张新牌（${drawn.isJoker ? '百搭牌' : `${TILE_COLOR_META[drawn.color].name}${drawn.num}`}），轮到对手`,
      }));
    } else {
      const hSum = handPenaltySum(state.humanHand);
      const aSum = handPenaltySum(state.aiHand);
      setState((prev) => ({
        ...prev,
        winner: hSum < aSum ? 'human' : hSum > aSum ? 'ai' : 'draw',
        lastAction: `牌池已空结算点数：你 ${hSum} 点 vs AI ${aSum} 点`,
      }));
    }
  };

  const handleHint = () => {
    if (!isHumanTurn) return;
    const best = findBestMeldInHand(state.humanHand);
    if (best) {
      setSelectedIds(best.map((t) => t.id));
      const check = validateMeld(best);
      setHintMsg(`已为你选中一组合法牌型（${check.points} 点）`);
      sound.playStoneClick(110);
      return;
    }
    // Check single-tile append hint
    if (state.humanMelded) {
      for (const tile of state.humanHand) {
        for (let i = 0; i < state.table.length; i++) {
          if (validateMeld([...state.table[i].tiles, tile]).valid) {
            setSelectedIds([tile.id]);
            setHintMsg(`提示：选中的牌可直接点击桌面第 ${i + 1} 组进行补牌！`);
            sound.playStoneClick(110);
            return;
          }
        }
      }
    }
    setHintMsg('当前手牌暂无可直接打出的组合，建议点击“摸牌过”');
  };

  const renderTileBadge = (tile: RummiTile, size: 'sm' | 'lg' = 'lg', selected = false, onClick?: () => void) => {
    const meta = TILE_COLOR_META[tile.color];
    const baseSize =
      size === 'sm'
        ? 'w-8 h-10 sm:w-8 sm:h-10 text-sm rounded-lg'
        : 'w-11 h-14 sm:w-11 sm:h-14 text-base sm:text-lg rounded-xl';

    return (
      <button
        key={tile.id}
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={`${baseSize} border-2 bg-white flex flex-col items-center justify-center font-black shadow-sm transition-all select-none ${
          selected
            ? 'border-amber-500 ring-2 ring-amber-300 -translate-y-1.5 bg-amber-50/40'
            : `${meta.ring} hover:border-stone-400`
        } ${onClick ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
      >
        <span className={tile.isJoker ? 'text-amber-600' : meta.text}>
          {tile.isJoker ? '★' : tile.num}
        </span>
        <span className="text-[10px] sm:text-[9px] text-stone-400 font-semibold leading-none mt-0.5">
          {tile.isJoker ? '百搭' : meta.name}
        </span>
      </button>
    );
  };

  return (
    <div className="relative h-full w-full bg-white flex flex-col items-center justify-center overflow-hidden px-1.5 sm:px-4 pt-12 pb-2 sm:py-3">
      <div className="w-full max-w-4xl h-full max-h-[820px] flex flex-col justify-between gap-2 min-h-0">
        {/* Top Bar: AI Opponent + Pool Count + Settings */}
        <div className="shrink-0 flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-2xl px-3 py-1.5 sm:py-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative">
              <GameAvatar id="rummikub_ai" className="w-8 h-8 sm:w-10 sm:h-10 ring-2 ring-orange-200" />
              {aiBusy && (
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-orange-500 text-white flex items-center justify-center">
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-stone-900">数字大师 AI</span>
                <span className="px-1.5 py-0.5 rounded-md bg-orange-100 text-orange-800 text-[10px] font-bold">
                  剩 {state.aiHand.length} 张
                </span>
              </div>
              <div className="text-[10px] text-stone-500 truncate max-w-[180px] sm:max-w-xs">
                {aiComment || (state.aiMelded ? '已破冰，正在演算牌组' : '等待破冰出牌')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-stone-200 text-xs font-bold text-stone-700">
              <Layers className="w-3.5 h-3.5 text-amber-600" />
              <span>牌池 {state.pool.length}</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 shadow-sm"
              title="游戏设置"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status / Hint Strip */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-1 text-[11px] sm:text-xs">
          <span className="truncate font-medium text-stone-600">
            {hintMsg ? (
              <span className="text-amber-700 font-semibold">{hintMsg}</span>
            ) : (
              state.lastAction
            )}
          </span>
          {!state.humanMelded && (
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
              需破冰 ≥30点
            </span>
          )}
        </div>

        {/* Center Play Table (Played Melds) */}
        <div className="flex-1 min-h-0 rounded-2xl border border-stone-200 bg-stone-50/70 p-2.5 sm:p-3.5 overflow-y-auto">
          {state.table.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-stone-400 gap-1.5">
              <div className="text-xs sm:text-sm font-semibold text-stone-500">
                桌面暂无牌组
              </div>
              <p className="text-[11px] max-w-xs">
                点击下方手牌组成 3 张以上「同色顺子」或「同数字不同色刻子」，然后点击“出牌组”
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 sm:gap-3 content-start">
              {state.table.map((meld, idx) => {
                const canAppend =
                  isHumanTurn &&
                  selectedTiles.length > 0 &&
                  state.humanMelded &&
                  validateMeld([...meld.tiles, ...selectedTiles]).valid;

                return (
                  <div
                    key={meld.id}
                    onClick={() => {
                      if (canAppend) handleAppendToMeld(idx);
                    }}
                    className={`inline-flex items-center gap-1 p-1.5 rounded-xl border bg-white shadow-sm transition-all ${
                      canAppend
                        ? 'border-emerald-500 ring-2 ring-emerald-200 cursor-pointer hover:bg-emerald-50/40'
                        : 'border-stone-200'
                    }`}
                    title={canAppend ? '点击将选中的手牌并入此牌组' : `牌组 #${idx + 1}`}
                  >
                    {meld.tiles.map((t) => renderTileBadge(t, 'sm'))}
                    {canAppend && (
                      <span className="ml-0.5 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-2xl px-2.5 py-1.5">
          <div className="flex items-center gap-1.5">
            <GameAvatar id="player" className="w-7 h-7" />
            <span className="text-xs font-bold text-stone-800">
              你的手牌 ({state.humanHand.length})
            </span>
            <button
              type="button"
              onClick={() => setSortMode((m) => (m === 'number' ? 'color' : 'number'))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-stone-200 text-[11px] font-medium text-stone-600 hover:text-stone-900"
            >
              <ArrowUpDown className="w-3 h-3" />
              {sortMode === 'number' ? '按数字' : '按花色'}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {state.winner ? (
              <button
                type="button"
                onClick={() => resetGame()}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                再来一局
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!isHumanTurn}
                  onClick={handleHint}
                  className="inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-white border border-amber-300 text-amber-700 text-sm sm:text-xs font-semibold hover:bg-amber-50 disabled:opacity-40"
                >
                  <Lightbulb className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  提示
                </button>
                <button
                  type="button"
                  disabled={!isHumanTurn || !selectedCheck.valid}
                  onClick={handlePlayMeld}
                  className="inline-flex items-center gap-1 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bg-emerald-600 text-white text-sm sm:text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40 shadow-sm"
                >
                  <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  出牌组{selectedCheck.valid ? ` (${selectedCheck.points}点)` : ''}
                </button>
                <button
                  type="button"
                  disabled={!isHumanTurn}
                  onClick={handleEndOrDraw}
                  className="inline-flex items-center gap-1 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bg-stone-900 text-white text-sm sm:text-xs font-semibold hover:bg-stone-800 disabled:opacity-40"
                >
                  {playedThisTurn ? '结束回合' : '摸牌过'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Human Tile Rack (Auto-wrapping, mobile-friendly) */}
        <div className="shrink-0 max-h-[185px] sm:max-h-[160px] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-2 flex flex-wrap items-center justify-center gap-1.5 shadow-sm">
          {displayedHand.map((tile) =>
            renderTileBadge(tile, 'lg', selectedIds.includes(tile.id), () => toggleSelect(tile.id))
          )}
        </div>
      </div>

      {/* Slide-Over Config Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-900/20 backdrop-blur-[1px] flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-white border-l border-stone-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-serif font-bold text-base text-stone-900">拉密数字牌 · 设置</h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">破冰规则</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => resetGame(false)}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      !require30
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    轻松模式 (免破冰)
                  </button>
                  <button
                    type="button"
                    onClick={() => resetGame(true)}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      require30
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    标准破冰 (首出≥30)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-600">AI 对手点评</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseLLM(false)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      !effectiveLLM
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    纯算法求解
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!llmReady) onOpenLLMConfig();
                      else setUseLLM(true);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border ${
                      effectiveLLM
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-stone-600 border-stone-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    算法 + 大模型点评
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 space-y-1.5 text-xs text-stone-600 leading-relaxed">
                <div className="font-bold text-stone-800">核心规则</div>
                <p>• <strong>顺子</strong>：3 张及以上同色连续数字（如红 5-6-7）。</p>
                <p>• <strong>刻子</strong>：3~4 张同数字且颜色互不相同（如红8-蓝8-黑8）。</p>
                <p>• <strong>★ 百搭牌</strong>可替代任意数字颜色；选中手牌后点击高亮的桌面牌组可直接补牌！</p>
                <p>• 率先清空全部手牌者获胜。</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetGame();
                setDrawerOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重新洗牌开局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
