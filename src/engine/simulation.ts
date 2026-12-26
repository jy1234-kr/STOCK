import {
  GameState,
  MacroPoint,
  MarketRegime,
  NewsCategory,
  NewsItem,
  OrderBookLevel,
  OrderSide,
  OrderType,
  PendingOrder,
  Position,
  Sector,
  StockState,
  TapeEntry,
  TradeRecord,
} from '../types';
import {
  MARGIN_ANNUAL_RATE,
  MARGIN_CALL_THRESHOLD,
  MARGIN_INITIAL_RATIO,
  SHORT_BORROW_ANNUAL_RATE,
  SHORT_INITIAL_MARGIN_RATIO,
  addTradingDays,
  calcFee,
  calcSellTax,
  clampToLimits,
  formatCompactKRW,
  getLowerLimit,
  getMarginCollateralRatio,
  getUpperLimit,
  roundToTick,
  stepTick,
} from './marketRules';
import { createInitialAchievements, generateInitialStocks } from './stockSeed';

export const STORAGE_KEY = 'cosmos_exchange_save_v1';

const DIFFICULTY_CAPITAL: Record<'소액' | '기본' | '기관', number> = {
  소액: 10_000_000,
  기본: 100_000_000,
  기관: 1_000_000_000,
};

function gaussian(): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createNewGame(
  difficultyLabel: '소액' | '기본' | '기관' = '기본',
  theme: 'light' | 'dark' = 'light',
  colorScheme: 'kr' | 'global' = 'kr'
): GameState {
  const { stocks, currentDate, baseIndexValue } = generateInitialStocks();
  const initialCapital = DIFFICULTY_CAPITAL[difficultyLabel];
  const dayIndex = stocks[0].candles.length - 1;

  // Build macro history aligned with last 60 days
  const history: MacroPoint[] = [];
  const startHist = Math.max(0, stocks[0].candles.length - 60);
  let rate = 3.25;
  let fx = 1368;
  let bond = 3.38;
  let vix = 16.4;

  for (let i = startHist; i <= dayIndex; i++) {
    const cap = stocks
      .filter((s) => !s.fundamentals.isEtf)
      .reduce((acc, s) => acc + s.candles[i].close * s.fundamentals.sharesOutstanding, 0);
    const idxVal = Number((cap / baseIndexValue).toFixed(2));
    fx = Number((fx + (Math.random() - 0.49) * 4.5).toFixed(1));
    bond = Number((rate + 0.12 + (Math.random() - 0.5) * 0.08).toFixed(2));
    vix = Number(Math.max(11, Math.min(38, vix + (Math.random() - 0.5) * 1.1)).toFixed(1));
    history.push({
      dayIndex: i,
      date: stocks[0].candles[i].date,
      index: idxVal,
      baseRate: rate,
      bond10y: bond,
      usdKrw: fx,
      vix,
    });
  }

  const lastMacro = history[history.length - 1];
  const prevMacro = history[history.length - 2] ?? lastMacro;

  const initialNews: NewsItem[] = [
    {
      id: uid('news'),
      dayIndex,
      date: currentDate,
      category: '거시경제',
      title: `한국은행, 기준금리 ${rate.toFixed(2)}% 동결... "물가 둔화 추세 주시"`,
      summary: `금융통화위원회가 기준금리를 연 ${rate.toFixed(2)}%로 유지했습니다. 다음 금통위 회의에서 인하 시그널이 나올지 시장이 주목하고 있습니다.`,
      impact: 'neutral',
      impactScore: 0,
      relatedSymbols: ['105560', '035420'],
    },
    {
      id: uid('news'),
      dayIndex: dayIndex - 1,
      date: stocks[0].candles[dayIndex - 1]?.date ?? currentDate,
      category: '업종',
      title: '글로벌 AI 데이터센터 투자 확대... HBM 반도체 수요 견조',
      summary: '북미 주요 빅테크 기업들의 설비투자 가이던스 상향으로 메모리 반도체 업종 전반의 실적 기대감이 유지되고 있습니다.',
      impact: 'positive',
      impactScore: 1,
      relatedSymbols: ['005930', '000660'],
      relatedSector: '반도체',
    },
    {
      id: uid('news'),
      dayIndex: dayIndex - 2,
      date: stocks[0].candles[dayIndex - 2]?.date ?? currentDate,
      category: '수급',
      title: '외국인 투자자, 고배당 금융·자동차 대형주 중심 순매수',
      summary: '밸류업 프로그램 기대감과 안정적인 배당수익률을 바탕으로 외국인 및 기관의 패시브 자금 유입이 이어지고 있습니다.',
      impact: 'positive',
      impactScore: 1,
      relatedSymbols: ['105560', '005380'],
    },
  ];

  // Store baseIndexValue safely by calculating dynamic divisor on demand via first macro point
  const state: GameState = {
    version: 1,
    dayIndex,
    date: currentDate,
    difficultyLabel,
    macro: {
      baseRate: rate,
      bond10y: bond,
      usdKrw: fx,
      vix,
      inflation: 2.3,
      regime: '확장기',
      regimeDaysLeft: 18,
      indexValue: lastMacro.index,
      indexPrevClose: prevMacro.index,
      nextMpcDay: dayIndex + 15,
      history,
    },
    stocks,
    news: initialNews,
    portfolio: {
      initialCapital,
      cash: initialCapital,
      positions: {},
      pendingOrders: [],
      trades: [],
      totalFeesPaid: 0,
      totalTaxesPaid: 0,
      totalInterestPaid: 0,
      totalDividendsReceived: 0,
      realizedPnL: 0,
      peakEquity: initialCapital,
      maxDrawdownPct: 0,
      equityHistory: [
        {
          dayIndex,
          date: currentDate,
          totalEquity: initialCapital,
          cash: initialCapital,
          stockValue: 0,
          debt: 0,
          benchmarkIndex: lastMacro.index,
        },
      ],
      achievements: createInitialAchievements(),
    },
    drawings: [],
    watchlist: ['005930', '000660', '373220', '207940', '005380', '035420', '105560', '069500', '114800'],
    settings: {
      colorScheme,
      theme,
      speed: 1,
    },
  };

  return state;
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.stocks) || parsed.stocks.length === 0) {
      return null;
    }
    // Enforce fair fixed speed and upgrade legacy low volatility seeds
    parsed.settings = { ...parsed.settings, speed: 1 };
    parsed.stocks = parsed.stocks.map((s) => ({
      ...s,
      volatility: s.fundamentals.isEtf ? Math.max(s.volatility, 0.022) : Math.max(s.volatility, 0.03),
    }));
    return parsed;
  } catch {
    return null;
  }
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export interface PortfolioMetrics {
  cash: number;
  reservedOrderCash: number;
  availableCash: number; // 주문가능 예수금
  spotValue: number;
  marginStockValue: number;
  marginDebt: number;
  shortCollateral: number;
  shortLiability: number; // 현재가로 환산한 공매도 상환 의무액
  shortUnrealizedPnL: number;
  totalUnrealizedPnL: number;
  totalEquity: number; // 순자산 (예수금 + 현물평가 + (신용평가 - 융자금) + (공매도증거금 + 공매도손익))
  totalReturnWon: number;
  totalReturnPct: number;
  investedRatioPct: number;
  leverageRatioPct: number;
}

