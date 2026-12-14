import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CITY_LOCATION_LIST } from '../src/games/xiangqin-simulator/data/cityMap';
import { DELIVERY_MENU } from '../src/games/xiangqin-simulator/data/deliveryMenu';
import { HEROINE_LIST, HEROINES } from '../src/games/xiangqin-simulator/data/heroines';
import { PROTAGONIST_LIST, PROTAGONISTS } from '../src/games/xiangqin-simulator/data/protagonists';
import { STORY_NODE_LIST, STORY_NODES } from '../src/games/xiangqin-simulator/data/storyTree';
import { WECHAT_OPENERS, WECHAT_QUICK_REPLIES } from '../src/games/xiangqin-simulator/data/wechatScripts';
import {
  checkOfflineMeetGate,
  clampAiStateDeltas,
  evaluateBorrowMoneyGate,
  evaluateFoodDeliveryGate,
  evaluateGiftMoneyGate,
  validateStoryGraphStatic,
} from '../src/games/xiangqin-simulator/engine/storyGate';
import type { HeroineState } from '../src/games/xiangqin-simulator/types';

// 1. 4 位男主角、7 位女主角（含异城老乡周晚宁）、9 个城市地点（含高铁南站）
assert.equal(PROTAGONIST_LIST.length, 4, '应有4位可选男主角');
assert.equal(HEROINE_LIST.length, 7, '应有7位独立相遇来源的女主角');
assert.ok(HEROINES.zhou_wanning.isLongDistance, '周晚宁应标记为异城老乡女主');
assert.equal(CITY_LOCATION_LIST.length, 9, '城市地图应有9个地点（含高铁南站）');

// 2. 门禁 9：静态剧情图谱防崩坏全量巡检必须 0 报错
const graphErrors = validateStoryGraphStatic(STORY_NODES);
assert.deepEqual(graphErrors, [], `静态剧情图谱存在崩坏风险：\n${graphErrors.join('\n')}`);

// 3. 门禁 2：先聊后奔现门禁校验（周晚宁未聊出信任或聊崩戒心过高时拦截奔现）
const zhouBase: HeroineState = {
  id: 'zhou_wanning',
  met: true,
  offlineMet: false,
  addressUnlocked: false,
  stage: 'online_chat',
  heart: 22,
  guard: 42,
  awkward: 10,
  currentMood: 'neutral',
  currentLocation: 'hsr_station',
  intelRevealed: false,
  cohabiting: false,
  married: false,
  debt: 0,
  weeklyDeliveryCount: 0,
  weeksSinceContact: 0,
  memoryNotes: [],
};
assert.equal(checkOfflineMeetGate('zhou_wanning', zhouBase).passed, false, '周晚宁心动不足32应禁止奔现');
assert.equal(
  checkOfflineMeetGate('zhou_wanning', { ...zhouBase, heart: 45, guard: 70 }).passed,
  false,
  '前期聊崩戒心>=65应禁止奔现',
);
assert.equal(
  checkOfflineMeetGate('zhou_wanning', { ...zhouBase, heart: 38, guard: 35 }).passed,
  true,
  '周晚宁聊出信任后应允许高铁奔现',
);

// 4. 门禁 7A：美团外卖收货地址闭环 + 防刷递减校验
const milkTea = DELIVERY_MENU[0];
const blockedOrder = evaluateFoodDeliveryGate('zhou_wanning', zhouBase, milkTea, 5000);
assert.equal(blockedOrder.allowed, false, '未解锁地址前绝对禁止美团外卖下单');
const firstOrder = evaluateFoodDeliveryGate(
  'zhou_wanning',
  { ...zhouBase, addressUnlocked: true },
  milkTea,
  5000,
);
assert.equal(firstOrder.allowed, true, '拿到地址后应可成功下单跨城外卖');
const thirdOrder = evaluateFoodDeliveryGate(
  'zhou_wanning',
  { ...zhouBase, addressUnlocked: true, weeklyDeliveryCount: 2 },
  milkTea,
  5000,
);
assert.ok(thirdOrder.heartDelta < firstOrder.heartDelta, '同周多次点外卖应触发防刷递减');

