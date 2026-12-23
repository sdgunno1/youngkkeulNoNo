// 집 살 때 '진짜 필요한 돈' 계산(순수 함수). 화면·상태와 상관없이 숫자만 받고 돌려준다
// 규칙 값(세율·감면·중개보수 표)은 policy.ts에 출처·시행일과 함께 있다(국가법령정보센터 원문, 2026-12-23~24 확인):
//  - 취득세: 지방세법 제11조①8호(유상거래 주택 6억 이하 1%, 6억 초과 9억 이하 (가액×2/3억−3)×1/100 소수 넷째자리, 9억 초과 3%)
//  - 지방교육세: 지방세법 제151조①1호(주택 유상거래는 취득세율×50%로 낸 금액의 20%), 조례 가감 없는 표준세율 가정
//  - 농어촌특별세: 농어촌특별세법 제5조①6호·①1호, 제4조 9·11호 + 시행령 제4조⑤(국민주택규모 85㎡ 이하 비과세)
//  - 생애최초 감면: 지방세특례제한법 제36조의3①(12억 이하, 200만 원·인구감소지역 300만 원 공제, 2028.12.31.까지)
//  - 중개보수: 공인중개사법 시행규칙 제20조①·별표1(매매 상한요율·한도액). 시·도 조례가 이 안에서 정하므로 '상한'으로 표시
// 단위: 집값·부대비용은 만 원, 대출·모은 돈은 억 원(앱의 내 예산과 같음)
import { at, val } from "./policy";

/** 취득세율(소수, 예 0.01 = 1%). price: 만 원. 사이 구간은 제11조①8호 산식(가액×2/3억 − 3)×1/100 */
export function acqRate(price: number, d?: string): number {
  const a = val("acq", d), e = price / 1e4;
  if (e <= a.lo) return a.rLo;
  if (e <= a.hi) return Math.round(((e * 2) / 3 - 3) / 100 * 1e4) / 1e4;
  return a.rHi;
}

/** 중개보수 상한(매수인 한쪽, 만 원). 공인중개사법 시행규칙 별표1 매매·교환 */
export function brokerFee(price: number, d?: string): { fee: number; rate: number; cap?: number } {
  const [, rate, cap] = val("broker", d).find(([hi]) => price < hi)!;
  const fee = price * rate;
  return { fee: cap != null ? Math.min(fee, cap) : fee, rate, cap };
}

export interface CostIn {
  /** 집값(만 원) */ price: number;
  /** 생애최초(본인·배우자 주택 소유 이력 없음, 거주 목적) */ first: boolean;
  /** 전용 85㎡ 초과 */ over85: boolean;
  /** 이사·수리 등 사용자 입력(만 원) */ etc?: number;
  /** 인구감소지역 주택(생애최초 감면 300만 원, 제36조의3①1호라목) */ pd?: boolean;
  /** 기준일(YYYY-MM-DD, 없으면 오늘 — 감면 일몰 판단) */ d?: string;
}
export interface Costs {
  rate: number; acq: number; firstCut: number; edu: number; rural: number;
  broker: number; brokerRate: number; brokerCap?: number; etc: number;
  /** 세금 합(취득세−감면+지방교육세+농특세) */ tax: number;
  /** 부대비용 합(세금+중개보수+사용자 입력) */ total: number;
}
/** 부대비용(만 원). 무주택 → 1주택 취득 가정(다주택 중과 없음). 생애최초 감면은 일몰(2028-12-31) 뒤 0 */
export function costs({ price, first, over85, etc = 0, pd = false, d }: CostIn): Costs {
  const rate = acqRate(price, d), acq = price * rate, F = at("first", d)?.value, E = val("edu", d), R = val("rural", d);
  const firstCut = first && F && price <= F.max ? Math.min(acq, pd ? F.amtPd : F.amt) : 0;
  const edu = price * rate * E.half * E.rate;
  const rural = over85 ? price * R.rate * R.mul + firstCut * R.cut : 0;
  const bf = brokerFee(price, d);
  const tax = acq - firstCut + edu + rural;
  return { rate, acq, firstCut, edu, rural, broker: bf.fee, brokerRate: bf.rate, brokerCap: bf.cap, etc, tax, total: tax + bf.fee + etc };
}

