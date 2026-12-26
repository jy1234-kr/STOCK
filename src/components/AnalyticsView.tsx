import React, { useMemo } from 'react';
import { ColorScheme, GameState } from '../types';
import { analyzeTechnicals } from '../engine/indicators';
import { formatCompactKRW, formatKRW, formatPercent, formatPrice } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';

interface AnalyticsViewProps {
  state: GameState;
  onSelectStock: (symbol: string) => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ state, onSelectStock, colorScheme, dark }) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);

  const stats = useMemo(() => {
    const closingTrades = state.portfolio.trades.filter(
      (t) => t.side === 'sell' || t.side === 'margin_sell' || t.side === 'cover' || t.side === 'margin_call'
    );
    const wins = closingTrades.filter((t) => t.realizedPnL > 0);
    const losses = closingTrades.filter((t) => t.realizedPnL < 0);
    const winRate = closingTrades.length > 0 ? (wins.length / closingTrades.length) * 100 : 0;
    const grossWin = wins.reduce((a, t) => a + t.realizedPnL, 0);
    const grossLoss = Math.abs(losses.reduce((a, t) => a + t.realizedPnL, 0));
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;

    // Simple daily Sharpe estimate from equityHistory
    const hist = state.portfolio.equityHistory;
    const rets: number[] = [];
    for (let i = 1; i < hist.length; i++) {
      if (hist[i - 1].totalEquity > 0) {
        rets.push((hist[i].totalEquity - hist[i - 1].totalEquity) / hist[i - 1].totalEquity);
      }
    }
    let sharpe = 0;
    if (rets.length >= 3) {
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length;
      const sd = Math.sqrt(variance);
      const rfDaily = state.macro.baseRate / 100 / 252;
      if (sd > 0) sharpe = ((mean - rfDaily) / sd) * Math.sqrt(252);
    }

    // By symbol contribution
    const bySym = new Map<string, { name: string; pnl: number; count: number }>();
    for (const t of state.portfolio.trades) {
      if (t.realizedPnL === 0) continue;
      const cur = bySym.get(t.symbol) ?? { name: t.name, pnl: 0, count: 0 };
      cur.pnl += t.realizedPnL;
      cur.count += 1;
      bySym.set(t.symbol, cur);
    }
    const contributions = Array.from(bySym.entries())
      .map(([symbol, v]) => ({ symbol, ...v }))
      .sort((a, b) => b.pnl - a.pnl);

    return {
      totalClosing: closingTrades.length,
      winCount: wins.length,
      lossCount: losses.length,
      winRate,
      profitFactor,
      sharpe,
      contributions,
    };
  }, [state.portfolio, state.macro.baseRate]);

  const scanner = useMemo(() => {
    return state.stocks.map((stock) => {
      const tech = analyzeTechnicals(stock.candles);
      return { stock, tech };
    });
  }, [state.stocks]);

  return (
    <div className="space-y-6">
      {/* Quant Performance KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">청산 매매 승률</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalClosing > 0 ? `${stats.winRate.toFixed(1)}%` : '-'}
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {stats.winCount}승 {stats.lossCount}패 (총 {stats.totalClosing}회)
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">손익비 (Profit Factor)</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalClosing > 0 ? (stats.profitFactor >= 99 ? '∞' : stats.profitFactor.toFixed(2)) : '-'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">총 이익 / 총 손실 비율</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">최대 낙폭 (MDD)</div>
          <div className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${palette.downTextClass}`}>
            -{state.portfolio.maxDrawdownPct.toFixed(2)}%
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            최고 자산 {formatCompactKRW(state.portfolio.peakEquity)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">샤프 지수 (연환산 추정)</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {state.portfolio.equityHistory.length >= 4 ? stats.sharpe.toFixed(2) : '-'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">무위험 기준금리 반영</div>
        </div>
      </section>

      {/* Realized PnL Contribution */}
      {stats.contributions.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">종목별 실현손익·배당 기여도</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.contributions.map((c) => (
              <div
                key={c.symbol}
                className="flex items-center justify-between py-2 px-3 rounded border border-slate-100 dark:border-slate-800 text-xs"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectStock(c.symbol)}
                    className="font-semibold text-slate-900 dark:text-slate-100 hover:underline"
                  >
                    {c.name}
                  </button>
                  <div className="text-[11px] text-slate-500">{c.count}건 정산</div>
                </div>
                <span className={`font-mono font-semibold tabular-nums ${c.pnl >= 0 ? palette.upTextClass : palette.downTextClass}`}>
                  {formatKRW(c.pnl, true)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Full Technical Indicator Screener */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">전 종목 기술적 지표 스캐너</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">일봉 기준 실시간 계산 · 행 클릭 시 차트 이동</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                <th className="text-left py-2.5 px-4 font-medium">종목명</th>
                <th className="text-right py-2.5 px-3 font-medium">현재가</th>
                <th className="text-right py-2.5 px-3 font-medium">RSI(14)</th>
                <th className="text-left py-2.5 px-3 font-medium">MACD 신호</th>
                <th className="text-left py-2.5 px-3 font-medium">이평선 배열</th>
                <th className="text-right py-2.5 px-3 font-medium">20일 이격도</th>
                <th className="text-left py-2.5 px-3 font-medium">볼린저 위치</th>
                <th className="text-left py-2.5 px-4 font-medium">기술적 신호</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
              {scanner.map(({ stock, tech }) => {
                const verdictClass =
                  tech.score >= 1
                    ? palette.upTextClass
                    : tech.score <= -1
                      ? palette.downTextClass
                      : 'text-slate-500 dark:text-slate-400';
                return (
                  <tr
                    key={stock.symbol}
                    onClick={() => onSelectStock(stock.symbol)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-sans">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{stock.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{stock.symbol}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatPrice(stock.price)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        tech.rsi !== null && tech.rsi >= 70
                          ? palette.upTextClass
                          : tech.rsi !== null && tech.rsi <= 30
                            ? palette.downTextClass
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {tech.rsi !== null ? tech.rsi.toFixed(1) : '-'}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {tech.macdSignal}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {tech.maAlignment}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                      {tech.disparity20 !== null ? `${tech.disparity20.toFixed(1)}%` : '-'}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {tech.bbPosition}
                    </td>
                    <td className={`py-2.5 px-4 font-sans font-semibold whitespace-nowrap ${verdictClass}`}>
                      {tech.verdict}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
