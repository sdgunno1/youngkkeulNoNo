// 내 예산 계산: 최대 집값(DSR·LTV·수도권 한도), 정책대출, 청약 소득 %
// 계산은 loan.ts(순수 함수), 규칙 값은 policy.ts(출처·시행일). 여기서는 화면 상태(S)를 넣어 부를 뿐
import { S, CHIP, railState, type State } from "./state";
import { eok } from "./util";
import { maxPrice, loanFromPay, loanAt, costs, need, monthsToSave, ymTxt, type Lim } from "./costs";
import { budgetOf, polLoansOf, type Budget, type PolLoan } from "./loan";
import { at, val, uwOf, pc, todayKST, type LType } from "./policy";
export type { Budget, PolLoan };

/** 계산에 쓰는 칸만. 기본은 내 예산(S), AI 대화는 저장본을 건드리지 않으려고 대화에서 말한 값을 따로 넣어 같은 함수를 부름 */
export type Bud = Pick<State, "inc" | "cash" | "first" | "mpay" | "rate" | "yrs" | "etc" | "ltype">;
/** reg: 규제지역, jb: 지방(수도권 밖). rate: 가정 금리(%, 기본 내 예산 값) */
export const budget = (reg: boolean, jb?: boolean, rate?: number, d?: string, x: Bud = S): Budget =>
  budgetOf({ inc: x.inc, cash: x.cash, first: x.first, rate: rate ?? x.rate, ltype: x.ltype }, reg, !!jb, d);
export const polLoans = (bank: number, d?: string): PolLoan[] =>
  polLoansOf({ inc: S.inc, cash: S.cash, first: S.first, nw: S.nw, k2: S.k2, bb: S.bb, dual: S.dual, hm: S.hm }, bank, d);

// 청약 특별공급 소득기준: 도시근로자 가구원수별 월평균소득(policy.ts uw, 9인 이상은 8인 + 1인당 더함)
// 반올림 전 값(기준 % 경계 판정용). 화면 숫자는 apl.ts pcShow가 정수로(경계 위면 소수 한 자리)
export const incPct = () => ((S.inc * 1e4) / 12 / uwOf(S.hm || 3)) * 100;

// ── 월 상환 역산(진짜 필요한 돈) ──
/** 대출 한도 묶음: budget()의 LTV·소득(DSR)·집값 구간별 한도 + 사용자가 적은 월 상환액으로 가능한 대출. rate는 DSR 가정 금리에도 쓰임 */
export function lim(reg: boolean, jb?: boolean, rate?: number, yrs?: number, x: Bud = S): Lim {
  const r = rate ?? x.rate, b = budget(reg, jb, r, undefined, x);
  return { ltv: b.ltv, loanCap: b.dsr, payCap: x.mpay > 0 ? loanFromPay(x.mpay, r, yrs ?? x.yrs) : Infinity, caps: b.caps ?? undefined };
}
let _mk = "", _mv: Record<string, number> = {};
/** 지도 색칠·단지 화면에 쓰는 최대 집값(억). 월 상환액을 적었으면 월 상환·모은 돈·부대비용(85㎡ 이하 가정)까지 넣은 더 엄격한 값 */
export function budMax(reg: boolean, jb?: boolean, x: Bud = S): number {
  if (!(x.mpay > 0)) return budget(reg, jb, undefined, undefined, x).max;
  const k = [x.mpay, x.rate, x.yrs, x.cash, x.inc, x.first, x.etc, x.ltype, todayKST()].join(",");
  if (k !== _mk) { _mk = k; _mv = {}; }
  const kk = `${reg ? 1 : 0}${jb ? 1 : 0}`;
  if (_mv[kk] == null) _mv[kk] = maxPrice(x.cash, lim(reg, jb, undefined, undefined, x), x.first, false, x.etc);
  return _mv[kk];
}
/** 내 예산을 이 기기에 저장한 적이 있음(localStorage "ynBud"). 지도 색칠(S.bon)과 상관없이 추천·조건 찾기의 예산 조건은 이것으로 켬 */
export const budSaved = (): boolean => { try { return localStorage.getItem("ynBud") != null; } catch { return false; } };
/** 최대 집값(budMax)을 모은 돈·대출·부대비용으로 나눔(내 예산 막대). 월 상환을 적었으면 모은 돈에서 세금·중개보수 등(cost)을 먼저 뺀 값이 집값에 들어감 */
export function finOf(reg: boolean, jb?: boolean, x: Bud = S): { max: number; cash: number; loan: number; cost: number } {
  const b = budget(reg, jb, undefined, undefined, x), max = budMax(reg, jb, x);
  if (!(x.mpay > 0)) return { max, cash: b.cash, loan: max - b.cash, cost: 0 };
  const loan = loanAt(max, lim(reg, jb, undefined, undefined, x));
  return { max, cash: Math.max(0, max - loan), loan, cost: costs({ price: max * 1e4, first: x.first, over85: false, etc: x.etc }).total / 1e4 };
}
export interface PayView { on: boolean; loan: string; m0: string; m1: string; m2: string; by: string; plain0: string }
/** 내 예산 화면의 '월 상환으로 보면' 숫자 */
export function payView(): PayView {
  const m0 = budMax(false), l0 = lim(false);
  const n = need({ price: m0 * 1e4, first: S.first, over85: false, etc: S.etc }, l0, S.cash, S.rate, S.yrs);
  return { on: S.mpay > 0, loan: eok(l0.payCap), m0: eok(m0), m1: eok(budMax(true)), m2: eok(budMax(false, true)), by: n.by, plain0: eok(budget(false).max) };
}
export interface SaveView { cashN: number; short: string; cash: string; costs: string; loan: string; enough: boolean; time: string; noSave: boolean }
/** '몇 년 모으면': 목표 집값(억)을 수도권 비규제·85㎡ 이하로 보고 필요 현금과 모자란 돈, 걸리는 기간 */
export function saveView(): SaveView | null {
  if (!(S.goal > 0)) return null;
  const n = need({ price: S.goal * 1e4, first: S.first, over85: false, etc: S.etc }, lim(false), S.cash, S.rate, S.yrs);
  const m = monthsToSave(n.short, S.save);
  return { cashN: n.cash, short: eok(Math.max(0, n.short)), cash: eok(n.cash), costs: eok(n.c.total / 1e4), loan: eok(n.loan), enough: n.short <= 0, time: ymTxt(m), noSave: !(S.save > 0) };
}

