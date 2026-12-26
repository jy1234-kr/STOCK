import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Moon,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import {
  ChartDrawing,
  GameState,
  OrderSide,
  OrderType,
  ToastMessage,
} from './types';
import {
  advanceDay,
  calculatePortfolioMetrics,
  cancelPendingOrder,
  closeSpecialPosition,
  createNewGame,
  loadSavedGame,
  placeOrder,
  saveGame,
} from './engine/simulation';
import { analyzeTechnicals } from './engine/indicators';
import {
  formatCompactKRW,
  formatKRW,
  formatPercent,
  formatPrice,
} from './engine/marketRules';
import { getMarketPalette } from './utils/marketColors';
import { testConnection } from './lib/firebase';
import { CandlestickChart } from './components/CandlestickChart';
import { SimpleTradeCard } from './components/SimpleTradeCard';
import { OrderBook } from './components/OrderBook';
import { MarketOverview } from './components/MarketOverview';
import { PortfolioView } from './components/PortfolioView';
import { NewsMacroView } from './components/NewsMacroView';
import { AnalyticsView } from './components/AnalyticsView';
import { LeaderboardView } from './components/LeaderboardView';

type SimpleTab = 'play' | 'wallet' | 'ranking' | 'info';
type InfoSubTab = 'news' | 'market' | 'analysis';
type PlayDrawer = 'none' | 'orderbook' | 'tech';

// 모든 플레이어에게 동일하게 적용되는 공정한 고정 시장 속도 (1거래일 = 0.9초)
const FIXED_TICK_MS = 900;

