import React, { useMemo, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { ColorScheme, Position, Sector, StockState } from '../types';
import { formatPercent, formatPrice } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';
import { Sparkline } from './ChartsMini';

interface WatchlistProps {
  stocks: StockState[];
  selectedSymbol: string;
  onSelect: (symbol: string) => void;
  positions: Record<string, Position>;
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

const SECTORS: ('전체' | '보유' | '관심' | Sector)[] = [
  '전체',
  '보유',
  '관심',
  '반도체',
  '2차전지',
  '바이오',
  '자동차',
  '플랫폼',
  '금융',
  '방산/조선',
  '소비재',
  '에너지',
  'ETF',
];

export const Watchlist: React.FC<WatchlistProps> = ({
  stocks,
  selectedSymbol,
  onSelect,
  positions,
  watchlist,
  onToggleWatchlist,
  colorScheme,
  dark,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'전체' | '보유' | '관심' | Sector>('전체');
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stocks.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.symbol.includes(q) && !s.sector.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === '전체') return true;
      if (filter === '관심') return watchlist.includes(s.symbol);
      if (filter === '보유') {
        const p = positions[s.symbol];
        return !!p && (p.spotQty > 0 || p.marginQty > 0 || p.shortQty > 0);
      }
      return s.sector === filter;
    });
  }, [stocks, query, filter, positions, watchlist]);

  return (
    <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col max-h-[calc(100vh-148px)] lg:sticky lg:top-[120px]">
      {/* Search input */}
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="종목명 · 코드 검색"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        {/* Sector Filter */}
        <div className="flex items-center gap-1 mt-2 overflow-x-auto pb-0.5">
          {SECTORS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setFilter(sec)}
              className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                filter === sec
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Column Headers */}
      <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/80">
        <span>종목 ({filtered.length})</span>
        <span>현재가 / 등락률</span>
      </div>

      {/* Stock List */}
      <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            조건에 맞는 종목이 없습니다.
          </div>
        ) : (
          filtered.map((stock) => {
            const pct = stock.prevClose > 0 ? ((stock.price - stock.prevClose) / stock.prevClose) * 100 : 0;
            const isUp = pct > 0;
            const isDown = pct < 0;
            const selected = stock.symbol === selectedSymbol;
            const pos = positions[stock.symbol];
            const hasPos = pos && (pos.spotQty > 0 || pos.marginQty > 0 || pos.shortQty > 0);
            const isWatched = watchlist.includes(stock.symbol);
            const sparkVals = stock.candles.slice(-24).map((c) => c.close);

            return (
              <div
                key={stock.symbol}
                onClick={() => onSelect(stock.symbol)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(stock.symbol);
                  }
                }}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                  selected
                    ? 'bg-slate-100 dark:bg-slate-800/90'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={isWatched ? '관심종목 해제' : '관심종목 추가'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatchlist(stock.symbol);
                      }}
                      className="text-slate-300 dark:text-slate-600 hover:text-amber-500 shrink-0"
                    >
                      <Star className={`w-3 h-3 ${isWatched ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                    <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {stock.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pl-4 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{stock.symbol}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{stock.sector}</span>
                    {hasPos && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-600 dark:text-amber-400 font-medium whitespace-nowrap">보유</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="hidden xl:block shrink-0">
                  <Sparkline
                    values={sparkVals}
                    color={isUp ? palette.upHex : isDown ? palette.downHex : '#64748B'}
                    width={46}
                    height={20}
                  />
                </div>

                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                    {formatPrice(stock.price)}
                  </div>
                  <div
                    className={`text-[11px] font-medium ${
                      isUp ? palette.upTextClass : isDown ? palette.downTextClass : palette.flatTextClass
                    }`}
                  >
                    {formatPercent(pct)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
