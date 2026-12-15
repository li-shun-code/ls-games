import type { StockHolding, StockItem, StockMarketState } from '../types';

const INITIAL_STOCKS: StockItem[] = [
  {
    id: 'ai_chip',
    code: '688996',
    name: '华算科技',
    sector: 'AI 算力',
    price: 42.5,
    prevPrice: 40.8,
    history: [38.2, 39.4, 41.1, 40.8, 42.5],
    volatility: 0.11,
    desc: '打工人最爱的算力妖股，发一份研报就能起飞。',
  },
  {
    id: 'baijiu',
    code: '600519',
    name: '茅台老窖',
    sector: '稳健白酒',
    price: 168.0,
    prevPrice: 166.5,
    history: [164.0, 165.2, 167.1, 166.5, 168.0],
    volatility: 0.04,
    desc: '大A 定海神针，波动温和，适合攒彩礼钱。',
  },
  {
    id: 'dessert',
    code: '002520',
    name: '糖糖连锁',
    sector: '消费餐饮',
    price: 18.6,
    prevPrice: 18.2,
    history: [17.5, 17.9, 18.0, 18.2, 18.6],
    volatility: 0.07,
    desc: '都市甜品消费黑马，周末排队越长股价越硬。',
  },
  {
    id: 'new_energy',
    code: '300750',
    name: '蔚理鹏联',
    sector: '新能源车',
    price: 64.0,
    prevPrice: 66.2,
    history: [68.5, 67.0, 65.4, 66.2, 64.0],
    volatility: 0.1,
    desc: '发布会永远遥遥领先，股价永远坐过山车。',
  },
  {
    id: 'biotech',
    code: '603259',
    name: '仁心生物',
    sector: '医药创新',
    price: 29.4,
    prevPrice: 28.9,
    history: [27.8, 28.1, 28.6, 28.9, 29.4],
    volatility: 0.06,
    desc: '三甲医院常客概念股，熬夜加班越猛它越稳。',
  },
  {
    id: 'st_meme',
    code: '000404',
    name: '*ST画饼生态',
    sector: '元宇宙妖股',
    price: 6.8,
    prevPrice: 7.4,
    history: [8.9, 7.6, 8.2, 7.4, 6.8],
    volatility: 0.18,
    desc: '老板最爱在 PPT 里吹的大生态，要么涨停吃肉，要么关灯吃面。',
  },
];

const MARKET_HEADLINES = [
  '老陈昨夜满仓追高后发朋友圈称“价值投资”，大盘随即震荡洗盘。',
  '周总在行业峰会高喊“全面拥抱 AI 赋能”，算力板块情绪瞬间拉满！',
  '机构资金回流消费与蓝筹，稳健派股民默默点了一杯加冰美式。',
  '午后神秘游资扫货妖股，散户群齐刷“今天不下车，明天提帕拉梅拉”。',
  '券商午评提醒：切忌在相亲前满仓加杠杆，保住彩礼本金才是王道。',
  '北向资金温和流入，市场成交额放大，打工人纷纷趁摸鱼偷偷看 K 线。',
];

function round2(n: number): number {
  return Math.max(1, Number(n.toFixed(2)));
}

function buildHint(stocks: StockItem[], day: number): StockMarketState['nextHint'] {
  const target = stocks[day % stocks.length];
  const direction: 'up' | 'down' = day % 2 === 0 ? 'up' : 'down';
  const reason =
    direction === 'up'
      ? `沈书瑶公开行业复盘：「${target.name}」近期公开业绩与板块情绪偏强，下个交易日关注延续反弹机会（非投资建议）。`
      : `沈书瑶公开风险提示：「${target.name}」短期涨幅偏大且获利盘较重，下个交易日注意回调风险（非投资建议）。`;
  return {
    stockId: target.id,
    stockName: target.name,
    direction,
    reason,
  };
}

export function createInitialStockMarket(): StockMarketState {
  const stocks = INITIAL_STOCKS.map((s) => ({ ...s, history: [...s.history] }));
  return {
    day: 1,
    headline: '大A 今日平开：搞钱第一，拒绝恋爱脑，祝各位打工人红盘吃肉！',
    stocks,
    nextHint: buildHint(stocks, 1),
  };
}