export function calculatePortfolioMetrics(state: GameState): PortfolioMetrics {
  const { portfolio, stocks } = state;
  const stockMap = new Map(stocks.map((s) => [s.symbol, s]));

  let spotValue = 0;
  let marginStockValue = 0;
  let marginDebt = 0;
  let shortCollateral = 0;
  let shortLiability = 0;
  let shortUnrealizedPnL = 0;
  let totalUnrealizedPnL = 0;

  for (const pos of Object.values(portfolio.positions)) {
    const stock = stockMap.get(pos.symbol);
    if (!stock) continue;
    const p = stock.price;
    if (pos.spotQty > 0) {
      spotValue += pos.spotQty * p;
      totalUnrealizedPnL += pos.spotQty * (p - pos.spotAvgPrice);
    }
    if (pos.marginQty > 0) {
      marginStockValue += pos.marginQty * p;
      marginDebt += pos.marginDebt;
      totalUnrealizedPnL += pos.marginQty * (p - pos.marginAvgPrice);
    }
    if (pos.shortQty > 0) {
      shortCollateral += pos.shortCollateral;
      shortLiability += pos.shortQty * p;
      const sPnL = pos.shortQty * (pos.shortAvgPrice - p);
      shortUnrealizedPnL += sPnL;
      totalUnrealizedPnL += sPnL;
    }
  }

  const reservedOrderCash = portfolio.pendingOrders.reduce((acc, o) => acc + o.reservedCash, 0);
  const availableCash = Math.max(0, portfolio.cash - reservedOrderCash);
  const totalEquity =
    portfolio.cash + spotValue + (marginStockValue - marginDebt) + (shortCollateral + shortUnrealizedPnL);
  const totalReturnWon = totalEquity - portfolio.initialCapital;
  const totalReturnPct = portfolio.initialCapital > 0 ? (totalReturnWon / portfolio.initialCapital) * 100 : 0;
  const grossExposure = spotValue + marginStockValue + shortLiability;
  const investedRatioPct = totalEquity > 0 ? (grossExposure / totalEquity) * 100 : 0;
  const leverageRatioPct = totalEquity > 0 ? (marginDebt / totalEquity) * 100 : 0;

  return {
    cash: portfolio.cash,
    reservedOrderCash,
    availableCash,
    spotValue,
    marginStockValue,
    marginDebt,
    shortCollateral,
    shortLiability,
    shortUnrealizedPnL,
    totalUnrealizedPnL,
    totalEquity,
    totalReturnWon,
    totalReturnPct,
    investedRatioPct,
    leverageRatioPct,
  };
}

function ensurePosition(positions: Record<string, Position>, symbol: string): Position {
  if (!positions[symbol]) {
    positions[symbol] = {
      symbol,
      spotQty: 0,
      spotAvgPrice: 0,
      marginQty: 0,
      marginAvgPrice: 0,
      marginDebt: 0,
      shortQty: 0,
      shortAvgPrice: 0,
      shortCollateral: 0,
    };
  }
  return positions[symbol];
}

function unlockAchievements(state: GameState): void {
  const { portfolio, dayIndex, stocks } = state;
  const metrics = calculatePortfolioMetrics(state);
  const stockMap = new Map(stocks.map((s) => [s.symbol, s]));

  const heldSectors = new Set<Sector>();
  for (const pos of Object.values(portfolio.positions)) {
    if (pos.spotQty > 0 || pos.marginQty > 0 || pos.shortQty > 0) {
      const s = stockMap.get(pos.symbol);
      if (s) heldSectors.add(s.sector);
    }
  }

  const unlock = (id: string) => {
    const a = portfolio.achievements.find((x) => x.id === id);
    if (a && a.unlockedAtDay === null) {
      a.unlockedAtDay = dayIndex;
    }
  };

  if (portfolio.trades.some((t) => t.side !== 'dividend')) unlock('first_trade');
  if (metrics.totalReturnWon >= 10_000_000) unlock('profit_10m');
  if (metrics.totalReturnPct >= 25) unlock('return_25');
  if (heldSectors.size >= 4) unlock('diversified');
  if (portfolio.totalDividendsReceived > 0) unlock('dividend_hunter');
  if (portfolio.trades.filter((t) => t.side !== 'dividend').length >= 10) unlock('ten_trades');
  if (portfolio.trades.some((t) => t.side === 'margin_buy')) unlock('margin_trader');
  if (
    portfolio.trades.some(
      (t) => (t.side === 'cover' || (t.side === 'sell' && t.symbol === '114800')) && t.realizedPnL > 0
    )
  ) {
    unlock('short_master');
  }
}

export interface PlaceOrderResult {
  state: GameState;
  ok: boolean;
  message: string;
  executed?: boolean;
}

