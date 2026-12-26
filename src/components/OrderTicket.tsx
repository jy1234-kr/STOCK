import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ColorScheme, OrderSide, OrderType, PendingOrder, Position, StockState } from '../types';
import {
  MARGIN_ANNUAL_RATE,
  MARGIN_INITIAL_RATIO,
  SHORT_BORROW_ANNUAL_RATE,
  SHORT_INITIAL_MARGIN_RATIO,
  calcFee,
  calcSellTax,
  formatCompactKRW,
  formatKRW,
  formatPrice,
  getLowerLimit,
  getMarginCollateralRatio,
  getTickSize,
  getUpperLimit,
  roundToTick,
  stepTick,
} from '../engine/marketRules';
import { PortfolioMetrics } from '../engine/simulation';
import { getMarketPalette } from '../utils/marketColors';

interface OrderTicketProps {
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

export const OrderTicket: React.FC<OrderTicketProps> = ({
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
  const [side, setSide] = useState<OrderSide>('buy');
  const [orderType, setOrderType] = useState<OrderType>('limit');
  const [price, setPrice] = useState<number>(stock.price);
  const [qty, setQty] = useState<number>(0);

  // Sync limit price when switching stock
  useEffect(() => {
    setPrice(stock.price);
    setQty(0);
    if (side === 'short' && !stock.fundamentals.shortable) setSide('buy');
    if (side === 'margin_buy' && !stock.fundamentals.marginEligible) setSide('buy');
  }, [stock.symbol]);

  // Apply price clicked from OrderBook
  useEffect(() => {
    if (externalPrice !== null) {
      setOrderType('limit');
      setPrice(externalPrice);
    }
  }, [externalPrice]);

  // Keep price aligned on market order mode
  useEffect(() => {
    if (orderType === 'market') {
      setPrice(stock.price);
    }
  }, [orderType, stock.price]);

  const effectivePrice = orderType === 'market' ? stock.price : roundToTick(price || stock.price);
  const tick = getTickSize(effectivePrice);
  const upper = getUpperLimit(stock.prevClose);
  const lower = getLowerLimit(stock.prevClose);

  const pendingSellQty = pendingOrders
    .filter((o) => o.symbol === stock.symbol && o.side === 'sell')
    .reduce((a, b) => a + b.qty, 0);
  const availableSellQty = Math.max(0, (position?.spotQty ?? 0) - pendingSellQty);

  const gross = effectivePrice * qty;
  const estFee = calcFee(gross);
  const estTax = side === 'sell' || side === 'short' ? calcSellTax(gross, stock.fundamentals.isEtf) : 0;

  const requiredCash = useMemo(() => {
    if (side === 'buy') return gross + estFee;
    if (side === 'margin_buy') return Math.ceil(gross * MARGIN_INITIAL_RATIO) + estFee;
    if (side === 'short') return Math.ceil(gross * SHORT_INITIAL_MARGIN_RATIO) + estFee + estTax;
    return 0;
  }, [side, gross, estFee, estTax]);

  const maxQty = useMemo(() => {
    if (effectivePrice <= 0) return 0;
    if (side === 'sell') return availableSellQty;
    if (side === 'buy') return Math.floor(metrics.availableCash / (effectivePrice * 1.00015));
    if (side === 'margin_buy') {
      return Math.floor(metrics.availableCash / (effectivePrice * (MARGIN_INITIAL_RATIO + 0.00015)));
    }
    if (side === 'short') {
      const taxRate = stock.fundamentals.isEtf ? 0 : 0.0018;
      return Math.floor(metrics.availableCash / (effectivePrice * (SHORT_INITIAL_MARGIN_RATIO + 0.00015 + taxRate)));
    }
    return 0;
  }, [side, effectivePrice, metrics.availableCash, availableSellQty, stock.fundamentals.isEtf]);

  const applyRatio = (ratio: number) => {
    const nextQty = Math.floor(maxQty * ratio);
    setQty(Math.max(0, nextQty));
  };

  const marginRatio = getMarginCollateralRatio(position, stock.price);

  const isBuyLike = side === 'buy' || side === 'margin_buy';
  const submitDisabled =
    qty <= 0 ||
    (isBuyLike && requiredCash > metrics.availableCash) ||
    (side === 'sell' && qty > availableSellQty) ||
    (side === 'short' && (requiredCash > metrics.availableCash || !stock.fundamentals.shortable)) ||
    (side === 'margin_buy' && !stock.fundamentals.marginEligible);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitDisabled) return;
    onSubmit({ side, orderType, price: effectivePrice, qty });
    setQty(0);
  };