/** 위쪽 '내 예산' 칩 글자를 고치고 React에 알림 */
export function renderBud() {
  CHIP.bud = S.bon ? `내 예산 ${eok(budMax(false))}` : "내 예산 끔";
  CHIP.on2 = S.bon;
  railState();
}

export const LTYPES: [LType, string][] = [["var", "변동형"], ["mix5", "혼합형(5년 고정)"], ["cyc5", "주기형(5년)"], ["fix", "만기까지 고정"]];
/** 내 예산 화면(React BudgetSheet)에 보일 숫자 */
export interface BudView {
  /** max0~2: 지도 색칠·추천·조건 찾기에 쓰는 최대 집값(budMax, 월 상환을 적었으면 세금·중개보수·월 상환 반영) */
  first: boolean; max0: string; max1: string; max2: string; cash: string;
  byInc: string; byLtv: string; byCap: string; ltvPct: number; wInc: string; wLtv: string; incMin: boolean; ltvMin: boolean; capMin: boolean; dsr: string;
  bank: string; pol: PolLoan[];
  /** DSR 산정 금리 글: 수도권·규제 / 지방 */ rM: string; rL: string; addM: number; addL: number; ltype: string;
  dsrPct: string; term: number; ltvTxt: string; capTxt: string; capNow: number; stressNote?: string; netTxt: string; dti: string; polArea: number;
}
export function budView(): BudView {
  const b0 = budget(false), b1 = budget(true), b2 = budget(false, true), L = val("ltv"), st = at("stress")!, lc = at("loanCap")!, pol = val("pol");
  const top = Math.max(b0.byInc, b0.byLtv, Math.min(b0.byCap, 1e3), 0.01), w = (v: number) => Math.min(100, (v / top) * 100).toFixed(0);
  const r = (v: number) => `${+v.toFixed(2)}%`;
  return {
    first: S.first, max0: eok(budMax(false)), max1: eok(budMax(true)), max2: eok(budMax(false, true)), cash: eok(b0.cash),
    byInc: eok(b0.byInc), byLtv: eok(b0.byLtv), byCap: eok(b0.byCap), ltvPct: Math.round(b0.ltv * 100), wInc: w(b0.byInc), wLtv: w(b0.byLtv),
    incMin: b0.limit === "소득(DSR)", ltvMin: b0.limit === "모은 돈(LTV)", capMin: b0.limit === "대출 상한", dsr: eok(b0.dsr),
    bank: eok(b0.max), pol: polLoans(b0.max),
    rM: r(b0.rate), rL: r(b2.rate), addM: b0.add, addL: b2.add, ltype: (LTYPES.find(([k]) => k === S.ltype) ?? LTYPES[0])[1],
    dsrPct: pc(val("dsr")), term: val("term"),
    ltvTxt: `LTV 비규제 ${pc(L.base)} / 규제 ${pc(S.first ? L.first : L.reg)}${S.first ? ` / 지방 생애최초 ${pc(L.firstLocal)}` : ""}`,
    capTxt: lc.value.map(([hi, c], i, a) => (hi === Infinity ? `${a[i - 1]?.[0] ?? 0}억 초과 ${c}억` : `${i ? `${a[i - 1][0]}억 초과 ` : ""}${hi}억 이하 ${c}억`)).join(", "),
    capNow: b0.caps ? b0.loanCap : 0, stressNote: st.verify, netTxt: `순자산 ${pol.net}억 원 이하(${pol.netYear}년도 기준)`, dti: pc(pol.dti), polArea: pol.area,
  };
}
