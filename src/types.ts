export type Sector =
  | '반도체'
  | '2차전지'
  | '바이오'
  | '자동차'
  | '플랫폼'
  | '금융'
  | '방산/조선'
  | '소비재'
  | '에너지'
  | 'ETF';

export type MarketRegime = '확장기' | '과열기' | '조정기' | '침체기' | '회복기';

export type ColorScheme = 'kr' | 'global'; // kr: red up / blue down, global: green up / red down

export type NavTab = 'trade' | 'market' | 'portfolio' | 'news' | 'analytics';

export type Timeframe = '1D' | '3D' | '1W' | '1M';

export type ChartType = 'candle' | 'heikin' | 'line' | 'area';

export type OscillatorType = 'volume' | 'rsi' | 'macd' | 'stoch';

export type DrawingTool = 'cursor' | 'trendline' | 'horizontal' | 'fib';

export type OrderSide = 'buy' | 'sell' | 'margin_buy' | 'short';

export type OrderType = 'limit' | 'market' | 'stop';

export interface Candle {
  dayIndex: number;
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockFundamentals {
  sharesOutstanding: number; // 상장주식수
  eps: number; // 주당순이익 (연간, 원)
  bps: number; // 주당순자산 (원)
  roe: number; // 자기자본이익률 (%)
  dividendYield: number; // 연간 배당수익률 (%)
  debtRatio: number; // 부채비율 (%)
  revenueGrowth: number; // 매출 성장률 YoY (%)
  beta: number; // 시장 베타
  rateSensitivity: number; // 기준금리 민감도 (-1 ~ +1)
  fxSensitivity: number; // 원/달러 환율 민감도 (-1 ~ +1)
  shortable: boolean; // 공매도 가능 여부
  marginEligible: boolean; // 신용거래 가능 여부
  isEtf: boolean; // ETF 여부 (매도 증권거래세 면제)
  inverseFactor?: number; // 인버스 ETF 배수 (-1 등)
}

export interface StockState {
  symbol: string;
  name: string;
  sector: Sector;
  description: string;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  valueTraded: number; // 거래대금 (원)
  intrinsicValue: number; // 내재적정가
  momentum: number; // 단기 추세 모멘텀
  volatility: number; // 일일 기본 변동성
  fundamentals: StockFundamentals;
  candles: Candle[];
  high52w: number;
  low52w: number;
  limitStatus: 'none' | 'upper' | 'lower';
  nextEarningsDay: number;
  nextDividendDay: number;
}

export interface OrderBookLevel {
  price: number;
  qty: number;
  totalQty: number;
}

export interface TapeEntry {
  id: string;
  time: string;
  price: number;
  qty: number;
  side: 'buy' | 'sell';
}

export interface Position {
  symbol: string;
  // 현물 보유
  spotQty: number;
  spotAvgPrice: number;
  // 신용(레버리지) 매수 보유
  marginQty: number;
  marginAvgPrice: number;
  marginDebt: number; // 융자 원금
  // 공매도 포지션
  shortQty: number;
  shortAvgPrice: number;
  shortCollateral: number; // 공매도 증거금 (현금 예치분)
}

export interface PendingOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  price: number; // 지정가 또는 스탑 트리거가
  qty: number;
  createdAtDay: number;
  createdAtDate: string;
  reservedCash: number;
  note?: string;
}

export interface TradeRecord {
  id: string;
  dayIndex: number;
  date: string;
  symbol: string;
  name: string;
  side: OrderSide | 'margin_sell' | 'cover' | 'margin_call' | 'dividend';
  orderType: OrderType | 'system';
  price: number;
  qty: number;
  grossAmount: number;
  fee: number;
  tax: number;
  netAmount: number;
  realizedPnL: number;
  reason?: string;
}

export type NewsCategory = '거시경제' | '실적' | '공시' | '업종' | '수급';

export interface NewsItem {
  id: string;
  dayIndex: number;
  date: string;
  category: NewsCategory;
  title: string;
  summary: string;
  impact: 'positive' | 'negative' | 'neutral';
  impactScore: number; // -3 ~ +3
  relatedSymbols: string[];
  relatedSector?: Sector;
}

export interface MacroPoint {
  dayIndex: number;
  date: string;
  index: number;
  baseRate: number;
  bond10y: number;
  usdKrw: number;
  vix: number;
}

export interface MacroState {
  baseRate: number; // 한국은행 기준금리 (%)
  bond10y: number; // 국고채 10년물 (%)
  usdKrw: number; // 원/달러 환율
  vix: number; // 변동성 지수
  inflation: number; // 소비자물가상승률 (%)
  regime: MarketRegime;
  regimeDaysLeft: number;
  indexValue: number; // K-INDEX 종합지수
  indexPrevClose: number;
  nextMpcDay: number; // 다음 금통위 일차
  history: MacroPoint[];
}

export interface EquityPoint {
  dayIndex: number;
  date: string;
  totalEquity: number;
  cash: number;
  stockValue: number;
  debt: number;
  benchmarkIndex: number;
}

export interface ChartDrawing {
  id: string;
  symbol: string;
  type: 'trendline' | 'horizontal' | 'fib';
  p1: { dayIndex: number; price: number };
  p2?: { dayIndex: number; price: number };
  color: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlockedAtDay: number | null;
}

export interface PortfolioState {
  initialCapital: number;
  cash: number; // 예수금 (현금 잔액, 공매도 증거금 제외)
  positions: Record<string, Position>;
  pendingOrders: PendingOrder[];
  trades: TradeRecord[];
  totalFeesPaid: number;
  totalTaxesPaid: number;
  totalInterestPaid: number;
  totalDividendsReceived: number;
  realizedPnL: number;
  peakEquity: number;
  maxDrawdownPct: number;
  equityHistory: EquityPoint[];
  achievements: Achievement[];
}

export interface GameState {
  version: number;
  dayIndex: number;
  date: string; // YYYY-MM-DD
  difficultyLabel: '소액' | '기본' | '기관';
  macro: MacroState;
  stocks: StockState[];
  news: NewsItem[];
  portfolio: PortfolioState;
  drawings: ChartDrawing[];
  watchlist: string[];
  settings: {
    colorScheme: ColorScheme;
    theme: 'light' | 'dark';
    speed: 0 | 1 | 3 | 10; // 0 = paused, 1 = fast, 3 = very fast, 10 = turbo
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'info' | 'success' | 'warning' | 'danger';
}