function executeFill(
  state: GameState,
  symbol: string,
  side: OrderSide,
  fillPrice: number,
  qty: number,
  orderType: OrderType
): { ok: boolean; message: string; trade?: TradeRecord } {
  const stock = state.stocks.find((s) => s.symbol === symbol);
  if (!stock) return { ok: false, message: '종목을 찾을 수 없습니다.' };

  const gross = fillPrice * qty;
  const fee = calcFee(gross);
  const pos = ensurePosition(state.portfolio.positions, symbol);

  if (side === 'buy') {
    const required = gross + fee;
    if (state.portfolio.cash < required) {
      return { ok: false, message: `예수금이 부족합니다. (필요: ${formatCompactKRW(required)})` };
    }
    const newQty = pos.spotQty + qty;
    pos.spotAvgPrice = (pos.spotQty * pos.spotAvgPrice + gross) / newQty;
    pos.spotQty = newQty;
    state.portfolio.cash -= required;
    state.portfolio.totalFeesPaid += fee;

    const trade: TradeRecord = {
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'buy',
      orderType,
      price: fillPrice,
      qty,
      grossAmount: gross,
      fee,
      tax: 0,
      netAmount: -required,
      realizedPnL: 0,
    };
    state.portfolio.trades.unshift(trade);
    // Subtle market impact for very large orders
    if (gross > 50_000_000) {
      stock.momentum += 0.0012;
    }
    return { ok: true, message: `${stock.name} ${qty.toLocaleString()}주 현물 매수 체결`, trade };
  }

  if (side === 'sell') {
    if (pos.spotQty < qty) {
      return { ok: false, message: `보유 현물 수량이 부족합니다. (보유: ${pos.spotQty.toLocaleString()}주)` };
    }
    const tax = calcSellTax(gross, stock.fundamentals.isEtf);
    const proceeds = gross - fee - tax;
    const costBasis = pos.spotAvgPrice * qty;
    const pnl = proceeds - costBasis;

    pos.spotQty -= qty;
    if (pos.spotQty === 0) pos.spotAvgPrice = 0;

    state.portfolio.cash += proceeds;
    state.portfolio.totalFeesPaid += fee;
    state.portfolio.totalTaxesPaid += tax;
    state.portfolio.realizedPnL += pnl;

    const trade: TradeRecord = {
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'sell',
      orderType,
      price: fillPrice,
      qty,
      grossAmount: gross,
      fee,
      tax,
      netAmount: proceeds,
      realizedPnL: pnl,
    };
    state.portfolio.trades.unshift(trade);
    if (gross > 50_000_000) {
      stock.momentum -= 0.0012;
    }
    return { ok: true, message: `${stock.name} ${qty.toLocaleString()}주 현물 매도 체결`, trade };
  }

  if (side === 'margin_buy') {
    if (!stock.fundamentals.marginEligible) {
      return { ok: false, message: '신용거래가 불가능한 종목입니다.' };
    }
    const marginDeposit = Math.ceil(gross * MARGIN_INITIAL_RATIO);
    const loan = gross - marginDeposit;
    const required = marginDeposit + fee;
    if (state.portfolio.cash < required) {
      return { ok: false, message: `신용 증거금이 부족합니다. (필요: ${formatCompactKRW(required)})` };
    }
    const newQty = pos.marginQty + qty;
    pos.marginAvgPrice = (pos.marginQty * pos.marginAvgPrice + gross) / newQty;
    pos.marginQty = newQty;
    pos.marginDebt += loan;

    state.portfolio.cash -= required;
    state.portfolio.totalFeesPaid += fee;

    const trade: TradeRecord = {
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'margin_buy',
      orderType,
      price: fillPrice,
      qty,
      grossAmount: gross,
      fee,
      tax: 0,
      netAmount: -required,
      realizedPnL: 0,
      reason: `융자 ${formatCompactKRW(loan)}`,
    };
    state.portfolio.trades.unshift(trade);
    return { ok: true, message: `${stock.name} ${qty.toLocaleString()}주 신용 매수 체결 (2배 레버리지)`, trade };
  }

  if (side === 'short') {
    if (!stock.fundamentals.shortable) {
      return { ok: false, message: '공매도가 제한된 종목입니다.' };
    }
    const collateral = Math.ceil(gross * SHORT_INITIAL_MARGIN_RATIO);
    const tax = calcSellTax(gross, stock.fundamentals.isEtf);
    const required = collateral + fee + tax;
    if (state.portfolio.cash < required) {
      return { ok: false, message: `공매도 증거금이 부족합니다. (필요: ${formatCompactKRW(required)})` };
    }
    const newQty = pos.shortQty + qty;
    pos.shortAvgPrice = (pos.shortQty * pos.shortAvgPrice + gross) / newQty;
    pos.shortQty = newQty;
    pos.shortCollateral += collateral;

    state.portfolio.cash -= required;
    state.portfolio.totalFeesPaid += fee;
    state.portfolio.totalTaxesPaid += tax;

    const trade: TradeRecord = {
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'short',
      orderType,
      price: fillPrice,
      qty,
      grossAmount: gross,
      fee,
      tax,
      netAmount: -required,
      realizedPnL: 0,
      reason: '대차 공매도 신규',
    };
    state.portfolio.trades.unshift(trade);
    return { ok: true, message: `${stock.name} ${qty.toLocaleString()}주 공매도 체결`, trade };
  }

  return { ok: false, message: '알 수 없는 주문 유형입니다.' };
}

export function placeOrder(
  prevState: GameState,
  params: { symbol: string; side: OrderSide; orderType: OrderType; price: number; qty: number }
): PlaceOrderResult {
  const state: GameState = structuredClone(prevState);
  const stock = state.stocks.find((s) => s.symbol === params.symbol);
  if (!stock) return { state: prevState, ok: false, message: '종목을 찾을 수 없습니다.' };

  const qty = Math.floor(params.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { state: prevState, ok: false, message: '주문 수량은 1주 이상이어야 합니다.' };
  }

  const price = params.orderType === 'market' ? stock.price : roundToTick(params.price);
  const upper = getUpperLimit(stock.prevClose);
  const lower = getLowerLimit(stock.prevClose);
  if (params.orderType === 'limit' && (price > upper || price < lower)) {
    return {
      state: prevState,
      ok: false,
      message: `주문 가격은 상·하한가(${lower.toLocaleString()} ~ ${upper.toLocaleString()}) 범위 내여야 합니다.`,
    };
  }

  const metrics = calculatePortfolioMetrics(state);
  const gross = price * qty;
  const fee = calcFee(gross);
  const tax = params.side === 'short' ? calcSellTax(gross, stock.fundamentals.isEtf) : 0;

  // Determine immediate fill vs queued pending order
  const immediate =
    params.orderType === 'market' ||
    (params.orderType === 'limit' &&
      ((params.side === 'buy' || params.side === 'margin_buy') ? price >= stock.price : price <= stock.price));

  if (immediate) {
    const execPrice = params.orderType === 'market' ? stock.price : price;
    // Check available cash excluding pending reserves
    if (params.side === 'buy' && metrics.availableCash < execPrice * qty + calcFee(execPrice * qty)) {
      return { state: prevState, ok: false, message: '주문가능 예수금이 부족합니다.' };
    }
    if (
      params.side === 'margin_buy' &&
      metrics.availableCash < Math.ceil(execPrice * qty * MARGIN_INITIAL_RATIO) + calcFee(execPrice * qty)
    ) {
      return { state: prevState, ok: false, message: '신용 주문가능 증거금이 부족합니다.' };
    }
    if (
      params.side === 'short' &&
      metrics.availableCash <
        Math.ceil(execPrice * qty * SHORT_INITIAL_MARGIN_RATIO) +
          calcFee(execPrice * qty) +
          calcSellTax(execPrice * qty, stock.fundamentals.isEtf)
    ) {
      return { state: prevState, ok: false, message: '공매도 주문가능 증거금이 부족합니다.' };
    }

    const res = executeFill(state, params.symbol, params.side, execPrice, qty, params.orderType);
    if (!res.ok) return { state: prevState, ok: false, message: res.message };
    unlockAchievements(state);
    return { state, ok: true, message: res.message, executed: true };
  }

  // Queue limit / stop order
  let reservedCash = 0;
  if (params.side === 'buy') reservedCash = gross + fee;
  if (params.side === 'margin_buy') reservedCash = Math.ceil(gross * MARGIN_INITIAL_RATIO) + fee;
  if (params.side === 'short') reservedCash = Math.ceil(gross * SHORT_INITIAL_MARGIN_RATIO) + fee + tax;

  if (reservedCash > 0 && metrics.availableCash < reservedCash) {
    return {
      state: prevState,
      ok: false,
      message: `예수금이 부족합니다. (예약 필요: ${formatCompactKRW(reservedCash)})`,
    };
  }
  if (params.side === 'sell') {
    const pos = state.portfolio.positions[params.symbol];
    const pendingSellQty = state.portfolio.pendingOrders
      .filter((o) => o.symbol === params.symbol && o.side === 'sell')
      .reduce((a, b) => a + b.qty, 0);
    if (!pos || pos.spotQty - pendingSellQty < qty) {
      return { state: prevState, ok: false, message: '매도 가능 보유 수량이 부족합니다.' };
    }
  }

  const pending: PendingOrder = {
    id: uid('ord'),
    symbol: params.symbol,
    side: params.side,
    orderType: params.orderType,
    price,
    qty,
    createdAtDay: state.dayIndex,
    createdAtDate: state.date,
    reservedCash,
  };
  state.portfolio.pendingOrders.unshift(pending);

  const label = params.orderType === 'stop' ? '조건부 스탑' : '지정가';
  return {
    state,
    ok: true,
    message: `${stock.name} ${qty.toLocaleString()}주 ${label} 주문 접수 (${price.toLocaleString()}원)`,
    executed: false,
  };
}

