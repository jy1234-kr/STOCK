import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Minus,
  MousePointer2,
  RotateCcw,
  Trash2,
  TrendingUp,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Candle,
  ChartDrawing,
  ChartType,
  ColorScheme,
  DrawingTool,
  OscillatorType,
  PendingOrder,
  Position,
  StockState,
  Timeframe,
} from '../types';
import {
  aggregateCandles,
  calcBollinger,
  calcIchimoku,
  calcMACD,
  calcRSI,
  calcSMA,
  calcStochastic,
  toHeikinAshi,
} from '../engine/indicators';
import { formatPrice, formatVolume } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';

interface CandlestickChartProps {
  stock: StockState;
  position?: Position;
  pendingOrders: PendingOrder[];
  drawings: ChartDrawing[];
  onAddDrawing: (drawing: ChartDrawing) => void;
  onUndoDrawing: (symbol: string) => void;
  onClearDrawings: (symbol: string) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

const MA_COLORS = {
  ma5: '#EAB308',
  ma20: '#EC4899',
  ma60: '#10B981',
  ma120: '#8B5CF6',
};

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  stock,
  position,
  pendingOrders,
  drawings,
  onAddDrawing,
  onUndoDrawing,
  onClearDrawings,
  colorScheme,
  dark,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [size, setSize] = useState({ width: 820, height: 470 });
  const [timeframe, setTimeframe] = useState<Timeframe>('1D');
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [oscillator, setOscillator] = useState<OscillatorType>('volume');
  const [showMA, setShowMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showIchimoku, setShowIchimoku] = useState(false);
  const [showVolumeProfile, setShowVolumeProfile] = useState(false);
  const [tool, setTool] = useState<DrawingTool>('cursor');

  // Viewport window state (number of visible bars and offset from right edge)
  const [visibleCount, setVisibleCount] = useState(72);
  const [rightOffset, setRightOffset] = useState(0);

