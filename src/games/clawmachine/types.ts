export type DollRarity = 'R' | 'SR' | 'SSR' | 'UR';

export type DollSpeciesId =
  | 'bunny_strawberry'
  | 'bear_caramel'
  | 'panda_bamboo'
  | 'shiba_gold'
  | 'cat_sakura'
  | 'penguin_arctic'
  | 'frog_matcha'
  | 'unicorn_cloud'
  | 'cat_lucky'
  | 'dino_starlight';

export interface DollTemplate {
  id: DollSpeciesId;
  name: string;
  rarity: DollRarity;
  primaryColor: string;
  accentColor: string;
  value: number; // score / coin reward value
  weight: number; // slightly affects grip physics (0.85..1.18)
  radius: number; // collision radius in 3D units
  desc: string;
}

export type ClawPhase =
  | 'idle'
  | 'dropping'
  | 'closing'
  | 'lifting'
  | 'returning'
  | 'releasing';

export type CameraViewMode = 'front' | 'side' | 'top';

export interface ClawSaveState {
  coins: number;
  totalCatches: number;
  totalPlays: number;
  luckyEnergy: number; // 0..100, at 100 next grab is Golden Super Grip
  collection: Record<string, number>; // speciesId -> count caught
}

export const DOLL_CATALOG: DollTemplate[] = [
  {
    id: 'bunny_strawberry',
    name: '草莓垂耳兔',
    rarity: 'SSR',
    primaryColor: '#FFE4EC',
    accentColor: '#FB7185',
    value: 18,
    weight: 0.95,
    radius: 0.42,
    desc: '长长的软糯垂耳配着一颗红彤彤的草莓发饰，手感像刚出炉的草莓大福。',
  },
  {
    id: 'bear_caramel',
    name: '奶糖小熊',
    rarity: 'R',
    primaryColor: '#D99B66',
    accentColor: '#FEF3C7',
    value: 10,
    weight: 1.0,
    radius: 0.43,
    desc: '系着复古红领结的焦糖泰迪，肚皮圆滚滚的，最适合抱在怀里追剧。',
  },
  {
    id: 'panda_bamboo',
    name: '国宝竹宝',
    rarity: 'SR',
    primaryColor: '#F8FAFC',
    accentColor: '#1E293B',
    value: 14,
    weight: 1.08,
    radius: 0.44,
    desc: '抱着一截嫩绿小竹笋的糯米团子，黑眼圈里藏着亮晶晶的星星眼。',
  },
  {
    id: 'shiba_gold',
    name: '星海小柴',
    rarity: 'SR',
    primaryColor: '#F2AE57',
    accentColor: '#FFFBEB',
    value: 14,
    weight: 0.98,
    radius: 0.42,
    desc: '标志性的白色小豆眉和卷尾巴，脖子上挂着会叮当响的金色小铃铛。',
  },
  {
    id: 'cat_sakura',
    name: '樱花布偶猫',
    rarity: 'SSR',
    primaryColor: '#FFF5F7',
    accentColor: '#F472B6',
    value: 20,
    weight: 0.92,
    radius: 0.41,
    desc: '拥有蓝宝石般的清澈大眼与樱花粉耳尖，自带温柔仙气的高颜值猫猫。',
  },
  {
    id: 'penguin_arctic',
    name: '极地企鹅团子',
    rarity: 'R',
    primaryColor: '#60A5FA',
    accentColor: '#F8FAFC',
    value: 10,
    weight: 1.02,
    radius: 0.41,
    desc: '围着暖呼呼红围巾的冰蓝小企鹅，圆滚滚的身子走起路来摇摇摆摆。',
  },
  {
    id: 'frog_matcha',
    name: '抹茶皇冠蛙',
    rarity: 'R',
    primaryColor: '#86EFAC',
    accentColor: '#FEF08A',
    value: 10,
    weight: 0.9,
    radius: 0.4,
    desc: '头顶迷你金皇冠的抹茶小青蛙，大眼睛呆萌治愈，是幸运的象征。',
  },
  {
    id: 'unicorn_cloud',
    name: '云朵独角兽',
    rarity: 'UR',
    primaryColor: '#F5F3FF',
    accentColor: '#FBBF24',
    value: 30,
    weight: 1.12,
    radius: 0.44,
    desc: '【限定 UR】螺旋鎏金独角与天使小羽翼，梦幻马卡龙鬃毛在灯光下流光溢彩。',
  },
  {
    id: 'cat_lucky',
    name: '招财胖橘',
    rarity: 'SSR',
    primaryColor: '#FB923C',
    accentColor: '#FACC15',
    value: 18,
    weight: 1.06,
    radius: 0.43,
    desc: '额头有三道虎纹的圆润胖橘，怀抱招财小金币，抓到它听说会交好运。',
  },
  {
    id: 'dino_starlight',
    name: '星梦小恐龙',
    rarity: 'UR',
    primaryColor: '#5EEAD4',
    accentColor: '#FDE047',
    value: 28,
    weight: 1.1,
    radius: 0.43,
    desc: '【限定 UR】薄荷绿绒毛配上奶油黄背刺，圆鼓鼓的尾巴萌化所有人的心。',
  },
];

export const RARITY_STYLE: Record<
  DollRarity,
  { label: string; badge: string; glow: string }
> = {
  R: {
    label: 'R 经典',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    glow: '#38BDF8',
  },
  SR: {
    label: 'SR 稀有',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    glow: '#10B981',
  },
  SSR: {
    label: 'SSR 典藏',
    badge: 'bg-amber-50 text-amber-700 border-amber-300',
    glow: '#F59E0B',
  },
  UR: {
    label: 'UR 限定',
    badge: 'bg-rose-50 text-rose-700 border-rose-300',
    glow: '#F43F5E',
  },
};

export function getDollTemplate(id: DollSpeciesId): DollTemplate {
  return DOLL_CATALOG.find((d) => d.id === id) ?? DOLL_CATALOG[0];
}
