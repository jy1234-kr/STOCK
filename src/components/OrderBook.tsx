import React, { useMemo } from 'react';
import { ColorScheme, StockState } from '../types';
import { generateOrderBook, generateTradeTape } from '../engine/simulation';
import { formatPercent, formatPrice, formatVolume, getLowerLimit, getUpperLimit } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';

interface OrderBookProps {
  stock: StockState;
  onSelectPrice: (price: number) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

export const OrderBook: React.FC<OrderBookProps> = ({ stock, onSelectPrice, colorScheme, dark }) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);
  const book = useMemo(() => generateOrderBook(stock), [stock]);
  const tape = useMemo(() => generateTradeTape(stock), [stock]);

  const maxAskQty = Math.max(...book.asks.map((a) => a.qty), 1);
  const maxBidQty = Math.max(...book.bids.map((b) => b.qty), 1);
  const maxRowQty = Math.max(maxAskQty, maxBidQty);
  const upper = getUpperLimit(stock.prevClose);
  const lower = getLowerLimit(stock.prevClose);

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_250px] gap-4">
      {/* 10-Level KRX Order Book */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs">
          <span className="font-semibold text-slate-900 dark:text-slate-100">10단계 호가창</span>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            가격 클릭 시 지정가 자동 입력 · 체결강도{' '}
            <strong className={book.strength >= 100 ? palette.upTextClass : palette.downTextClass}>
              {book.strength.toFixed(1)}%
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-3 px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/80">
          <span className="text-right pr-2">매도잔량</span>
          <span className="text-center">호가 (등락률)</span>
          <span className="text-left pl-2">매수잔량</span>
        </div>

        <div className="divide-y divide-slate-100/80 dark:divide-slate-800/50 font-mono text-xs tabular-nums">
          {book.asks.map((level) => {
            const pct = stock.prevClose > 0 ? ((level.price - stock.prevClose) / stock.prevClose) * 100 : 0;
            const barPct = Math.min(100, (level.qty / maxRowQty) * 100);
            const isCur = level.price === stock.price;
            return (
              <button
                key={`ask_${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price)}
                className="w-full grid grid-cols-3 items-center h-7 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <div className="relative h-full flex items-center justify-end pr-2 overflow-hidden">
                  <div
                    className="absolute right-0 top-0.5 bottom-0.5 rounded-l-xs"
                    style={{ width: `${barPct}%`, backgroundColor: palette.downBg }}
                  />
                  <span className="relative text-slate-700 dark:text-slate-300">{level.qty.toLocaleString()}</span>
                </div>
                <div
                  className={`h-full flex items-center justify-center gap-1 ${
                    isCur ? 'ring-1 ring-inset ring-slate-900 dark:ring-slate-200 font-bold' : 'font-semibold'
                  } ${pct > 0 ? palette.upTextClass : pct < 0 ? palette.downTextClass : 'text-slate-700 dark:text-slate-200'}`}
                >
                  <span>{formatPrice(level.price)}</span>
                  <span className="text-[10px] font-normal opacity-80">{formatPercent(pct, 1)}</span>
                </div>
                <div />
              </button>
            );
          })}

          {book.bids.map((level) => {
            const pct = stock.prevClose > 0 ? ((level.price - stock.prevClose) / stock.prevClose) * 100 : 0;
            const barPct = Math.min(100, (level.qty / maxRowQty) * 100);
            const isCur = level.price === stock.price;
            return (
              <button
                key={`bid_${level.price}`}
                type="button"
                onClick={() => onSelectPrice(level.price)}
                className="w-full grid grid-cols-3 items-center h-7 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <div />
                <div
                  className={`h-full flex items-center justify-center gap-1 ${
                    isCur ? 'ring-1 ring-inset ring-slate-900 dark:ring-slate-200 font-bold' : 'font-semibold'
                  } ${pct > 0 ? palette.upTextClass : pct < 0 ? palette.downTextClass : 'text-slate-700 dark:text-slate-200'}`}
                >
                  <span>{formatPrice(level.price)}</span>
                  <span className="text-[10px] font-normal opacity-80">{formatPercent(pct, 1)}</span>
                </div>
                <div className="relative h-full flex items-center justify-start pl-2 overflow-hidden">
                  <div
                    className="absolute left-0 top-0.5 bottom-0.5 rounded-r-xs"
                    style={{ width: `${barPct}%`, backgroundColor: palette.upBg }}
                  />
                  <span className="relative text-slate-700 dark:text-slate-300">{level.qty.toLocaleString()}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Summary footer */}
        <div className="grid grid-cols-3 items-center px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 font-mono text-[11px] tabular-nums">
          <span className={`text-right pr-2 font-semibold ${palette.downTextClass}`}>
            {formatVolume(book.totalAsk)}
          </span>
          <span className="text-center text-slate-500 dark:text-slate-400">
            상한 {formatPrice(upper)} / 하한 {formatPrice(lower)}
          </span>
          <span className={`text-left pl-2 font-semibold ${palette.upTextClass}`}>
            {formatVolume(book.totalBid)}
          </span>
        </div>
      </div>

      {/* Live Trade Execution Tape */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100">
          실시간 체결 내역
        </div>
        <div className="grid grid-cols-3 px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/80">
          <span>시간</span>
          <span className="text-right">체결가</span>
          <span className="text-right">체결량</span>
        </div>
        <div className="divide-y divide-slate-100/70 dark:divide-slate-800/40 font-mono text-[11px] tabular-nums max-h-[560px] overflow-y-auto">
          {tape.map((entry) => (
            <div key={entry.id} className="grid grid-cols-3 px-3 py-1.5 items-center">
              <span className="text-slate-500 dark:text-slate-400">{entry.time}</span>
              <span className={`text-right font-medium ${entry.side === 'buy' ? palette.upTextClass : palette.downTextClass}`}>
                {formatPrice(entry.price)}
              </span>
              <span className={`text-right ${entry.side === 'buy' ? palette.upTextClass : palette.downTextClass}`}>
                {entry.qty.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
