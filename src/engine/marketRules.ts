import { Position, StockState } from '../types';

// 실제 한국거래소(KRX) 유사 수수료/세금/신용 규정
export const FEE_RATE = 0.00015; // 위탁수수료 0.015% (온라인 증권사 기준)
export const STOCK_SELL_TAX_RATE = 0.0018; // 증권거래세 + 농특세 0.18% (코스피/코스닥 평균)
export const ETF_SELL_TAX_RATE = 0; // ETF 증권거래세 면제
export const MARGIN_ANNUAL_RATE = 0.069; // 신용융자 연 이자율 6.9%
export const SHORT_BORROW_ANNUAL_RATE = 0.035; // 대차수수료 연 3.5%
export const MARGIN_INITIAL_RATIO = 0.5; // 신용 증거금률 50% (최대 2배 레버리지)
export const SHORT_INITIAL_MARGIN_RATIO = 1.0; // 공매도 현금 증거금률 100%
export const MARGIN_CALL_THRESHOLD = 140; // 담보비율 140% 미만 시 반대매매
export const PRICE_LIMIT_PCT = 0.3; // 상/하한가 ±30%

/** KRX 표준 호가 단위 */
export function getTickSize(price: number): number {
  if (price < 2000) return 1;
  if (price < 5000) return 5;
  if (price < 20000) return 10;
  if (price < 50000) return 50;
  if (price < 200000) return 100;
  if (price < 500000) return 500;
  return 1000;
}

export function roundToTick(price: number, mode: 'nearest' | 'floor' | 'ceil' = 'nearest'): number {
  const safe = Math.max(100, price);
  const tick = getTickSize(safe);
  if (mode === 'floor') return Math.max(100, Math.floor(safe / tick) * tick);
  if (mode === 'ceil') return Math.max(100, Math.ceil(safe / tick) * tick);
  return Math.max(100, Math.round(safe / tick) * tick);
}

export function stepTick(price: number, steps: number): number {
  let current = roundToTick(price);
  if (steps === 0) return current;
  const dir = steps > 0 ? 1 : -1;
  const count = Math.abs(steps);
  for (let i = 0; i < count; i++) {
    const tick = getTickSize(dir > 0 ? current : Math.max(100, current - 1));
    current = Math.max(100, current + dir * tick);
  }
  return roundToTick(current);
}

export function getUpperLimit(prevClose: number): number {
  return roundToTick(prevClose * (1 + PRICE_LIMIT_PCT), 'floor');
}

export function getLowerLimit(prevClose: number): number {
  return roundToTick(prevClose * (1 - PRICE_LIMIT_PCT), 'ceil');
}

export function clampToLimits(price: number, prevClose: number): { price: number; status: 'none' | 'upper' | 'lower' } {
  const upper = getUpperLimit(prevClose);
  const lower = getLowerLimit(prevClose);
  const rounded = roundToTick(price);
  if (rounded >= upper) return { price: upper, status: 'upper' };
  if (rounded <= lower) return { price: lower, status: 'lower' };
  return { price: rounded, status: 'none' };
}

export function calcFee(grossAmount: number): number {
  return Math.floor(grossAmount * FEE_RATE);
}

export function calcSellTax(grossAmount: number, isEtf: boolean): number {
  return Math.floor(grossAmount * (isEtf ? ETF_SELL_TAX_RATE : STOCK_SELL_TAX_RATE));
}

export function getMarginCollateralRatio(pos: Position | undefined, currentPrice: number): number | null {
  if (!pos || pos.marginQty <= 0 || pos.marginDebt <= 0) return null;
  const marketValue = pos.marginQty * currentPrice;
  return (marketValue / pos.marginDebt) * 100;
}

export function getPositionUnrealizedPnL(pos: Position | undefined, stock: StockState): {
  spotPnL: number;
  marginPnL: number;
  shortPnL: number;
  totalPnL: number;
} {
  if (!pos) return { spotPnL: 0, marginPnL: 0, shortPnL: 0, totalPnL: 0 };
  const p = stock.price;
  const spotPnL = pos.spotQty * (p - pos.spotAvgPrice);
  const marginPnL = pos.marginQty * (p - pos.marginAvgPrice);
  const shortPnL = pos.shortQty * (pos.shortAvgPrice - p);
  return { spotPnL, marginPnL, shortPnL, totalPnL: spotPnL + marginPnL + shortPnL };
}

export function formatKRW(value: number, withSign = false): string {
  const abs = Math.round(Math.abs(value));
  const str = abs.toLocaleString('ko-KR');
  if (value < 0) return `-₩${str}`;
  if (withSign && value > 0) return `+₩${str}`;
  return `₩${str}`;
}

export function formatPrice(value: number): string {
  return Math.round(value).toLocaleString('ko-KR');
}

export function formatCompactKRW(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000_000) {
    return `${sign}${(abs / 1_000_000_000_000).toFixed(2)}조`;
  }
  if (abs >= 100_000_000) {
    return `${sign}${(abs / 100_000_000).toFixed(1)}억`;
  }
  if (abs >= 10_000) {
    return `${sign}${Math.round(abs / 10_000).toLocaleString('ko-KR')}만`;
  }
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}원`;
}

export function formatPercent(value: number, digits = 2, withSign = true): string {
  if (!Number.isFinite(value)) return '0.00%';
  const fixed = value.toFixed(digits);
  if (withSign && value > 0) return `+${fixed}%`;
  return `${fixed}%`;
}

export function formatVolume(volume: number): string {
  if (volume >= 100_000_000) return `${(volume / 100_000_000).toFixed(2)}억`;
  if (volume >= 10_000) return `${(volume / 10_000).toFixed(1)}만`;
  return Math.round(volume).toLocaleString('ko-KR');
}

export function addTradingDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      added++;
    }
  }
  return d.toISOString().slice(0, 10);
}
