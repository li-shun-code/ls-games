import assert from 'node:assert/strict';
import type { HeroineId, HeroineState, PlayerStats, StoryNodeDef } from '../types';

export interface RebootTestCase {
  id: string;
  name: string;
  run: () => Promise<void> | void;
}

function makeHeroineState(id: HeroineId, overrides: Partial<HeroineState> = {}): HeroineState {
  return {
    id,
    met: false,
    offlineMet: false,
    addressUnlocked: false,
    stage: 'stranger',
    heart: 15,
    guard: 45,
    awkward: 10,
    currentMood: 'neutral',
    currentLocation: 'cafe',
    intelRevealed: false,
    cohabiting: false,
    married: false,
    debt: 0,
    weeklyDeliveryCount: 0,
    weeksSinceContact: 0,
    memoryNotes: [],
    ...overrides,
  };
}

function makeStats(overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    savings: 20000,
    monthlySalary: 12000,
    monthlyRent: 2500,
    livingCost: 1500,
    eq: 6,
    humor: 6,
    insight: 6,
    style: 6,
    energy: 80,
    housingTier: 1,
    jobLevel: 1,
    intelUsesLeft: 3,
    familyDeadlineWeeks: 8,
    ...overrides,
  };
}

export const REBOOT_TESTS: RebootTestCase[] = [
  {
    id: 'REBOOT-AC-1',
    name: 'AC-1: 8-week streamlined scheduleEngine slot progression, workweek strategies, and 3-wave friend request schedule',
    async run() {
      const mod = await import('../engine/scheduleEngine');
      assert.deepEqual(mod.getNextTimeSlot(1, 'workweek'), { week: 1, slot: 'wed_night', weekWrapped: false, gameFinished: false });
      assert.deepEqual(mod.getNextTimeSlot(1, 'wed_night'), { week: 1, slot: 'sat_day', weekWrapped: false, gameFinished: false });
      assert.deepEqual(mod.getNextTimeSlot(1, 'sat_day'), { week: 1, slot: 'sat_night', weekWrapped: false, gameFinished: false });
      assert.deepEqual(mod.getNextTimeSlot(1, 'sat_night'), { week: 1, slot: 'sun_day', weekWrapped: false, gameFinished: false });
      assert.deepEqual(mod.getNextTimeSlot(1, 'sun_day'), { week: 2, slot: 'workweek', weekWrapped: true, gameFinished: false });

      const endRes = mod.getNextTimeSlot(8, 'sun_day');
      assert.equal(endRes.gameFinished, true, 'Week 8 sun_day must signal gameFinished');

      const bal = mod.resolveWorkweekStrategy('balanced', 12000);
      const ot = mod.resolveWorkweekStrategy('overtime', 12000);
      const soc = mod.resolveWorkweekStrategy('afterwork_social', 12000);
      assert.ok(ot.income > bal.income);
      assert.ok(ot.energyDelta < bal.energyDelta);
      assert.ok(soc.eqDelta >= 1);

      assert.deepEqual(mod.getWaveFriendRequestsForWeek(1).map((r) => r.heroineId), ['zhou_wanning', 'shen_shuyao', 'tang_siyu']);
      assert.deepEqual(mod.getWaveFriendRequestsForWeek(2).map((r) => r.heroineId), ['ye_zhiqiu', 'chen_suian']);
      assert.deepEqual(mod.getWaveFriendRequestsForWeek(3).map((r) => r.heroineId), ['jiang_yingxue', 'wen_nanzhi']);
      assert.equal(mod.getDateSceneNodeId('zhou_wanning', 1), 'date_zhou_wanning_1');
    },
  },

  {
    id: 'REBOOT-AC-3',
    name: 'AC-3: canUseStageAiChat blocks unmet/remote/blocked heroines & resolveStageVisuals resolves npcId',
    async run() {
      const mod = await import('../engine/stageVisuals');
      const dummyNode: StoryNodeDef = {
        id: 'test_stage',
        chapter: 1,
        chapterTitle: '测试',
        title: '测试约会',
        heroineId: 'zhou_wanning',
        locationId: 'cafe',
        bgUrl: './bg.webp',
        allowAiChat: true,
        beats: [],
        choices: [],
        treeX: 0,
        treeY: 0,
      };

      // Verify npcId resolution (R1 P0 regression test)
      const npcVis = mod.resolveStageVisuals(
        dummyNode,
        { speaker: 'npc', npcId: 'mom', speakerName: '老妈', text: '快喝汤' },
        null,
      );
      assert.equal(npcVis.npcAvatarId, 'mom', 'resolveStageVisuals must resolve beat.npcId');
      assert.equal(npcVis.portraitHeroineId, null);

      const unmetHeroines = {
        zhou_wanning: makeHeroineState('zhou_wanning', { met: true, offlineMet: false, stage: 'online_chat' }),
      } as Record<HeroineId, HeroineState>;

      const metHeroines = {
        zhou_wanning: makeHeroineState('zhou_wanning', { met: true, offlineMet: true, stage: 'icebreak' }),
      } as Record<HeroineId, HeroineState>;

      const blockedHeroines = {
        zhou_wanning: makeHeroineState('zhou_wanning', { met: true, offlineMet: true, stage: 'blocked' }),
      } as Record<HeroineId, HeroineState>;

      assert.equal(
        mod.canUseStageAiChat(dummyNode, unmetHeroines, {
          portraitHeroineId: 'zhou_wanning',
          statusHeroineId: 'zhou_wanning',
          isRemoteCall: false,
          outfit: 'work',
        }),
        false,
      );
      assert.equal(
        mod.canUseStageAiChat(dummyNode, metHeroines, {
          portraitHeroineId: null,
          statusHeroineId: 'zhou_wanning',
          isRemoteCall: true,
          outfit: 'work',
        }),
        false,
      );
      assert.equal(
        mod.canUseStageAiChat(dummyNode, blockedHeroines, {
          portraitHeroineId: 'zhou_wanning',
          statusHeroineId: 'zhou_wanning',
          isRemoteCall: false,
          outfit: 'work',
        }),
        false,
      );
      assert.equal(
        mod.canUseStageAiChat(dummyNode, metHeroines, {
          portraitHeroineId: 'zhou_wanning',
          statusHeroineId: 'zhou_wanning',
          isRemoteCall: false,
          outfit: 'work',
        }),
        true,
      );
    },
  },

  {
    id: 'REBOOT-AC-4',
    name: 'AC-4: scheduleEngine validates date location preferences, slot ordering, and missed appointment detection',
    async run() {
      const mod = await import('../engine/scheduleEngine');
      const badLoc = mod.validateDateLocationForHeroine('ye_zhiqiu', 'mall');
      assert.equal(badLoc.ok, false);
      assert.ok(badLoc.suggestion && badLoc.suggestion.length > 0);
      assert.equal(mod.validateDateLocationForHeroine('shen_shuyao', 'cafe').ok, true);
      assert.equal(mod.isSlotPast({ week: 1, slot: 'sat_day' }, { week: 1, slot: 'sat_night' }), true);
      assert.equal(mod.isSlotPast({ week: 1, slot: 'sat_night' }, { week: 1, slot: 'sat_day' }), false);
      assert.equal(mod.isSlotPast({ week: 1, slot: 'sun_day' }, { week: 2, slot: 'workweek' }), true);
    },
  },

  {
    id: 'REBOOT-AC-5',
    name: 'AC-5: Anti-farming guards block duplicate WeChat quick replies, >2 weekly gifts, and >1 manual stock refresh per slot',
    async run() {
      const mod = await import('../engine/scheduleEngine');
      assert.equal(mod.canSendQuickReply(['zhou_ice_1'], 'zhou_ice_2'), true);
      assert.equal(mod.canSendQuickReply(['zhou_ice_1'], 'zhou_ice_1'), false);
      assert.equal(mod.canSendWeeklyGift(0), true);
      assert.equal(mod.canSendWeeklyGift(1), true);
      assert.equal(mod.canSendWeeklyGift(2), false);
      assert.equal(mod.canManualRefreshStock(null, 'W1-wed_night'), true);
      assert.equal(mod.canManualRefreshStock('W1-wed_night', 'W1-wed_night'), false);
      assert.equal(mod.canManualRefreshStock('W1-wed_night', 'W1-sat_day'), true);
    },
  },

  {
    id: 'REBOOT-AC-8-STORY',
    name: 'AC-8: Full rebooted STORY_NODES passes validateStoryGraphStatic with 0 errors and covers all 4 protagonists, W4 family dinner, 7x3 dates, and endings',
    async run() {
      const { STORY_NODES } = await import('../data/storyTree');
      const { validateStoryGraphStatic } = await import('../engine/storyGate');
      const errs = validateStoryGraphStatic(STORY_NODES);
      assert.deepEqual(errs, [], `STORY_NODES static validation failed: ${errs.join('; ')}`);

      for (const id of [
        'start_lin_che',
        'start_lu_jingxing',
        'start_xu_jiayang',
        'start_gu_chengze',
        'hub_daily',
        'event_w4_family_dinner',
        'event_clash_mall',
        'ending_ne_single',
        'ending_be_bankrupt',
        'ending_be_gu_frozen',
        'ending_be_scandal',
      ]) {
        assert.ok(STORY_NODES[id], `Missing required node: ${id}`);
      }
    },
  },

  {
    id: 'REBOOT-AC-STORE-E2E',
    name: 'E2E Store: Friend requests, anti-farm, duplicate appointment guard, slot-gated attendance, clash status, ending priority',
    async run() {
      const { useXiangqinStore, resolveFinalEndingNodeId } = await import('../store/useXiangqinStore');
      const store = useXiangqinStore;

      store.getState().startNewGame('lin_che');
      let s = store.getState();

      // 1. All 7 heroines start unmet; Wave 1 has 3 pending friend requests; Mom has 1 unread message
      assert.equal(s.friendRequests.filter((r) => r.status === 'pending').length, 3);
      assert.equal(s.heroines.zhou_wanning.met, false);
      assert.equal(s.heroines.zhou_wanning.offlineMet, false);
      assert.equal(s.unreadMomCount, 1);

      // 2. Accept Zhou Wanning, decline Tang Siyu
      s.acceptFriendRequest('zhou_wanning');
      s.declineFriendRequest('tang_siyu');
      s = store.getState();
      assert.equal(s.heroines.zhou_wanning.met, true);
      assert.equal(s.heroines.zhou_wanning.offlineMet, false);
      assert.equal(s.heroines.tang_siyu.met, false);
      assert.ok(s.wechatChats.zhou_wanning.length >= 2, 'Dynamic opener must be added upon accept');

      // 3. WeChat quick reply is single-use (anti-farming)
      const heartBefore = s.heroines.zhou_wanning.heart;
      s.sendQuickWechatReply('zhou_wanning', 'wc_zhou_ice_1');
      s = store.getState();
      const heartAfter1 = s.heroines.zhou_wanning.heart;
      assert.ok(heartAfter1 > heartBefore);
      s.sendQuickWechatReply('zhou_wanning', 'wc_zhou_ice_1');
      s = store.getState();
      assert.equal(s.heroines.zhou_wanning.heart, heartAfter1, 'Duplicate quick reply must not add heart');

      // 4. Schedule date: disliked location rejected, preferred location accepted, duplicate same-heroine blocked
      const rej = s.scheduleDate('zhou_wanning', 1, 'sat_day', 'mall');
      assert.equal(rej.ok, false, 'Zhou Wanning should decline mall');
      const ok = s.scheduleDate('zhou_wanning', 1, 'sat_day', 'cafe');
      assert.equal(ok.ok, true, 'Zhou Wanning should accept cafe after warming up');
      const dup = s.scheduleDate('zhou_wanning', 1, 'sat_night', 'cafe');
      assert.equal(dup.ok, false, 'Duplicate scheduled appointment for same heroine must be blocked');
      s = store.getState();
      assert.equal(s.appointments.length, 1);
      const aptId = s.appointments[0].id;

      // 5. Slot enforcement: cannot attend sat_day appointment during workweek
      s.attendAppointment(aptId);
      s = store.getState();
      assert.notEqual(s.currentNodeId, 'date_zhou_wanning_1', 'Must not attend future slot appointment early');

      // Advance workweek -> wed_night -> sat_day, then attend
      s.selectWorkweekStrategy('balanced');
      s.advanceTimeSlot();
      s = store.getState();
      assert.equal(s.timeSlot, 'sat_day');
      s.attendAppointment(aptId);
      s = store.getState();
      assert.equal(s.currentNodeId, 'date_zhou_wanning_1');
      assert.equal(s.heroines.zhou_wanning.offlineMet, true);
      assert.equal(s.heroines.zhou_wanning.datesCompleted, 1);

      // 6. Manual stock refresh capped at 1 per slot
      const day1 = s.stockMarket.day;
      s.refreshStockMarket();
      s = store.getState();
      assert.equal(s.stockMarket.day, day1 + 1);
      s.refreshStockMarket();
      s = store.getState();
      assert.equal(s.stockMarket.day, day1 + 1, '2nd manual stock refresh in same slot must be blocked');

      // 7. Ending priority verification (R1 P0 regression)
      const hMulti = {
        zhou_wanning: makeHeroineState('zhou_wanning', { met: true, offlineMet: true, stage: 'dating', heart: 70 }),
        shen_shuyao: makeHeroineState('shen_shuyao', { met: true, offlineMet: true, stage: 'dating', heart: 68 }),
      } as Record<HeroineId, HeroineState>;
      assert.equal(
        resolveFinalEndingNodeId('lin_che', makeStats(), hMulti, null),
        'ending_be_scandal',
        'Uncommitted multi-dating must resolve to ending_be_scandal',
      );
      assert.equal(
        resolveFinalEndingNodeId('gu_chengze', makeStats({ savings: 500 }), {} as Record<HeroineId, HeroineState>, null),
        'ending_be_gu_frozen',
        'Gu Chengze uncommitted must resolve to ending_be_gu_frozen before bankrupt check',
      );
      assert.equal(
        resolveFinalEndingNodeId('lin_che', makeStats({ savings: 0 }), {} as Record<HeroineId, HeroineState>, null),
        'ending_be_bankrupt',
        'Zero savings must resolve to ending_be_bankrupt',
      );
    },
  },

  {
    id: 'AUDIT-R2-1',
    name: 'Audit R2-1: All 7 heroines reach Date 1, Date 2, Date 3, and HE (>=65) with zero AI chat and zero red packets',
    async run() {
      const { HEROINE_LIST } = await import('../data/heroines');
      const { WECHAT_QUICK_REPLIES } = await import('../data/wechatScripts');
      const { STORY_NODES, getDateNodeId } = await import('../data/storyTree');
      const { useXiangqinStore } = await import('../store/useXiangqinStore');

      useXiangqinStore.getState().startNewGame('lin_che');
      const initHeroines = useXiangqinStore.getState().heroines;

      for (const hDef of HEROINE_LIST) {
        const init = initHeroines[hDef.id];
        const replies = WECHAT_QUICK_REPLIES[hDef.id] ?? [];
        const icePos = replies.filter((r) => r.stage === 'icebreak' && r.heartDelta > 0);
        const warmPos = replies.filter((r) => r.stage === 'warming' && r.heartDelta > 0);
        const datePos = replies.filter((r) => r.stage === 'dating' && r.heartDelta > 0);

        // Icebreak -> Date 1 gate
        let heart = init.heart + icePos.reduce((acc, r) => acc + r.heartDelta, 0);
        let guard = Math.max(0, init.guard + icePos.reduce((acc, r) => acc + r.guardDelta, 0));
        assert.ok(
          heart >= (hDef.meetMinHeart ?? 24) && guard <= (hDef.meetMaxGuard ?? 52),
          `${hDef.id} cannot reach Date 1 without AI/red-packet (heart=${heart}, guard=${guard})`,
        );

        // Date 1 best choice + warming replies -> Date 2 gate (>=42)
        const d1Best = Math.max(...STORY_NODES[getDateNodeId(hDef.id, 1)].choices.map((c) => c.effects?.heart ?? 0));
        heart = Math.min(100, heart + d1Best + warmPos.reduce((acc, r) => acc + r.heartDelta, 0));
        assert.ok(heart >= 42, `${hDef.id} cannot reach Date 2 without AI/red-packet (heart=${heart})`);

        // Date 2 best choice + dating replies -> Date 3 gate (>=62)
        const d2Best = Math.max(...STORY_NODES[getDateNodeId(hDef.id, 2)].choices.map((c) => c.effects?.heart ?? 0));
        heart = Math.min(100, heart + d2Best + datePos.reduce((acc, r) => acc + r.heartDelta, 0));
        assert.ok(heart >= 62, `${hDef.id} cannot reach Date 3 without AI/red-packet (heart=${heart})`);

        // Date 3 best choice -> HE (>=65)
        const d3Best = Math.max(...STORY_NODES[getDateNodeId(hDef.id, 3)].choices.map((c) => c.effects?.heart ?? 0));
        heart = Math.min(100, heart + d3Best);
        assert.ok(heart >= 65, `${hDef.id} cannot reach HE threshold without AI/red-packet (heart=${heart})`);
      }
    },
  },

  {
    id: 'AUDIT-R2-2',
    name: 'Audit R2-2: Clash at sat_day consumes slot after resolving choice, sets clash_triggered, marks apt attended',
    async run() {
      const { useXiangqinStore } = await import('../store/useXiangqinStore');
      const store = useXiangqinStore;
      store.getState().startNewGame('lin_che');

      // Advance to sat_day and put two heroines in 'dating' stage
      store.getState().acceptFriendRequest('zhou_wanning');
      store.getState().acceptFriendRequest('shen_shuyao');
      store.getState().selectWorkweekStrategy('balanced');
      store.getState().advanceTimeSlot(); // sat_day
      assert.equal(store.getState().timeSlot, 'sat_day');

      const cur = store.getState();
      const updatedHeroines = JSON.parse(JSON.stringify(cur.heroines));
      updatedHeroines.zhou_wanning.stage = 'dating';
      updatedHeroines.zhou_wanning.heart = 65;
      updatedHeroines.zhou_wanning.offlineMet = true;
      updatedHeroines.shen_shuyao.stage = 'dating';
      updatedHeroines.shen_shuyao.heart = 65;
      updatedHeroines.shen_shuyao.offlineMet = true;
      store.setState({ heroines: updatedHeroines });

      const booked = store.getState().scheduleDate('zhou_wanning', 1, 'sat_day', 'cafe');
      assert.equal(booked.ok, true);
      const aptId = store.getState().appointments[0].id;

      store.getState().attendAppointment(aptId);
      assert.equal(store.getState().currentNodeId, 'event_clash_mall');
      assert.ok(store.getState().flags.includes('clash_triggered'));
      assert.equal(store.getState().appointments[0].status, 'attended');

      store.getState().selectChoice('c_clash_honest');
      // Advance through reaction beat back to hub -> must consume sat_day and move to sat_night
      store.getState().advanceBeat();
      assert.equal(store.getState().currentNodeId, 'hub_daily');
      assert.equal(store.getState().timeSlot, 'sat_night', 'Clash resolution must advance slot to sat_night');
    },
  },

  {
    id: 'AUDIT-R2-3',
    name: 'Audit R2-3: scheduleDate rejects same-slot collision, past slots, and out-of-bounds Week 9',
    async run() {
      const { useXiangqinStore } = await import('../store/useXiangqinStore');
      const store = useXiangqinStore;
      store.getState().startNewGame('lin_che');
      store.getState().acceptFriendRequest('zhou_wanning');
      store.getState().acceptFriendRequest('shen_shuyao');
      store.getState().sendQuickWechatReply('zhou_wanning', 'wc_zhou_ice_1');
      store.getState().sendQuickWechatReply('shen_shuyao', 'wc_shen_ice_1');
      store.getState().selectWorkweekStrategy('balanced');
      store.getState().advanceTimeSlot(); // W1 sat_day

      // Past slot (W1 wed_night when now at W1 sat_day) rejected
      assert.equal(store.getState().scheduleDate('zhou_wanning', 1, 'wed_night', 'cafe').ok, false);
      // Out-of-bounds Week 9 rejected
      assert.equal(store.getState().scheduleDate('zhou_wanning', 9, 'sat_day', 'cafe').ok, false);
      // Valid booking succeeds, same-slot different heroine rejected
      assert.equal(store.getState().scheduleDate('zhou_wanning', 1, 'sat_night', 'cafe').ok, true);
      assert.equal(store.getState().scheduleDate('shen_shuyao', 1, 'sat_night', 'cafe').ok, false);
    },
  },

  {
    id: 'AUDIT-R2-4',
    name: 'Audit R2-4: Blocked heroine with datesCompleted=3 and heart=70 never wins HE ending',
    async run() {
      const { resolveFinalEndingNodeId } = await import('../store/useXiangqinStore');
      const blockedHighHeart = {
        zhou_wanning: makeHeroineState('zhou_wanning', {
          met: true,
          offlineMet: true,
          datesCompleted: 3,
          heart: 70,
          stage: 'blocked',
        }),
      } as Record<HeroineId, HeroineState>;
      assert.equal(
        resolveFinalEndingNodeId('lin_che', makeStats(), blockedHighHeart, null),
        'ending_ne_single',
      );
      assert.equal(
        resolveFinalEndingNodeId('lin_che', makeStats(), blockedHighHeart, 'zhou_wanning'),
        'ending_ne_single',
      );
    },
  },

  {
    id: 'AUDIT-R2-5',
    name: 'Audit R2-5: Week 8 sun_day Date 3 can be attended and advancing afterwards resolves to HE ending',
    async run() {
      const { useXiangqinStore } = await import('../store/useXiangqinStore');
      const store = useXiangqinStore;
      store.getState().startNewGame('lin_che');
      store.getState().acceptFriendRequest('zhou_wanning');

      const cur = store.getState();
      const updatedHeroines = JSON.parse(JSON.stringify(cur.heroines));
      updatedHeroines.zhou_wanning.offlineMet = true;
      updatedHeroines.zhou_wanning.datesCompleted = 2;
      updatedHeroines.zhou_wanning.heart = 68;
      updatedHeroines.zhou_wanning.stage = 'dating';
      store.setState({ week: 8, timeSlot: 'sun_day', heroines: updatedHeroines });

      const booked = store.getState().scheduleDate('zhou_wanning', 8, 'sun_day', 'cafe');
      assert.equal(booked.ok, true);
      const aptId = store.getState().appointments[0].id;

      store.getState().attendAppointment(aptId);
      assert.equal(store.getState().currentNodeId, 'date_zhou_wanning_3');

      store.getState().selectChoice('c_zhou_d3_1');
      store.getState().advanceBeat(); // finishes reaction -> hub -> advances past W8 sun_day -> HE ending!
      assert.equal(store.getState().currentNodeId, 'ending_he_zhou_wanning');
    },
  },
];
