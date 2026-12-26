import { Candle, Timeframe } from '../types';

export function aggregateCandles(candles: Candle[], timeframe: Timeframe): Candle[] {
  if (timeframe === '1D' || candles.length === 0) return candles;
  const bucketSize = timeframe === '3D' ? 3 : timeframe === '1W' ? 5 : 20;
  const result: Candle[] = [];
  for (let i = 0; i < candles.length; i += bucketSize) {
    const slice = candles.slice(i, i + bucketSize);
    if (slice.length === 0) continue;
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const c of slice) {
      if (c.high > high) high = c.high;
      if (c.low < low) low = c.low;
      volume += c.volume;
    }
    const last = slice[slice.length - 1];
    result.push({
      dayIndex: last.dayIndex,
      date: last.date,
      open: slice[0].open,
      high,
      low,
      close: last.close,
      volume,
    });
  }
  return result;
}

export function toHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const res: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (res[i - 1].open + res[i - 1].close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    res.push({
      ...c,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
    });
  }
  return res;
}

export function calcSMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export interface BollingerResult {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
}

export function calcBollinger(values: number[], period = 20, mult = 2): BollingerResult {
  const middle = calcSMA(values, period);
  const upper: (number | null)[] = new Array(values.length).fill(null);
  const lower: (number | null)[] = new Array(values.length).fill(null);

  for (let i = period - 1; i < values.length; i++) {
    const m = middle[i];
    if (m === null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = values[j] - m;
      sq += diff * diff;
    }
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, middle, lower };
}

export interface IchimokuResult {
  tenkan: (number | null)[]; // 전환선 (9)
  kijun: (number | null)[]; // 기준선 (26)
  spanA: (number | null)[]; // 선행스팬A
  spanB: (number | null)[]; // 선행스팬B (52)
}

function midPoint(candles: Candle[], start: number, end: number): number {
  let h = -Infinity;
  let l = Infinity;
  for (let i = start; i <= end; i++) {
    if (candles[i].high > h) h = candles[i].high;
    if (candles[i].low < l) l = candles[i].low;
  }
  return (h + l) / 2;
}

export function calcIchimoku(candles: Candle[]): IchimokuResult {
  const n = candles.length;
  const tenkan: (number | null)[] = new Array(n).fill(null);
  const kijun: (number | null)[] = new Array(n).fill(null);
  const spanA: (number | null)[] = new Array(n).fill(null);
  const spanB: (number | null)[] = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    if (i >= 8) tenkan[i] = midPoint(candles, i - 8, i);
    if (i >= 25) kijun[i] = midPoint(candles, i - 25, i);
    if (i >= 25 && tenkan[i] !== null && kijun[i] !== null) {
      // Shift visually on same index as lagging or current cloud anchor
      spanA[i] = (tenkan[i]! + kijun[i]!) / 2;
    }
    if (i >= 51) {
      spanB[i] = midPoint(candles, i - 51, i);
    }
  }
  return { tenkan, kijun, spanA, spanB };
}

export function calcRSI(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export interface MACDResult {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
}

export function calcMACD(values: number[], fast = 12, slow = 26, signalPeriod = 9): MACDResult {
  const emaFast = calcEMA(values, fast);
  const emaSlow = calcEMA(values, slow);
  const macd: (number | null)[] = new Array(values.length).fill(null);

  const validMacd: number[] = [];
  const validIndices: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      const m = emaFast[i]! - emaSlow[i]!;
      macd[i] = m;
      validMacd.push(m);
      validIndices.push(i);
    }
  }

  const sigCompact = calcEMA(validMacd, signalPeriod);
  const signal: (number | null)[] = new Array(values.length).fill(null);
  const histogram: (number | null)[] = new Array(values.length).fill(null);

  for (let j = 0; j < validIndices.length; j++) {
    const idx = validIndices[j];
    if (sigCompact[j] !== null) {
      signal[idx] = sigCompact[j];
      histogram[idx] = macd[idx]! - sigCompact[j]!;
    }
  }
  return { macd, signal, histogram };
}

export interface StochasticResult {
  k: (number | null)[];
  d: (number | null)[];
}

export function calcStochastic(candles: Candle[], kPeriod = 14, smoothK = 3, smoothD = 3): StochasticResult {
  const rawK: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let highest = -Infinity;
    let lowest = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].high > highest) highest = candles[j].high;
      if (candles[j].low < lowest) lowest = candles[j].low;
    }
    rawK[i] = highest === lowest ? 50 : ((candles[i].close - lowest) / (highest - lowest)) * 100;
  }

  const smoothNullable = (arr: (number | null)[], period: number) => {
    const out: (number | null)[] = new Array(arr.length).fill(null);
    for (let i = 0; i < arr.length; i++) {
      if (i < period - 1) continue;
      let sum = 0;
      let ok = true;
      for (let j = i - period + 1; j <= i; j++) {
        if (arr[j] === null) {
          ok = false;
          break;
        }
        sum += arr[j]!;
      }
      if (ok) out[i] = sum / period;
    }
    return out;
  };

  const k = smoothNullable(rawK, smoothK);
  const d = smoothNullable(k, smoothD);
  return { k, d };
}

export interface TechnicalSummary {
  rsi: number | null;
  rsiState: '과매수' | '과매도' | '중립';
  macdSignal: '골든크로스' | '데드크로스' | '강세유지' | '약세유지' | '중립';
  maAlignment: '정배열' | '역배열' | '혼조';
  disparity20: number | null; // 20일선 이격도 (%)
  bbPosition: '상단돌파' | '하단이탈' | '중심상단' | '중심하단' | '중립';
  bbPctB: number | null;
  support: number;
  resistance: number;
  verdict: '강력 매수 우위' | '매수 우위' | '중립 관망' | '매도 우위' | '강력 매도 우위';
  score: number; // -4 ~ +4
  notes: string[];
}

