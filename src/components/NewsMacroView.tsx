import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { ColorScheme, GameState, NewsCategory } from '../types';
import { formatPercent } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';
import { Sparkline } from './ChartsMini';

interface NewsMacroViewProps {
  state: GameState;
  onSelectStock: (symbol: string) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

const CATEGORIES: ('전체' | NewsCategory)[] = ['전체', '거시경제', '실적', '공시', '업종', '수급'];

export const NewsMacroView: React.FC<NewsMacroViewProps> = ({ state, onSelectStock, colorScheme, dark }) => {
  const [cat, setCat] = useState<'전체' | NewsCategory>('전체');
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);
  const { macro, news, stocks } = state;
  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);

  const filteredNews = useMemo(
    () => news.filter((n) => cat === '전체' || n.category === cat),
    [news, cat]
  );

  // Upcoming calendar events
  const calendar = useMemo(() => {
    const events: { day: number; dDay: number; label: string; kind: string; symbol?: string }[] = [
      {
        day: macro.nextMpcDay,
        dDay: Math.max(0, macro.nextMpcDay - state.dayIndex),
        label: '한국은행 금융통화위원회 (기준금리 결정)',
        kind: '거시경제',
      },
    ];
    for (const s of stocks) {
      if (s.fundamentals.isEtf) continue;
      events.push({
        day: s.nextEarningsDay,
        dDay: Math.max(0, s.nextEarningsDay - state.dayIndex),
        label: `${s.name} 분기 실적 발표`,
        kind: '실적',
        symbol: s.symbol,
      });
      if (s.fundamentals.dividendYield > 0) {
        events.push({
          day: s.nextDividendDay,
          dDay: Math.max(0, s.nextDividendDay - state.dayIndex),
          label: `${s.name} 분기 배당 지급 (연 ${s.fundamentals.dividendYield.toFixed(1)}%)`,
          kind: '배당',
          symbol: s.symbol,
        });
      }
    }
    return events.sort((a, b) => a.dDay - b.dDay).slice(0, 10);
  }, [macro.nextMpcDay, stocks, state.dayIndex]);

  const indexVals = macro.history.map((h) => h.index);
  const fxVals = macro.history.map((h) => h.usdKrw);
  const bondVals = macro.history.map((h) => h.bond10y);
  const vixVals = macro.history.map((h) => h.vix);
  const spread = macro.bond10y - macro.baseRate;

  return (
    <div className="space-y-6">
      {/* Macro Indicator Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">한국 기준금리 / 국고채 10년</span>
          </div>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            <div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {macro.baseRate.toFixed(2)}%
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                10Y {macro.bond10y.toFixed(2)}% · 스프레드 {spread >= 0 ? '+' : ''}
                {spread.toFixed(2)}%p
              </div>
            </div>
            <Sparkline values={bondVals} color="#6366F1" width={64} height={26} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">원/달러 환율 (USD/KRW)</span>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            <div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {macro.usdKrw.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                상승 시 수출주 우호 / 유틸리티 부담
              </div>
            </div>
            <Sparkline values={fxVals} color="#0EA5E9" width={64} height={26} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">변동성 지수 (VIX)</span>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            <div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {macro.vix.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                물가 {macro.inflation.toFixed(1)}% · 국면: {macro.regime}
              </div>
            </div>
            <Sparkline values={vixVals} color="#F59E0B" width={64} height={26} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">K-INDEX 추세</span>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            <div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {macro.indexValue.toFixed(2)}
              </div>
              <div
                className={`text-[11px] font-mono tabular-nums ${
                  macro.indexValue >= macro.indexPrevClose ? palette.upTextClass : palette.downTextClass
                }`}
              >
                {formatPercent(
                  macro.indexPrevClose > 0
                    ? ((macro.indexValue - macro.indexPrevClose) / macro.indexPrevClose) * 100
                    : 0
                )}
              </div>
            </div>
            <Sparkline
              values={indexVals}
              color={macro.indexValue >= macro.indexPrevClose ? palette.upHex : palette.downHex}
              width={64}
              height={26}
            />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        {/* News Feed */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">시장 뉴스 및 기업 공시</h2>
            <div className="flex items-center gap-1 overflow-x-auto">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                    cat === c
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredNews.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">해당 분류의 뉴스가 없습니다.</div>
            ) : (
              filteredNews.map((item) => {
                const impText =
                  item.impact === 'positive' ? '호재' : item.impact === 'negative' ? '악재' : '중립';
                const impClass =
                  item.impact === 'positive'
                    ? palette.upTextClass
                    : item.impact === 'negative'
                      ? palette.downTextClass
                      : 'text-slate-500 dark:text-slate-400';

                return (
                  <article key={item.id} className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{item.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${impClass}`}>{impText}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.summary}</p>
                    {item.relatedSymbols.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-slate-400">관련 종목:</span>
                        {item.relatedSymbols.map((sym) => {
                          const s = stockMap.get(sym);
                          if (!s) return null;
                          return (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => onSelectStock(sym)}
                              className="text-slate-800 dark:text-slate-200 underline decoration-slate-300 dark:decoration-slate-600 hover:decoration-slate-900 dark:hover:decoration-slate-100"
                            >
                              {s.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Economic Calendar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CalendarDays className="w-4 h-4 text-slate-500" />
            다가오는 증시 일정
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {calendar.map((ev, i) => (
              <div key={`${ev.label}_${i}`} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{ev.kind}</div>
                  {ev.symbol ? (
                    <button
                      type="button"
                      onClick={() => onSelectStock(ev.symbol!)}
                      className="mt-0.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:underline"
                    >
                      {ev.label}
                    </button>
                  ) : (
                    <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{ev.label}</div>
                  )}
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 tabular-nums">
                  D-{ev.dDay}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
