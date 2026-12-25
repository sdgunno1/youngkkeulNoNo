// AI 대화의 돈 계산 답. 숫자는 모두 내 예산·단지 화면과 같은 함수(budget.ts·costs.ts)로 내고, 여기서는 표 모양만 만든다
// x: 대화에서 말한 돈을 넣은 값(저장본 S는 건드리지 않음)
import { budMax, finOf, lim, LTYPES, type Bud } from "./budget";
import { costs, monthlyPay, need } from "./costs";
import { eok } from "./util";

export interface Table { t: string; cols: string[]; rows: string[][]; note?: string; asm: string }
/** 지역 종류: [이름, 규제지역, 지방] */
export type Kind = [string, boolean, boolean];
export const KINDS: Kind[] = [["수도권 비규제", false, false], ["규제지역", true, false], ["지방", false, true]];

/** 만 원 → "1,169만" (1억 이상은 "1.2억") — 단지 화면 '필요한 돈'과 같은 표기 */
export const man = (v: number) => (Math.abs(v) >= 1e4 ? eok(v / 1e4) : `${Math.round(v).toLocaleString()}만`);
/** 제목용 금액(6.0억 대신 6억) */
const eok1 = (v: number) => (v >= 1e4 || v === 0 ? `${+(v / 1e4).toFixed(2)}억` : `${Math.round(v).toLocaleString()}만 원`);
/** 연봉(만 원) */
export const incTxt = (v: number) => (v >= 1e4 ? `${+(v / 1e4).toFixed(2)}억 원` : `${v.toLocaleString()}만 원`);
const lt = (x: Bud) => (LTYPES.find(([k]) => k === x.ltype) ?? LTYPES[0])[1];
const asmLoan = (x: Bud) => `금리 ${x.rate}%(${lt(x)}) · ${x.yrs}년 원리금균등 · 생애최초 ${x.first ? "맞음" : "아님"}${x.mpay > 0 ? ` · 월 ${x.mpay.toLocaleString()}만 원까지 상환` : ""} 가정`;

/** 최대 집값·대출·월 상환·부대비용·필요 현금(지역 종류별) */
export function maxAns(x: Bud, ks: Kind[] = KINDS): Table {
  const v = ks.map(([, r, j]) => {
    const f = finOf(r, j, x), c = costs({ price: f.max * 1e4, first: x.first, over85: false, etc: x.etc }).total;
    return { m: budMax(r, j, x), loan: f.loan, pay: monthlyPay(f.loan, x.rate, x.yrs), c, cash: f.cash + c / 1e4 };
  });
  const short = !(x.mpay > 0) && v.some((o) => o.cash > x.cash + 1e-6);
  return {
    t: `연봉 ${incTxt(x.inc)} · 모은 돈 ${eok1(x.cash * 1e4)} 기준`, cols: ks.map((k) => k[0]),
    rows: [["최대 집값", ...v.map((o) => eok(o.m))], ["대출", ...v.map((o) => eok(o.loan))], ["월 상환", ...v.map((o) => man(o.pay))], ["세금·중개", ...v.map((o) => man(o.c))], ["필요 현금", ...v.map((o) => eok(o.cash))]],
    note: short ? "필요 현금은 세금·중개보수까지 넣은 돈이라 모은 돈보다 커요" : undefined, asm: asmLoan(x),
  };
}
/** 집값(만 원)을 살 때 대출·월 상환·세금·필요 현금. cash를 모르면 부족한 돈은 빼고 보여 줌 */
export function priceAns(price: number, x: Bud, ks: Kind[], cashKnown: boolean, over85 = false): Table {
  const v = ks.map(([, r, j]) => need({ price, first: x.first, over85, etc: x.etc }, lim(r, j, undefined, undefined, x), x.cash, x.rate, x.yrs));
  return {
    t: `${eok1(price)} 집을 살 때 · 연봉 ${incTxt(x.inc)}${cashKnown ? ` · 모은 돈 ${eok1(x.cash * 1e4)}` : ""}`, cols: ks.map((k) => k[0]),
    rows: [["대출 최대", ...v.map((n) => eok(n.loan))], ["월 상환", ...v.map((n) => man(n.pay))], ["세금·중개", ...v.map((n) => man(n.c.total))], ["필요 현금", ...v.map((n) => eok(Math.max(0, n.cash)))],
      ...(cashKnown ? [["모은 돈으로", ...v.map((n) => (n.short <= 0 ? "충분" : `${eok(n.short)} 부족`))]] : [])],
    asm: asmLoan(x),
  };
}
/** 세금·중개보수만(지역과 상관없음, 소득·모은 돈이 없어도 됨) */
export function costAns(price: number, first: boolean, over85 = false): Table {
  const c = costs({ price, first, over85 });
  return {
    t: `${eok1(price)} 집을 살 때 드는 비용`, cols: [""],
    rows: [["취득세", man(c.acq - c.firstCut)], ["지방교육세", man(c.edu)], ...(c.rural > 0 ? [["농어촌특별세", man(c.rural)]] : []), ["중개보수(상한)", man(c.broker)], ["합계", man(c.total)]],
    asm: `무주택자가 1채 살 때 · 전용 85㎡ ${over85 ? "초과" : "이하"} · 생애최초 ${first ? "감면 넣음" : "아님"} · 등기비 별도`,
  };
}
/** 대출금(만 원)의 월 상환 */
export const loanAns = (loan: number, x: Pick<Bud, "rate" | "yrs">): Table => ({
  t: `대출 ${eok1(loan)}`, cols: [""], rows: [["월 상환", man(monthlyPay(loan / 1e4, x.rate, x.yrs))]], asm: `금리 ${x.rate}% · ${x.yrs}년 원리금균등 가정`,
});
/** 목표 집값까지 매달 모을 돈(yr년 뒤, 지금 시세 기준) */
export function saveAns(price: number, yr: number | null, x: Bud, k: Kind): Table {
  const n = need({ price, first: x.first, over85: false, etc: x.etc }, lim(k[1], k[2], undefined, undefined, x), x.cash, x.rate, x.yrs);
  const s = Math.max(0, n.short);
  return {
    t: `${eok1(price)} 집 · 연봉 ${incTxt(x.inc)} · 모은 돈 ${eok1(x.cash * 1e4)}`, cols: [k[0]],
    rows: [["필요 현금", eok(Math.max(0, n.cash))], ["더 모을 돈", s > 0 ? eok(s) : "없음"], ...(yr && s > 0 ? [[`${yr}년 동안 매달`, man((s * 1e4) / (yr * 12))]] : [])],
    note: "지금 시세 기준이에요", asm: asmLoan(x),
  };
}
