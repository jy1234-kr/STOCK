import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ColorScheme, OrderSide, OrderType, PendingOrder, Position, StockState } from '../types';
import {
  calcFee,
  calcSellTax,
  formatCompactKRW,
  formatKRW,
  formatPercent,
  formatPrice,
  getMarginCollateralRatio,
} from '../engine/marketRules';
import { PortfolioMetrics } from '../engine/simulation';
import { getMarketPalette } from '../utils/marketColors';
import { OrderTicket } from './OrderTicket';

interface SimpleTradeCardProps {
  stock: StockState;
  position?: Position;
  pendingOrders: PendingOrder[];
  metrics: PortfolioMetrics;
  externalPrice: number | null;
  onSubmit: (params: { side: OrderSide; orderType: OrderType; price: number; qty: number }) => void;
  onQuickClose: (mode: 'spot' | 'margin' | 'short') => void;
  colorScheme: ColorScheme;
  dark: boolean;
}

export const SimpleTradeCard: React.FC<SimpleTradeCardProps> = ({
  stock,
  position,
  pendingOrders,
  metrics,
  externalPrice,
  onSubmit,
  onQuickClose,
  colorScheme,
  dark,
}) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [buyRatio, setBuyRatio] = useState<number>(0.25);

  // If user clicked a price from the OrderBook, reveal advanced ticket
  useEffect(() => {
    if (externalPrice !== null) {
      setAdvancedOpen(true);
    }
  }, [externalPrice]);

  const spotQty = position?.spotQty ?? 0;
  const maxBuyQty = Math.floor(metrics.availableCash / (stock.price * 1.00015));
  const quickBuyQty = Math.max(0, Math.floor(maxBuyQty * buyRatio));
  const quickBuyCost = quickBuyQty * stock.price;
  const quickBuyFee = calcFee(quickBuyCost);

  const quickSellQty = spotQty;
  const quickSellGross = quickSellQty * stock.price;
  const quickSellFee = calcFee(quickSellGross);
  const quickSellTax = calcSellTax(quickSellGross, stock.fundamentals.isEtf);

  const spotPnL = spotQty > 0 ? (stock.price - (position?.spotAvgPrice ?? 0)) * spotQty : 0;
  const spotPnLPct =
    spotQty > 0 && position && position.spotAvgPrice > 0
      ? ((stock.price - position.spotAvgPrice) / position.spotAvgPrice) * 100
      : 0;

  const marginRatio = getMarginCollateralRatio(position, stock.price);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Quick 1-Click Game Actions */}
      <div className="p-4 space-y-4">
        {/* Cash & Position Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
          <div>
            <span className="text-slate-500 dark:text-slate-400 mr-1.5">사용 가능 현금</span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
              {formatKRW(metrics.availableCash)}
            </span>
          </div>

          {spotQty > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-600 dark:text-slate-300">
                보유 <strong className="font-mono">{spotQty.toLocaleString()}주</strong>
                <span className="mx-1 text-slate-300 dark:text-slate-700">·</span>
                평단 <span className="font-mono">{formatPrice(position?.spotAvgPrice ?? 0)}원</span>
              </span>
              <span
                className={`font-mono font-semibold ${
                  spotPnL >= 0 ? palette.upTextClass : palette.downTextClass
                }`}
              >
                {formatKRW(spotPnL, true)} ({formatPercent(spotPnLPct)})
              </span>
            </div>
          )}
        </div>

        {/* Special Active Positions (Margin / Short) compact alert */}
        {position && (position.marginQty > 0 || position.shortQty > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              {position.marginQty > 0 && (
                <span>
                  신용 <strong>{position.marginQty.toLocaleString()}주</strong> · 담보비율{' '}
                  <strong className="font-mono text-amber-600 dark:text-amber-400">
                    {marginRatio !== null ? `${marginRatio.toFixed(0)}%` : '-'}
                  </strong>
                </span>
              )}
              {position.shortQty > 0 && (
                <span>
                  공매도 <strong>{position.shortQty.toLocaleString()}주</strong> · 진입{' '}
                  <strong className="font-mono">{formatPrice(position.shortAvgPrice)}원</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {position.marginQty > 0 && (
                <button
                  type="button"
                  onClick={() => onQuickClose('margin')}
                  className="px-2 py-1 text-[11px] font-medium border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 rounded hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  신용 청산
                </button>
              )}
              {position.shortQty > 0 && (
                <button
                  type="button"
                  onClick={() => onQuickClose('short')}
                  className="px-2 py-1 text-[11px] font-medium border border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300 rounded hover:bg-violet-50 dark:hover:bg-violet-950/30"
                >
                  숏커버
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quick Ratio Pills */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          {/* Quick Buy Column */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: '10%', r: 0.1 },
                { label: '25%', r: 0.25 },
                { label: '50%', r: 0.5 },
                { label: '올인', r: 1 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => setBuyRatio(btn.r)}
                  className={`py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                    buyRatio === btn.r
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={quickBuyQty <= 0}
              onClick={() => onSubmit({ side: 'buy', orderType: 'market', price: stock.price, qty: quickBuyQty })}
              className={`w-full py-3 px-4 rounded-lg font-bold text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${palette.upBgClass}`}
            >
              {quickBuyQty > 0
                ? `사기 · ${quickBuyQty.toLocaleString()}주 (${formatCompactKRW(quickBuyCost + quickBuyFee)})`
                : '사기 (현금 부족)'}
            </button>
          </div>

          {/* Quick Sell Column */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={spotQty <= 1}
                onClick={() =>
                  onSubmit({ side: 'sell', orderType: 'market', price: stock.price, qty: Math.floor(spotQty / 2) })
                }
                className="py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                절반 팔기 ({Math.floor(spotQty / 2).toLocaleString()}주)
              </button>
              <button
                type="button"
                disabled={spotQty <= 0}
                onClick={() => onSubmit({ side: 'sell', orderType: 'market', price: stock.price, qty: spotQty })}
                className="py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                전량 팔기 ({spotQty.toLocaleString()}주)
              </button>
            </div>
            <button
              type="button"
              disabled={quickSellQty <= 0}
              onClick={() => onQuickClose('spot')}
              className={`w-full py-3 px-4 rounded-lg font-bold text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${palette.downBgClass}`}
            >
              {quickSellQty > 0
                ? `팔기 · 전량 (${formatCompactKRW(quickSellGross - quickSellFee - quickSellTax)})`
                : '팔기 (보유 주식 없음)'}
            </button>
          </div>
        </div>

        {/* Tiny transparent fee info & Advanced toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            수수료 0.015% · 매도 세금 {stock.fundamentals.isEtf ? '0% (ETF 비과세)' : '0.18%'}
          </span>
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            {advancedOpen ? '간단 주문으로 접기' : '고급 주문 (지정가 · 신용 2배 · 공매도)'}
            {advancedOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Full Order Ticket */}
      {advancedOpen && (
        <div className="border-t border-slate-200 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-slate-950/30">
          <div className="max-w-md mx-auto">
            <OrderTicket
              stock={stock}
              position={position}
              pendingOrders={pendingOrders}
              metrics={metrics}
              externalPrice={externalPrice}
              onSubmit={onSubmit}
              onQuickClose={onQuickClose}
              colorScheme={colorScheme}
              dark={dark}
            />
          </div>
        </div>
      )}
    </div>
  );
};
