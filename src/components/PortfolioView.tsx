import React, { useMemo } from 'react';
import { Download, RotateCcw, Trophy } from 'lucide-react';
import { ColorScheme, GameState } from '../types';
import {
  formatCompactKRW,
  formatKRW,
  formatPercent,
  formatPrice,
  getMarginCollateralRatio,
} from '../engine/marketRules';
import { PortfolioMetrics } from '../engine/simulation';
import { getMarketPalette } from '../utils/marketColors';
import { EquityCurveChart } from './ChartsMini';

interface PortfolioViewProps {
  state: GameState;
  metrics: PortfolioMetrics;
  onSelectStock: (symbol: string) => void;
  onClosePosition: (symbol: string, mode: 'spot' | 'margin' | 'short') => void;
  onCancelOrder: (orderId: string) => void;
  onNewGame: (difficulty: '소액' | '기본' | '기관') => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  state,
  metrics,
  onSelectStock,
  onClosePosition,
  onCancelOrder,
  onNewGame,
  colorScheme,
  dark,
}) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);
  const stockMap = useMemo(() => new Map(state.stocks.map((s) => [s.symbol, s])), [state.stocks]);

  const activePositions = useMemo(() => {
    const rows: {
      symbol: string;
      name: string;
      sector: string;
      mode: 'spot' | 'margin' | 'short';
      modeLabel: string;
      qty: number;
      avgPrice: number;
      curPrice: number;
      marketValue: number;
      pnl: number;
      pnlPct: number;
      extra?: string;
    }[] = [];

    for (const pos of Object.values(state.portfolio.positions)) {
      const stock = stockMap.get(pos.symbol);
      if (!stock) continue;
      if (pos.spotQty > 0) {
        const pnl = (stock.price - pos.spotAvgPrice) * pos.spotQty;
        rows.push({
          symbol: pos.symbol,
          name: stock.name,
          sector: stock.sector,
          mode: 'spot',
          modeLabel: '현물',
          qty: pos.spotQty,
          avgPrice: pos.spotAvgPrice,
          curPrice: stock.price,
          marketValue: pos.spotQty * stock.price,
          pnl,
          pnlPct: ((stock.price - pos.spotAvgPrice) / pos.spotAvgPrice) * 100,
        });
      }
      if (pos.marginQty > 0) {
        const pnl = (stock.price - pos.marginAvgPrice) * pos.marginQty;
        const ratio = getMarginCollateralRatio(pos, stock.price);
        rows.push({
          symbol: pos.symbol,
          name: stock.name,
          sector: stock.sector,
          mode: 'margin',
          modeLabel: '신용',
          qty: pos.marginQty,
          avgPrice: pos.marginAvgPrice,
          curPrice: stock.price,
          marketValue: pos.marginQty * stock.price,
          pnl,
          pnlPct: ((stock.price - pos.marginAvgPrice) / pos.marginAvgPrice) * 100,
          extra: `담보 ${ratio !== null ? `${ratio.toFixed(0)}%` : '-'}`,
        });
      }
      if (pos.shortQty > 0) {
        const pnl = (pos.shortAvgPrice - stock.price) * pos.shortQty;
        rows.push({
          symbol: pos.symbol,
          name: stock.name,
          sector: stock.sector,
          mode: 'short',
          modeLabel: '공매도',
          qty: pos.shortQty,
          avgPrice: pos.shortAvgPrice,
          curPrice: stock.price,
          marketValue: pos.shortQty * stock.price,
          pnl,
          pnlPct: ((pos.shortAvgPrice - stock.price) / pos.shortAvgPrice) * 100,
          extra: `증거금 ${formatCompactKRW(pos.shortCollateral)}`,
        });
      }
    }
    return rows;
  }, [state.portfolio.positions, stockMap]);

  const sectorBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const r of activePositions) {
      if (r.mode === 'short') continue;
      map.set(r.sector, (map.get(r.sector) ?? 0) + r.marketValue);
      total += r.marketValue;
    }
    return Array.from(map.entries())
      .map(([sector, value]) => ({ sector, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [activePositions]);

  const exportCsv = () => {
    const header = '날짜,종목코드,종목명,구분,유형,가격,수량,거래대금,수수료,세금,실현손익,비고\n';
    const body = state.portfolio.trades
      .map(
        (t) =>
          `${t.date},${t.symbol},${t.name},${t.side},${t.orderType},${t.price},${t.qty},${t.grossAmount},${t.fee},${t.tax},${Math.round(t.realizedPnL)},${t.reason ?? ''}`
      )
      .join('\n');
    const blob = new Blob([`\uFEFF${header}${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cosmos_trades_${state.date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sideLabel = (side: string) => {
    switch (side) {
      case 'buy':
        return '현물 매수';
      case 'sell':
        return '현물 매도';
      case 'margin_buy':
        return '신용 매수';
      case 'margin_sell':
        return '신용 상환';
      case 'short':
        return '공매도';
      case 'cover':
        return '숏커버';
      case 'margin_call':
        return '반대매매';
      case 'dividend':
        return '배당 입금';
      default:
        return side;
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">총 평가 순자산</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatKRW(metrics.totalEquity)}
          </div>
          <div
            className={`mt-0.5 text-xs font-mono tabular-nums ${
              metrics.totalReturnWon >= 0 ? palette.upTextClass : palette.downTextClass
            }`}
          >
            {formatKRW(metrics.totalReturnWon, true)} ({formatPercent(metrics.totalReturnPct)})
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">주문가능 예수금</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatKRW(metrics.availableCash)}
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            총 현금 {formatCompactKRW(metrics.cash)} · 예약 {formatCompactKRW(metrics.reservedOrderCash)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">평가손익 / 실현손익</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              metrics.totalUnrealizedPnL >= 0 ? palette.upTextClass : palette.downTextClass
            }`}
          >
            {formatKRW(metrics.totalUnrealizedPnL, true)}
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            실현 {formatCompactKRW(state.portfolio.realizedPnL)} · 배당 {formatCompactKRW(state.portfolio.totalDividendsReceived)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">신용 융자 / 누적 비용</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCompactKRW(metrics.marginDebt)}
          </div>
          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            수수료·세금·이자{' '}
            {formatCompactKRW(
              state.portfolio.totalFeesPaid + state.portfolio.totalTaxesPaid + state.portfolio.totalInterestPaid
            )}
          </div>
        </div>
      </section>

      {/* Equity Curve + Sector Allocation */}
      <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">자산 추이 및 벤치마크 비교</h2>
          <EquityCurveChart
            history={state.portfolio.equityHistory}
            initialCapital={state.portfolio.initialCapital}
            dark={dark}
            upColor={palette.upHex}
            downColor={palette.downHex}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">롱 포지션 섹터 비중</h2>
            {sectorBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                보유 중인 현물·신용 주식이 없습니다.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sectorBreakdown.map((item) => (
                  <div key={item.sector}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">{item.sector}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {item.pct.toFixed(1)}% ({formatCompactKRW(item.value)})
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-800 dark:bg-slate-200 rounded-full" style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-500 dark:text-slate-400">새 계좌로 초기화 ({state.difficultyLabel})</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['소액', '기본', '기관'] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onNewGame(diff)}
                  className="inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  {diff === '소액' ? '1천만' : diff === '기본' ? '1억' : '10억'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Active Positions Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">보유 포지션 ({activePositions.length})</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            시장 노출도 {metrics.investedRatioPct.toFixed(1)}% · 레버리지 {metrics.leverageRatioPct.toFixed(1)}%
          </span>
        </div>
        {activePositions.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            아직 보유 중인 종목이 없습니다. 거래소 탭에서 주문을 실행해보세요.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                  <th className="text-left py-2.5 px-4 font-medium">종목</th>
                  <th className="text-left py-2.5 px-3 font-medium">구분</th>
                  <th className="text-right py-2.5 px-3 font-medium">수량</th>
                  <th className="text-right py-2.5 px-3 font-medium">평균단가</th>
                  <th className="text-right py-2.5 px-3 font-medium">현재가</th>
                  <th className="text-right py-2.5 px-3 font-medium">평가손익</th>
                  <th className="text-right py-2.5 px-3 font-medium">수익률</th>
                  <th className="text-right py-2.5 px-4 font-medium">청산</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {activePositions.map((row) => (
                  <tr key={`${row.symbol}_${row.mode}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectStock(row.symbol)}
                        className="font-semibold text-slate-900 dark:text-slate-100 hover:underline text-left"
                      >
                        {row.name}
                      </button>
                      <div className="text-[11px] font-mono text-slate-500">{row.symbol}</div>
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                      <div>{row.modeLabel}</div>
                      {row.extra && <div className="text-[11px] text-slate-500 font-mono">{row.extra}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right">{row.qty.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right">{formatPrice(row.avgPrice)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatPrice(row.curPrice)}</td>
                    <td className={`py-2.5 px-3 text-right font-semibold ${row.pnl >= 0 ? palette.upTextClass : palette.downTextClass}`}>
                      {formatKRW(row.pnl, true)}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-semibold ${row.pnlPct >= 0 ? palette.upTextClass : palette.downTextClass}`}>
                      {formatPercent(row.pnlPct)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onClosePosition(row.symbol, row.mode)}
                        className="px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {row.mode === 'short' ? '숏커버' : row.mode === 'margin' ? '상환매도' : '전량매도'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pending Orders */}
      {state.portfolio.pendingOrders.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
            미체결 예약 주문 ({state.portfolio.pendingOrders.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {state.portfolio.pendingOrders.map((po) => {
              const s = stockMap.get(po.symbol);
              return (
                <div key={po.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{s?.name ?? po.symbol}</span>
                    <span className="text-slate-400">·</span>
                    <span>{sideLabel(po.side)}</span>
                    <span className="text-slate-400">·</span>
                    <span>{po.orderType === 'stop' ? '조건부 스탑' : '지정가'}</span>
                    <span className="font-mono font-medium">
                      {formatPrice(po.price)}원 × {po.qty.toLocaleString()}주
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCancelOrder(po.id)}
                    className="px-2.5 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                  >
                    주문 취소
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Achievements */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            투자 업적 ({state.portfolio.achievements.filter((a) => a.unlockedAtDay !== null).length}/
            {state.portfolio.achievements.length})
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {state.portfolio.achievements.map((a) => {
            const done = a.unlockedAtDay !== null;
            return (
              <div
                key={a.id}
                className={`p-3 rounded-md border ${
                  done
                    ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{a.title}</div>
                <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{a.description}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trade Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">체결 및 배당 내역</h2>
          {state.portfolio.trades.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV 내보내기
            </button>
          )}
        </div>
        {state.portfolio.trades.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            거래 내역이 아직 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                  <th className="text-left py-2 px-4 font-medium">일자</th>
                  <th className="text-left py-2 px-3 font-medium">종목</th>
                  <th className="text-left py-2 px-3 font-medium">구분</th>
                  <th className="text-right py-2 px-3 font-medium">가격</th>
                  <th className="text-right py-2 px-3 font-medium">수량</th>
                  <th className="text-right py-2 px-3 font-medium">수수료·세금</th>
                  <th className="text-right py-2 px-4 font-medium">실현손익</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {state.portfolio.trades.slice(0, 50).map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 px-4 text-slate-500 whitespace-nowrap">{t.date}</td>
                    <td className="py-2 px-3 font-sans font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {t.name}
                    </td>
                    <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {sideLabel(t.side)}
                    </td>
                    <td className="py-2 px-3 text-right">{formatPrice(t.price)}</td>
                    <td className="py-2 px-3 text-right">{t.qty.toLocaleString()}</td>
                    <td className="py-2 px-3 text-right text-slate-500">{formatKRW(t.fee + t.tax)}</td>
                    <td
                      className={`py-2 px-4 text-right font-semibold ${
                        t.realizedPnL > 0 ? palette.upTextClass : t.realizedPnL < 0 ? palette.downTextClass : 'text-slate-400'
                      }`}
                    >
                      {t.realizedPnL === 0 ? '-' : formatKRW(t.realizedPnL, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