export function cancelPendingOrder(prevState: GameState, orderId: string): GameState {
  const state: GameState = structuredClone(prevState);
  state.portfolio.pendingOrders = state.portfolio.pendingOrders.filter((o) => o.id !== orderId);
  return state;
}

export function closeSpecialPosition(
  prevState: GameState,
  symbol: string,
  mode: 'spot' | 'margin' | 'short',
  qtyOverride?: number
): PlaceOrderResult {
  const state: GameState = structuredClone(prevState);
  const stock = state.stocks.find((s) => s.symbol === symbol);
  const pos = state.portfolio.positions[symbol];
  if (!stock || !pos) return { state: prevState, ok: false, message: '청산할 포지션이 없습니다.' };

  if (mode === 'spot') {
    const qty = qtyOverride ? Math.min(pos.spotQty, Math.floor(qtyOverride)) : pos.spotQty;
    if (qty <= 0) return { state: prevState, ok: false, message: '보유 현물이 없습니다.' };
    const res = executeFill(state, symbol, 'sell', stock.price, qty, 'market');
    if (!res.ok) return { state: prevState, ok: false, message: res.message };
    unlockAchievements(state);
    return { state, ok: true, message: res.message, executed: true };
  }

  if (mode === 'margin') {
    const qty = qtyOverride ? Math.min(pos.marginQty, Math.floor(qtyOverride)) : pos.marginQty;
    if (qty <= 0) return { state: prevState, ok: false, message: '신용 보유 수량이 없습니다.' };
    const fraction = qty / pos.marginQty;
    const debtRepaid = Math.round(pos.marginDebt * fraction);
    const gross = stock.price * qty;
    const fee = calcFee(gross);
    const tax = calcSellTax(gross, stock.fundamentals.isEtf);
    const netToCash = gross - fee - tax - debtRepaid;
    const costBasis = pos.marginAvgPrice * qty;
    const pnl = gross - fee - tax - costBasis;

    pos.marginQty -= qty;
    pos.marginDebt -= debtRepaid;
    if (pos.marginQty === 0) {
      pos.marginAvgPrice = 0;
      pos.marginDebt = 0;
    }

    state.portfolio.cash += netToCash;
    state.portfolio.totalFeesPaid += fee;
    state.portfolio.totalTaxesPaid += tax;
    state.portfolio.realizedPnL += pnl;

    state.portfolio.trades.unshift({
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'margin_sell',
      orderType: 'market',
      price: stock.price,
      qty,
      grossAmount: gross,
      fee,
      tax,
      netAmount: netToCash,
      realizedPnL: pnl,
      reason: `융자상환 ${formatCompactKRW(debtRepaid)}`,
    });

    unlockAchievements(state);
    return { state, ok: true, message: `${stock.name} 신용 ${qty.toLocaleString()}주 상환 매도 완료`, executed: true };
  }

  if (mode === 'short') {
    const qty = qtyOverride ? Math.min(pos.shortQty, Math.floor(qtyOverride)) : pos.shortQty;
    if (qty <= 0) return { state: prevState, ok: false, message: '공매도 보유 수량이 없습니다.' };
    const fraction = qty / pos.shortQty;
    const collateralRelease = Math.round(pos.shortCollateral * fraction);
    const gross = stock.price * qty;
    const fee = calcFee(gross);
    const pnl = (pos.shortAvgPrice - stock.price) * qty - fee;
    const cashReturned = collateralRelease + pnl;

    pos.shortQty -= qty;
    pos.shortCollateral -= collateralRelease;
    if (pos.shortQty === 0) {
      pos.shortAvgPrice = 0;
      pos.shortCollateral = 0;
    }

    state.portfolio.cash += cashReturned;
    state.portfolio.totalFeesPaid += fee;
    state.portfolio.realizedPnL += pnl;

    state.portfolio.trades.unshift({
      id: uid('tr'),
      dayIndex: state.dayIndex,
      date: state.date,
      symbol,
      name: stock.name,
      side: 'cover',
      orderType: 'market',
      price: stock.price,
      qty,
      grossAmount: gross,
      fee,
      tax: 0,
      netAmount: cashReturned,
      realizedPnL: pnl,
      reason: '숏커버(공매도 상환)',
    });

    unlockAchievements(state);
    return { state, ok: true, message: `${stock.name} 공매도 ${qty.toLocaleString()}주 숏커버 완료`, executed: true };
  }

  return { state: prevState, ok: false, message: '청산 실패' };
}