/** 1억 원을 빌렸을 때 원리금균등 월 상환액(만 원) */
export function perEok(rate: number, years: number): number {
  const n = Math.max(1, Math.round(years * 12)), i = rate / 1200;
  return i === 0 ? 1e4 / n : (1e4 * i) / (1 - Math.pow(1 + i, -n));
}
/** 대출(억)의 월 상환액(만 원) */
export const monthlyPay = (loan: number, rate: number, years: number) => loan * perEok(rate, years);
/** 월 상환액(만 원)으로 빌릴 수 있는 돈(억) */
export const loanFromPay = (pay: number, rate: number, years: number) => pay / perEok(rate, years);

export interface Lim {
  /** LTV(소수) */ ltv: number;
  /** 소득(DSR)·지역 상한으로 정한 대출 한도(억) */ loanCap: number;
  /** 사용자가 적은 월 상환액으로 가능한 대출(억), 없으면 Infinity */ payCap: number;
  /** 수도권·규제지역 주담대 한도 [집값 이하(억), 한도(억)] — 집값이 오르면 한도가 줄어듦(policy.ts loanCap) */ caps?: [number, number][];
}
/** 집값(억)에 맞는 구간 한도(억), 구간이 없으면 Infinity */
export const capOf = (caps: [number, number][] | undefined, p: number) => (caps ? (caps.find(([hi]) => p <= hi) ?? [0, 0])[1] : Infinity);
/** 집값(억)에 대해 받을 수 있는 대출(억) */
export const loanAt = (priceEok: number, l: Lim) => Math.max(0, Math.min(priceEok * l.ltv, l.loanCap, l.payCap, capOf(l.caps, priceEok)));

export interface Need { price: number; c: Costs; loan: number; cash: number; short: number; pay: number; by: "LTV" | "소득(DSR)" | "대출 상한" | "월 상환" }
/** 필요 현금(억) = 집값 + 부대비용 − 대출. short: 모은 돈보다 모자란 돈(억, 남으면 음수) */
export function need(ci: CostIn, l: Lim, have: number, rate: number, years: number): Need {
  const p = ci.price / 1e4, c = costs(ci), a = p * l.ltv, loan = loanAt(p, l);
  const by = loan === a ? "LTV" : loan === capOf(l.caps, p) ? "대출 상한" : loan === l.loanCap ? "소득(DSR)" : "월 상환";
  const cash = p + c.total / 1e4 - loan;
  return { price: p, c, loan, cash, short: cash - have, pay: monthlyPay(loan, rate, years), by };
}

/** 모은 돈(억)·대출 한도·부대비용을 모두 넣었을 때 살 수 있는 최대 집값(억). 이분법(필요 현금은 집값에 따라 줄지 않음 — 구간 한도가 줄면 오히려 늘어남) */
export function maxPrice(have: number, l: Lim, first: boolean, over85: boolean, etc = 0): number {
  const ok = (p: number) => p + costs({ price: p * 1e4, first, over85, etc }).total / 1e4 - loanAt(p, l) <= have;
  if (!ok(0)) return 0;
  let lo = 0, hi = 1;
  while (ok(hi) && hi < 1000) hi *= 2;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; ok(m) ? (lo = m) : (hi = m); }
  return lo;
}

/** 모자란 돈(억)을 월 저축액(만 원)으로 모으는 데 걸리는 개월 수(이자·가격 변동 없음). 이미 충분하면 0 */
export const monthsToSave = (short: number, save: number) => (short <= 0 ? 0 : save > 0 ? Math.ceil((short * 1e4) / save) : Infinity);
/** 개월 수 → "3년 4개월" */
export const ymTxt = (m: number) => (!isFinite(m) ? "-" : m <= 0 ? "지금" : `${m >= 12 ? Math.floor(m / 12) + "년 " : ""}${m % 12 ? (m % 12) + "개월" : ""}`.trim());