  // Interactive hover & drawing state
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [draftP1, setDraftP1] = useState<{ dayIndex: number; price: number } | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startOffset: number }>({
    active: false,
    startX: 0,
    startOffset: 0,
  });

  // Reset pan when changing stock or timeframe
  useEffect(() => {
    setRightOffset(0);
    setDraftP1(null);
    setHoverIdx(null);
  }, [stock.symbol, timeframe]);

  // Responsive canvas observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = w < 640 ? 380 : 470;
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);

  const series = useMemo(() => {
    const agg = aggregateCandles(stock.candles, timeframe);
    const displayCandles: Candle[] = chartType === 'heikin' ? toHeikinAshi(agg) : agg;
    const closes = agg.map((c) => c.close);
    return {
      raw: agg,
      display: displayCandles,
      ma5: calcSMA(closes, 5),
      ma20: calcSMA(closes, 20),
      ma60: calcSMA(closes, 60),
      ma120: calcSMA(closes, 120),
      bb: calcBollinger(closes, 20, 2),
      ichimoku: calcIchimoku(agg),
      rsi: calcRSI(closes, 14),
      macd: calcMACD(closes),
      stoch: calcStochastic(agg),
      volMa20: calcSMA(agg.map((c) => c.volume), 20),
    };
  }, [stock.candles, timeframe, chartType]);

  const stockDrawings = useMemo(
    () => drawings.filter((d) => d.symbol === stock.symbol),
    [drawings, stock.symbol]
  );

  // Coordinate mapping helper computed for current render
  const layout = useMemo(() => {
    const total = series.display.length;
    const effVisible = Math.min(Math.max(18, visibleCount), Math.max(18, total));
    const maxOffset = Math.max(0, total - effVisible);
    const clampedOffset = Math.max(0, Math.min(rightOffset, maxOffset));
    const endIdx = total - clampedOffset;
    const startIdx = Math.max(0, endIdx - effVisible);
    const slice = series.display.slice(startIdx, endIdx);

    const padL = 12;
    const padR = 72;
    const padT = 18;
    const padB = 26;
    const subRatio = 0.25;
    const usableH = size.height - padT - padB;
    const mainH = Math.floor(usableH * (1 - subRatio));
    const subGap = 14;
    const subTop = padT + mainH + subGap;
    const subH = Math.max(60, usableH - mainH - subGap);
    const plotW = size.width - padL - padR;

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = startIdx; i < endIdx; i++) {
      const c = series.display[i];
      if (!c) continue;
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (showBB) {
        const bu = series.bb.upper[i];
        const bl = series.bb.lower[i];
        if (bu !== null && bu > maxP) maxP = bu;
        if (bl !== null && bl < minP) minP = bl;
      }
      if (showIchimoku) {
        const sa = series.ichimoku.spanA[i];
        const sb = series.ichimoku.spanB[i];
        if (sa !== null) {
          maxP = Math.max(maxP, sa);
          minP = Math.min(minP, sa);
        }
        if (sb !== null) {
          maxP = Math.max(maxP, sb);
          minP = Math.min(minP, sb);
        }
      }
    }
    if (!Number.isFinite(minP) || !Number.isFinite(maxP)) {
      minP = stock.price * 0.95;
      maxP = stock.price * 1.05;
    }
    // Include position avg price subtly if close
    if (position && position.spotQty > 0) {
      const avg = position.spotAvgPrice;
      if (avg > minP * 0.85 && avg < maxP * 1.15) {
        minP = Math.min(minP, avg);
        maxP = Math.max(maxP, avg);
      }
    }
    const padP = (maxP - minP || stock.price * 0.04) * 0.09;
    minP = Math.max(0, minP - padP);
    maxP += padP;

    const count = Math.max(1, slice.length);
    const stepX = plotW / count;
    const priceToY = (p: number) => padT + mainH - ((p - minP) / (maxP - minP || 1)) * mainH;
    const yToPrice = (y: number) => minP + ((padT + mainH - y) / mainH) * (maxP - minP || 1);
    const idxToX = (globalIdx: number) => padL + (globalIdx - startIdx + 0.5) * stepX;
    const xToIdx = (x: number) => Math.max(0, Math.min(total - 1, Math.floor((x - padL) / stepX) + startIdx));

    const dayIndexToX = (dayIdx: number) => {
      const first = series.raw[0];
      if (!first) return padL;
      // Find closest candle by dayIndex
      let best = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < series.raw.length; i++) {
        const diff = Math.abs(series.raw[i].dayIndex - dayIdx);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = i;
        }
      }
      return idxToX(best);
    };

    return {
      startIdx,
      endIdx,
      count,
      padL,
      padR,
      padT,
      padB,
      mainH,
      subTop,
      subH,
      plotW,
      stepX,
      minP,
      maxP,
      priceToY,
      yToPrice,
      idxToX,
      xToIdx,
      dayIndexToX,
    };
  }, [series, visibleCount, rightOffset, size, showBB, showIchimoku, stock.price, position]);

  // Draw Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = dark ? '#0F172A' : '#FFFFFF';
    const grid = dark ? '#1E293B' : '#E2E8F0';
    const axisText = dark ? '#94A3B8' : '#64748B';
    const subText = dark ? '#CBD5E1' : '#334155';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size.width, size.height);

    const { startIdx, endIdx, padL, padT, mainH, subTop, subH, plotW, stepX, minP, maxP, priceToY, idxToX, dayIndexToX } = layout;

    // 1. Horizontal Grid & Price Axis
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    const hTicks = 5;
    for (let i = 0; i <= hTicks; i++) {
      const p = minP + ((maxP - minP) * i) / hTicks;
      const y = Math.round(priceToY(p)) + 0.5;
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();

      ctx.fillStyle = axisText;
      ctx.fillText(formatPrice(p), padL + plotW + 6, y + 3);
    }

    // Sub-pane divider
    ctx.strokeStyle = grid;
    ctx.beginPath();
    ctx.moveTo(padL, Math.round(subTop) - 0.5);
    ctx.lineTo(padL + plotW, Math.round(subTop) - 0.5);
    ctx.stroke();

    // 2. Vertical Grid & Date Axis
    const vStep = Math.max(1, Math.floor((endIdx - startIdx) / 6));
    ctx.textAlign = 'center';
    for (let i = startIdx; i < endIdx; i += vStep) {
      const x = Math.round(idxToX(i)) + 0.5;
      ctx.strokeStyle = dark ? 'rgba(30,41,59,0.55)' : 'rgba(226,232,240,0.65)';
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, subTop + subH);
      ctx.stroke();

      const c = series.raw[i];
      if (c) {
        ctx.fillStyle = axisText;
        ctx.fillText(c.date.slice(5), x, size.height - 8);
      }
    }

    // 3. Volume Profile (매물대) overlay on left edge
    if (showVolumeProfile) {
      const bins = 16;
      const binVol = new Array<number>(bins).fill(0);
      const binSpan = (maxP - minP) / bins || 1;
      for (let i = startIdx; i < endIdx; i++) {
        const c = series.raw[i];
        const b = Math.max(0, Math.min(bins - 1, Math.floor((c.close - minP) / binSpan)));
        binVol[b] += c.volume;
      }
      const maxBinVol = Math.max(...binVol, 1);
      const barMaxW = plotW * 0.24;
      for (let b = 0; b < bins; b++) {
        const v = binVol[b];
        if (v <= 0) continue;
        const pLow = minP + b * binSpan;
        const pHigh = pLow + binSpan;
        const y1 = priceToY(pHigh);
        const y2 = priceToY(pLow);
        const bw = (v / maxBinVol) * barMaxW;
        ctx.fillStyle = dark ? 'rgba(148,163,184,0.14)' : 'rgba(100,116,139,0.11)';
        ctx.fillRect(padL, y1 + 1, bw, Math.max(2, y2 - y1 - 2));
      }
    }

    // Clip to main price pane
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, mainH);
    ctx.clip();

    // 4. Ichimoku Cloud
    if (showIchimoku) {
      ctx.beginPath();
      let started = false;
      for (let i = startIdx; i < endIdx; i++) {
        const sa = series.ichimoku.spanA[i];
        if (sa === null) continue;
        const x = idxToX(i);
        const y = priceToY(sa);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else ctx.lineTo(x, y);
      }
      for (let i = endIdx - 1; i >= startIdx; i--) {
        const sb = series.ichimoku.spanB[i];
        if (sb === null) continue;
        ctx.lineTo(idxToX(i), priceToY(sb));
      }
      if (started) {
        ctx.closePath();
        ctx.fillStyle = dark ? 'rgba(16,185,129,0.10)' : 'rgba(16,185,129,0.12)';
        ctx.fill();
      }

      const drawLine = (arr: (number | null)[], color: string, width = 1.1) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        let st = false;
        for (let i = startIdx; i < endIdx; i++) {
          const val = arr[i];
          if (val === null) continue;
          if (!st) {
            ctx.moveTo(idxToX(i), priceToY(val));
            st = true;
          } else ctx.lineTo(idxToX(i), priceToY(val));
        }
        ctx.stroke();
      };
      drawLine(series.ichimoku.tenkan, '#F59E0B', 1.2);
      drawLine(series.ichimoku.kijun, '#06B6D4', 1.2);
    }

    // 5. Bollinger Bands
    if (showBB) {
      ctx.beginPath();
      let st = false;
      for (let i = startIdx; i < endIdx; i++) {
        const u = series.bb.upper[i];
        if (u === null) continue;
        if (!st) {
          ctx.moveTo(idxToX(i), priceToY(u));
          st = true;
        } else ctx.lineTo(idxToX(i), priceToY(u));
      }
      for (let i = endIdx - 1; i >= startIdx; i--) {
        const l = series.bb.lower[i];
        if (l === null) continue;
        ctx.lineTo(idxToX(i), priceToY(l));
      }
      if (st) {
        ctx.closePath();
        ctx.fillStyle = dark ? 'rgba(99,102,241,0.10)' : 'rgba(79,70,229,0.07)';
        ctx.fill();
      }
      const drawBB = (arr: (number | null)[], color: string, dash: number[] = []) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash(dash);
        ctx.beginPath();
        let ok = false;
        for (let i = startIdx; i < endIdx; i++) {
          const val = arr[i];
          if (val === null) continue;
          if (!ok) {
            ctx.moveTo(idxToX(i), priceToY(val));
            ok = true;
          } else ctx.lineTo(idxToX(i), priceToY(val));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawBB(series.bb.upper, dark ? 'rgba(129,140,248,0.75)' : 'rgba(79,70,229,0.55)');
      drawBB(series.bb.middle, dark ? 'rgba(129,140,248,0.5)' : 'rgba(79,70,229,0.35)', [3, 3]);
      drawBB(series.bb.lower, dark ? 'rgba(129,140,248,0.75)' : 'rgba(79,70,229,0.55)');
    }

    // 6. Main Price Series
    if (chartType === 'candle' || chartType === 'heikin') {
      const bodyW = Math.max(2, Math.min(18, stepX * 0.66));
      for (let i = startIdx; i < endIdx; i++) {
        const c = series.display[i];
        const x = idxToX(i);
        const isUp = c.close >= c.open;
        const col = isUp ? palette.upFill : palette.downFill;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, priceToY(c.high));
        ctx.lineTo(x, priceToY(c.low));
        ctx.stroke();

        const yOpen = priceToY(c.open);
        const yClose = priceToY(c.close);
        const top = Math.min(yOpen, yClose);
        const h = Math.max(1.5, Math.abs(yClose - yOpen));
        ctx.fillStyle = col;
        ctx.fillRect(x - bodyW / 2, top, bodyW, h);
      }
    } else {
      ctx.beginPath();
      for (let i = startIdx; i < endIdx; i++) {
        const c = series.raw[i];
        const x = idxToX(i);
        const y = priceToY(c.close);
        if (i === startIdx) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const lineCol = stock.price >= stock.prevClose ? palette.upHex : palette.downHex;
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (chartType === 'area') {
        const lastX = idxToX(endIdx - 1);
        const firstX = idxToX(startIdx);
        ctx.lineTo(lastX, padT + mainH);
        ctx.lineTo(firstX, padT + mainH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, padT, 0, padT + mainH);
        grad.addColorStop(0, stock.price >= stock.prevClose ? palette.upBg : palette.downBg);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }

    // 7. Moving Averages
    if (showMA) {
      const drawMA = (arr: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        let st = false;
        for (let i = startIdx; i < endIdx; i++) {
          const val = arr[i];
          if (val === null) continue;
          const x = idxToX(i);
          const y = priceToY(val);
          if (!st) {
            ctx.moveTo(x, y);
            st = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      drawMA(series.ma5, MA_COLORS.ma5);
      drawMA(series.ma20, MA_COLORS.ma20);
      drawMA(series.ma60, MA_COLORS.ma60);
      drawMA(series.ma120, MA_COLORS.ma120);
    }

    // 8. Position Average Cost & Pending Order Lines
    if (position && position.spotQty > 0) {
      const y = priceToY(position.spotAvgPrice);
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(padL + 6, y - 14, 96, 14);
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'left';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(`평단 ${formatPrice(position.spotAvgPrice)}`, padL + 10, y - 4);
      ctx.restore();
    }

    if (position && position.shortQty > 0) {
      const y = priceToY(position.shortAvgPrice);
      ctx.save();
      ctx.strokeStyle = '#8B5CF6';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#8B5CF6';
      ctx.fillRect(padL + 6, y + 2, 102, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(`숏진입 ${formatPrice(position.shortAvgPrice)}`, padL + 10, y + 12);
      ctx.restore();
    }

    for (const po of pendingOrders) {
      if (po.symbol !== stock.symbol) continue;
      const y = priceToY(po.price);
      const col = po.side === 'buy' || po.side === 'margin_buy' ? palette.upHex : palette.downHex;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.restore();
    }

    // 9. User Drawings (Trendline, Horizontal S/R, Fibonacci Retracement)
    const renderDrawing = (d: ChartDrawing, isPreview = false) => {
      const x1 = dayIndexToX(d.p1.dayIndex);
      const y1 = priceToY(d.p1.price);
      ctx.save();
      ctx.strokeStyle = isPreview ? '#F59E0B' : d.color;
      ctx.lineWidth = 1.5;

      if (d.type === 'horizontal') {
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(padL, y1);
        ctx.lineTo(padL + plotW, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = d.color;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(formatPrice(d.p1.price), padL + plotW - 6, y1 - 4);
      } else if (d.type === 'trendline' && d.p2) {
        const x2 = dayIndexToX(d.p2.dayIndex);
        const y2 = priceToY(d.p2.price);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(x1, y1, 3.2, 0, Math.PI * 2);
        ctx.arc(x2, y2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'fib' && d.p2) {
        const x2 = dayIndexToX(d.p2.dayIndex);
        const minX = Math.min(x1, x2);
        const maxX = Math.max(x1, x2);
        const span = d.p2.price - d.p1.price;
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        for (const lvl of FIB_LEVELS) {
          const p = d.p1.price + span * lvl;
          const y = priceToY(p);
          ctx.strokeStyle = lvl === 0.618 || lvl === 0.382 || lvl === 0.5 ? '#F59E0B' : dark ? 'rgba(148,163,184,0.55)' : 'rgba(71,85,105,0.45)';
          ctx.lineWidth = lvl === 0.618 ? 1.4 : 1;
          ctx.setLineDash(lvl === 0 || lvl === 1 ? [] : [3, 3]);
          ctx.beginPath();
          ctx.moveTo(minX, y);
          ctx.lineTo(Math.max(maxX, padL + plotW - 40), y);
          ctx.stroke();
          ctx.fillStyle = subText;
          ctx.fillText(`${(lvl * 100).toFixed(1)}% (${formatPrice(p)})`, minX + 4, y - 3);
        }
        ctx.setLineDash([]);
      }
      ctx.restore();
    };

    for (const d of stockDrawings) renderDrawing(d);

    if (draftP1 && cursorPos && (tool === 'trendline' || tool === 'fib')) {
      const hoverGlobalIdx = layout.xToIdx(cursorPos.x);
      const c = series.raw[hoverGlobalIdx];
      if (c) {
        renderDrawing(
          {
            id: 'preview',
            symbol: stock.symbol,
            type: tool,
            p1: draftP1,
            p2: { dayIndex: c.dayIndex, price: layout.yToPrice(cursorPos.y) },
            color: '#F59E0B',
          },
          true
        );
      }
    }

    // Current Price Line
    const curY = priceToY(stock.price);
    const curColor = stock.price >= stock.prevClose ? palette.upHex : palette.downHex;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = curColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, curY);
    ctx.lineTo(padL + plotW, curY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore(); // end main price clip

    // Current price axis badge
    ctx.fillStyle = curColor;
    ctx.fillRect(padL + plotW + 1, curY - 9, layout.padR - 4, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(formatPrice(stock.price), padL + plotW + 5, curY + 3.5);

    // 10. Sub-pane Oscillator
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, subTop, plotW, subH);
    ctx.clip();

    if (oscillator === 'volume') {
      let maxV = 1;
      for (let i = startIdx; i < endIdx; i++) {
        if (series.raw[i].volume > maxV) maxV = series.raw[i].volume;
      }
      const barW = Math.max(2, Math.min(18, stepX * 0.65));
      for (let i = startIdx; i < endIdx; i++) {
        const c = series.raw[i];
        const x = idxToX(i);
        const h = (c.volume / maxV) * (subH - 10);
        ctx.fillStyle = c.close >= c.open ? palette.upBg.replace('0.09', '0.45').replace('0.16', '0.5') : palette.downBg.replace('0.09', '0.45').replace('0.16', '0.5');
        ctx.fillRect(x - barW / 2, subTop + subH - h, barW, h);
      }
      // Vol MA20
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let st = false;
      for (let i = startIdx; i < endIdx; i++) {
        const v = series.volMa20[i];
        if (v === null) continue;
        const x = idxToX(i);
        const y = subTop + subH - (v / maxV) * (subH - 10);
        if (!st) {
          ctx.moveTo(x, y);
          st = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = axisText;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatVolume(maxV), padL + plotW + 6, subTop + 12);
      ctx.fillText('거래량', padL + 6, subTop + 12);
    } else if (oscillator === 'rsi') {
      const yFor = (v: number) => subTop + subH - (v / 100) * (subH - 6) - 3;
      [30, 50, 70].forEach((lvl) => {
        ctx.strokeStyle = lvl === 50 ? grid : dark ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.35)';
        ctx.setLineDash(lvl === 50 ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(padL, yFor(lvl));
        ctx.lineTo(padL + plotW, yFor(lvl));
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let st = false;
      for (let i = startIdx; i < endIdx; i++) {
        const v = series.rsi[i];
        if (v === null) continue;
        if (!st) {
          ctx.moveTo(idxToX(i), yFor(v));
          st = true;
        } else ctx.lineTo(idxToX(i), yFor(v));
      }
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = axisText;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('70', padL + plotW + 6, yFor(70) + 3);
      ctx.fillText('30', padL + plotW + 6, yFor(30) + 3);
      ctx.fillText('RSI(14)', padL + 6, subTop + 12);
    } else if (oscillator === 'macd') {
      let maxAbs = 1;
      for (let i = startIdx; i < endIdx; i++) {
        const m = series.macd.macd[i];
        const s = series.macd.signal[i];
        const h = series.macd.histogram[i];
        if (m !== null) maxAbs = Math.max(maxAbs, Math.abs(m));
        if (s !== null) maxAbs = Math.max(maxAbs, Math.abs(s));
        if (h !== null) maxAbs = Math.max(maxAbs, Math.abs(h));
      }
      const zeroY = subTop + subH / 2;
      const yFor = (v: number) => zeroY - (v / maxAbs) * (subH * 0.42);
      ctx.strokeStyle = grid;
      ctx.beginPath();
      ctx.moveTo(padL, zeroY);
      ctx.lineTo(padL + plotW, zeroY);
      ctx.stroke();

      const barW = Math.max(2, Math.min(12, stepX * 0.55));
      for (let i = startIdx; i < endIdx; i++) {
        const h = series.macd.histogram[i];
        if (h === null) continue;
        ctx.fillStyle = h >= 0 ? palette.upHex : palette.downHex;
        ctx.globalAlpha = 0.55;
        const y = yFor(h);
        ctx.fillRect(idxToX(i) - barW / 2, Math.min(zeroY, y), barW, Math.max(1, Math.abs(y - zeroY)));
      }
      ctx.globalAlpha = 1;
      const drawOscLine = (arr: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        let st = false;
        for (let i = startIdx; i < endIdx; i++) {
          const v = arr[i];
          if (v === null) continue;
          if (!st) {
            ctx.moveTo(idxToX(i), yFor(v));
            st = true;
          } else ctx.lineTo(idxToX(i), yFor(v));
        }
        ctx.stroke();
      };
      drawOscLine(series.macd.macd, '#2563EB');
      drawOscLine(series.macd.signal, '#F59E0B');
      ctx.restore();
      ctx.fillStyle = axisText;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('MACD(12,26,9)', padL + 6, subTop + 12);
    } else {
      const yFor = (v: number) => subTop + subH - (v / 100) * (subH - 6) - 3;
      [20, 80].forEach((lvl) => {
        ctx.strokeStyle = dark ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.35)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(padL, yFor(lvl));
        ctx.lineTo(padL + plotW, yFor(lvl));
        ctx.stroke();
      });
      ctx.setLineDash([]);
      const drawStoch = (arr: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        let st = false;
        for (let i = startIdx; i < endIdx; i++) {
          const v = arr[i];
          if (v === null) continue;
          if (!st) {
            ctx.moveTo(idxToX(i), yFor(v));
            st = true;
          } else ctx.lineTo(idxToX(i), yFor(v));
        }
        ctx.stroke();
      };
      drawStoch(series.stoch.k, '#0EA5E9');
      drawStoch(series.stoch.d, '#F97316');
      ctx.restore();
      ctx.fillStyle = axisText;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('80', padL + plotW + 6, yFor(80) + 3);
      ctx.fillText('20', padL + plotW + 6, yFor(20) + 3);
      ctx.fillText('Stoch(14,3,3)', padL + 6, subTop + 12);
    }

    // 11. Crosshair
    if (cursorPos && cursorPos.x >= padL && cursorPos.x <= padL + plotW && cursorPos.y >= padT && cursorPos.y <= subTop + subH) {
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.5)' : 'rgba(71,85,105,0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cursorPos.x, padT);
      ctx.lineTo(cursorPos.x, subTop + subH);
      ctx.stroke();

      if (cursorPos.y <= padT + mainH) {
        ctx.beginPath();
        ctx.moveTo(padL, cursorPos.y);
        ctx.lineTo(padL + plotW, cursorPos.y);
        ctx.stroke();
        const hp = layout.yToPrice(cursorPos.y);
        ctx.setLineDash([]);
        ctx.fillStyle = dark ? '#334155' : '#0F172A';
        ctx.fillRect(padL + plotW + 1, cursorPos.y - 8, layout.padR - 4, 16);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(formatPrice(hp), padL + plotW + 5, cursorPos.y + 3.5);
      }
      ctx.restore();
    }
  }, [
    size,
    layout,
    series,
    chartType,
    oscillator,
    showMA,
    showBB,
    showIchimoku,
    showVolumeProfile,
    palette,
    dark,
    stock.price,
    stock.prevClose,
    stock.symbol,
    position,
    pendingOrders,
    stockDrawings,
    draftP1,
    cursorPos,
    tool,
  ]);

  const activeIdx = hoverIdx !== null && series.raw[hoverIdx] ? hoverIdx : series.raw.length - 1;
  const activeCandle = series.raw[activeIdx];
  const prevCandle = activeIdx > 0 ? series.raw[activeIdx - 1] : activeCandle;
  const chgPct = prevCandle && prevCandle.close > 0 ? ((activeCandle.close - prevCandle.close) / prevCandle.close) * 100 : 0;

  const getPointerLocal = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getPointerLocal(e);
    setCursorPos(pos);
    const idx = layout.xToIdx(pos.x);
    setHoverIdx(idx);

    if (dragRef.current.active && tool === 'cursor') {
      const dx = pos.x - dragRef.current.startX;
      const barShift = Math.round(dx / Math.max(4, layout.stepX));
      const maxOffset = Math.max(0, series.display.length - Math.min(visibleCount, series.display.length));
      setRightOffset(Math.max(0, Math.min(maxOffset, dragRef.current.startOffset + barShift)));
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getPointerLocal(e);
    if (pos.x < layout.padL || pos.x > layout.padL + layout.plotW || pos.y < layout.padT || pos.y > layout.padT + layout.mainH) {
      return;
    }

    if (tool === 'cursor') {
      dragRef.current = { active: true, startX: pos.x, startOffset: rightOffset };
      return;
    }

    const idx = layout.xToIdx(pos.x);
    const candle = series.raw[idx];
    if (!candle) return;
    const price = Math.round(layout.yToPrice(pos.y));

    if (tool === 'horizontal') {
      onAddDrawing({
        id: `dr_${Date.now()}`,
        symbol: stock.symbol,
        type: 'horizontal',
        p1: { dayIndex: candle.dayIndex, price },
        color: '#0EA5E9',
      });
      setTool('cursor');
      return;
    }

    if (!draftP1) {
      setDraftP1({ dayIndex: candle.dayIndex, price });
    } else {
      onAddDrawing({
        id: `dr_${Date.now()}`,
        symbol: stock.symbol,
        type: tool,
        p1: draftP1,
        p2: { dayIndex: candle.dayIndex, price },
        color: tool === 'trendline' ? '#F59E0B' : '#8B5CF6',
      });
      setDraftP1(null);
      setTool('cursor');
    }
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 10 : -10;
    setVisibleCount((prev) => Math.max(20, Math.min(series.display.length, prev + delta)));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Simplified Single-Row Chart Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Timeframe */}
          <div className="flex items-center p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800">
            {(['1D', '1W', '1M'] as Timeframe[]).map((tf) => {
              const label = tf === '1D' ? '일봉' : tf === '1W' ? '주봉' : '월봉';
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                    timeframe === tf
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Chart Style toggle */}
          <button
            type="button"
            onClick={() => setChartType((c) => (c === 'candle' ? 'area' : c === 'area' ? 'heikin' : 'candle'))}
            className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            title="차트 모양 변경 (캔들 / 영역 / 하이킨아시)"
          >
            {chartType === 'candle' ? '캔들' : chartType === 'area' ? '영역' : 'HA'}
          </button>

          {/* Key Indicators */}
          {[
            { active: showMA, toggle: () => setShowMA((v) => !v), label: '이평선' },
            { active: showBB, toggle: () => setShowBB((v) => !v), label: '볼린저' },
            { active: showIchimoku, toggle: () => setShowIchimoku((v) => !v), label: '일목' },
            { active: showVolumeProfile, toggle: () => setShowVolumeProfile((v) => !v), label: '매물대' },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.toggle}
              className={`px-2 py-1 text-xs font-medium rounded border whitespace-nowrap shrink-0 transition-colors ${
                item.active
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}

          {/* Sub-pane oscillator */}
          <div className="flex items-center p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800">
            {([
              ['volume', '거래량'],
              ['rsi', 'RSI'],
              ['macd', 'MACD'],
              ['stoch', '스토캐스틱'],
            ] as [OscillatorType, string][]).map(([osc, label]) => (
              <button
                key={osc}
                type="button"
                onClick={() => setOscillator(osc)}
                className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                  oscillator === osc
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Drawing & Zoom compact actions */}
        <div className="flex items-center gap-1">
          {([
            { id: 'cursor', label: '선택', icon: MousePointer2 },
            { id: 'trendline', label: '추세선', icon: TrendingUp },
            { id: 'horizontal', label: '수평선', icon: Minus },
            { id: 'fib', label: '피보나치', icon: Crosshair },
          ] as { id: DrawingTool; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTool(t.id);
                  setDraftP1(null);
                }}
                className={`p-1.5 rounded transition-colors ${
                  tool === t.id
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={t.label}
                aria-label={t.label}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
          {stockDrawings.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onUndoDrawing(stock.symbol)}
                className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                title="되돌리기"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onClearDrawings(stock.symbol)}
                className="p-1.5 rounded text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="도형 모두 삭제"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <span className="mx-0.5 text-slate-300 dark:text-slate-700">|</span>
          <button
            type="button"
            onClick={() => setVisibleCount((v) => Math.max(20, v - 16))}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            title="확대"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setVisibleCount((v) => Math.min(series.display.length, v + 16))}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            title="축소"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setVisibleCount(72);
              setRightOffset(0);
            }}
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            title="초기화"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {tool !== 'cursor' && (
        <div className="px-3 py-1 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300">
          {tool === 'horizontal'
            ? '차트 위 원하는 가격을 클릭하면 지지·저항 수평선이 그려집니다.'
            : draftP1
              ? '두 번째 지점을 클릭해 도형을 완성하세요.'
              : '시작할 첫 번째 지점을 클릭하세요.'}
        </div>
      )}

      {/* Live OHLCV + MA Readout Strip */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/50">
          <span className="text-slate-500">{activeCandle.date}</span>
          <span>시 {formatPrice(activeCandle.open)}</span>
          <span>고 {formatPrice(activeCandle.high)}</span>
          <span>저 {formatPrice(activeCandle.low)}</span>
          <span className={chgPct >= 0 ? palette.upTextClass : palette.downTextClass}>
            종 {formatPrice(activeCandle.close)} ({chgPct >= 0 ? '+' : ''}
            {chgPct.toFixed(2)}%)
          </span>
          <span>거래 {formatVolume(activeCandle.volume)}</span>
          {showMA && (
            <span className="hidden md:inline-flex items-center gap-2 ml-auto">
              <span style={{ color: MA_COLORS.ma5 }}>
                MA5 {series.ma5[activeIdx] ? formatPrice(series.ma5[activeIdx]!) : '-'}
              </span>
              <span style={{ color: MA_COLORS.ma20 }}>
                MA20 {series.ma20[activeIdx] ? formatPrice(series.ma20[activeIdx]!) : '-'}
              </span>
              <span style={{ color: MA_COLORS.ma60 }}>
                MA60 {series.ma60[activeIdx] ? formatPrice(series.ma60[activeIdx]!) : '-'}
              </span>
              <span style={{ color: MA_COLORS.ma120 }}>
                MA120 {series.ma120[activeIdx] ? formatPrice(series.ma120[activeIdx]!) : '-'}
              </span>
            </span>
          )}
        </div>
      )}

      {/* Main Canvas Viewport */}
      <div ref={containerRef} className="relative w-full select-none">
        <canvas
          ref={canvasRef}
          style={{ width: size.width, height: size.height }}
          className={`block w-full ${tool === 'cursor' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            dragRef.current.active = false;
            setCursorPos(null);
            setHoverIdx(null);
          }}
          onWheel={handleWheel}
        />
      </div>
    </div>
  );
};