function maybeGenerateNews(state: GameState): NewsItem | null {
  const roll = Math.random();
  if (roll > 0.58) return null;

  const target = state.stocks[Math.floor(Math.random() * state.stocks.length)];
  if (!target || target.fundamentals.isEtf) return null;

  const templates: {
    category: NewsCategory;
    impact: 'positive' | 'negative';
    score: number;
    title: string;
    summary: string;
    intrinsicShock: number;
    momentumShock: number;
  }[] = [
    {
      category: '공시',
      impact: 'positive',
      score: 2,
      title: `${target.name}, 대규모 신규 공급계약 체결 공시`,
      summary: `최근 매출액 대비 두 자릿수 규모의 장기 공급계약을 수주하며 실적 가시성이 크게 높아졌다는 평가입니다.`,
      intrinsicShock: 0.12,
      momentumShock: 0.062,
    },
    {
      category: '업종',
      impact: 'positive',
      score: 1,
      title: `${target.sector} 업종, 글로벌 수요 폭증에 증권가 목표가 줄상향`,
      summary: `주요 증권사 리서치센터가 ${target.name}을 포함한 ${target.sector} 핵심주의 이익 추정치를 대폭 상향 조정했습니다.`,
      intrinsicShock: 0.075,
      momentumShock: 0.038,
    },
    {
      category: '수급',
      impact: 'positive',
      score: 1,
      title: `기관·외국인, ${target.name} 대규모 동반 순매수 유입`,
      summary: `수급 개선과 모멘텀이 맞물리며 단기 상승 탄력이 강하게 붙고 있습니다.`,
      intrinsicShock: 0.04,
      momentumShock: 0.044,
    },
    {
      category: '공시',
      impact: 'negative',
      score: -2,
      title: `${target.name}, 원가 급등 및 생산 차질로 실적 우려 확산`,
      summary: `원자재 가격 급등과 일부 라인 정비 일정으로 분기 마진율 급감 가능성이 제기됐습니다.`,
      intrinsicShock: -0.115,
      momentumShock: -0.06,
    },
    {
      category: '업종',
      impact: 'negative',
      score: -1,
      title: `${target.sector} 업종, 글로벌 규제 강화 및 경쟁 심화 충격`,
      summary: `해외 시장 규제 리스크와 대규모 투매가 겹치며 투자심리가 급격히 위축되고 있습니다.`,
      intrinsicShock: -0.07,
      momentumShock: -0.036,
    },
    {
      category: '수급',
      impact: 'negative',
      score: -1,
      title: `${target.name}, 단기 급등 피로감에 외국인 대량 차익실현`,
      summary: `기관 및 외국인의 매도세가 강하게 출회되며 단기 급락세가 나타나고 있습니다.`,
      intrinsicShock: -0.035,
      momentumShock: -0.042,
    },
  ];

  const picked = templates[Math.floor(Math.random() * templates.length)];
  target.intrinsicValue = roundToTick(target.intrinsicValue * (1 + picked.intrinsicShock));
  target.momentum += picked.momentumShock;

  return {
    id: uid('news'),
    dayIndex: state.dayIndex,
    date: state.date,
    category: picked.category,
    title: picked.title,
    summary: picked.summary,
    impact: picked.impact,
    impactScore: picked.score,
    relatedSymbols: [target.symbol],
    relatedSector: target.sector,
  };
}

export interface AdvanceDayResult {
  state: GameState;
  alerts: { title: string; description?: string; type: 'info' | 'success' | 'warning' | 'danger' }[];
}

const REGIME_CONFIG: Record<MarketRegime, { drift: number; volMult: number; next: MarketRegime[] }> = {
  확장기: { drift: 0.0038, volMult: 1.15, next: ['과열기', '조정기', '확장기'] },
  과열기: { drift: 0.0062, volMult: 1.55, next: ['조정기', '조정기', '침체기'] },
  조정기: { drift: -0.0038, volMult: 1.35, next: ['침체기', '회복기', '확장기'] },
  침체기: { drift: -0.0068, volMult: 1.65, next: ['회복기', '회복기', '조정기'] },
  회복기: { drift: 0.0058, volMult: 1.3, next: ['확장기', '확장기', '조정기'] },
};

