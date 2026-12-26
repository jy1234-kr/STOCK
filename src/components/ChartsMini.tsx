import React from 'react';
import { EquityPoint } from '../types';
import { formatCompactKRW, formatPercent } from '../engine/marketRules';

interface SparklineProps {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({ values, color, width = 64, height = 22 }) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - 2 - ((v - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} className="shrink-0 overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" points={points} />
    </svg>
  );
};

interface EquityCurveChartProps {
  history: EquityPoint[];
  initialCapital: number;
  dark: boolean;
  upColor: string;
  downColor: string;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  history,
  initialCapital,
  dark,
  upColor,
  downColor,
}) => {
  const width = 760;
  const height = 240;
  const padL = 68;
  const padR = 16;
  const padT = 20;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  if (history.length < 2) {
    return (
      <div className="h-[240px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        시뮬레이션 날짜를 진행하면 자산 수익률 곡선과 K-INDEX 벤치마크 비교가 표시됩니다.
      </div>
    );
  }

  const baseIdx = history[0].benchmarkIndex || 1;
  const equityVals = history.map((h) => h.totalEquity);
  const benchVals = history.map((h) => initialCapital * (h.benchmarkIndex / baseIdx));
  const allVals = [...equityVals, ...benchVals, initialCapital];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padVal = (rawMax - rawMin || initialCapital * 0.02) * 0.14;
  const minVal = rawMin - padVal;
  const maxVal = rawMax + padVal;
  const span = maxVal - minVal || 1;

  const toX = (i: number) => padL + (i / (history.length - 1)) * plotW;
  const toY = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;

  const lastEquity = equityVals[equityVals.length - 1];
  const lastBench = benchVals[benchVals.length - 1];
  const lineColor = lastEquity >= initialCapital ? upColor : downColor;

  const equityPath = equityVals.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
  const benchPath = benchVals.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
  const areaPath = `${equityPath} L${toX(history.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL},${(padT + plotH).toFixed(1)} Z`;

  const gridTicks = 4;
  const gridColor = dark ? '#1E293B' : '#E2E8F0';
  const textColor = dark ? '#94A3B8' : '#64748B';

  return (
    <div className="w-full">
      <div className="flex items-center justify-end gap-4 mb-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-0.5" style={{ backgroundColor: lineColor }} />
          내 총자산 ({formatPercent(((lastEquity - initialCapital) / initialCapital) * 100)})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-0.5 border-t border-dashed border-slate-400" />
          K-INDEX 환산 ({formatPercent(((lastBench - initialCapital) / initialCapital) * 100)})
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[220px] sm:h-[240px]">
        {Array.from({ length: gridTicks + 1 }).map((_, idx) => {
          const val = minVal + (span * idx) / gridTicks;
          const y = toY(val);
          return (
            <g key={idx}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke={gridColor} strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill={textColor} fontSize={10} fontFamily="JetBrains Mono, monospace">
                {formatCompactKRW(val)}
              </text>
            </g>
          );
        })}
        {/* Initial capital baseline */}
        <line
          x1={padL}
          x2={width - padR}
          y1={toY(initialCapital)}
          y2={toY(initialCapital)}
          stroke={dark ? '#475569' : '#94A3B8'}
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        <path d={areaPath} fill={lineColor} opacity={0.1} />
        <path d={benchPath} fill="none" stroke={dark ? '#64748B' : '#94A3B8'} strokeWidth={1.5} strokeDasharray="4 3" />
        <path d={equityPath} fill="none" stroke={lineColor} strokeWidth={2} strokeLinejoin="round" />
        {/* Date labels */}
        <text x={padL} y={height - 8} fill={textColor} fontSize={10} fontFamily="JetBrains Mono, monospace">
          {history[0].date}
        </text>
        <text x={width - padR} y={height - 8} textAnchor="end" fill={textColor} fontSize={10} fontFamily="JetBrains Mono, monospace">
          {history[history.length - 1].date}
        </text>
      </svg>
    </div>
  );
};
