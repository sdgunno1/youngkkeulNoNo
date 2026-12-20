// 내 예산 계산: 최대 집값(DSR·LTV), 정책대출, 청약 소득 %
// 금융위 2025.6.27·10.15 대책: 6억 한도와 생애최초 LTV 70%는 수도권·규제지역만, 지방 생애최초는 80%
import { S, CHIP, railState } from "./state";
import { eok } from "./util";

export const PER1 = 66.53, PAY: Record<number, number> = { 4: 47.74, 6: 59.96 };
export interface Budget { cash: number; dsr: number; loanCap: number; ltv: number; max: number; limit: string }
/** reg: 규제지역, jb: 지방(수도권 밖) */
export function budget(reg: boolean, jb?: boolean): Budget {
  const dsr = (S.inc * 0.4) / 12 / PER1, loanCap = jb && !reg ? dsr : Math.min(dsr, 6), ltv = S.first ? (jb && !reg ? 0.8 : 0.7) : reg ? 0.4 : 0.7;
  const byLtv = S.cash / (1 - ltv), max = Math.min(S.cash + loanCap, byLtv);
  return { cash: S.cash, dsr, loanCap, ltv, max, limit: S.cash + loanCap <= byLtv ? "소득(DSR)" : "모은 돈(LTV)" };
}

// 정책 주택구입대출(주택도시기금, 2026-12-20 확인 · 2025.6.27. 이후 계약분 한도). 수도권은 LTV 70%, DTI 60%(금리 상단·30년으로 보수 계산)
export const POL_SRC = "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030101.jsp";
export const payPer1 = (r: number) => { const i = r / 1200; return (1e4 * i) / (1 - Math.pow(1 + i, -360)); };
export interface PolLoan { n: string; why?: string; mx?: string; ln?: string; r0?: number; r1?: number; cap?: number; lim?: number; u?: string; up?: boolean; capHit?: boolean }
export function polLoans(bank: number): PolLoan[] {
  const inc = S.inc, c = S.cash, P: PolLoan[] = [];
  const add = (n: string, ok: boolean, why: string, cap: number, lim: number, r0: number, r1: number, u: string) => {
    if (!ok) { P.push({ n, why }); return; }
    const dti = (inc * 0.6) / 12 / payPer1(r1), loan = Math.min(lim, dti), mx = Math.min(cap, c + loan, c / 0.3), ln = Math.max(0, Math.min(loan, mx - c));
    P.push({ n, mx: eok(mx), ln: eok(ln), r0, r1, cap, lim, u, up: mx > bank, capHit: mx >= cap });
  };
  const cap1 = S.nw || S.k2 ? 6 : 5, lim1 = S.nw || S.k2 ? 3.2 : S.first ? 2.4 : 2, inc1 = S.nw ? 8500 : S.first || S.k2 ? 7000 : 6000;
  add("내집마련 디딤돌", inc <= inc1, `부부합산 연소득 ${inc1.toLocaleString()}만 원 초과`, cap1, lim1, 2.85, 4.15, POL_SRC);
  if (S.nw) add("신혼부부전용 구입자금", S.first && inc <= 8500, !S.first ? "생애최초 구입만 가능" : "부부합산 연소득 8,500만 원 초과", 6, 3.2, 2.55, 3.85, "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030601.jsp");
  if (S.bb) add("신생아 특례 디딤돌", inc <= (S.dual ? 20000 : 13000), `부부합산 연소득 ${S.dual ? "2억" : "1.3억"} 초과`, 9, 4, 1.8, 4.5, "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030801.jsp");
  return P;
}

// 청약 특별공급 소득기준: 청약홈 '2025년도 도시근로자 가구원수별 월평균소득'(100%, 원), 6~8인은 LH청약플러스
const UW: Record<number, number> = { 1: 7533763, 2: 7533763, 3: 7533763, 4: 8802202, 5: 9326985, 6: 9906263 };
export const incPct = () => Math.round(((S.inc * 1e4) / 12 / UW[Math.min(6, S.hm || 3)]) * 100);

/** 위쪽 '내 예산' 칩 글자를 고치고 React에 알림 */
export function renderBud() {
  const b0 = budget(false);
  CHIP.bud = S.bon ? `내 예산 ${eok(b0.max)}` : "내 예산 끔";
  CHIP.on2 = S.bon;
  railState();
}

/** 내 예산 화면(React BudgetSheet)에 보일 숫자 */
export interface BudView {
  first: boolean; max0: string; max1: string; max2: string; dsrOver: boolean; cash: string; loanCap: string;
  byInc: string; byLtv: string; ltvPct: number; ltvLoan: string; wInc: string; wLtv: string; incMin: boolean; ltvMin: boolean; dsr: string;
  bank: string; pol: PolLoan[];
}
export function budView(): BudView {
  const b0 = budget(false), b1 = budget(true), b2 = budget(false, true);
  const byInc = b0.cash + b0.loanCap, byLtv = b0.cash / (1 - b0.ltv), top = Math.max(byInc, byLtv, 0.01), w = (v: number) => Math.min(100, (v / top) * 100).toFixed(0);
  return {
    first: S.first, max0: eok(b0.max), max1: eok(b1.max), max2: eok(b2.max), dsrOver: b0.dsr > 6, cash: eok(b0.cash), loanCap: eok(b0.loanCap),
    byInc: eok(byInc), byLtv: eok(byLtv), ltvPct: Math.round(b0.ltv * 100), ltvLoan: eok(byLtv - b0.cash), wInc: w(byInc), wLtv: w(byLtv), incMin: byInc <= byLtv, ltvMin: byLtv < byInc,
    dsr: eok(b0.dsr), bank: eok(b0.max), pol: polLoans(b0.max),
  };
}