/**
 * 推进一个交易日 / 盘中刷新行情
 * @param market 当前股市状态
 * @param randomSeed 可选 0..1 随机种子（便于测试确定性验证）
 */
export function stepStockMarket(market: StockMarketState, randomSeed?: number): StockMarketState {
  const nextDay = market.day + 1;
  const activeHint = market.nextHint;

  const nextStocks = market.stocks.map((s, idx) => {
    const r =
      randomSeed !== undefined
        ? ((randomSeed * 9301 + idx * 49297 + nextDay * 233) % 1000) / 1000
        : Math.random();
    let pctChange = (r * 2 - 1) * s.volatility;

    // 严格兑现沈书瑶上一期研报方向，让情报联动有真实含金量
    if (activeHint && activeHint.stockId === s.id) {
      const magnitude = Math.max(0.05, s.volatility * 0.85);
      pctChange = activeHint.direction === 'up' ? magnitude : -magnitude;
    }

    const nextPrice = round2(s.price * (1 + pctChange));
    const history = [...s.history, nextPrice].slice(-10);
    return {
      ...s,
      prevPrice: s.price,
      price: nextPrice,
      history,
    };
  });

  const headline = MARKET_HEADLINES[nextDay % MARKET_HEADLINES.length];

  return {
    day: nextDay,
    headline,
    stocks: nextStocks,
    nextHint: buildHint(nextStocks, nextDay),
  };
}

export function buyStock(
  savings: number,
  holdings: Record<string, StockHolding>,
  stock: StockItem,
  shares: number,
): {
  ok: boolean;
  reason?: string;
  savings: number;
  holdings: Record<string, StockHolding>;
  cost: number;
} {
  if (!Number.isInteger(shares) || shares <= 0) {
    return { ok: false, reason: '买入股数必须为正整数', savings, holdings, cost: 0 };
  }
  const cost = Math.round(stock.price * shares);
  if (!Number.isFinite(cost) || cost <= 0) {
    return { ok: false, reason: '成交金额异常', savings, holdings, cost: 0 };
  }
  if (savings < cost) {
    return {
      ok: false,
      reason: `可用存款不足 ¥${cost.toLocaleString()}，先去上班赚点本金吧`,
      savings,
      holdings,
      cost: 0,
    };
  }

  const prev = holdings[stock.id];
  const prevShares = prev?.shares ?? 0;
  const totalShares = prevShares + shares;
  const totalCost = prevShares * (prev?.avgCost ?? 0) + stock.price * shares;
  const avgCost = round2(totalCost / totalShares);

  return {
    ok: true,
    savings: savings - cost,
    holdings: {
      ...holdings,
      [stock.id]: {
        stockId: stock.id,
        shares: totalShares,
        avgCost,
      },
    },
    cost,
  };
}

export function sellStock(
  savings: number,
  holdings: Record<string, StockHolding>,
  stock: StockItem,
  shares: number,
): {
  ok: boolean;
  reason?: string;
  savings: number;
  holdings: Record<string, StockHolding>;
  proceeds: number;
  realizedPnl: number;
} {
  if (!Number.isInteger(shares) || shares <= 0) {
    return {
      ok: false,
      reason: '卖出股数必须为正整数',
      savings,
      holdings,
      proceeds: 0,
      realizedPnl: 0,
    };
  }
  const prev = holdings[stock.id];
  if (!prev || prev.shares < shares) {
    return {
      ok: false,
      reason: '持仓股数不足，无法超卖',
      savings,
      holdings,
      proceeds: 0,
      realizedPnl: 0,
    };
  }

  const proceeds = Math.round(stock.price * shares);
  const costBasis = Math.round(prev.avgCost * shares);
  const realizedPnl = proceeds - costBasis;
  const remaining = prev.shares - shares;

  const nextHoldings = { ...holdings };
  if (remaining <= 0) {
    delete nextHoldings[stock.id];
  } else {
    nextHoldings[stock.id] = {
      ...prev,
      shares: remaining,
    };
  }

  return {
    ok: true,
    savings: savings + proceeds,
    holdings: nextHoldings,
    proceeds,
    realizedPnl,
  };
}