export function advanceDay(prevState: GameState): AdvanceDayResult {
  const state: GameState = structuredClone(prevState);
  const alerts: AdvanceDayResult['alerts'] = [];

  const nextDay = state.dayIndex + 1;
  const nextDate = addTradingDays(state.date, 1);
  state.dayIndex = nextDay;
  state.date = nextDate;

  // 1. Macro regime transition
  state.macro.regimeDaysLeft -= 1;
  if (state.macro.regimeDaysLeft <= 0) {
    const candidates = REGIME_CONFIG[state.macro.regime].next;
    const nextRegime = candidates[Math.floor(Math.random() * candidates.length)];
    state.macro.regime = nextRegime;
    state.macro.regimeDaysLeft = 14 + Math.floor(Math.random() * 18);
    state.news.unshift({
      id: uid('news'),
      dayIndex: nextDay,
      date: nextDate,
      category: '거시경제',
      title: `국내 증시 국면 전환 신호 — '${nextRegime}' 진입 평가`,
      summary: `거시지표와 시장 변동성 흐름상 증시가 ${nextRegime} 국면에 접어든 것으로 분석됩니다.`,
      impact: nextRegime === '침체기' || nextRegime === '조정기' ? 'negative' : 'positive',
      impactScore: nextRegime === '침체기' ? -2 : nextRegime === '조정기' ? -1 : 1,
      relatedSymbols: ['069500', '114800'],
    });
  }

  // 2. Central Bank MPC Base Rate decision
  let rateDelta = 0;
  if (nextDay >= state.macro.nextMpcDay) {
    state.macro.nextMpcDay = nextDay + 20 + Math.floor(Math.random() * 8);
    const r = Math.random();
    if (state.macro.regime === '침체기' && state.macro.baseRate > 1.5 && r < 0.72) rateDelta = -0.25;
    else if (state.macro.regime === '과열기' && state.macro.baseRate < 5.5 && r < 0.68) rateDelta = 0.25;
    else if (r < 0.22 && state.macro.baseRate > 1.75) rateDelta = -0.25;
    else if (r > 0.8 && state.macro.baseRate < 5.0) rateDelta = 0.25;

    state.macro.baseRate = Number((state.macro.baseRate + rateDelta).toFixed(2));
    const actionText = rateDelta > 0 ? '0.25%p 인상' : rateDelta < 0 ? '0.25%p 인하' : '동결';
    state.news.unshift({
      id: uid('news'),
      dayIndex: nextDay,
      date: nextDate,
      category: '거시경제',
      title: `금통위, 기준금리 ${actionText} (${state.macro.baseRate.toFixed(2)}%)`,
      summary:
        rateDelta > 0
          ? '금리 인상으로 금융주에는 호재이나 성장주·기술주 밸류에이션에는 부담이 확대됩니다.'
          : rateDelta < 0
            ? '금리 인하로 유동성 기대감이 커지며 바이오·플랫폼·반도체 성장주가 우호적 환경을 맞습니다.'
            : '시장은 기준금리 동결 결정 이후 물가 및 고용 지표에 주목하고 있습니다.',
      impact: rateDelta < 0 ? 'positive' : rateDelta > 0 ? 'negative' : 'neutral',
      impactScore: rateDelta < 0 ? 2 : rateDelta > 0 ? -2 : 0,
      relatedSymbols: ['105560', '035420', '207940'],
    });
    alerts.push({
      title: `금통위 기준금리 ${actionText}`,
      description: `현재 기준금리 연 ${state.macro.baseRate.toFixed(2)}%`,
      type: 'info',
    });
  }

  // 3. FX, Bond 10Y, VIX evolution
  const fxDelta = gaussian() * 6.2 + (rateDelta < 0 ? 3.5 : rateDelta > 0 ? -3.5 : 0);
  state.macro.usdKrw = Number(Math.max(1220, Math.min(1560, state.macro.usdKrw + fxDelta)).toFixed(1));
  state.macro.bond10y = Number(
    Math.max(1.2, state.macro.baseRate + 0.15 + (gaussian() * 0.05) + (state.macro.regime === '확장기' ? 0.15 : -0.1)).toFixed(2)
  );
  state.macro.inflation = Number(
    Math.max(0.8, Math.min(5.5, state.macro.inflation + gaussian() * 0.04)).toFixed(1)
  );

  const regimeCfg = REGIME_CONFIG[state.macro.regime];
  const targetVix =
    state.macro.regime === '침체기' ? 28 : state.macro.regime === '과열기' ? 21 : state.macro.regime === '조정기' ? 22 : 15;
  state.macro.vix = Number(
    Math.max(10.5, Math.min(48, state.macro.vix + (targetVix - state.macro.vix) * 0.14 + gaussian() * 1.1)).toFixed(1)
  );

  // 4. Random corporate/sector news shock
  const newsItem = maybeGenerateNews(state);
  if (newsItem) {
    state.news.unshift(newsItem);
  }

  // 5. Shared market return + daily sector rotation wave
  const marketReturn = regimeCfg.drift + gaussian() * 0.0175 * regimeCfg.volMult;
  const allSectors: Sector[] = ['반도체', '2차전지', '바이오', '자동차', '플랫폼', '금융', '방산/조선', '소비재', '에너지'];
  const hotSector = allSectors[Math.floor(Math.random() * allSectors.length)];
  const coldSector = allSectors[(allSectors.indexOf(hotSector) + 1 + Math.floor(Math.random() * (allSectors.length - 1))) % allSectors.length];
  const sectorWave = new Map<Sector, number>();
  sectorWave.set(hotSector, 0.018 + Math.random() * 0.026);
  sectorWave.set(coldSector, -(0.016 + Math.random() * 0.024));

  // Record old non-ETF cap for index scaling
  const oldCap = state.stocks
    .filter((s) => !s.fundamentals.isEtf)
    .reduce((acc, s) => acc + s.price * s.fundamentals.sharesOutstanding, 0);

  // 6. Evolve non-ETF stocks first
  const fxPct = fxDelta / state.macro.usdKrw;
  const nonEtfStocks = state.stocks.filter((s) => !s.fundamentals.isEtf);

  for (const stock of nonEtfStocks) {
    const prevClose = stock.price;

    // Earnings event
    if (nextDay >= stock.nextEarningsDay) {
      stock.nextEarningsDay = nextDay + 45 + Math.floor(Math.random() * 10);
      const surprise = gaussian() * 0.14 + (state.macro.regime === '확장기' ? 0.05 : state.macro.regime === '침체기' ? -0.05 : 0);
      stock.fundamentals.eps = Math.max(100, Math.round(stock.fundamentals.eps * (1 + surprise * 0.6)));
      stock.fundamentals.revenueGrowth = Number((stock.fundamentals.revenueGrowth + surprise * 18).toFixed(1));
      if (stock.fundamentals.bps > 0) {
        stock.fundamentals.roe = Number(((stock.fundamentals.eps / stock.fundamentals.bps) * 100).toFixed(1));
      }
      stock.intrinsicValue = roundToTick(stock.intrinsicValue * (1 + surprise * 0.7));
      stock.momentum += surprise * 0.42;

      const beat = surprise >= 0;
      state.news.unshift({
        id: uid('news'),
        dayIndex: nextDay,
        date: nextDate,
        category: '실적',
        title: `${stock.name}, 분기 실적 발표 — 컨센서스 ${beat ? '상회(어닝 서프라이즈)' : '하회(어닝 쇼크)'}`,
        summary: `추정 EPS ${stock.fundamentals.eps.toLocaleString()}원, ROE ${stock.fundamentals.roe.toFixed(1)}% 반영. 매출 성장률 ${stock.fundamentals.revenueGrowth.toFixed(1)}%.`,
        impact: beat ? 'positive' : 'negative',
        impactScore: beat ? 2 : -2,
        relatedSymbols: [stock.symbol],
        relatedSector: stock.sector,
      });
    }

    // Quarterly dividend event
    if (nextDay >= stock.nextDividendDay) {
      stock.nextDividendDay = nextDay + 60;
      if (stock.fundamentals.dividendYield > 0) {
        const pos = state.portfolio.positions[stock.symbol];
        const heldQty = (pos?.spotQty ?? 0) + (pos?.marginQty ?? 0);
        if (heldQty > 0) {
          const perShare = Math.round((stock.price * (stock.fundamentals.dividendYield / 100)) / 4);
          const grossDiv = perShare * heldQty;
          const divTax = Math.floor(grossDiv * 0.154); // 배당소득세 15.4%
          const netDiv = grossDiv - divTax;
          if (netDiv > 0) {
            state.portfolio.cash += netDiv;
            state.portfolio.totalDividendsReceived += netDiv;
            state.portfolio.totalTaxesPaid += divTax;
            state.portfolio.trades.unshift({
              id: uid('div'),
              dayIndex: nextDay,
              date: nextDate,
              symbol: stock.symbol,
              name: stock.name,
              side: 'dividend',
              orderType: 'system',
              price: perShare,
              qty: heldQty,
              grossAmount: grossDiv,
              fee: 0,
              tax: divTax,
              netAmount: netDiv,
              realizedPnL: netDiv,
              reason: '분기 배당금 (소득세 15.4% 원천징수)',
            });
            alerts.push({
              title: `${stock.name} 배당금 입금`,
              description: `세후 ${formatCompactKRW(netDiv)} (${heldQty.toLocaleString()}주)`,
              type: 'success',
            });
          }
        }
      }
    }

    const rateImpact = rateDelta * 0.08 * stock.fundamentals.rateSensitivity;
    const fxImpact = fxPct * stock.fundamentals.fxSensitivity * 1.4;
    const meanRev = ((stock.intrinsicValue - prevClose) / prevClose) * 0.015;
    const rotation = sectorWave.get(stock.sector) ?? 0;
    const effVol = Math.max(stock.volatility, 0.028);
    const idio = gaussian() * effVol * regimeCfg.volMult * 1.05;
    // Realistic tail events (earnings rumours, block deals, limit bursts)
    const jump = Math.random() < 0.08 ? gaussian() * 0.095 : 0;

    let rawRet =
      marketReturn * stock.fundamentals.beta +
      stock.momentum +
      rotation +
      rateImpact +
      fxImpact +
      meanRev +
      idio +
      jump;

    // Prevent artificial dead-zero ticks on liquid stocks
    if (Math.abs(rawRet) < 0.004) {
      rawRet += (Math.random() > 0.5 ? 1 : -1) * (0.0045 + Math.random() * 0.006);
    }

    const openRaw = prevClose * (1 + gaussian() * 0.009);
    const { price: open } = clampToLimits(openRaw, prevClose);
    const { price: close, status } = clampToLimits(prevClose * (1 + rawRet), prevClose);

    const spread = Math.max(Math.abs(rawRet) * 0.9, effVol * 0.95);
    const high = clampToLimits(Math.max(open, close) * (1 + Math.abs(gaussian()) * spread * 0.72), prevClose).price;
    const low = clampToLimits(Math.min(open, close) * Math.max(0.7, 1 - Math.abs(gaussian()) * spread * 0.72), prevClose).price;

    const prevAvgVol = stock.candles.slice(-20).reduce((a, c) => a + c.volume, 0) / Math.min(20, stock.candles.length);
    const volFactor = 0.7 + Math.abs(rawRet) * 28 + Math.random() * 0.65;
    const volume = Math.max(20_000, Math.round(prevAvgVol * volFactor));

    stock.prevClose = prevClose;
    stock.open = open;
    stock.price = close;
    stock.high = Math.max(high, open, close);
    stock.low = Math.min(low, open, close);
    stock.volume = volume;
    stock.valueTraded = close * volume;
    stock.limitStatus = status;
    stock.momentum *= 0.6; // decay momentum smoothly
    if (stock.high > stock.high52w) stock.high52w = stock.high;
    if (stock.low < stock.low52w) stock.low52w = stock.low;

    stock.candles.push({
      dayIndex: nextDay,
      date: nextDate,
      open: stock.open,
      high: stock.high,
      low: stock.low,
      close: stock.price,
      volume: stock.volume,
    });
    if (stock.candles.length > 260) stock.candles.shift();
  }

  // 7. Recompute K-INDEX & update ETFs
  const newCap = nonEtfStocks.reduce((acc, s) => acc + s.price * s.fundamentals.sharesOutstanding, 0);
  const indexRet = oldCap > 0 ? (newCap - oldCap) / oldCap : 0;
  state.macro.indexPrevClose = state.macro.indexValue;
  state.macro.indexValue = Number((state.macro.indexValue * (1 + indexRet)).toFixed(2));

  for (const etf of state.stocks.filter((s) => s.fundamentals.isEtf)) {
    const prevClose = etf.price;
    const factor = etf.fundamentals.inverseFactor ?? 1;
    const ret = indexRet * factor + gaussian() * 0.0008;
    const { price: open } = clampToLimits(prevClose * (1 + ret * 0.25), prevClose);
    const { price: close, status } = clampToLimits(prevClose * (1 + ret), prevClose);
    const spread = Math.max(Math.abs(ret), 0.007);
    const high = clampToLimits(Math.max(open, close) * (1 + Math.abs(gaussian()) * spread * 0.6), prevClose).price;
    const low = clampToLimits(Math.min(open, close) * Math.max(0.7, 1 - Math.abs(gaussian()) * spread * 0.6), prevClose).price;
    const prevAvgVol = etf.candles.slice(-20).reduce((a, c) => a + c.volume, 0) / Math.min(20, etf.candles.length);
    const volume = Math.max(30_000, Math.round(prevAvgVol * (0.7 + Math.abs(ret) * 24 + Math.random() * 0.5)));

    etf.prevClose = prevClose;
    etf.open = open;
    etf.price = close;
    etf.high = Math.max(high, open, close);
    etf.low = Math.min(low, open, close);
    etf.volume = volume;
    etf.valueTraded = close * volume;
    etf.limitStatus = status;
    if (etf.high > etf.high52w) etf.high52w = etf.high;
    if (etf.low < etf.low52w) etf.low52w = etf.low;

    etf.candles.push({
      dayIndex: nextDay,
      date: nextDate,
      open: etf.open,
      high: etf.high,
      low: etf.low,
      close: etf.price,
      volume: etf.volume,
    });
    if (etf.candles.length > 260) etf.candles.shift();
  }

  state.macro.history.push({
    dayIndex: nextDay,
    date: nextDate,
    index: state.macro.indexValue,
    baseRate: state.macro.baseRate,
    bond10y: state.macro.bond10y,
    usdKrw: state.macro.usdKrw,
    vix: state.macro.vix,
  });
  if (state.macro.history.length > 180) state.macro.history.shift();

  // 8. Daily margin interest & short borrow fees
  const dailyMarginRate = MARGIN_ANNUAL_RATE / 252;
  const dailyShortRate = SHORT_BORROW_ANNUAL_RATE / 252;
  let dailyInterestTotal = 0;

  for (const pos of Object.values(state.portfolio.positions)) {
    const stock = state.stocks.find((s) => s.symbol === pos.symbol);
    if (!stock) continue;
    if (pos.marginQty > 0 && pos.marginDebt > 0) {
      const interest = Math.round(pos.marginDebt * dailyMarginRate);
      dailyInterestTotal += interest;
    }
    if (pos.shortQty > 0) {
      const borrowFee = Math.round(pos.shortQty * stock.price * dailyShortRate);
      dailyInterestTotal += borrowFee;
    }
  }
  if (dailyInterestTotal > 0) {
    state.portfolio.cash -= dailyInterestTotal;
    state.portfolio.totalInterestPaid += dailyInterestTotal;
  }

  // 9. Match pending limit & stop orders
  const remainingOrders: PendingOrder[] = [];
  for (const order of state.portfolio.pendingOrders) {
    const stock = state.stocks.find((s) => s.symbol === order.symbol);
    if (!stock) continue;

    let triggered = false;
    let fillPrice = order.price;

    if (order.orderType === 'limit') {
      if (order.side === 'buy' || order.side === 'margin_buy') {
        if (stock.low <= order.price) {
          triggered = true;
          fillPrice = Math.min(order.price, stock.open < order.price ? stock.open : order.price);
        }
      } else {
        if (stock.high >= order.price) {
          triggered = true;
          fillPrice = Math.max(order.price, stock.open > order.price ? stock.open : order.price);
        }
      }
    } else if (order.orderType === 'stop') {
      if (order.side === 'sell') {
        // Stop-loss sell triggers when price falls to or below trigger
        if (stock.low <= order.price) {
          triggered = true;
          fillPrice = stock.price;
        }
      } else if (order.side === 'buy' || order.side === 'margin_buy') {
        // Breakout stop-buy triggers when price rises to or above trigger
        if (stock.high >= order.price) {
          triggered = true;
          fillPrice = stock.price;
        }
      } else if (order.side === 'short') {
        if (stock.low <= order.price) {
          triggered = true;
          fillPrice = stock.price;
        }
      }
    }

    if (triggered) {
      const res = executeFill(state, order.symbol, order.side, roundToTick(fillPrice), order.qty, order.orderType);
      if (res.ok) {
        alerts.push({
          title: `예약 주문 체결`,
          description: res.message,
          type: 'success',
        });
      } else {
        remainingOrders.push(order);
      }
    } else {
      remainingOrders.push(order);
    }
  }
  state.portfolio.pendingOrders = remainingOrders;

  // 10. Margin Call (반대매매) enforcement if collateral ratio < 140%
  for (const pos of Object.values(state.portfolio.positions)) {
    if (pos.marginQty <= 0 || pos.marginDebt <= 0) continue;
    const stock = state.stocks.find((s) => s.symbol === pos.symbol);
    if (!stock) continue;
    const ratio = getMarginCollateralRatio(pos, stock.price);
    if (ratio !== null && ratio < MARGIN_CALL_THRESHOLD) {
      const qty = pos.marginQty;
      const debt = pos.marginDebt;
      const gross = stock.price * qty;
      const fee = calcFee(gross);
      const tax = calcSellTax(gross, stock.fundamentals.isEtf);
      const net = gross - fee - tax - debt;
      const pnl = gross - fee - tax - pos.marginAvgPrice * qty;

      pos.marginQty = 0;
      pos.marginDebt = 0;
      pos.marginAvgPrice = 0;
      state.portfolio.cash += net;
      state.portfolio.totalFeesPaid += fee;
      state.portfolio.totalTaxesPaid += tax;
      state.portfolio.realizedPnL += pnl;

      state.portfolio.trades.unshift({
        id: uid('mc'),
        dayIndex: nextDay,
        date: nextDate,
        symbol: stock.symbol,
        name: stock.name,
        side: 'margin_call',
        orderType: 'system',
        price: stock.price,
        qty,
        grossAmount: gross,
        fee,
        tax,
        netAmount: net,
        realizedPnL: pnl,
        reason: `담보비율 ${ratio.toFixed(1)}% 미달 반대매매`,
      });
      alerts.push({
        title: `${stock.name} 반대매매 발생`,
        description: `담보비율(${ratio.toFixed(1)}%)이 140% 미만으로 하락하여 강제 청산되었습니다.`,
        type: 'danger',
      });
    }
  }

  // Keep news feed reasonably sized
  if (state.news.length > 60) state.news = state.news.slice(0, 60);
  if (state.portfolio.trades.length > 200) state.portfolio.trades = state.portfolio.trades.slice(0, 200);

  // 11. Equity curve snapshot & MDD
  const metrics = calculatePortfolioMetrics(state);
  if (metrics.totalEquity > state.portfolio.peakEquity) {
    state.portfolio.peakEquity = metrics.totalEquity;
  }
  const dd =
    state.portfolio.peakEquity > 0
      ? ((state.portfolio.peakEquity - metrics.totalEquity) / state.portfolio.peakEquity) * 100
      : 0;
  if (dd > state.portfolio.maxDrawdownPct) {
    state.portfolio.maxDrawdownPct = dd;
  }

  state.portfolio.equityHistory.push({
    dayIndex: nextDay,
    date: nextDate,
    totalEquity: metrics.totalEquity,
    cash: metrics.cash,
    stockValue: metrics.spotValue + metrics.marginStockValue,
    debt: metrics.marginDebt,
    benchmarkIndex: state.macro.indexValue,
  });
  if (state.portfolio.equityHistory.length > 260) state.portfolio.equityHistory.shift();

  unlockAchievements(state);
  return { state, alerts };
}

