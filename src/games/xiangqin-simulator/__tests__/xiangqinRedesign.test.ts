import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEROINES } from '../data/heroines';
import { STORY_NODES } from '../data/storyTree';
import { validateStoryGraphStatic } from '../engine/storyGate';
import { useXiangqinStore } from '../store/useXiangqinStore';
import type { HeroineId, StoryBeat, StoryNodeDef } from '../types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');

export interface TestCase {
  id: string;
  name: string;
  run: () => Promise<void> | void;
}

export const TESTS: TestCase[] = [
  {
    id: 'AC-1',
    name: 'AC-1: resolveStageVisuals strictly hides heroine portraits on narrator, npc, and remote calls',
    async run() {
      const mod = await import('../engine/stageVisuals');
      assert.equal(typeof mod.resolveStageVisuals, 'function', 'resolveStageVisuals should be exported');

      const dummyNode: StoryNodeDef = {
        id: 'test_node',
        chapter: 1,
        chapterTitle: '第一幕',
        title: '测试场景',
        heroineId: 'shen_shuyao',
        locationId: 'cafe',
        bgUrl: './bg.webp',
        beats: [],
        choices: [],
        treeX: 0,
        treeY: 0,
      };

      // 1. 旁白即使节点有 heroineId 也不能挂立绘或状态胶囊
      const narratorBeat: StoryBeat = {
        speaker: 'narrator',
        speakerName: '旁白',
        text: '周六下午，云境咖啡馆。',
      };
      const r1 = mod.resolveStageVisuals(dummyNode, narratorBeat, null);
      assert.equal(r1.portraitHeroineId, null, 'narrator beat must not show heroine portrait');
      assert.equal(r1.statusHeroineId, null, 'narrator beat must not show heroine status capsule');

      // 2. NPC 发言即使节点有 heroineId 也不能挂女主立绘
      const npcBeat: StoryBeat = {
        speaker: 'npc',
        speakerName: '老妈（微信语音）',
        text: '赶紧加人家微信！',
      };
      const r2 = mod.resolveStageVisuals(dummyNode, npcBeat, null);
      assert.equal(r2.portraitHeroineId, null, 'npc beat must not show heroine portrait');
      assert.equal(r2.statusHeroineId, null, 'npc beat must not show heroine status capsule');

      // 3. 远程语音（isRemoteCall: true）不显示全身实体立绘，但可保留状态胶囊
      const remoteBeat = {
        speaker: 'heroine',
        speakerName: '周晚宁（微信语音）',
        heroineId: 'zhou_wanning',
        isRemoteCall: true,
        mood: 'neutral',
        text: '你好呀，刚通过好友。',
      } as StoryBeat & { isRemoteCall?: boolean };
      const r3 = mod.resolveStageVisuals(dummyNode, remoteBeat, null);
      assert.equal(r3.portraitHeroineId, null, 'remote call beat must not render full-body standing portrait');
      assert.equal(r3.statusHeroineId, 'zhou_wanning', 'remote call beat may keep status capsule for caller');

      // 4. 面对面女主发言正常显示立绘
      const heroineBeat: StoryBeat = {
        speaker: 'heroine',
        speakerName: '沈书瑶',
        heroineId: 'shen_shuyao',
        mood: 'happy',
        outfit: 'work',
        text: '欢迎来参加三十分钟尽调。',
      };
      const r4 = mod.resolveStageVisuals(dummyNode, heroineBeat, null);
      assert.equal(r4.portraitHeroineId, 'shen_shuyao');
      assert.equal(r4.statusHeroineId, 'shen_shuyao');

      // 5. 玩家发言仅在显式声明 presentHeroineId 时保留对面女主立绘
      const playerAloneBeat: StoryBeat = {
        speaker: 'player',
        speakerName: '我（内心 OS）',
        text: '好家伙，开局暴击。',
      };
      const r5a = mod.resolveStageVisuals(dummyNode, playerAloneBeat, null);
      assert.equal(r5a.portraitHeroineId, null, 'player solo beat must not fallback to node.heroineId');

      const playerFaceToFaceBeat = {
        speaker: 'player',
        speakerName: '我',
        presentHeroineId: 'shen_shuyao',
        text: '沈小姐，我不画大饼。',
      } as StoryBeat & { presentHeroineId?: HeroineId };
      const r5b = mod.resolveStageVisuals(dummyNode, playerFaceToFaceBeat, null);
      assert.equal(r5b.portraitHeroineId, 'shen_shuyao', 'player face-to-face beat with presentHeroineId keeps portrait');
    },
  },

  {
    id: 'AC-2',
    name: 'AC-2: Story depth hard gate (Act 1-3 >= 8 beats, Act 4-5 >= 6 beats, Act 1-2 non-BE choices >= 2 reactionBeats)',
    run() {
      const nodes = Object.values(STORY_NODES);
      for (const n of nodes) {
        if (n.isEnding) continue;
        if (n.chapter <= 3) {
          assert.ok(
            n.beats.length >= 8,
            `Act ${n.chapter} node "${n.id}" has only ${n.beats.length} beats (required >= 8)`,
          );
        } else {
          assert.ok(
            n.beats.length >= 6,
            `Act ${n.chapter} node "${n.id}" has only ${n.beats.length} beats (required >= 6)`,
          );
        }
        if (n.chapter <= 2) {
          for (const c of n.choices) {
            const target = STORY_NODES[c.nextNodeId];
            if (target?.isEnding && target.endingType === 'BE') continue;
            const reactionBeats = (c as { reactionBeats?: StoryBeat[] }).reactionBeats ?? [];
            assert.ok(
              reactionBeats.length >= 2,
              `Act ${n.chapter} choice "${n.id}.${c.id}" has only ${reactionBeats.length} reactionBeats (required >= 2)`,
            );
          }
        }
      }
    },
  },

  {
    id: 'AC-3',
    name: 'AC-3: Multi-heroine interlocking scenes in Act 1-2 & reachability of all 7 heroines',
    run() {
      const act12Nodes = Object.values(STORY_NODES).filter((n) => n.chapter <= 2 && !n.isEnding);
      const multiHeroineNodes = act12Nodes.filter((n) => {
        const mentionedHeroines = new Set<string>();
        const allBeats = [
          ...n.beats,
          ...n.choices.flatMap((c) => ((c as { reactionBeats?: StoryBeat[] }).reactionBeats ?? [])),
        ];
        for (const b of allBeats) {
          if (b.heroineId) mentionedHeroines.add(b.heroineId);
          for (const h of Object.values(HEROINES)) {
            if (b.text.includes(h.name) || b.speakerName.includes(h.name)) {
              mentionedHeroines.add(h.id);
            }
          }
        }
        return mentionedHeroines.size >= 2;
      });
      assert.ok(
        multiHeroineNodes.length >= 2,
        `Expected >= 2 multi-heroine interlocking nodes in Act 1-2, found ${multiHeroineNodes.length}`,
      );

      // BFS reachability from m1_hometown_wechat to all 7 heroines' met events & HE endings
      const visited = new Set<string>();
      const queue = ['m1_hometown_wechat'];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur) || !STORY_NODES[cur]) continue;
        visited.add(cur);
        for (const c of STORY_NODES[cur].choices) {
          if (!visited.has(c.nextNodeId)) queue.push(c.nextNodeId);
        }
      }
      for (const hId of Object.keys(HEROINES) as HeroineId[]) {
        const metReachable = [...visited].some(
          (nid) => STORY_NODES[nid].onEnterMetHeroine === hId || STORY_NODES[nid].heroineId === hId,
        );
        assert.ok(metReachable, `Heroine "${hId}" must be reachable from m1_hometown_wechat`);
      }
    },
  },

  {
    id: 'AC-4',
    name: 'AC-4: Non-romanceable side characters (Lin Xixi doomed date + Lao Chen, Zhou Zong, Xiao Li, Zhao Mingyu)',
    run() {
      const badDateNode = STORY_NODES['m1_bad_date_lin'];
      assert.ok(badDateNode, 'm1_bad_date_lin node must exist');
      assert.equal(badDateNode.heroineId, undefined, 'm1_bad_date_lin must not bind a romanceable heroineId');
      assert.ok(badDateNode.choices.length >= 2, 'm1_bad_date_lin must have >= 2 choices');
      for (const c of badDateNode.choices) {
        assert.equal(c.nextNodeId, 'm1_shen_coffee', `All choices in m1_bad_date_lin must lead to m1_shen_coffee`);
        assert.equal(
          c.effects?.unlockFlag,
          'lin_xixi_departed',
          `All choices in m1_bad_date_lin must set lin_xixi_departed flag`,
        );
      }
      assert.equal((HEROINES as Record<string, unknown>)['lin_xixi'], undefined, 'Lin Xixi must NOT be in HEROINES');

      // Check fixed NPCs appear across Act 1-2 script
      const fullScript = Object.values(STORY_NODES)
        .flatMap((n) => [
          ...n.beats.map((b) => `${b.speakerName}:${b.text}`),
          ...n.choices.flatMap((c) =>
            ((c as { reactionBeats?: StoryBeat[] }).reactionBeats ?? []).map((b) => `${b.speakerName}:${b.text}`),
          ),
        ])
        .join('\n');
      for (const npcName of ['老陈', '林茜茜', '周总', '小李', '赵明宇']) {
        assert.ok(fullScript.includes(npcName), `Story script must include fixed NPC "${npcName}"`);
      }
    },
  },

  {
    id: 'AC-5',
    name: 'AC-5: useXiangqinStore plays reactionBeats in place before transitioning & clears queue on jumpToNode',
    run() {
      const store = useXiangqinStore.getState();
      store.startNewGame('lin_che');

      const startNode = STORY_NODES['m1_hometown_wechat'];
      const warmChoice = startNode.choices[0];
      const reactions = (warmChoice as { reactionBeats?: StoryBeat[] }).reactionBeats ?? [];
      assert.ok(reactions.length >= 2, 'm1_hometown_wechat first choice must have >= 2 reactionBeats');

      store.selectChoice(warmChoice.id);
      const afterSelect = useXiangqinStore.getState() as unknown as {
        currentNodeId: string;
        pendingTransition?: { targetNodeId: string; reactionBeats: StoryBeat[]; beatIndex: number } | null;
      };
      assert.equal(
        afterSelect.currentNodeId,
        'm1_hometown_wechat',
        'Must stay on current node while playing reactionBeats',
      );
      assert.ok(afterSelect.pendingTransition, 'pendingTransition must be populated after selecting choice with reactionBeats');

      // Advance through all reaction beats
      for (let i = 0; i < reactions.length; i++) {
        useXiangqinStore.getState().advanceBeat();
      }
      const afterTransition = useXiangqinStore.getState() as unknown as {
        currentNodeId: string;
        pendingTransition?: unknown;
      };
      assert.equal(
        afterTransition.currentNodeId,
        warmChoice.nextNodeId,
        'Must transition to nextNodeId once reactionBeats finish',
      );
      assert.equal(afterTransition.pendingTransition, null, 'pendingTransition must be cleared after transition');

      // Mid-reaction jumpToNode must clear pendingTransition
      useXiangqinStore.getState().startNewGame('lin_che');
      useXiangqinStore.getState().selectChoice(warmChoice.id);
      useXiangqinStore.getState().jumpToNode('m1_hometown_wechat', 'replay_only');
      const afterJump = useXiangqinStore.getState() as unknown as { pendingTransition?: unknown };
      assert.equal(afterJump.pendingTransition, null, 'jumpToNode must clear pendingTransition');
    },
  },

  {
    id: 'AC-6',
    name: 'AC-6: Full-stage click & keyboard advance gating (shouldAdvanceOnStageClick / shouldAdvanceOnKeyDown)',
    async run() {
      const mod = await import('../engine/stageVisuals');
      assert.equal(typeof mod.shouldAdvanceOnStageClick, 'function');
      assert.equal(typeof mod.shouldAdvanceOnKeyDown, 'function');

      // Can advance on non-interactive stage area
      assert.equal(
        mod.shouldAdvanceOnStageClick({
          canAdvance: true,
          aiLoading: false,
          overlayOpen: false,
          isInteractiveTarget: false,
        }),
        true,
      );
      // Blocked when clicking buttons/inputs
      assert.equal(
        mod.shouldAdvanceOnStageClick({
          canAdvance: true,
          aiLoading: false,
          overlayOpen: false,
          isInteractiveTarget: true,
        }),
        false,
      );
      // Blocked when choices are showing (canAdvance = false)
      assert.equal(
        mod.shouldAdvanceOnStageClick({
          canAdvance: false,
          aiLoading: false,
          overlayOpen: false,
          isInteractiveTarget: false,
        }),
        false,
      );
      // Blocked when modal/drawer overlay is open
      assert.equal(
        mod.shouldAdvanceOnStageClick({
          canAdvance: true,
          aiLoading: false,
          overlayOpen: true,
          isInteractiveTarget: false,
        }),
        false,
      );

      // Keyboard Space / Enter
      assert.equal(
        mod.shouldAdvanceOnKeyDown({
          key: ' ',
          canAdvance: true,
          aiLoading: false,
          overlayOpen: false,
          isEditableFocused: false,
        }),
        true,
      );
      assert.equal(
        mod.shouldAdvanceOnKeyDown({
          key: 'Enter',
          canAdvance: true,
          aiLoading: false,
          overlayOpen: false,
          isEditableFocused: true,
        }),
        false,
      );

      // Verify VisualNovelStage wires root click & keydown
      const stageSrc = readFileSync(path.join(gameRoot, 'components/VisualNovelStage.tsx'), 'utf8');
      assert.ok(stageSrc.includes('resolveStageVisuals'), 'VisualNovelStage must use resolveStageVisuals');
      assert.ok(stageSrc.includes('shouldAdvanceOnStageClick'), 'VisualNovelStage must use shouldAdvanceOnStageClick');
      assert.ok(stageSrc.includes('shouldAdvanceOnKeyDown'), 'VisualNovelStage must use shouldAdvanceOnKeyDown');
    },
  },

  {
    id: 'AC-7',
    name: 'AC-7: Static story graph validation returns zero errors',
    run() {
      const errors = validateStoryGraphStatic(STORY_NODES);
      assert.deepEqual(errors, [], `Static story graph validation failed:\n${errors.join('\n')}`);
    },
  },

  {
    id: 'AC-8',
    name: 'AC-8: Phone Stock Market engine (6 stocks, buy/sell avgCost & PnL, Shen Shuyao hint, store bankSms sync)',
    async run() {
      const mod = await import('../engine/stockMarket');
      const market = mod.createInitialStockMarket();
      assert.equal(market.stocks.length, 6, 'Must initialize 6 stocks');

      const firstStock = market.stocks[0];
      // Buy valid shares
      const buyRes = mod.buyStock(10000, {}, firstStock, 100);
      assert.equal(buyRes.ok, true);
      const expectedCost = Math.round(firstStock.price * 100);
      assert.equal(buyRes.savings, 10000 - expectedCost);
      assert.equal(buyRes.holdings[firstStock.id].shares, 100);
      assert.equal(buyRes.holdings[firstStock.id].avgCost, firstStock.price);

      // Insufficient funds rejected
      const badBuy = mod.buyStock(10, buyRes.holdings, firstStock, 100);
      assert.equal(badBuy.ok, false);

      // Sell valid shares & calculate realized PnL
      const higherStock = { ...firstStock, price: Number((firstStock.price * 1.2).toFixed(2)) };
      const sellRes = mod.sellStock(buyRes.savings, buyRes.holdings, higherStock, 50);
      assert.equal(sellRes.ok, true);
      assert.equal(sellRes.holdings[firstStock.id].shares, 50);
      assert.ok(sellRes.realizedPnl > 0, 'Selling above avgCost must produce positive realizedPnL');

      // Oversell rejected
      const badSell = mod.sellStock(sellRes.savings, sellRes.holdings, higherStock, 999);
      assert.equal(badSell.ok, false);

      // Step market respects price floor >= 1 and honors nextHint direction
      const stepped = mod.stepStockMarket(market, 0.5);
      for (const s of stepped.stocks) {
        assert.ok(Number.isFinite(s.price) && s.price >= 1, `Stock ${s.id} price must be >= 1`);
        assert.ok(s.history.length >= 2, 'Stock history must grow');
      }
      if (market.nextHint) {
        const hintedAfter = stepped.stocks.find((s: { id: string }) => s.id === market.nextHint!.stockId)!;
        const hintedBefore = market.stocks.find((s: { id: string }) => s.id === market.nextHint!.stockId)!;
        if (market.nextHint.direction === 'up') {
          assert.ok(hintedAfter.price > hintedBefore.price, 'Up hint must push stock higher');
        } else {
          assert.ok(hintedAfter.price < hintedBefore.price, 'Down hint must push stock lower');
        }
      }

      // Store integration check
      const st = useXiangqinStore.getState() as unknown as {
        startNewGame: (id: 'lin_che') => void;
        buyStockShares?: (stockId: string, shares: number) => void;
        sellStockShares?: (stockId: string, shares: number) => void;
        stockMarket?: { stocks: Array<{ id: string; price: number }> };
        stockHoldings?: Record<string, { shares: number }>;
        stats: { savings: number };
        bankSms: Array<{ title: string }>;
      };
      assert.equal(typeof st.buyStockShares, 'function', 'useXiangqinStore must expose buyStockShares');
      assert.equal(typeof st.sellStockShares, 'function', 'useXiangqinStore must expose sellStockShares');
      st.startNewGame('lin_che');
      const beforeSavings = useXiangqinStore.getState().stats.savings;
      const targetId = (useXiangqinStore.getState() as unknown as { stockMarket: { stocks: Array<{ id: string }> } })
        .stockMarket.stocks[0].id;
      st.buyStockShares!(targetId, 100);
      assert.ok(useXiangqinStore.getState().stats.savings < beforeSavings, 'Buying stock must deduct savings');
      assert.ok(
        useXiangqinStore.getState().bankSms[0].title.includes('买入股票'),
        'Buying stock must append bankSms entry',
      );
      st.sellStockShares!(targetId, 100);
      assert.ok(
        useXiangqinStore.getState().bankSms[0].title.includes('卖出股票'),
        'Selling stock must append bankSms entry',
      );
    },
  },
];
