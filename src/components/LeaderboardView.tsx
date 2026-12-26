import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Check, Copy, RefreshCw, Trash2, Trophy, Upload } from 'lucide-react';
import { ColorScheme, GameState } from '../types';
import { PortfolioMetrics } from '../engine/simulation';
import { formatCompactKRW, formatPercent } from '../engine/marketRules';
import { getMarketPalette } from '../utils/marketColors';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  PlayerIdentity,
  getOrCreatePlayerIdentity,
  getShortPlayerCode,
  savePlayerNickname,
} from '../lib/playerIdentity';

interface LeaderboardRow {
  userId: string;
  nickname: string;
  difficulty: '소액' | '기본' | '기관';
  initialCapital: number;
  totalEquity: number;
  returnPct: number;
  tradesCount: number;
  winRate: number;
  tradingDays: number;
  isPublic: boolean;
  updatedAt?: Timestamp | null;
}

interface LeaderboardViewProps {
  game: GameState;
  metrics: PortfolioMetrics;
  colorScheme: ColorScheme;
  dark: boolean;
  onNotify: (toast: { title: string; description?: string; type: 'info' | 'success' | 'warning' | 'danger' }) => void;
}

const NICK_MIN = 2;
const NICK_MAX = 16;

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  game,
  metrics,
  colorScheme,
  dark,
  onNotify,
}) => {
  const palette = useMemo(() => getMarketPalette(colorScheme, dark), [colorScheme, dark]);

  const [identity, setIdentity] = useState<PlayerIdentity | null>(null);
  const [nickname, setNickname] = useState('');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [diffFilter, setDiffFilter] = useState<'전체' | '소액' | '기본' | '기관'>('전체');
  const [sortBy, setSortBy] = useState<'returnPct' | 'totalEquity'>('returnPct');

  // Load or generate unique player code stored in IndexedDB
  useEffect(() => {
    let active = true;
    getOrCreatePlayerIdentity().then((id) => {
      if (!active) return;
      setIdentity(id);
      if (id.nickname) {
        setNickname(id.nickname);
      } else {
        setNickname(`투자자${getShortPlayerCode(id.playerId).slice(0, 4)}`);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const path = 'leaderboard';
    try {
      const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
      const snap = await getDocs(q);
      const list: LeaderboardRow[] = [];
      snap.forEach((d) => {
        const data = d.data() as LeaderboardRow;
        if (data && typeof data.nickname === 'string' && typeof data.returnPct === 'number') {
          list.push(data);
        }
      });
      setRows(list);
    } catch (error) {
      setErrorMsg('리더보드를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // logged with structured context
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const closingStats = useMemo(() => {
    const closing = game.portfolio.trades.filter(
      (t) => t.side === 'sell' || t.side === 'margin_sell' || t.side === 'cover' || t.side === 'margin_call'
    );
    const wins = closing.filter((t) => t.realizedPnL > 0).length;
    const winRate = closing.length > 0 ? Number(((wins / closing.length) * 100).toFixed(1)) : 0;
    const tradesCount = Math.floor(game.portfolio.trades.filter((t) => t.side !== 'dividend').length);
    const tradingDays = Math.max(0, Math.floor(game.portfolio.equityHistory.length - 1));
    return { tradesCount, winRate, tradingDays };
  }, [game.portfolio.trades, game.portfolio.equityHistory.length]);

  const myRow = useMemo(() => {
    if (!identity) return undefined;
    return rows.find((r) => r.userId === identity.playerId);
  }, [rows, identity]);

  const displayedRows = useMemo(() => {
    const filtered = rows.filter((r) => diffFilter === '전체' || r.difficulty === diffFilter);
    return [...filtered].sort((a, b) =>
      sortBy === 'returnPct' ? b.returnPct - a.returnPct : b.totalEquity - a.totalEquity
    );
  }, [rows, diffFilter, sortBy]);

  const myRank = useMemo(() => {
    if (!identity) return null;
    const idx = displayedRows.findIndex((r) => r.userId === identity.playerId);
    return idx >= 0 ? idx + 1 : null;
  }, [displayedRows, identity]);

  const shortCode = identity ? getShortPlayerCode(identity.playerId) : '...';

  const handleCopyCode = async () => {
    if (!identity) return;
    try {
      await navigator.clipboard.writeText(shortCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity) return;

    const cleanNick = nickname.trim();
    if (cleanNick.length < NICK_MIN || cleanNick.length > NICK_MAX) {
      onNotify({
        title: '닉네임 확인',
        description: `닉네임은 ${NICK_MIN}자 이상 ${NICK_MAX}자 이하로 입력해 주세요.`,
        type: 'warning',
      });
      return;
    }

    const safeTotalEquity = Math.max(0, Math.min(100_000_000_000_000, Math.round(metrics.totalEquity)));
    const safeReturnPct = Math.max(-100, Math.min(1_000_000, Number(metrics.totalReturnPct.toFixed(2))));
    const safeTrades = Math.max(0, Math.min(100_000, Math.floor(closingStats.tradesCount)));
    const safeDays = Math.max(0, Math.min(100_000, Math.floor(closingStats.tradingDays)));
    const safeWinRate = Math.max(0, Math.min(100, Number(closingStats.winRate.toFixed(1))));

    const validCapital =
      game.portfolio.initialCapital === 10_000_000 ||
      game.portfolio.initialCapital === 100_000_000 ||
      game.portfolio.initialCapital === 1_000_000_000
        ? game.portfolio.initialCapital
        : 100_000_000;

    setSubmitting(true);
    const path = `leaderboard/${identity.playerId}`;
    const docRef = doc(db, 'leaderboard', identity.playerId);

    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        await updateDoc(docRef, {
          nickname: cleanNick,
          difficulty: game.difficultyLabel,
          initialCapital: validCapital,
          totalEquity: safeTotalEquity,
          returnPct: safeReturnPct,
          tradesCount: safeTrades,
          winRate: safeWinRate,
          tradingDays: safeDays,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          userId: identity.playerId,
          nickname: cleanNick,
          difficulty: game.difficultyLabel,
          initialCapital: validCapital,
          totalEquity: safeTotalEquity,
          returnPct: safeReturnPct,
          tradesCount: safeTrades,
          winRate: safeWinRate,
          tradingDays: safeDays,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const savedId = await savePlayerNickname(cleanNick);
      setIdentity(savedId);

      onNotify({
        title: existingSnap.exists() ? '기록 갱신 완료' : '리더보드 등록 완료',
        description: `${cleanNick} · ${formatPercent(safeReturnPct)} (${formatCompactKRW(safeTotalEquity)})`,
        type: 'success',
      });
      await loadLeaderboard();
    } catch (error) {
      onNotify({ title: '등록 실패', description: '잠시 후 다시 시도해 주세요.', type: 'danger' });
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch {
        // logged
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (!identity) return;
    setSubmitting(true);
    const path = `leaderboard/${identity.playerId}`;
    try {
      await deleteDoc(doc(db, 'leaderboard', identity.playerId));
      onNotify({ title: '내 기록이 리더보드에서 삭제되었습니다.', type: 'info' });
      await loadLeaderboard();
    } catch (error) {
      onNotify({ title: '삭제 실패', description: '잠시 후 다시 시도해 주세요.', type: 'danger' });
      try {
        handleFirestoreError(error, OperationType.DELETE, path);
      } catch {
        // logged
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimestamp = (ts?: Timestamp | null) => {
    if (!ts || typeof ts.toDate !== 'function') return '-';
    const d = ts.toDate();
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-5">
      {/* Player Score Submit Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              플레이어 리더보드
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              모든 플레이어가 동일한 시장 속도(고정)로 경쟁합니다. 로그인 없이 IndexedDB 고유 코드로 자동 식별됩니다.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="text-slate-400">내 고유 코드</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{shortCode}</span>
            <button
              type="button"
              onClick={handleCopyCode}
              disabled={!identity}
              className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white"
              title="고유 코드 복사"
              aria-label="고유 코드 복사"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Current Live Snapshot */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
          <div>
            <div className="text-slate-500 dark:text-slate-400">현재 수익률</div>
            <div
              className={`mt-0.5 text-base font-bold font-mono ${
                metrics.totalReturnPct >= 0 ? palette.upTextClass : palette.downTextClass
              }`}
            >
              {formatPercent(metrics.totalReturnPct)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">총 평가자산</div>
            <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-slate-100">
              {formatCompactKRW(metrics.totalEquity)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">승률</div>
            <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-slate-100">
              {closingStats.winRate.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">거래 / 투자일</div>
            <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-slate-100">
              {closingStats.tradesCount}회 · {closingStats.tradingDays}일
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">내 등록 순위</div>
            <div className="mt-0.5 text-base font-bold font-mono text-amber-600 dark:text-amber-400">
              {myRank ? `${myRank}위` : '-'}
            </div>
          </div>
        </div>

        {/* Nickname + Submit Form (no login required!) */}
        <form onSubmit={handleSubmitScore} className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            minLength={NICK_MIN}
            maxLength={NICK_MAX}
            placeholder="표시할 닉네임 (2~16자)"
            className="w-52 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={!identity || submitting || nickname.trim().length < NICK_MIN}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Upload className="w-3.5 h-3.5" />
            {myRow ? '내 기록 갱신하기' : '내 기록 등록하기'}
          </button>
          {myRow && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleDeleteEntry}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              기록 삭제
            </button>
          )}
        </form>
      </section>

      {/* Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {(['전체', '소액', '기본', '기관'] as const).map((df) => (
            <button
              key={df}
              type="button"
              onClick={() => setDiffFilter(df)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                diffFilter === df
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {df === '전체' ? '전체' : df === '소액' ? '소액 (1천만)' : df === '기본' ? '기본 (1억)' : '기관 (10억)'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSortBy('returnPct')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                sortBy === 'returnPct'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              수익률 순
            </button>
            <button
              type="button"
              onClick={() => setSortBy('totalEquity')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                sortBy === 'totalEquity'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              자산 순
            </button>
          </div>

          <button
            type="button"
            onClick={loadLeaderboard}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      {/* Rankings Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {errorMsg ? (
          <div className="py-12 px-4 text-center text-xs text-red-600 dark:text-red-400">{errorMsg}</div>
        ) : loading ? (
          <div className="py-12 px-4 text-center text-xs text-slate-500">순위를 불러오는 중입니다...</div>
        ) : displayedRows.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            아직 등록된 플레이어 기록이 없습니다. 첫 번째로 순위를 등록해 보세요!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                  <th className="text-center py-2.5 px-3 font-medium w-14">순위</th>
                  <th className="text-left py-2.5 px-3 font-medium">플레이어</th>
                  <th className="text-left py-2.5 px-3 font-medium">난이도</th>
                  <th className="text-right py-2.5 px-3 font-medium">수익률</th>
                  <th className="text-right py-2.5 px-3 font-medium">총 평가자산</th>
                  <th className="text-right py-2.5 px-3 font-medium">승률</th>
                  <th className="text-right py-2.5 px-3 font-medium">거래 / 일수</th>
                  <th className="text-right py-2.5 px-4 font-medium">갱신</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {displayedRows.map((row, idx) => {
                  const rank = idx + 1;
                  const isMe = identity?.playerId === row.userId;
                  const rankLabel = rank === 1 ? '1위' : rank === 2 ? '2위' : rank === 3 ? '3위' : `${rank}`;
                  return (
                    <tr
                      key={row.userId}
                      className={
                        isMe
                          ? 'bg-amber-50/60 dark:bg-amber-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td
                        className={`py-3 px-3 text-center font-bold ${
                          rank <= 3 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {rankLabel}
                      </td>
                      <td className="py-3 px-3 font-sans font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <span>{row.nickname}</span>
                        <span className="ml-1.5 text-[10px] font-mono font-normal text-slate-400">
                          {getShortPlayerCode(row.userId)}
                        </span>
                        {isMe && <span className="ml-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">(나)</span>}
                      </td>
                      <td className="py-3 px-3 font-sans text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.difficulty}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                          row.returnPct >= 0 ? palette.upTextClass : palette.downTextClass
                        }`}
                      >
                        {formatPercent(row.returnPct)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCompactKRW(row.totalEquity)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.tradesCount}회 · {row.tradingDays}일
                      </td>
                      <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                        {formatTimestamp(row.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
