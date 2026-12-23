// 은행 대출로 살 수 있는 최대 집값(DSR·LTV·수도권 한도)과 정책대출 최대 집값(순수 함수, 화면·상태와 상관없음)
// 규칙 값은 모두 policy.ts(출처·시행일). 금액 단위: 연봉 만 원, 모은 돈·대출·집값 억 원
import { SRC, val, capAt, stressAdd, type LType } from "./policy";
import { perEok } from "./costs";

export interface BudIn { inc: number; cash: number; first: boolean; /** 가정 금리(%, 앱 가정) */ rate: number; ltype: LType }
export interface Budget {
  cash: number; /** DSR로 가능한 대출(억) */ dsr: number; /** 최대 집값에서 받는 대출 한도(억) */ loanCap: number; ltv: number; max: number;
  byInc: number; byLtv: number; /** 수도권·규제 대출 한도로만 본 최대(지방은 Infinity) */ byCap: number;
  /** 집값 구간별 한도 [이하(억), 한도(억)], 지방 비규제는 null */ caps: [number, number][] | null;
  /** DSR 산정 금리(가정 금리 + 스트레스) */ rate: number; /** 스트레스 가산(%p) */ add: number; metro: boolean; limit: "소득(DSR)" | "모은 돈(LTV)" | "대출 상한";
}
/** reg: 규제지역, jb: 지방(수도권 밖). 수도권·규제지역은 스트레스 3단계·집값 구간별 한도, 지방 비규제는 2단계·한도 없음 */
export function budgetOf(x: BudIn, reg: boolean, jb = false, d?: string): Budget {
  const metro = reg || !jb, yrs = val("term", d), add = stressAdd(metro, x.ltype, yrs, d), rate = x.rate + add;
  const dsr = (x.inc * val("dsr", d)) / 12 / perEok(rate, yrs);
  const L = val("ltv", d), ltv = x.first ? (metro ? L.first : L.firstLocal) : reg ? L.reg : L.base;
  const caps = metro ? val("loanCap", d) : null, byInc = x.cash + dsr, byLtv = x.cash / (1 - ltv);
  let byCap = Infinity;
  // 구간마다 (모은 돈 + 그 구간 한도)와 구간 끝 중 작은 값, 구간 안에 들어오는 것 중 가장 큰 값. 필요 현금은 집값에 따라 줄지 않으므로 세 한도의 최솟값이 답
  if (caps) { byCap = 0; let lo = 0; for (const [hi, c] of caps) { const m = Math.min(x.cash + c, hi); if (m > lo) byCap = Math.max(byCap, m); lo = hi; } }
  const max = Math.max(0, Math.min(byInc, byLtv, byCap));
  const limit = max === byLtv ? "모은 돈(LTV)" : max === byCap ? "대출 상한" : "소득(DSR)";
  return { cash: x.cash, dsr, loanCap: caps ? Math.min(dsr, capAt(max, d)) : dsr, ltv, max, byInc, byLtv, byCap, caps, rate, add, metro, limit };
}

const ek = (v: number) => `${+v.toFixed(2)}억`;
export interface PolIn { inc: number; cash: number; first: boolean; nw: boolean; k2: boolean; bb: boolean; dual: boolean; /** 가구원 수 */ hm: number }
export interface PolLoan {
  n: string; why?: string; mx?: string; mxN?: number; /** 수도권·규제지역 밖(LTV 80%)일 때 더 커지면 그 값 */ mxL?: number; ln?: string;
  r0?: number; r1?: number; cap?: number; lim?: number; ltv?: number; ltvL?: number; u?: string; up?: boolean; capHit?: boolean; note?: string;
}
/** 정책 주택구입대출(주택도시기금). 기본은 수도권·규제지역 LTV, 지방 비규제에서 LTV가 오르면 mxL. DTI는 금리 상단·30년으로 보수 계산 */
export function polLoansOf(x: PolIn, bank: number, d?: string): PolLoan[] {
  const p = val("pol", d), P: PolLoan[] = [];
  const add = (n: string, ok: boolean, why: string, cap: number, lim: number, [r0, r1]: [number, number], ltvL: number, u: string, note?: string) => {
    if (!ok) { P.push({ n, why }); return; }
    const loan = Math.min(lim, (x.inc * p.dti) / 12 / perEok(r1, 30));
    const top = (ltv: number) => Math.min(cap, x.cash + loan, x.cash / (1 - ltv));
    const mx = top(p.ltv), mxL = top(ltvL), ln = Math.max(0, Math.min(loan, mx - x.cash));
    P.push({ n, mx: ek(mx), mxN: mx, mxL: mxL > mx + 1e-9 ? mxL : undefined, ln: ek(ln), r0, r1, cap, lim, ltv: p.ltv, ltvL, u, up: mx > bank, capHit: mx >= cap, note });
  };
  const D = p.ddd, big = x.nw || x.k2, one = x.hm === 1;
  const inc1 = x.nw ? D.inc[2] : x.first || x.k2 ? D.inc[1] : D.inc[0];
  // 1인 가구 = 단독세대주: 만 30세 이상 미혼만, 전용 60㎡·평가액 3억 이하, 한도 1.5억(생애최초 2억). 나이는 입력이 없어 안내만
  const cap1 = one ? D.single.cap : big ? D.cap[1] : D.cap[0], lim1 = one ? D.single.lim[x.first ? 1 : 0] : big ? D.lim[2] : x.first ? D.lim[1] : D.lim[0];
  const note1 = one ? `1인 가구(단독세대주): 만 ${D.single.age}세 이상 미혼만 · 전용 ${D.single.area}㎡(읍·면 70㎡) 이하·평가액 ${D.single.cap}억 이하 · 한도 ${D.single.lim[0]}억(생애최초 ${D.single.lim[1]}억). 만 ${D.single.age}세 미만 단독세대주는 대상 아님(미성년 형제·자매 6개월 이상 부양은 예외)` : undefined;
  add("내집마련 디딤돌", x.inc <= inc1, `부부합산 연소득 ${inc1.toLocaleString()}만 원 초과`, cap1, lim1, D.r, x.first ? p.ltvLocal : p.ltv, SRC.ddd.url, note1);
  if (x.nw) add("신혼부부전용 구입자금", x.first && x.inc <= p.nw.inc, !x.first ? "생애최초 구입만 가능" : `부부합산 연소득 ${p.nw.inc.toLocaleString()}만 원 초과`, p.nw.cap, p.nw.lim, p.nw.r, p.ltvLocal, SRC.nw.url);
  if (x.bb) { const bi = p.bb.inc[x.dual ? 1 : 0]; add("신생아 특례 디딤돌", x.inc <= bi, `부부합산 연소득 ${ek(bi / 1e4)} 초과`, p.bb.cap, p.bb.lim, p.bb.r, x.first ? p.ltvLocal : p.ltv, SRC.bb.url); }
  return P;
}