export function advanceDays(prevState: GameState, count: number): AdvanceDayResult {
  let current = prevState;
  const alerts: AdvanceDayResult['alerts'] = [];
  for (let i = 0; i < count; i++) {
    const res = advanceDay(current);
    current = res.state;
    alerts.push(...res.alerts);
  }
  return { state: current, alerts: alerts.slice(-3) };
}

/** KRX 10단계 호가창 시뮬레이션 */
export function generateOrderBook(stock: StockState): {
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  totalAsk: number;
  totalBid: number;
  strength: number; // 체결강도 (%)
} {
  const upper = getUpperLimit(stock.prevClose);
  const lower = getLowerLimit(stock.prevClose);
  const baseQty = Math.max(80, Math.round(stock.volume / 380));

  // Deterministic pseudo-random based on symbol + price + volume so ticks feel steady
  let seed = 0;
  for (let i = 0; i < stock.symbol.length; i++) seed += stock.symbol.charCodeAt(i) * (i + 11);
  seed += Math.round(stock.price) + Math.round(stock.volume % 997);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];

  for (let i = 10; i >= 1; i--) {
    const p = stepTick(stock.price, i);
    if (p > upper) continue;
    const weight = i === 1 ? 1.15 : i === 5 || i === 10 ? 1.45 : 0.7 + rand() * 0.9;
    asks.push({ price: p, qty: Math.max(12, Math.round(baseQty * weight)), totalQty: 0 });
  }
  for (let i = 0; i < 10; i++) {
    const p = stepTick(stock.price, -i);
    if (p < lower) continue;
    const weight = i === 0 ? 1.2 : i === 4 || i === 9 ? 1.4 : 0.7 + rand() * 0.9;
    bids.push({ price: p, qty: Math.max(12, Math.round(baseQty * weight)), totalQty: 0 });
  }

  let accA = 0;
  for (let i = asks.length - 1; i >= 0; i--) {
    accA += asks[i].qty;
    asks[i].totalQty = accA;
  }
  let accB = 0;
  for (let i = 0; i < bids.length; i++) {
    accB += bids[i].qty;
    bids[i].totalQty = accB;
  }

  const dayPct = stock.prevClose > 0 ? (stock.price - stock.prevClose) / stock.prevClose : 0;
  const strength = Math.max(55, Math.min(185, 100 + dayPct * 520 + (rand() - 0.5) * 14));

  return { asks, bids, totalAsk: accA, totalBid: accB, strength };
}

export function generateTradeTape(stock: StockState): TapeEntry[] {
  const entries: TapeEntry[] = [];
  let seed = Math.round(stock.price * 13 + stock.volume * 7 + stock.candles.length * 31);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const baseQty = Math.max(5, Math.round(stock.volume / 1800));
  for (let i = 0; i < 14; i++) {
    const min = 29 - i;
    const hour = min >= 0 ? 15 : 14;
    const m = (min + 60) % 60;
    const sec = Math.floor(rand() * 59);
    const side: 'buy' | 'sell' = rand() > (stock.price >= stock.prevClose ? 0.44 : 0.56) ? 'buy' : 'sell';
    const step = side === 'buy' ? (rand() > 0.65 ? 0 : 1) : (rand() > 0.65 ? 0 : -1);
    entries.push({
      id: `${stock.symbol}_tape_${i}`,
      time: `${String(hour).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
      price: stepTick(stock.price, step),
      qty: Math.max(1, Math.round(baseQty * (0.2 + rand() * 2.2))),
      side,
    });
  }
  return entries;
}