export default function App() {
  const [game, setGame] = useState<GameState>(() => loadSavedGame() ?? createNewGame('기본', 'light', 'kr'));
  const [tab, setTab] = useState<SimpleTab>('play');
  const [infoSubTab, setInfoSubTab] = useState<InfoSubTab>('news');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('005930');
  const [playDrawer, setPlayDrawer] = useState<PlayDrawer>('none');
  const [orderBookPrice, setOrderBookPrice] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dark = game.settings.theme === 'dark';
  const colorScheme = game.settings.colorScheme;
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [dark]);

  useEffect(() => {
    saveGame(game);
  }, [game]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const handleAdvanceDay = useCallback(() => {
    setGame((prev) => {
      const { state, alerts } = advanceDay(prev);
      alerts.forEach((a) => pushToast(a));
      return state;
    });
  }, [pushToast]);

  // 단일 고정 실시간 시장 시계 (일시정지·배속·스킵 불가)
  useEffect(() => {
    const timer = window.setInterval(handleAdvanceDay, FIXED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [handleAdvanceDay]);

  const metrics = useMemo(() => calculatePortfolioMetrics(game), [game]);
  const selectedStock = useMemo(
    () => game.stocks.find((s) => s.symbol === selectedSymbol) ?? game.stocks[0],
    [game.stocks, selectedSymbol]
  );
  const selectedPos = game.portfolio.positions[selectedStock.symbol];
  const selectedTech = useMemo(() => analyzeTechnicals(selectedStock.candles), [selectedStock.candles]);
  const latestNews = game.news[0];

  const handleSelectStock = (symbol: string) => {
    setSelectedSymbol(symbol);
    setOrderBookPrice(null);
    setTab('play');
  };

  const handlePlaceOrder = (params: { side: OrderSide; orderType: OrderType; price: number; qty: number }) => {
    const res = placeOrder(game, { symbol: selectedStock.symbol, ...params });
    if (res.ok) {
      setGame(res.state);
      pushToast({
        title: res.executed ? '체결 완료' : '예약 접수',
        description: res.message,
        type: 'success',
      });
    } else {
      pushToast({ title: '주문 실패', description: res.message, type: 'warning' });
    }
  };

  const handleQuickClose = (symbol: string, mode: 'spot' | 'margin' | 'short') => {
    const res = closeSpecialPosition(game, symbol, mode);
    if (res.ok) {
      setGame(res.state);
      pushToast({ title: '청산 완료', description: res.message, type: 'success' });
    } else {
      pushToast({ title: '청산 실패', description: res.message, type: 'warning' });
    }
  };

  const handleCancelOrder = (orderId: string) => {
    setGame((prev) => cancelPendingOrder(prev, orderId));
    pushToast({ title: '주문 취소됨', type: 'info' });
  };

  const handleAddDrawing = (drawing: ChartDrawing) => {
    setGame((prev) => ({ ...prev, drawings: [...prev.drawings, drawing] }));
  };

  const handleUndoDrawing = (symbol: string) => {
    setGame((prev) => {
      const idx = [...prev.drawings].reverse().findIndex((d) => d.symbol === symbol);
      if (idx === -1) return prev;
      const realIdx = prev.drawings.length - 1 - idx;
      const next = [...prev.drawings];
      next.splice(realIdx, 1);
      return { ...prev, drawings: next };
    });
  };

  const handleClearDrawings = (symbol: string) => {
    setGame((prev) => ({ ...prev, drawings: prev.drawings.filter((d) => d.symbol !== symbol) }));
  };

  const handleNewGame = (difficulty: '소액' | '기본' | '기관') => {
    const fresh = createNewGame(difficulty, game.settings.theme, game.settings.colorScheme);
    setGame(fresh);
    setSelectedSymbol('005930');
    setOrderBookPrice(null);
    pushToast({
      title: '새 게임 시작',
      description: `초기 자금 ${formatCompactKRW(fresh.portfolio.initialCapital)}`,
      type: 'info',
    });
  };

  const stockDiff = selectedStock.price - selectedStock.prevClose;
  const stockPct = selectedStock.prevClose > 0 ? (stockDiff / selectedStock.prevClose) * 100 : 0;
  const stockPer = selectedStock.fundamentals.eps > 0 ? selectedStock.price / selectedStock.fundamentals.eps : 0;
  const indexPct =
    game.macro.indexPrevClose > 0
      ? ((game.macro.indexValue - game.macro.indexPrevClose) / game.macro.indexPrevClose) * 100
      : 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1280px] h-full mx-auto px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setTab('play')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            코스모스 주식게임
          </button>

          <nav className="flex items-center gap-5 sm:gap-6 text-sm font-semibold overflow-x-auto">
            {([
              ['play', '투자하기'],
              ['wallet', '내 지갑'],
              ['ranking', '리더보드'],
              ['info', '뉴스·분석'],
            ] as [SimpleTab, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  tab === id
                    ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setTab('ranking')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5" />
            순위 보기
          </button>
        </div>
      </header>

      {/* Fair Fixed-Speed Market Status Bar */}
      <div className="sticky top-14 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1280px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">내 자산</span>
              <span className="text-base font-bold font-mono text-slate-900 dark:text-white">
                {formatCompactKRW(metrics.totalEquity)}
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  metrics.totalReturnPct >= 0 ? palette.upTextClass : palette.downTextClass
                }`}
              >
                {formatPercent(metrics.totalReturnPct)}
              </span>
            </div>

            <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>

            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
              <span className="font-semibold text-slate-800 dark:text-slate-200">{game.date}</span>
              <span>·</span>
              <span>
                지수 {game.macro.indexValue.toFixed(0)}{' '}
                <span className={indexPct >= 0 ? palette.upTextClass : palette.downTextClass}>
                  ({formatPercent(indexPct, 1)})
                </span>
              </span>
              <span className="hidden md:inline">· 금리 {game.macro.baseRate.toFixed(2)}%</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setGame((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    colorScheme: prev.settings.colorScheme === 'kr' ? 'global' : 'kr',
                  },
                }))
              }
              className="px-2 py-1.5 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              title="상승/하락 색상 전환"
            >
              {colorScheme === 'kr' ? '한' : '미'}
            </button>

            <button
              type="button"
              onClick={() =>
                setGame((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, theme: prev.settings.theme === 'dark' ? 'light' : 'dark' },
                }))
              }
              className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
              aria-label="테마 전환"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 py-4 space-y-4">
        {/* Live 1-Line News Banner */}
        {latestNews && tab === 'play' && (
          <button
            type="button"
            onClick={() => {
              if (latestNews.relatedSymbols[0]) {
                handleSelectStock(latestNews.relatedSymbols[0]);
              } else {
                setTab('info');
                setInfoSubTab('news');
              }
            }}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 text-left text-xs transition-colors"
          >
            <div className="min-w-0 flex items-center gap-2">
              <span
                className={`font-semibold shrink-0 ${
                  latestNews.impact === 'positive'
                    ? palette.upTextClass
                    : latestNews.impact === 'negative'
                      ? palette.downTextClass
                      : 'text-slate-500'
                }`}
              >
                {latestNews.impact === 'positive' ? '호재' : latestNews.impact === 'negative' ? '악재' : '속보'}
              </span>
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">{latestNews.title}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400 shrink-0">{latestNews.date}</span>
          </button>
        )}

        {/* PLAY TAB */}
        {tab === 'play' && (
          <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-4 items-start">
            <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden lg:sticky lg:top-[124px]">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                종목 선택 ({game.stocks.length})
              </div>
              <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible lg:max-h-[calc(100vh-190px)] lg:overflow-y-auto divide-x lg:divide-x-0 lg:divide-y divide-slate-100 dark:divide-slate-800/70">
                {game.stocks.map((s) => {
                  const pct = s.prevClose > 0 ? ((s.price - s.prevClose) / s.prevClose) * 100 : 0;
                  const active = s.symbol === selectedStock.symbol;
                  const pos = game.portfolio.positions[s.symbol];
                  const held = pos && (pos.spotQty > 0 || pos.marginQty > 0 || pos.shortQty > 0);
                  return (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => handleSelectStock(s.symbol)}
                      className={`min-w-[140px] lg:min-w-0 lg:w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-slate-100 dark:bg-slate-800'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {s.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <span>{s.sector}</span>
                          {held && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">보유</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {formatPrice(s.price)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            pct > 0 ? palette.upTextClass : pct < 0 ? palette.downTextClass : 'text-slate-500'
                          }`}
                        >
                          {formatPercent(pct, 1)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="space-y-4 min-w-0">
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{selectedStock.sector}</span>
                    <span>·</span>
                    <span className="font-mono">{selectedStock.symbol}</span>
                    {selectedStock.limitStatus === 'upper' && (
                      <span className={`font-bold ${palette.upTextClass}`}>상한가!</span>
                    )}
                    {selectedStock.limitStatus === 'lower' && (
                      <span className={`font-bold ${palette.downTextClass}`}>하한가!</span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-3">
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">{selectedStock.name}</h1>
                    <span
                      className={`text-2xl font-bold font-mono tabular-nums ${
                        stockDiff > 0 ? palette.upTextClass : stockDiff < 0 ? palette.downTextClass : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatPrice(selectedStock.price)}원
                    </span>
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        stockDiff > 0 ? palette.upTextClass : stockDiff < 0 ? palette.downTextClass : 'text-slate-500'
                      }`}
                    >
                      {stockDiff > 0 ? '▲' : stockDiff < 0 ? '▼' : '-'} {formatPrice(Math.abs(stockDiff))} ({formatPercent(stockPct)})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-5 text-xs tabular-nums">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">PER</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {stockPer > 0 ? `${stockPer.toFixed(1)}배` : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">배당률</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {selectedStock.fundamentals.dividendYield > 0
                        ? `${selectedStock.fundamentals.dividendYield.toFixed(1)}%`
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">차트 신호</div>
                    <div
                      className={`font-semibold ${
                        selectedTech.score >= 1
                          ? palette.upTextClass
                          : selectedTech.score <= -1
                            ? palette.downTextClass
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {selectedTech.verdict}
                    </div>
                  </div>
                </div>
              </section>

              <CandlestickChart
                stock={selectedStock}
                position={selectedPos}
                pendingOrders={game.portfolio.pendingOrders}
                drawings={game.drawings}
                onAddDrawing={handleAddDrawing}
                onUndoDrawing={handleUndoDrawing}
                onClearDrawings={handleClearDrawings}
                colorScheme={colorScheme}
                dark={dark}
              />

              <SimpleTradeCard
                stock={selectedStock}
                position={selectedPos}
                pendingOrders={game.portfolio.pendingOrders}
                metrics={metrics}
                externalPrice={orderBookPrice}
                onSubmit={handlePlaceOrder}
                onQuickClose={(mode) => handleQuickClose(selectedStock.symbol, mode)}
                colorScheme={colorScheme}
                dark={dark}
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlayDrawer((d) => (d === 'orderbook' ? 'none' : 'orderbook'))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    playDrawer === 'orderbook'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {playDrawer === 'orderbook' ? '호가창 닫기' : '10단계 호가창 보기'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayDrawer((d) => (d === 'tech' ? 'none' : 'tech'))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    playDrawer === 'tech'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {playDrawer === 'tech' ? '차트 진단 닫기' : '차트 진단 요약 보기'}
                </button>
              </div>

              {playDrawer === 'orderbook' && (
                <OrderBook
                  stock={selectedStock}
                  onSelectPrice={(p) => setOrderBookPrice(p)}
                  colorScheme={colorScheme}
                  dark={dark}
                />
              )}

              {playDrawer === 'tech' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedStock.name} 기술적 진단 · {selectedTech.verdict}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      RSI {selectedTech.rsi !== null ? selectedTech.rsi.toFixed(1) : '-'} · MACD {selectedTech.macdSignal} · {selectedTech.maAlignment}
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {selectedTech.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {selectedStock.description}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* WALLET TAB */}
        {tab === 'wallet' && (
          <PortfolioView
            state={game}
            metrics={metrics}
            onSelectStock={handleSelectStock}
            onClosePosition={handleQuickClose}
            onCancelOrder={handleCancelOrder}
            onNewGame={handleNewGame}
            colorScheme={colorScheme}
            dark={dark}
          />
        )}

        {/* LEADERBOARD TAB */}
        {tab === 'ranking' && (
          <LeaderboardView
            game={game}
            metrics={metrics}
            colorScheme={colorScheme}
            dark={dark}
            onNotify={pushToast}
          />
        )}

        {/* NEWS & ANALYSIS TAB */}
        {tab === 'info' && (
          <div className="space-y-4">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              {([
                ['news', '뉴스 · 거시경제'],
                ['market', '시장 히트맵 · 종목표'],
                ['analysis', '투자 성적 · 지표 스캐너'],
              ] as [InfoSubTab, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInfoSubTab(id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                    infoSubTab === id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {infoSubTab === 'news' && (
              <NewsMacroView
                state={game}
                onSelectStock={handleSelectStock}
                colorScheme={colorScheme}
                dark={dark}
              />
            )}
            {infoSubTab === 'market' && (
              <MarketOverview
                stocks={game.stocks}
                macro={game.macro}
                onSelectStock={handleSelectStock}
                colorScheme={colorScheme}
                dark={dark}
              />
            )}
            {infoSubTab === 'analysis' && (
              <AnalyticsView
                state={game}
                onSelectStock={handleSelectStock}
                colorScheme={colorScheme}
                dark={dark}
              />
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-8">
        <div className="max-w-[1280px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>코스모스 주식게임 · 모든 플레이어 동일 시장 속도 적용 · 가상 자산 시뮬레이션</span>
          <span className="font-mono tabular-nums">현금 {formatKRW(metrics.availableCash)}</span>
        </div>
      </footer>

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        {toasts.map((t) => {
          const border =
            t.type === 'success'
              ? 'border-emerald-300 dark:border-emerald-700'
              : t.type === 'danger'
                ? 'border-red-300 dark:border-red-700'
                : t.type === 'warning'
                  ? 'border-amber-300 dark:border-amber-700'
                  : 'border-slate-200 dark:border-slate-700';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto bg-white dark:bg-slate-900 border ${border} shadow-lg rounded-lg px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs`}
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">{t.title}</div>
                {t.description && (
                  <div className="mt-0.5 text-slate-600 dark:text-slate-400 leading-snug">{t.description}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                aria-label="알림 닫기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