export function analyzeTechnicals(candles: Candle[]): TechnicalSummary {
  const closes = candles.map((c) => c.close);
  const n = closes.length;
  const lastPrice = closes[n - 1] ?? 0;

  const ma5 = calcSMA(closes, 5);
  const ma20 = calcSMA(closes, 20);
  const ma60 = calcSMA(closes, 60);
  const rsiArr = calcRSI(closes, 14);
  const macdObj = calcMACD(closes);
  const bb = calcBollinger(closes, 20, 2);

  const rsi = rsiArr[n - 1] ?? null;
  const rsiState = rsi === null ? '중립' : rsi >= 70 ? '과매수' : rsi <= 30 ? '과매도' : '중립';

  const mNow = macdObj.macd[n - 1];
  const sNow = macdObj.signal[n - 1];
  const mPrev = macdObj.macd[n - 2];
  const sPrev = macdObj.signal[n - 2];

  let macdSignal: TechnicalSummary['macdSignal'] = '중립';
  if (mNow !== null && sNow !== null && mPrev !== null && sPrev !== null) {
    if (mPrev <= sPrev && mNow > sNow) macdSignal = '골든크로스';
    else if (mPrev >= sPrev && mNow < sNow) macdSignal = '데드크로스';
    else if (mNow > sNow) macdSignal = '강세유지';
    else macdSignal = '약세유지';
  }

  const m5 = ma5[n - 1];
  const m20 = ma20[n - 1];
  const m60 = ma60[n - 1];
  let maAlignment: TechnicalSummary['maAlignment'] = '혼조';
  if (m5 !== null && m20 !== null && m60 !== null) {
    if (m5 > m20 && m20 > m60) maAlignment = '정배열';
    else if (m5 < m20 && m20 < m60) maAlignment = '역배열';
  }

  const disparity20 = m20 ? (lastPrice / m20) * 100 : null;

  const bbU = bb.upper[n - 1];
  const bbL = bb.lower[n - 1];
  const bbM = bb.middle[n - 1];
  let bbPosition: TechnicalSummary['bbPosition'] = '중립';
  let bbPctB: number | null = null;
  if (bbU !== null && bbL !== null && bbM !== null && bbU > bbL) {
    bbPctB = ((lastPrice - bbL) / (bbU - bbL)) * 100;
    if (lastPrice >= bbU) bbPosition = '상단돌파';
    else if (lastPrice <= bbL) bbPosition = '하단이탈';
    else if (lastPrice >= bbM) bbPosition = '중심상단';
    else bbPosition = '중심하단';
  }

  // Recent 30-day pivot support / resistance
  const recent = candles.slice(-30);
  const support = recent.length > 0 ? Math.min(...recent.map((c) => c.low)) : lastPrice * 0.92;
  const resistance = recent.length > 0 ? Math.max(...recent.map((c) => c.high)) : lastPrice * 1.08;

  let score = 0;
  const notes: string[] = [];

  if (maAlignment === '정배열') {
    score += 1;
    notes.push('단기·중기·장기 이동평균선(5·20·60)이 정배열로 상승 추세가 유지되고 있습니다.');
  } else if (maAlignment === '역배열') {
    score -= 1;
    notes.push('이동평균선(5·20·60)이 역배열 상태로 하방 압력이 우세합니다.');
  }

  if (macdSignal === '골든크로스') {
    score += 2;
    notes.push('MACD 선이 시그널 선을 상향 돌파(골든크로스)했습니다.');
  } else if (macdSignal === '데드크로스') {
    score -= 2;
    notes.push('MACD 선이 시그널 선을 하향 이탈(데드크로스)했습니다.');
  } else if (macdSignal === '강세유지') {
    score += 1;
  } else if (macdSignal === '약세유지') {
    score -= 1;
  }

  if (rsi !== null) {
    if (rsi <= 30) {
      score += 1;
      notes.push(`RSI(${rsi.toFixed(1)})가 30 이하 과매도 구간에 진입해 기술적 반등 여지가 있습니다.`);
    } else if (rsi >= 70) {
      score -= 1;
      notes.push(`RSI(${rsi.toFixed(1)})가 70 이상 과매수 구간으로 단기 차익실현 매물에 유의하세요.`);
    }
  }

  if (bbPosition === '하단이탈') {
    score += 1;
    notes.push('볼린저 밴드 하단을 이탈하여 단기 과낙폭 상태입니다.');
  } else if (bbPosition === '상단돌파') {
    score -= 1;
    notes.push('볼린저 밴드 상단을 돌파하여 단기 과열 가능성이 있습니다.');
  }

  if (notes.length === 0) {
    notes.push('주요 보조지표가 중립 구간에 위치하며 방향성 탐색 국면입니다.');
  }

  let verdict: TechnicalSummary['verdict'] = '중립 관망';
  if (score >= 3) verdict = '강력 매수 우위';
  else if (score >= 1) verdict = '매수 우위';
  else if (score <= -3) verdict = '강력 매도 우위';
  else if (score <= -1) verdict = '매도 우위';

  return {
    rsi,
    rsiState,
    macdSignal,
    maAlignment,
    disparity20,
    bbPosition,
    bbPctB,
    support,
    resistance,
    verdict,
    score,
    notes,
  };
}
