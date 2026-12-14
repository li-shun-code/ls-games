import type { DeliveryMenuItem } from '../types';

export const DELIVERY_MENU: DeliveryMenuItem[] = [
  {
    id: 'mt_cheese',
    category: 'milk_tea',
    categoryLabel: '奶茶甜饮',
    name: '海盐芝士乌龙奶茶（三分糖去冰）',
    shopName: '喜茶 · 滨江店',
    price: 28,
    desc: '解馋不腻，适合日常下午茶轻投喂',
    baseHeart: 6,
    baseGuardDelta: -3,
  },
  {
    id: 'mt_grape',
    category: 'milk_tea',
    categoryLabel: '奶茶甜饮',
    name: '多肉葡萄鲜果茶（少冰）',
    shopName: '奈雪的茶 · 星河广场店',
    price: 32,
    desc: '果肉满满，颜值高适合拍照发朋友圈',
    baseHeart: 7,
    baseGuardDelta: -3,
  },
  {
    id: 'cf_americano',
    category: 'coffee',
    categoryLabel: '精品咖啡',
    name: '精品澳白 + 燕麦拿铁（热）',
    shopName: 'Manner Coffee · 金融中心店',
    price: 42,
    desc: '券商/律所/加班续命神器，贴心不油腻',
    baseHeart: 8,
    baseGuardDelta: -5,
  },
  {
    id: 'cf_handbrew',
    category: 'coffee',
    categoryLabel: '精品咖啡',
    name: '手冲耶加雪菲 + 可颂套餐',
    shopName: 'Seesaw · 云境烘焙馆',
    price: 58,
    desc: '高审美品味之选，送职场精英不踩雷',
    baseHeart: 10,
    baseGuardDelta: -6,
  },
  {
    id: 'meal_soup',
    category: 'meal',
    categoryLabel: '暖心正餐',
    name: '松茸土鸡汤 + 养胃时蔬双人份',
    shopName: '老巷私房炖品 · 专送',
    price: 128,
    desc: '下夜班、加班淋雨或发烧时的绝杀暖心餐',
    baseHeart: 14,
    baseGuardDelta: -9,
  },
  {
    id: 'meal_bento',
    category: 'meal',
    categoryLabel: '暖心正餐',
    name: '低卡和牛波奇饭 + 鲜榨果汁',
    shopName: 'Wagas · 轻食严选',
    price: 118,
    desc: '精致健康正餐，兼顾身材管理与饱腹感',
    baseHeart: 13,
    baseGuardDelta: -8,
  },
];

export const RED_PACKET_OPTIONS = [
  { amount: 52, label: '¥52 · 买杯奶茶开心一下', note: '买杯奶茶喝，别太累啦' },
  { amount: 200, label: '¥200 · 周末小惊喜红包', note: '周末辛苦了，买点喜欢的' },
  { amount: 520, label: '¥520 · 高调心动大红包', note: '520，想把好心情都分给你' },
] as const;

export const TRANSFER_OPTIONS = [
  { amount: 188, label: '¥188 · 随手小贴补', note: '拿去买点好吃的' },
  { amount: 520, label: '¥520 · 诚意转账', note: '一点心意，别跟我客气' },
  { amount: 1314, label: '¥1,314 · 恋爱专属大额转账', note: '一生一世，有我在' },
  { amount: 2000, label: '¥2,000 · 应急/支持她事业', note: '先拿去周转，不用急着还' },
] as const;
