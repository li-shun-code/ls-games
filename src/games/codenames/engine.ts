export type CardTeam = 'red' | 'blue' | 'neutral' | 'assassin';

export interface WordEntry {
  word: string;
  tags: string[];
}

export interface CodenamesCard {
  id: number;
  word: string;
  tags: string[];
  team: CardTeam;
  revealed: boolean;
}

export interface CodenamesClue {
  team: 'red' | 'blue';
  word: string;
  count: number;
  by: 'human' | 'program' | 'llm';
  intendedWords?: string[];
}

export interface CodenamesState {
  cards: CodenamesCard[];
  turn: 'red' | 'blue';
  phase: 'clue' | 'guess' | 'gameover';
  currentClue: CodenamesClue | null;
  guessesLeft: number;
  redRemaining: number;
  blueRemaining: number;
  winner: 'red' | 'blue' | null;
  winReason: string;
  clueHistory: CodenamesClue[];
}

// 145 rich Chinese Codenames words with semantic tags for offline Program AI Spymaster/Operative
export const CODENAMES_DICT: WordEntry[] = [
  // 天文宇宙
  { word: '太阳', tags: ['天文', '光', '热', '自然'] },
  { word: '月亮', tags: ['天文', '夜', '光', '自然'] },
  { word: '黑洞', tags: ['天文', '宇宙', '神秘', '物理'] },
  { word: '火星', tags: ['天文', '宇宙', '红色', '星球'] },
  { word: '火箭', tags: ['宇宙', '交通', '科技', '飞行'] },
  { word: '卫星', tags: ['宇宙', '科技', '信号', '天文'] },
  { word: '银河', tags: ['天文', '宇宙', '夜', '浪漫'] },
  { word: '彗星', tags: ['天文', '宇宙', '光', '速度'] },
  { word: '望远镜', tags: ['天文', '工具', '观察', '科技'] },
  { word: '宇航员', tags: ['宇宙', '职业', '英雄', '科技'] },
  // 海洋水体
  { word: '潜艇', tags: ['海洋', '军事', '交通', '潜伏'] },
  { word: '鲸鱼', tags: ['海洋', '动物', '巨大', '自然'] },
  { word: '珊瑚', tags: ['海洋', '自然', '彩色', '植物'] },
  { word: '灯塔', tags: ['海洋', '光', '建筑', '方向'] },
  { word: '海盗', tags: ['海洋', '冒险', '武器', '历史'] },
  { word: '冰山', tags: ['海洋', '冷', '自然', '危险'] },
  { word: '冲浪', tags: ['海洋', '运动', '夏天', '速度'] },
  { word: '珍珠', tags: ['海洋', '珠宝', '白色', '珍贵'] },
  { word: '瀑布', tags: ['水', '自然', '风景', '高'] },
  { word: '桥梁', tags: ['水', '建筑', '交通', '连接'] },
  // 动物世界
  { word: '熊猫', tags: ['动物', '中国', '黑白', '可爱'] },
  { word: '狮子', tags: ['动物', '王者', '非洲', '猛兽'] },
  { word: '老鹰', tags: ['动物', '飞行', '天空', '猛兽'] },
  { word: '企鹅', tags: ['动物', '冷', '黑白', '海洋'] },
  { word: '变色龙', tags: ['动物', '伪装', '自然', '彩色'] },
  { word: '蝴蝶', tags: ['动物', '飞行', '彩色', '春天'] },
  { word: '恐龙', tags: ['动物', '历史', '巨大', '灭绝'] },
  { word: '狐狸', tags: ['动物', '聪明', '森林', '敏捷'] },
  { word: '海豚', tags: ['动物', '海洋', '聪明', '可爱'] },
  { word: '凤凰', tags: ['神话', '飞行', '火', '中国'] },
  // 美食饮品
  { word: '火锅', tags: ['美食', '热', '中国', '辣'] },
  { word: '寿司', tags: ['美食', '日本', '海洋', '米'] },
  { word: '咖啡', tags: ['饮品', '提神', '苦', '办公'] },
  { word: '奶茶', tags: ['饮品', '甜', '休闲', '流行'] },
  { word: '巧克力', tags: ['美食', '甜', '浪漫', '褐色'] },
  { word: '饺子', tags: ['美食', '中国', '节日', '面食'] },
  { word: '披萨', tags: ['美食', '西方', '圆形', '奶酪'] },
  { word: '冰淇淋', tags: ['美食', '冷', '甜', '夏天'] },
  { word: '蜂蜜', tags: ['美食', '甜', '自然', '金色'] },
  { word: '红酒', tags: ['饮品', '浪漫', '红色', '宴会'] },
  // 科技数码
  { word: '芯片', tags: ['科技', '电脑', '精密', '电子'] },
  { word: '雷达', tags: ['科技', '军事', '信号', '侦查'] },
  { word: '密码', tags: ['科技', '秘密', '安全', '特工'] },
  { word: '机器人', tags: ['科技', '未来', '智能', '金属'] },
  { word: '无人机', tags: ['科技', '飞行', '侦查', '摄影'] },
  { word: '光纤', tags: ['科技', '光', '网络', '速度'] },
  { word: '量子', tags: ['科技', '物理', '未来', '微观'] },
  { word: '键盘', tags: ['科技', '电脑', '办公', '工具'] },
  { word: '电池', tags: ['科技', '能源', '电子', '日常'] },
  { word: '防火墙', tags: ['科技', '安全', '网络', '保护'] },
  // 军事特工
  { word: '特工', tags: ['特工', '秘密', '职业', '伪装'] },
  { word: '狙击手', tags: ['军事', '职业', '精准', '危险'] },
  { word: '盾牌', tags: ['军事', '保护', '武器', '历史'] },
  { word: '战舰', tags: ['军事', '海洋', '交通', '巨大'] },
  { word: '地雷', tags: ['军事', '危险', '隐藏', '爆炸'] },
  { word: '降落伞', tags: ['军事', '飞行', '保护', '天空'] },
  { word: '暗号', tags: ['特工', '秘密', '信号', '语言'] },
  { word: '伪装', tags: ['特工', '隐藏', '军事', '策略'] },
  { word: '宝剑', tags: ['武器', '历史', '金属', '英雄'] },
  { word: '弓箭', tags: ['武器', '历史', '精准', '运动'] },
  // 文化艺术
  { word: '钢琴', tags: ['音乐', '艺术', '黑白', '乐器'] },
  { word: '京剧', tags: ['艺术', '中国', '舞台', '历史'] },
  { word: '油画', tags: ['艺术', '彩色', '博物馆', '创作'] },
  { word: '雕塑', tags: ['艺术', '石头', '博物馆', '历史'] },
  { word: '电影', tags: ['艺术', '娱乐', '舞台', '光'] },
  { word: '诗歌', tags: ['文学', '艺术', '浪漫', '语言'] },
  { word: '书法', tags: ['艺术', '中国', '黑白', '文字'] },
  { word: '吉他', tags: ['音乐', '乐器', '流行', '艺术'] },
  { word: '魔术', tags: ['舞台', '神秘', '娱乐', '伪装'] },
  { word: '面具', tags: ['舞台', '伪装', '神秘', '艺术'] },
  // 地理建筑
  { word: '长城', tags: ['建筑', '中国', '历史', '巨大'] },
  { word: '金字塔', tags: ['建筑', '历史', '非洲', '神秘'] },
  { word: '城堡', tags: ['建筑', '历史', '西方', '王者'] },
  { word: '沙漠', tags: ['自然', '热', '风景', '冒险'] },
  { word: '火山', tags: ['自然', '火', '危险', '热'] },
  { word: '森林', tags: ['自然', '植物', '绿色', '动物'] },
  { word: '雪山', tags: ['自然', '冷', '白色', '高'] },
  { word: '博物馆', tags: ['建筑', '历史', '艺术', '文化'] },
  { word: '图书馆', tags: ['建筑', '文化', '安静', '学习'] },
  { word: '迷宫', tags: ['建筑', '神秘', '方向', '策略'] },
  // 职业身份
  { word: '医生', tags: ['职业', '健康', '白色', '保护'] },
  { word: '侦探', tags: ['职业', '聪明', '秘密', '观察'] },
  { word: '厨师', tags: ['职业', '美食', '火', '创作'] },
  { word: '船长', tags: ['职业', '海洋', '方向', '冒险'] },
  { word: '律师', tags: ['职业', '语言', '逻辑', '正义'] },
  { word: '画家', tags: ['职业', '艺术', '彩色', '创作'] },
  { word: '骑士', tags: ['历史', '英雄', '武器', '西方'] },
  { word: '忍者', tags: ['日本', '潜伏', '武器', '敏捷'] },
  { word: '魔法师', tags: ['神话', '神秘', '力量', '西方'] },
  { word: '国王', tags: ['王者', '历史', '金色', '权力'] },
  // 运动竞技
  { word: '足球', tags: ['运动', '圆形', '团队', '竞技'] },
  { word: '围棋', tags: ['棋牌', '黑白', '中国', '策略'] },
  { word: '马拉松', tags: ['运动', '耐力', '速度', '竞技'] },
  { word: '滑雪', tags: ['运动', '冷', '白色', '速度'] },
  { word: '拳击', tags: ['运动', '力量', '竞技', '对抗'] },
  { word: '跳伞', tags: ['运动', '天空', '冒险', '飞行'] },
  { word: '击剑', tags: ['运动', '武器', '精准', '优雅'] },
  { word: '象棋', tags: ['棋牌', '中国', '策略', '对抗'] },
  // 交通工具
  { word: '高铁', tags: ['交通', '速度', '中国', '科技'] },
  { word: '帆船', tags: ['交通', '海洋', '风', '冒险'] },
  { word: '热气球', tags: ['交通', '天空', '彩色', '浪漫'] },
  { word: '地铁', tags: ['交通', '城市', '地下', '日常'] },
  { word: '跑车', tags: ['交通', '速度', '奢华', '金属'] },
  { word: '自行车', tags: ['交通', '运动', '日常', '环保'] },
  // 日常物品与抽象
  { word: '指南针', tags: ['工具', '方向', '冒险', '中国'] },
  { word: '沙漏', tags: ['时间', '玻璃', '工具', '倒计时'] },
  { word: '钥匙', tags: ['工具', '金属', '秘密', '安全'] },
  { word: '镜子', tags: ['玻璃', '光', '观察', '日常'] },
  { word: '雨伞', tags: ['日常', '水', '保护', '天气'] },
  { word: '时钟', tags: ['时间', '精密', '日常', '圆形'] },
  { word: '钻石', tags: ['珠宝', '珍贵', '光', '浪漫'] },
  { word: '黄金', tags: ['金属', '金色', '珍贵', '财富'] },
  { word: '玫瑰', tags: ['植物', '红色', '浪漫', '花'] },
  { word: '竹子', tags: ['植物', '绿色', '中国', '自然'] },
  { word: '樱花', tags: ['植物', '日本', '春天', '浪漫'] },
  { word: '仙人掌', tags: ['植物', '沙漠', '绿色', '坚韧'] },
  { word: '彩虹', tags: ['自然', '彩色', '天空', '天气'] },
  { word: '闪电', tags: ['自然', '天气', '光', '速度'] },
  { word: '地震', tags: ['自然', '危险', '力量', '地下'] },
  { word: '极光', tags: ['自然', '夜', '彩色', '冷'] },
  { word: '梦境', tags: ['夜', '神秘', '浪漫', '大脑'] },
  { word: '记忆', tags: ['大脑', '时间', '历史', '秘密'] },
  { word: '引力', tags: ['物理', '宇宙', '力量', '自然'] },
  { word: '激光', tags: ['光', '科技', '精准', '未来'] },
  { word: '磁铁', tags: ['物理', '金属', '力量', '工具'] },
  { word: '皇冠', tags: ['王者', '金色', '珠宝', '权力'] },
  { word: '邮票', tags: ['历史', '文化', '收集', '通信'] },
  { word: '风筝', tags: ['天空', '风', '中国', '休闲'] },
  { word: '烟花', tags: ['夜', '火', '节日', '彩色'] },
  { word: '灯笼', tags: ['光', '红色', '中国', '节日'] },
  { word: '水晶球', tags: ['神秘', '玻璃', '观察', '未来'] },
  { word: '放大镜', tags: ['工具', '观察', '侦探', '玻璃'] },
  { word: '手电筒', tags: ['光', '工具', '夜', '冒险'] },
  { word: '降噪耳机', tags: ['科技', '音乐', '安静', '日常'] },
  { word: '机械表', tags: ['时间', '精密', '金属', '奢华'] },
  { word: '藏宝图', tags: ['冒险', '秘密', '海盗', '方向'] },
  { word: '保险箱', tags: ['安全', '金属', '财富', '秘密'] },
  { word: '摩天轮', tags: ['建筑', '圆形', '浪漫', '高'] },
  { word: '过山车', tags: ['娱乐', '速度', '冒险', '高'] },
  { word: '热咖啡', tags: ['饮品', '热', '提神', '日常'] },
  { word: '太空站', tags: ['宇宙', '科技', '建筑', '未来'] },
  { word: '黑森林', tags: ['美食', '森林', '甜', '西方'] },
  { word: '琥珀', tags: ['珠宝', '历史', '金色', '自然'] },
  { word: '翡翠', tags: ['珠宝', '绿色', '中国', '珍贵'] },
  { word: '青铜器', tags: ['历史', '中国', '金属', '博物馆'] },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createCodenamesGame(): CodenamesState {
  const chosenWords = shuffle(CODENAMES_DICT).slice(0, 25);
  // Red starts first with 9 cards; Blue has 8; Neutral 7; Assassin 1
  const teams: CardTeam[] = shuffle([
    ...Array(9).fill('red'),
    ...Array(8).fill('blue'),
    ...Array(7).fill('neutral'),
    'assassin',
  ]);

  const cards: CodenamesCard[] = chosenWords.map((entry, idx) => ({
    id: idx,
    word: entry.word,
    tags: entry.tags,
    team: teams[idx],
    revealed: false,
  }));

  return {
    cards,
    turn: 'red',
    phase: 'clue',
    currentClue: null,
    guessesLeft: 0,
    redRemaining: 9,
    blueRemaining: 8,
    winner: null,
    winReason: '',
    clueHistory: [],
  };
}

export function submitClue(state: CodenamesState, clue: CodenamesClue): CodenamesState {
  if (state.phase !== 'clue' || state.winner) return state;
  return {
    ...state,
    phase: 'guess',
    currentClue: clue,
    guessesLeft: clue.count + 1,
    clueHistory: [clue, ...state.clueHistory],
  };
}

export function revealCard(state: CodenamesState, cardId: number): {
  next: CodenamesState;
  outcome: 'hit' | 'opponent' | 'neutral' | 'assassin' | 'invalid';
} {
  if (state.phase !== 'guess' || state.winner) {
    return { next: state, outcome: 'invalid' };
  }
  const target = state.cards[cardId];
  if (!target || target.revealed) {
    return { next: state, outcome: 'invalid' };
  }

  const cards = state.cards.map((c) => (c.id === cardId ? { ...c, revealed: true } : c));
  const redRemaining = cards.filter((c) => c.team === 'red' && !c.revealed).length;
  const blueRemaining = cards.filter((c) => c.team === 'blue' && !c.revealed).length;

  const currentTeam = state.turn;
  const otherTeam: 'red' | 'blue' = currentTeam === 'red' ? 'blue' : 'red';

  if (target.team === 'assassin') {
    return {
      outcome: 'assassin',
      next: {
        ...state,
        cards,
        redRemaining,
        blueRemaining,
        phase: 'gameover',
        winner: otherTeam,
        winReason: `${currentTeam === 'red' ? '红方' : '蓝方'}误触黑衣杀手「${target.word}」，${otherTeam === 'red' ? '红方' : '蓝方'}直接获胜！`,
      },
    };
  }

  if (redRemaining === 0) {
    return {
      outcome: target.team === 'red' ? 'hit' : 'opponent',
      next: {
        ...state,
        cards,
        redRemaining,
        blueRemaining,
        phase: 'gameover',
        winner: 'red',
        winReason: '红方找齐全部 9 张特工牌，圆满完成任务！',
      },
    };
  }

  if (blueRemaining === 0) {
    return {
      outcome: target.team === 'blue' ? 'hit' : 'opponent',
      next: {
        ...state,
        cards,
        redRemaining,
        blueRemaining,
        phase: 'gameover',
        winner: 'blue',
        winReason: '蓝方找齐全部 8 张特工牌，率先完成任务！',
      },
    };
  }

  if (target.team === currentTeam) {
    const left = state.guessesLeft - 1;
    if (left <= 0) {
      return {
        outcome: 'hit',
        next: {
          ...state,
          cards,
          redRemaining,
          blueRemaining,
          turn: otherTeam,
          phase: 'clue',
          currentClue: null,
          guessesLeft: 0,
        },
      };
    }
    return {
      outcome: 'hit',
      next: {
        ...state,
        cards,
        redRemaining,
        blueRemaining,
        guessesLeft: left,
      },
    };
  }

  // Neutral or opponent card ends the turn
  return {
    outcome: target.team === 'neutral' ? 'neutral' : 'opponent',
    next: {
      ...state,
      cards,
      redRemaining,
      blueRemaining,
      turn: otherTeam,
      phase: 'clue',
      currentClue: null,
      guessesLeft: 0,
    },
  };
}

export function endGuessTurn(state: CodenamesState): CodenamesState {
  if (state.phase !== 'guess' || state.winner) return state;
  return {
    ...state,
    turn: state.turn === 'red' ? 'blue' : 'red',
    phase: 'clue',
    currentClue: null,
    guessesLeft: 0,
  };
}
