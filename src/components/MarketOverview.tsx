import React, { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { ColorScheme, MacroState, Sector, StockState } from '../types';
import { formatCompactKRW, formatPercent, formatPrice } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';

interface MarketOverviewProps {
  stocks: StockState[];
  macro: MacroState;
  onSelectStock: (symbol: string) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

type SortKey = 'marketCap' | 'changePct' | 'price' | 'valueTraded' | 'per' | 'pbr' | 'roe' | 'dividendYield';

export const MarketOverview: React.FC<MarketOverviewProps> = ({
  stocks,
  macro,
  onSelectStock,
  colorScheme,
  dark,
}) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);
  const [sortKey, setSortKey] = useState<SortKey>('marketCap');
  const [sortDesc, setSortDesc] = useState(true);
  const [sectorFilter, setSectorFilter] = useState<'전체' | Sector>('전체');

  const enriched = useMemo(() => {
    return stocks.map((s) => {
      const marketCap = s.price * s.fundamentals.sharesOutstanding;
      const changePct = s.prevClose > 0 ? ((s.price - s.prevClose) / s.prevClose) * 100 : 0;
      const per = s.fundamentals.eps > 0 ? s.price / s.fundamentals.eps : 0;
      const pbr = s.fundamentals.bps > 0 ? s.price / s.fundamentals.bps : 0;
      return { stock: s, marketCap, changePct, per, pbr };
    });
  }, [stocks]);

  const sectorStats = useMemo(() => {
    const map = new Map<Sector, { cap: number; weightedRet: number; count: number }>();
    for (const item of enriched) {
      if (item.stock.fundamentals.isEtf) continue;
      const cur = map.get(item.stock.sector) ?? { cap: 0, weightedRet: 0, count: 0 };
      cur.cap += item.marketCap;
      cur.weightedRet += item.marketCap * item.changePct;
      cur.count += 1;
      map.set(item.stock.sector, cur);
    }
    return Array.from(map.entries())
      .map(([sector, d]) => ({
        sector,
        cap: d.cap,
        avgPct: d.cap > 0 ? d.weightedRet / d.cap : 0,
        count: d.count,
      }))
      .sort((a, b) => b.avgPct - a.avgPct);
  }, [enriched]);

  const sorted = useMemo(() => {
    const filtered = enriched.filter((x) => sectorFilter === '전체' || x.stock.sector === sectorFilter);
    return [...filtered].sort((a, b) => {
      const getVal = (item: typeof a) => {
        switch (sortKey) {
          case 'marketCap':
            return item.marketCap;
          case 'changePct':
            return item.changePct;
          case 'price':
            return item.stock.price;
          case 'valueTraded':
            return item.stock.valueTraded;
          case 'per':
            return item.per || 9999;
          case 'pbr':
            return item.pbr || 9999;
          case 'roe':
            return item.stock.fundamentals.roe;
          case 'dividendYield':
            return item.stock.fundamentals.dividendYield;
        }
      };
      return sortDesc ? getVal(b) - getVal(a) : getVal(a) - getVal(b);
    });
  }, [enriched, sectorFilter, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((v) => !v);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  const indexPct = macro.indexPrevClose > 0 ? ((macro.indexValue - macro.indexPrevClose) / macro.indexPrevClose) * 100 : 0;
  const advancers = enriched.filter((e) => !e.stock.fundamentals.isEtf && e.changePct > 0).length;
  const decliners = enriched.filter((e) => !e.stock.fundamentals.isEtf && e.changePct < 0).length;

  return (
    <div className="space-y-6">
      {/* Summary Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">K-INDEX 종합지수</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {macro.indexValue.toFixed(2)}
          </div>
          <div className={`mt-0.5 text-xs font-mono tabular-nums ${indexPct >= 0 ? palette.upTextClass : palette.downTextClass}`}>
            {formatPercent(indexPct)} 전일 대비
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">시장 등락 종목수</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            <span className={palette.upTextClass}>상승 {advancers}</span>
            <span className="mx-2 text-slate-300 dark:text-slate-700">/</span>
            <span className={palette.downTextClass}>하락 {decliners}</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">ETF 제외 상장기업 기준</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">현재 시장 국면</div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100">{macro.regime}</div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            변동성 지수(VIX) {macro.vix.toFixed(1)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">기준금리 / 원·달러</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {macro.baseRate.toFixed(2)}%
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            USD/KRW {macro.usdKrw.toFixed(1)}원
          </div>
        </div>
      </section>

      {/* Sector Heatmap */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">업종별 시가총액 가중 등락 히트맵</h2>
          <button
            type="button"
            onClick={() => setSectorFilter('전체')}
            className={`text-xs ${
              sectorFilter === '전체' ? 'text-slate-900 dark:text-white font-semibold' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            전체 업종 보기
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {sectorStats.map((sec) => {
            const up = sec.avgPct >= 0;
            const intensity = Math.min(0.85, Math.max(0.12, Math.abs(sec.avgPct) / 3.5));
            const bgColor =
              colorScheme === 'kr'
                ? up
                  ? `rgba(220, 38, 38, ${intensity * 0.35})`
                  : `rgba(37, 99, 235, ${intensity * 0.35})`
                : up
                  ? `rgba(5, 150, 105, ${intensity * 0.35})`
                  : `rgba(220, 38, 38, ${intensity * 0.35})`;
            const selected = sectorFilter === sec.sector;
            return (
              <button
                key={sec.sector}
                type="button"
                onClick={() => setSectorFilter((prev) => (prev === sec.sector ? '전체' : sec.sector))}
                style={{ backgroundColor: bgColor }}
                className={`p-3 rounded-md text-left border transition-all ${
                  selected
                    ? 'border-slate-900 dark:border-slate-100 ring-1 ring-slate-900 dark:ring-slate-100'
                    : 'border-slate-200/80 dark:border-slate-700/80 hover:border-slate-400 dark:hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span>{sec.sector}</span>
                  <span className="text-[11px] font-normal text-slate-600 dark:text-slate-300">{sec.count}종목</span>
                </div>
                <div className={`mt-1 text-base font-bold font-mono tabular-nums ${up ? palette.upTextClass : palette.downTextClass}`}>
                  {formatPercent(sec.avgPct)}
                </div>
                <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  시총 {formatCompactKRW(sec.cap)}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Screener Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            전 종목 스크리너 {sectorFilter !== '전체' ? `· ${sectorFilter}` : ''}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">행 클릭 시 차트 및 주문 화면으로 이동</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                <th className="text-left py-2.5 px-4 font-medium whitespace-nowrap">종목명</th>
                <th className="text-left py-2.5 px-3 font-medium whitespace-nowrap">업종</th>
                {([
                  ['price', '현재가'],
                  ['changePct', '등락률'],
                  ['marketCap', '시가총액'],
                  ['valueTraded', '거래대금'],
                  ['per', 'PER'],
                  ['pbr', 'PBR'],
                  ['roe', 'ROE'],
                  ['dividendYield', '배당률'],
                ] as [SortKey, string][]).map(([key, label]) => (
                  <th key={key} className="text-right py-2.5 px-3 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      {label}
                      <ArrowUpDown className={`w-3 h-3 ${sortKey === key ? 'opacity-100' : 'opacity-35'}`} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
              {sorted.map(({ stock, marketCap, changePct, per, pbr }) => (
                <tr
                  key={stock.symbol}
                  onClick={() => onSelectStock(stock.symbol)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 font-sans">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{stock.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{stock.symbol}</div>
                  </td>
                  <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {stock.sector}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatPrice(stock.price)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${
                      changePct > 0 ? palette.upTextClass : changePct < 0 ? palette.downTextClass : palette.flatTextClass
                    }`}
                  >
                    {formatPercent(changePct)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatCompactKRW(marketCap)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatCompactKRW(stock.valueTraded)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {per > 0 ? `${per.toFixed(1)}x` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {pbr > 0 ? `${pbr.toFixed(2)}x` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {stock.fundamentals.roe > 0 ? `${stock.fundamentals.roe.toFixed(1)}%` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {stock.fundamentals.dividendYield > 0 ? `${stock.fundamentals.dividendYield.toFixed(1)}%` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