  const sideTabs: { id: OrderSide; label: string; disabled?: boolean }[] = [
    { id: 'buy', label: '매수' },
    { id: 'sell', label: '매도' },
    { id: 'margin_buy', label: '신용', disabled: !stock.fundamentals.marginEligible },
    { id: 'short', label: '공매도', disabled: !stock.fundamentals.shortable },
  ];

  const ctaLabel =
    side === 'buy'
      ? '현물 매수 주문'
      : side === 'sell'
        ? '현물 매도 주문'
        : side === 'margin_buy'
          ? '신용 매수 (2배)'
          : '공매도 신규 주문';

  return (
    <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden lg:sticky lg:top-[120px]">
      {/* Side Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800">
        {sideTabs.map((tab) => {
          const active = side === tab.id;
          const activeColor =
            tab.id === 'buy' || tab.id === 'margin_buy'
              ? `${palette.upTextClass} border-b-2 border-current`
              : `${palette.downTextClass} border-b-2 border-current`;
          return (
            <button
              key={tab.id}
              type="button"
              disabled={tab.disabled}
              onClick={() => {
                setSide(tab.id);
                setQty(0);
              }}
              className={`py-2.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                active
                  ? `${activeColor} bg-slate-50/70 dark:bg-slate-800/50`
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="p-3.5 space-y-3.5">
        {/* Order Type Selector */}
        <div className="flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
          {([
            ['limit', '지정가'],
            ['market', '시장가'],
            ['stop', '조건부 스탑'],
          ] as [OrderType, string][]).map(([ot, label]) => (
            <button
              key={ot}
              type="button"
              onClick={() => setOrderType(ot)}
              className={`flex-1 py-1.5 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                orderType === ot
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Context notice for Stop / Margin / Short */}
        {(orderType === 'stop' || side === 'margin_buy' || side === 'short') && (
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {side === 'margin_buy' &&
              `증거금률 50%(2배) · 융자 연 ${(MARGIN_ANNUAL_RATE * 100).toFixed(1)}% · 담보비율 140% 미만 시 반대매매`}
            {side === 'short' &&
              `현금 증거금 100% · 대차수수료 연 ${(SHORT_BORROW_ANNUAL_RATE * 100).toFixed(1)}% · 주가 하락 시 수익`}
            {side !== 'margin_buy' && side !== 'short' && orderType === 'stop' &&
              (side === 'sell'
                ? '설정한 가격 이하로 하락 시 시장가로 손절 실행됩니다.'
                : '설정한 가격 이상으로 돌파 시 시장가로 진입합니다.')}
          </p>
        )}

        {/* Price input */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            <span>{orderType === 'stop' ? '발동 트리거가' : '주문 가격'}</span>
            <span className="font-mono tabular-nums">호가단위 {tick.toLocaleString()}원</span>
          </div>
          <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-slate-50 dark:bg-slate-800/70">
            <button
              type="button"
              disabled={orderType === 'market'}
              onClick={() => setPrice((p) => Math.max(lower, stepTick(p, -1)))}
              className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
              aria-label="한 호가 내리기"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              disabled={orderType === 'market'}
              value={orderType === 'market' ? stock.price : price}
              onChange={(e) => setPrice(Number(e.target.value))}
              onBlur={() => setPrice((p) => roundToTick(Math.max(lower, Math.min(upper, p))))}
              className="w-full py-2 text-right pr-2 text-sm font-mono font-semibold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 disabled:text-slate-500"
            />
            <span className="text-[11px] text-slate-400 pr-2">원</span>
            <button
              type="button"
              disabled={orderType === 'market'}
              onClick={() => setPrice((p) => Math.min(upper, stepTick(p, 1)))}
              className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
              aria-label="한 호가 올리기"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            <button type="button" onClick={() => { setOrderType('limit'); setPrice(lower); }} className="hover:underline">
              하한 {formatPrice(lower)}
            </button>
            <button type="button" onClick={() => { setOrderType('limit'); setPrice(stock.price); }} className="hover:underline text-slate-600 dark:text-slate-300">
              현재가
            </button>
            <button type="button" onClick={() => { setOrderType('limit'); setPrice(upper); }} className="hover:underline">
              상한 {formatPrice(upper)}
            </button>
          </div>
        </div>

        {/* Quantity input */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
            <span>주문 수량</span>
            <span className="font-mono tabular-nums">가능 {maxQty.toLocaleString()}주</span>
          </div>
          <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-slate-50 dark:bg-slate-800/70">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(0, q - 1))}
              className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              aria-label="수량 1 감소"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              min={0}
              value={qty || ''}
              placeholder="0"
              onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              className="w-full py-2 text-right pr-2 text-sm font-mono font-semibold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
            />
            <span className="text-[11px] text-slate-400 pr-2">주</span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              aria-label="수량 1 증가"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            {[
              { label: '10%', r: 0.1 },
              { label: '25%', r: 0.25 },
              { label: '50%', r: 0.5 },
              { label: '최대', r: 1 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => applyRatio(btn.r)}
                className="py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cost Summary */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">주문가능 예수금</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {formatKRW(metrics.availableCash)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">주문 총액</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{formatKRW(gross)}</span>
          </div>
          {side === 'margin_buy' && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">필요 증거금 (50%)</span>
              <span className="font-mono text-amber-600 dark:text-amber-400 font-medium">
                {formatKRW(Math.ceil(gross * MARGIN_INITIAL_RATIO))}
              </span>
            </div>
          )}
          {side === 'short' && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">공매도 증거금 (100%)</span>
              <span className="font-mono text-violet-600 dark:text-violet-400 font-medium">
                {formatKRW(Math.ceil(gross * SHORT_INITIAL_MARGIN_RATIO))}
              </span>
            </div>
          )}
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">
              예상 수수료{estTax > 0 ? ' + 거래세' : stock.fundamentals.isEtf && side === 'sell' ? ' (ETF 비과세)' : ''}
            </span>
            <span className="font-mono text-slate-600 dark:text-slate-300">
              {formatKRW(estFee + estTax)}
            </span>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitDisabled}
          className={`w-full py-2.5 px-4 text-sm font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
            isBuyLike ? palette.upBgClass : palette.downBgClass
          }`}
        >
          {ctaLabel}
        </button>

        {/* Active Positions on Selected Stock */}
        {position && (position.spotQty > 0 || position.marginQty > 0 || position.shortQty > 0) && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">현재 종목 포지션</div>

            {position.spotQty > 0 && (
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <div className="tabular-nums">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    현물 {position.spotQty.toLocaleString()}주 · 평단 {formatPrice(position.spotAvgPrice)}
                  </div>
                  <div
                    className={`font-mono text-[11px] ${
                      stock.price >= position.spotAvgPrice ? palette.upTextClass : palette.downTextClass
                    }`}
                  >
                    {formatKRW((stock.price - position.spotAvgPrice) * position.spotQty, true)} (
                    {(((stock.price - position.spotAvgPrice) / position.spotAvgPrice) * 100).toFixed(2)}%)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickClose('spot')}
                  className="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  전량매도
                </button>
              </div>
            )}

            {position.marginQty > 0 && (
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <div className="tabular-nums">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    신용 {position.marginQty.toLocaleString()}주 · 융자 {formatCompactKRW(position.marginDebt)}
                  </div>
                  <div className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    담보비율 {marginRatio !== null ? `${marginRatio.toFixed(1)}%` : '-'} · 손익{' '}
                    {formatCompactKRW((stock.price - position.marginAvgPrice) * position.marginQty)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickClose('margin')}
                  className="px-2 py-1 text-[11px] font-medium border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 rounded hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap shrink-0"
                >
                  상환청산
                </button>
              </div>
            )}

            {position.shortQty > 0 && (
              <div className="flex items-center justify-between gap-2 py-1.5">
                <div className="tabular-nums">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    공매도 {position.shortQty.toLocaleString()}주 · 진입 {formatPrice(position.shortAvgPrice)}
                  </div>
                  <div
                    className={`font-mono text-[11px] ${
                      position.shortAvgPrice >= stock.price ? palette.upTextClass : palette.downTextClass
                    }`}
                  >
                    {formatKRW((position.shortAvgPrice - stock.price) * position.shortQty, true)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickClose('short')}
                  className="px-2 py-1 text-[11px] font-medium border border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300 rounded hover:bg-violet-50 dark:hover:bg-violet-950/40 whitespace-nowrap shrink-0"
                >
                  숏커버
                </button>
              </div>
            )}
          </div>
        )}
      </form>
    </aside>
  );
};
