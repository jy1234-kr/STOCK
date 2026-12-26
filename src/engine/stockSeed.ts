import { Achievement, Candle, StockFundamentals, StockState, Sector } from '../types';
import { addTradingDays, roundToTick } from './marketRules';

interface SeedSpec {
  symbol: string;
  name: string;
  sector: Sector;
  description: string;
  initialPrice: number;
  volatility: number;
  fundamentals: StockFundamentals;
}

export const INITIAL_STOCK_SPECS: SeedSpec[] = [
  {
    symbol: '005930',
    name: '한빛전자',
    sector: '반도체',
    description: '글로벌 메모리 반도체(DRAM·HBM) 및 파운드리, 가전·스마트폰을 아우르는 국내 대표 시가총액 1위 제조 기업.',
    initialPrice: 74500,
    volatility: 0.032,
    fundamentals: {
      sharesOutstanding: 5_900_000_000,
      eps: 5420,
      bps: 55800,
      roe: 9.7,
      dividendYield: 2.1,
      debtRatio: 26.4,
      revenueGrowth: 14.2,
      beta: 1.15,
      rateSensitivity: -0.45,
      fxSensitivity: 0.55,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '000660',
    name: '대한하이닉스',
    sector: '반도체',
    description: 'AI 서버용 HBM 고대역폭 메모리 선도 기업으로 반도체 업황과 글로벌 빅테크 설비투자에 높은 탄력성을 보임.',
    initialPrice: 186000,
    volatility: 0.044,
    fundamentals: {
      sharesOutstanding: 728_000_000,
      eps: 18400,
      bps: 92500,
      roe: 19.9,
      dividendYield: 0.9,
      debtRatio: 64.1,
      revenueGrowth: 41.5,
      beta: 1.48,
      rateSensitivity: -0.62,
      fxSensitivity: 0.65,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '373220',
    name: '넥스트에너지',
    sector: '2차전지',
    description: '전기차용 파우치·원통형 리튬이온 배터리 및 ESS(에너지저장장치)를 생산하는 글로벌 2차전지 핵심 기업.',
    initialPrice: 382000,
    volatility: 0.048,
    fundamentals: {
      sharesOutstanding: 234_000_000,
      eps: 5120,
      bps: 96400,
      roe: 5.3,
      dividendYield: 0.0,
      debtRatio: 88.3,
      revenueGrowth: 18.6,
      beta: 1.38,
      rateSensitivity: -0.7,
      fxSensitivity: 0.3,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '207940',
    name: '셀바이오로직스',
    sector: '바이오',
    description: '글로벌 제약사 대상 바이오의약품 위탁개발생산(CDMO) 및 바이오시밀러 연구개발 전문 기업.',
    initialPrice: 892000,
    volatility: 0.041,
    fundamentals: {
      sharesOutstanding: 71_174_000,
      eps: 15800,
      bps: 148000,
      roe: 10.7,
      dividendYield: 0.0,
      debtRatio: 33.8,
      revenueGrowth: 22.4,
      beta: 0.85,
      rateSensitivity: -0.58,
      fxSensitivity: 0.42,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '005380',
    name: '코리아모터스',
    sector: '자동차',
    description: '내연기관·하이브리드·전기차(EV)와 로보틱스, 자율주행 모빌리티를 전개하는 글로벌 완성차 제조사.',
    initialPrice: 238500,
    volatility: 0.035,
    fundamentals: {
      sharesOutstanding: 211_000_000,
      eps: 46200,
      bps: 382000,
      roe: 12.1,
      dividendYield: 4.8,
      debtRatio: 168.0,
      revenueGrowth: 8.9,
      beta: 1.02,
      rateSensitivity: -0.25,
      fxSensitivity: 0.72,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '035420',
    name: '네오버',
    sector: '플랫폼',
    description: '검색, 커머스, 핀테크, 클라우드, 초거대 언어모델 기반 디지털 생태계를 운영하는 국내 최대 인터넷 플랫폼.',
    initialPrice: 194500,
    volatility: 0.04,
    fundamentals: {
      sharesOutstanding: 162_400_000,
      eps: 9850,
      bps: 151000,
      roe: 6.5,
      dividendYield: 0.7,
      debtRatio: 44.5,
      revenueGrowth: 11.8,
      beta: 1.24,
      rateSensitivity: -0.75,
      fxSensitivity: -0.15,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '105560',
    name: 'KB국민금융',
    sector: '금융',
    description: '은행·증권·보험·카드를 보유한 국내 대표 종합금융지주. 금리 상승기에 예대마진 개선 수혜와 높은 주주환원율을 제공.',
    initialPrice: 88400,
    volatility: 0.031,
    fundamentals: {
      sharesOutstanding: 403_000_000,
      eps: 13100,
      bps: 147500,
      roe: 8.9,
      dividendYield: 4.6,
      debtRatio: 912.0,
      revenueGrowth: 6.2,
      beta: 0.78,
      rateSensitivity: 0.68,
      fxSensitivity: -0.18,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '012450',
    name: '에어로스페이스',
    sector: '방산/조선',
    description: '자주포·장갑차 등 지상방산 수출과 항공엔진, 우주발사체 사업을 영위하는 방위산업 대표 기업.',
    initialPrice: 312000,
    volatility: 0.052,
    fundamentals: {
      sharesOutstanding: 50_630_000,
      eps: 14200,
      bps: 74500,
      roe: 19.1,
      dividendYield: 0.8,
      debtRatio: 285.0,
      revenueGrowth: 36.4,
      beta: 1.12,
      rateSensitivity: -0.1,
      fxSensitivity: 0.48,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '329180',
    name: '동양중공업',
    sector: '방산/조선',
    description: '친환경 LNG 운반선, 컨테이너선, 해양플랜트 및 선박용 엔진을 건조하는 글로벌 수주 1위 조선사.',
    initialPrice: 178500,
    volatility: 0.046,
    fundamentals: {
      sharesOutstanding: 88_770_000,
      eps: 6850,
      bps: 64200,
      roe: 10.7,
      dividendYield: 1.1,
      debtRatio: 196.0,
      revenueGrowth: 24.1,
      beta: 1.18,
      rateSensitivity: -0.15,
      fxSensitivity: 0.62,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '097950',
    name: '제일푸드',
    sector: '소비재',
    description: '글로벌 간편식(K-Food) 브랜드와 바이오 소재 사업을 영위하는 대표적인 방어적 필수소비재 기업.',
    initialPrice: 289000,
    volatility: 0.026,
    fundamentals: {
      sharesOutstanding: 15_054_000,
      eps: 26400,
      bps: 432000,
      roe: 6.1,
      dividendYield: 2.3,
      debtRatio: 138.0,
      revenueGrowth: 5.4,
      beta: 0.56,
      rateSensitivity: -0.22,
      fxSensitivity: -0.28,
      shortable: false,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '015760',
    name: '한국그리드전력',
    sector: '에너지',
    description: '전력 송배전망 운영과 원전·신재생 에너지 발전을 담당하는 대표 유틸리티 기업. 연료비와 환율 변동에 민감.',
    initialPrice: 22400,
    volatility: 0.033,
    fundamentals: {
      sharesOutstanding: 641_964_000,
      eps: 1980,
      bps: 59800,
      roe: 3.3,
      dividendYield: 1.8,
      debtRatio: 520.0,
      revenueGrowth: 3.8,
      beta: 0.64,
      rateSensitivity: -0.52,
      fxSensitivity: -0.68,
      shortable: false,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '068270',
    name: '바이오젠메드',
    sector: '바이오',
    description: '자가면역질환·항암 항체 치료제를 개발·판매하는 글로벌 바이오 신약 기업. 신약 임상 결과에 따른 변동성 보유.',
    initialPrice: 184000,
    volatility: 0.054,
    fundamentals: {
      sharesOutstanding: 217_000_000,
      eps: 5920,
      bps: 78500,
      roe: 7.5,
      dividendYield: 0.4,
      debtRatio: 21.5,
      revenueGrowth: 28.9,
      beta: 1.05,
      rateSensitivity: -0.66,
      fxSensitivity: 0.35,
      shortable: true,
      marginEligible: true,
      isEtf: false,
    },
  },
  {
    symbol: '069500',
    name: 'K-INDEX 200 ETF',
    sector: 'ETF',
    description: '코스모스 대표 우량주 지수를 1배수로 추종하는 상장지수펀드. 매도 시 증권거래세가 면제됨.',
    initialPrice: 36500,
    volatility: 0.022,
    fundamentals: {
      sharesOutstanding: 180_000_000,
      eps: 0,
      bps: 36500,
      roe: 0,
      dividendYield: 2.2,
      debtRatio: 0,
      revenueGrowth: 0,
      beta: 1.0,
      rateSensitivity: -0.25,
      fxSensitivity: 0.15,
      shortable: false,
      marginEligible: true,
      isEtf: true,
    },
  },
  {
    symbol: '114800',
    name: 'K-인버스 ETF',
    sector: 'ETF',
    description: 'K-INDEX 일간 수익률을 역방향(-1배)으로 추종하는 헤지용 ETF. 하락장 방어에 활용되며 증권거래세 면제.',
    initialPrice: 4120,
    volatility: 0.022,
    fundamentals: {
      sharesOutstanding: 450_000_000,
      eps: 0,
      bps: 4120,
      roe: 0,
      dividendYield: 0,
      debtRatio: 0,
      revenueGrowth: 0,
      beta: -1.0,
      rateSensitivity: 0.25,
      fxSensitivity: -0.15,
      shortable: false,
      marginEligible: false,
      isEtf: true,
      inverseFactor: -1,
    },
  },
];

// Deterministic PRNG for clean initial history
function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function normalRandom(rand: () => number): number {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export const INITIAL_HISTORY_DAYS = 160;
export const START_DATE = '2026-01-05';

export function generateInitialStocks(): { stocks: StockState[]; currentDate: string; baseIndexValue: number } {
  const rand = createSeededRandom(20261226);

  // Build trading day calendar
  const dates: string[] = [START_DATE];
  for (let i = 1; i < INITIAL_HISTORY_DAYS; i++) {
    dates.push(addTradingDays(dates[i - 1], 1));
  }

  // Generate shared market factor series so stocks correlate realistically
  const marketFactors: number[] = [0];
  let drift = 0.0018;
  for (let i = 1; i < INITIAL_HISTORY_DAYS; i++) {
    if (i % 18 === 0) {
      drift = (rand() - 0.46) * 0.0065;
    }
    marketFactors.push(drift + normalRandom(rand) * 0.0165);
  }

  const stocks: StockState[] = INITIAL_STOCK_SPECS.map((spec, idx) => {
    const candles: Candle[] = [];
    // Work forward from a slightly shifted starting price to look organic
    let price = roundToTick(spec.initialPrice * (0.86 + rand() * 0.2));
    const baseVolume = Math.max(
      120_000,
      Math.round((30_000_000_000 / Math.max(1000, spec.initialPrice)) * (0.6 + rand() * 0.9))
    );

    let high52w = price;
    let low52w = price;

    for (let i = 0; i < INITIAL_HISTORY_DAYS; i++) {
      const mRet = spec.fundamentals.inverseFactor
        ? marketFactors[i] * spec.fundamentals.inverseFactor
        : marketFactors[i] * spec.fundamentals.beta;
      const idio = normalRandom(rand) * spec.volatility * (spec.fundamentals.isEtf ? 0.25 : 0.85);
      const meanRev = (spec.initialPrice - price) / spec.initialPrice * 0.02;
      const ret = Math.max(-0.18, Math.min(0.18, mRet + idio + meanRev));

      const open = i === 0 ? price : roundToTick(price * (1 + normalRandom(rand) * 0.004));
      const close = roundToTick(open * (1 + ret));
      const rangeVol = Math.max(Math.abs(ret), spec.volatility * 0.7);
      const high = roundToTick(Math.max(open, close) * (1 + Math.abs(normalRandom(rand)) * rangeVol * 0.75));
      const low = roundToTick(Math.min(open, close) * Math.max(0.75, 1 - Math.abs(normalRandom(rand)) * rangeVol * 0.75));
      const volMult = 0.65 + Math.abs(ret) * 28 + rand() * 0.65;
      const volume = Math.max(10_000, Math.round(baseVolume * volMult));

      candles.push({
        dayIndex: i,
        date: dates[i],
        open,
        high,
        low,
        close,
        volume,
      });

      price = close;
      if (high > high52w) high52w = high;
      if (low < low52w) low52w = low;
    }

    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2];

    return {
      symbol: spec.symbol,
      name: spec.name,
      sector: spec.sector,
      description: spec.description,
      price: last.close,
      prevClose: prev.close,
      open: last.open,
      high: last.high,
      low: last.low,
      volume: last.volume,
      valueTraded: last.close * last.volume,
      intrinsicValue: roundToTick(last.close * (0.94 + rand() * 0.14)),
      momentum: 0,
      volatility: spec.volatility,
      fundamentals: { ...spec.fundamentals },
      candles,
      high52w,
      low52w,
      limitStatus: 'none',
      nextEarningsDay: INITIAL_HISTORY_DAYS + 8 + ((idx * 5) % 24),
      nextDividendDay: INITIAL_HISTORY_DAYS + 18 + ((idx * 7) % 35),
    };
  });

  // Compute K-INDEX from non-ETF market caps, normalized to ~2,740
  const baseCap = stocks
    .filter((s) => !s.fundamentals.isEtf)
    .reduce((acc, s) => acc + s.price * s.fundamentals.sharesOutstanding, 0);

  return {
    stocks,
    currentDate: dates[dates.length - 1],
    baseIndexValue: baseCap / 2742.5,
  };
}

export function createInitialAchievements(): Achievement[] {
  return [
    { id: 'first_trade', title: '첫 거래 체결', description: '주식 시장에서 첫 매수 또는 매도 주문 체결', unlockedAtDay: null },
    { id: 'profit_10m', title: '수익 1,000만 원', description: '초기 자본 대비 순이익 1,000만 원 달성', unlockedAtDay: null },
    { id: 'diversified', title: '분산 투자자', description: '서로 다른 4개 이상 섹터 동시 보유', unlockedAtDay: null },
    { id: 'dividend_hunter', title: '첫 배당 수령', description: '보유 종목으로부터 분기 배당금 수령', unlockedAtDay: null },
    { id: 'short_master', title: '하락장 헤저', description: '공매도 또는 인버스 ETF로 수익 실현', unlockedAtDay: null },
    { id: 'margin_trader', title: '레버리지 운용', description: '신용거래 매수 포지션 체결 경험', unlockedAtDay: null },
    { id: 'return_25', title: '수익률 +25%', description: '총 평가자산 수익률 +25% 이상 돌파', unlockedAtDay: null },
    { id: 'ten_trades', title: '액티브 트레이더', description: '누적 체결 건수 10회 달성', unlockedAtDay: null },
  ];
}
