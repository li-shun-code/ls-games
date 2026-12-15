import type { CityLocationId } from '../types';

const BASE = './assets/games/xiangqin-simulator';

export type CityDistrictId = 'living' | 'dating' | 'hub';

export interface CityLocationDef {
  id: CityLocationId;
  name: string;
  district: CityDistrictId;
  districtLabel: string;
  tag: string;
  description: string;
  bgUrl: string;
  avgCost: number;
  actionTitle: string;
  actionDesc: string;
  actionCost: number;
  actionEnergy: number;
  suitableFor: string;
  mapX: number;
  mapY: number;
}

export const CITY_DISTRICTS: { id: CityDistrictId; title: string; subtitle: string }[] = [
  { id: 'living', title: '生活与职场', subtitle: '搞钱、休整、升级居住与打听相亲底细' },
  { id: 'dating', title: '约会商圈', subtitle: '按姑娘喜好赴约，或平日踩点提升个人魅力' },
  { id: 'hub', title: '跨城枢纽', subtitle: '高铁 40 分钟直达邻城奔现与春节返乡' },
];

export const CITY_LOCATIONS: Record<CityLocationId, CityLocationDef> = {
  home: {
    id: 'home',
    name: '租住小屋 / 新家',
    district: 'living',
    districtLabel: '生活与职场',
    tag: '休整回血 · 升级住房',
    description: '回到属于自己的小窝好好睡一觉、给老妈回个视频，或者攒够预算换套更宽敞的房子。',
    bgUrl: `${BASE}/bg_home.webp`,
    avgCost: 0,
    actionTitle: '在家补觉休整',
    actionDesc: '消耗当前时段，精力 +30，心情回暖，适合连轴转后回血。',
    actionCost: 0,
    actionEnergy: -30,
    suitableFor: '全阶段休整 · 见家长前准备',
    mapX: 18,
    mapY: 64,
  },
  office: {
    id: 'office',
    name: '滨江金融写字楼',
    district: 'living',
    districtLabel: '生活与职场',
    tag: '周末加班 / 接外包赚钱',
    description: '都市打工人的主战场。周末来冲一波项目或接私活，虽然累点但真金白银落袋。',
    bgUrl: `${BASE}/bg_office.webp`,
    avgCost: 0,
    actionTitle: '冲刺加班 / 接私单',
    actionDesc: '消耗当前时段与 22 精力，额外入账 ¥1,800~¥2,600（随职级提升）。',
    actionCost: 0,
    actionEnergy: 22,
    suitableFor: '急需约会/升级住房资金',
    mapX: 74,
    mapY: 30,
  },
  matchmaker: {
    id: 'matchmaker',
    name: '知心红娘茶社',
    district: 'living',
    districtLabel: '生活与职场',
    tag: '找王姨喝茶 · 练话术',
    description: '王姨坐镇的相亲情报角，点壶花茶就能听她复盘近期相亲行情，涨点实用情商。',
    bgUrl: `${BASE}/bg_alley.webp`,
    avgCost: 120,
    actionTitle: '请王姨喝茶取经',
    actionDesc: '花费 ¥120 与 10 精力，情商 +1、洞察 +1，并免费补充 1 次打听底细机会。',
    actionCost: 120,
    actionEnergy: 10,
    suitableFor: '提升情商 · 补充打听底细次数',
    mapX: 28,
    mapY: 78,
  },
  cafe: {
    id: 'cafe',
    name: '云境滨江咖啡馆',
    district: 'dating',
    districtLabel: '约会商圈',
    tag: '安静雅致 · 约会首选',
    description: '落地窗正对江景，手冲咖啡和简餐水准在线。沈书瑶、江映雪、周晚宁都很偏爱这里。',
    bgUrl: `${BASE}/bg_cafe.webp`,
    avgCost: 360,
    actionTitle: '独自踩点品咖',
    actionDesc: '花费 ¥120 与 8 精力，提前熟悉环境与菜单，情商 +1。',
    actionCost: 120,
    actionEnergy: 8,
    suitableFor: '沈书瑶 · 江映雪 · 周晚宁 · 陈岁安',
    mapX: 59,
    mapY: 46,
  },
  alley: {
    id: 'alley',
    name: '烟火老巷 · 甜品街',
    district: 'dating',
    districtLabel: '约会商圈',
    tag: '市井烟火 · 轻松自在',
    description: '唐思语的烘焙屋和热腾腾的老字号汤面都在这条巷子里，价格亲民，最容易卸下防备。',
    bgUrl: `${BASE}/bg_alley.webp`,
    avgCost: 160,
    actionTitle: '老巷逛吃练嘴皮',
    actionDesc: '花费 ¥80 与 8 精力，感受市井烟火气，幽默 +1。',
    actionCost: 80,
    actionEnergy: 8,
    suitableFor: '唐思语 · 叶知秋',
    mapX: 15,
    mapY: 82,
  },
  museum: {
    id: 'museum',
    name: '市文博馆 · 拾光书店',
    district: 'dating',
    districtLabel: '约会商圈',
    tag: '静谧看展 · 性价比极高',
    description: '宋瓷特展与木质书廊相连，不用靠花大钱就能聊出共同话题，陈岁安与叶知秋最喜欢。',
    bgUrl: `${BASE}/bg_museum.webp`,
    avgCost: 80,
    actionTitle: '看展充电长见识',
    actionDesc: '花费 ¥60 与 10 精力，静心逛展，洞察 +1。',
    actionCost: 60,
    actionEnergy: 10,
    suitableFor: '陈岁安 · 叶知秋 · 沈书瑶',
    mapX: 42,
    mapY: 32,
  },
  mall: {
    id: 'mall',
    name: '星河商业广场',
    district: 'dating',
    districtLabel: '约会商圈',
    tag: '置装形象 · 热门商圈',
    description: '温南枝的买手店与各大美食品牌聚集地。适合买身利落行头提形象，也最容易偶遇熟人。',
    bgUrl: `${BASE}/bg_city_map.webp`,
    avgCost: 520,
    actionTitle: '购置穿搭理发',
    actionDesc: '花费 ¥480 与 10 精力，换身干净清爽的行头，形象 +1。',
    actionCost: 480,
    actionEnergy: 10,
    suitableFor: '温南枝 · 唐思语 · 提升形象',
    mapX: 83,
    mapY: 54,
  },
  riverside: {
    id: 'riverside',
    name: '江畔滨江公园',
    district: 'dating',
    districtLabel: '约会商圈',
    tag: '夜景散步 · 告白圣地',
    description: '江风与晚霞交汇的开阔步道，晚饭后沿着江边散步聊未来，氛围感自然拉满。',
    bgUrl: `${BASE}/bg_wedding.webp`,
    avgCost: 260,
    actionTitle: '江边夜跑放松',
    actionDesc: '免费，精力 +10、形象 +1（轻度锻炼保持状态）。',
    actionCost: 0,
    actionEnergy: -10,
    suitableFor: '江映雪 · 温南枝 · 高阶确认关系',
    mapX: 51,
    mapY: 63,
  },
  hsr_station: {
    id: 'hsr_station',
    name: '高铁东站 · 跨城枢纽',
    district: 'hub',
    districtLabel: '跨城枢纽',
    tag: '40分钟跨城 · 春节返乡',
    description: '开往隔壁城市周晚宁所在的高铁枢纽，也是第八周带伴侣回老家过年的出发地。',
    bgUrl: `${BASE}/bg_hsr.webp`,
    avgCost: 380,
    actionTitle: '熟悉跨城班次',
    actionDesc: '提前查好直达邻城的早晚班次（赴周晚宁之约时需由此出发）。',
    actionCost: 0,
    actionEnergy: 4,
    suitableFor: '周晚宁跨城约会 · 返乡过年',
    mapX: 86,
    mapY: 80,
  },
};

export const CITY_LOCATION_LIST = Object.values(CITY_LOCATIONS);
export const CITY_MAP_BG = `${BASE}/bg_city_map.webp`;
