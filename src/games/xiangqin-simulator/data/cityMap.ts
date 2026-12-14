import type { CityLocationId } from '../types';

const BASE = './assets/games/xiangqin-simulator';

export interface CityLocationDef {
  id: CityLocationId;
  name: string;
  tag: string;
  description: string;
  bgUrl: string;
  avgCost: number;
  mapX: number; // 0-100 百分比坐标（横屏城市大地图热点位置）
  mapY: number;
}

export const CITY_LOCATIONS: Record<CityLocationId, CityLocationDef> = {
  home: {
    id: 'home',
    name: '租住小屋 / 新家',
    tag: '休息 · 账单 · 同居舞台',
    description: '回到属于自己的小窝，复盘存款账单、刷微信或开启同居日常。',
    bgUrl: `${BASE}/bg_home.webp`,
    avgCost: 0,
    mapX: 18,
    mapY: 64,
  },
  office: {
    id: 'office',
    name: '滨江金融写字楼',
    tag: '上班 · 升职 · 商单',
    description: '打工人日常奋斗的主战场，每一次加班与项目博弈都直接决定月末存款。',
    bgUrl: `${BASE}/bg_office.webp`,
    avgCost: 0,
    mapX: 74,
    mapY: 30,
  },
  matchmaker: {
    id: 'matchmaker',
    name: '知心红娘茶社',
    tag: '打听情报 · 人脉',
    description: '王姨坐镇的都市相亲情报站，用来打听各位女嘉宾的隐藏雷区。',
    bgUrl: `${BASE}/bg_alley.webp`,
    avgCost: 120,
    mapX: 28,
    mapY: 78,
  },
  cafe: {
    id: 'cafe',
    name: '云境滨江咖啡西餐厅',
    tag: '高阶约会 · 消费偏高',
    description: '俯瞰江景的精致餐厅，沈书瑶、江映雪与温南枝偏爱的约会场。',
    bgUrl: `${BASE}/bg_cafe.webp`,
    avgCost: 480,
    mapX: 59,
    mapY: 46,
  },
  alley: {
    id: 'alley',
    name: '烟火老巷 · 甜品街',
    tag: '接地气 · 市井温情',
    description: '唐思语的甜品店与夜宵摊所在地，消费亲民、最适合卸下防备聊真心。',
    bgUrl: `${BASE}/bg_alley.webp`,
    avgCost: 180,
    mapX: 15,
    mapY: 82,
  },
  museum: {
    id: 'museum',
    name: '市文博馆 · 拾光书店',
    tag: '文化氛围 · 涨洞察',
    description: '静谧雅致的展厅与木质书廊，陈岁安的主场，不靠花钱也能显露品味。',
    bgUrl: `${BASE}/bg_museum.webp`,
    avgCost: 80,
    mapX: 42,
    mapY: 32,
  },
  mall: {
    id: 'mall',
    name: '星河商业广场',
    tag: '买礼穿搭 · 修罗场高发',
    description: '温南枝的买手店与礼物专柜云集，也是脚踏多条船时最容易撞车的修罗场圣地。',
    bgUrl: `${BASE}/bg_city_map.webp`,
    avgCost: 680,
    mapX: 83,
    mapY: 54,
  },
  riverside: {
    id: 'riverside',
    name: '江畔玻璃礼堂 · 民政局',
    tag: '表白求婚 · 领证终局',
    description: '霓虹倒映江面，见证正式表白、求婚仪式与领证宣誓的浪漫终章。',
    bgUrl: `${BASE}/bg_wedding.webp`,
    avgCost: 1200,
    mapX: 51,
    mapY: 63,
  },
  hsr_station: {
    id: 'hsr_station',
    name: '高铁东站 · 跨城奔现',
    tag: '异地往返 ¥680 · 返乡',
    description: '通往隔壁城市周晚宁所在的枢纽，也是春节一起回共同老家见家长的起点。',
    bgUrl: `${BASE}/bg_hsr.webp`,
    avgCost: 680,
    mapX: 86,
    mapY: 80,
  },
};

export const CITY_LOCATION_LIST = Object.values(CITY_LOCATIONS);
export const CITY_MAP_BG = `${BASE}/bg_city_map.webp`;