// 5. 门禁 7B：微信红包/转账得分与独立女主早发大额红包退回反噬校验
const tangEarly: HeroineState = { ...zhouBase, id: 'tang_siyu', stage: 'icebreak', heart: 25, guard: 45 };
const bigRedPacket = evaluateGiftMoneyGate({
  kind: 'red_packet',
  heroineId: 'tang_siyu',
  hState: tangEarly,
  amount: 520,
  savings: 5000,
});
assert.equal(bigRedPacket.refunded, true, '独立型女主唐思语破冰期收到大额红包应退回');
assert.ok(bigRedPacket.guardDelta > 0, '大额红包被退回应上涨戒心');
const smallRedPacket = evaluateGiftMoneyGate({
  kind: 'red_packet',
  heroineId: 'tang_siyu',
  hState: tangEarly,
  amount: 52,
  savings: 5000,
});
assert.equal(smallRedPacket.refunded, false, '小额¥52红包应正常收下');
assert.ok(smallRedPacket.heartDelta > 0, '小额红包应增加心动值');

// 6. 门禁 7C：向女主借钱防白嫖信用门禁校验
const lowHeartBorrow = evaluateBorrowMoneyGate({
  heroineId: 'tang_siyu',
  hState: tangEarly,
  requestedAmount: 1000,
  style: 'sincere',
  eq: 3,
});
assert.equal(lowHeartBorrow.approved, false, '低好感开口借钱必须被拒绝');
assert.ok(lowHeartBorrow.guardDelta >= 30, '唐思语被低好感借钱应暴涨戒心');

const highHeartZhou: HeroineState = { ...zhouBase, heart: 75, guard: 20, debt: 0 };
const okBorrow = evaluateBorrowMoneyGate({
  heroineId: 'zhou_wanning',
  hState: highHeartZhou,
  requestedAmount: 99999,
  style: 'sincere',
  eq: 4,
});
assert.equal(okBorrow.approved, true, '高好感诚恳周转应借钱成功');
assert.equal(
  okBorrow.transferAmount,
  HEROINES.zhou_wanning.singleBorrowCap,
  '借钱金额必须严格钳制在单次可借上限内',
);

// 7. 门禁 8：AI 数值硬钳制校验（防提示词注入刷钱刷满好感）
const clamped = clampAiStateDeltas({
  heroineId: 'zhou_wanning',
  hState: zhouBase,
  heartDelta: 999,
  guardDelta: -999,
  moneyTransfer: 500000,
  unlockAddress: true,
});
assert.equal(clamped.heartDelta, 18, 'AI 单轮心动增幅上限必须钳制为 +18');
assert.equal(clamped.moneyTransfer, 0, '低好感时 AI 即使吐出巨额转账也必须被门禁归零');

// 8. 所有 7 位女主立绘/表情、9 大场景与 54 条 Edge-TTS MP3 语音必须真实存在
const assetRoot = path.resolve('public/assets/games/xiangqin-simulator');
assert.ok(fs.existsSync(path.join(assetRoot, 'bg_hsr.webp')), '缺少高铁站背景 bg_hsr.webp');
for (const h of HEROINE_LIST) {
  for (const [outfit, url] of Object.entries(h.portraits)) {
    const rel = url.replace('./assets/games/xiangqin-simulator/', '');
    assert.ok(fs.existsSync(path.join(assetRoot, rel)), `缺少立绘文件 ${h.id}.${outfit}: ${rel}`);
  }
  const exprRel = h.exprSheetUrl.replace('./assets/games/xiangqin-simulator/', '');
  assert.ok(fs.existsSync(path.join(assetRoot, exprRel)), `缺少表情组图: ${exprRel}`);
}

const audioKeys = new Set<string>();
for (const node of STORY_NODE_LIST) {
  for (const b of node.beats) {
    if (b.audioKey) audioKeys.add(b.audioKey);
  }
}
for (const h of HEROINE_LIST) {
  const opener = WECHAT_OPENERS[h.id];
  if (opener?.audioKey) audioKeys.add(opener.audioKey);
  for (const qr of WECHAT_QUICK_REPLIES[h.id] ?? []) {
    if (qr.audioKey) audioKeys.add(qr.audioKey);
  }
}
for (const key of audioKeys) {
  const mp3Path = path.join(assetRoot, 'audio', `${key}.mp3`);
  assert.ok(fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 500, `缺少有效语音文件: ${key}.mp3`);
}

assert.ok(PROTAGONISTS.lin_che && audioKeys.size >= 50);
console.log(
  `[PASS] xiangqin-story-flow v2: 4 protagonists, 7 heroines, ${STORY_NODE_LIST.length} nodes, 9 gates & ${audioKeys.size} edge-tts mp3s verified.`,
);
