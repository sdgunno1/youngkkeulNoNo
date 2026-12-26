// AI 대화의 단지 요약·비교 답 만들기(순수 함수). 단지 값은 app.ts aptFacts, 돈 계산은 내 예산·단지 화면과 같은 함수(budget.ts·costs.ts)만 쓴다
// 차이는 계산해서 보여 주되 어느 쪽이 낫다는 말은 하지 않는다
import { budMax, lim, LTYPES, type Bud } from "./budget";
import { need } from "./costs";
import { val } from "./policy";
import { dist, eok, eokM } from "./util";
import { josa, sideNames, type AptRef } from "./aptName";
import type { BandK } from "./aptVal";

export interface Fact extends AptRef {
  reg: boolean; jb: boolean; pd: boolean;
  /** 고른 면적 타입(없으면 그 면적 거래 없음) */ fa: string | null; area: number | null; /** 대표가(만 원) */ p: number | null; rep: string;
  last: { p: number; d: string; fl: number; r: boolean } | null; jr: number | null; /** 전세가율 아래 한 줄(단지 화면과 같은 글) */ jt: string; /** 1년 전세 중위(만 원) */ jmd: number | null;
  hh: number | null; /** 주차 대수(자료가 있는 곳만) */ park?: number | null; age: number | null; /** 위치가 근사 */ ap: boolean; stn: { n: string; d: number } | null; es: string[]; esN: number; /** 배정 초등학교까지 km */ sch: number | null;
  /** 출퇴근(분), 못 구하면 why */ cm: number | null; why: string;
}
export interface Facts { fs: Fact[]; /** 함께 비교한 면적대(없으면 단지마다 다름) */ k: BandK | null; want: BandK; work: string | null }
/** 비교에서 볼 항목 하나만 */
export type Foc = "price" | "money" | "cm" | "stn" | "sch" | "age" | "hh" | "jr" | "park";
export interface Row { t: string; c: { v: string; s?: string }[] }
export interface AptView { t: string; s: string; rows: Row[]; info: string[]; asm: string }
export interface CmpView { t: string; names: string[]; rows: Row[]; diff: string[]; info: string[]; asm: string }

export const kTxt = (k: BandK) => (k === "L" ? "대형" : `${k}㎡형`);
const man = (v: number) => `${Math.round(v).toLocaleString()}만`;
/** 말한 금액(만 원): 7억·7.5억·5,000만 원 */
const sayP = (v: number) => (v >= 1e4 ? `${+(v / 1e4).toFixed(2)}억` : `${v.toLocaleString()}만 원`);
/** 화면(소수 둘째 자리 억)에서 0이 아닌 차이 */
const MIN = 0.005;
/** 차이 금액(만 원): 화면 숫자(소수 둘째 자리 억)에서 뺀 값 */
const r2 = (p: number) => Math.round(p / 100) * 100;
/** 말한 집값과 대표가의 차이(만 원): 화면에 보이는 대표가(10억 이상은 소수 한 자리)에서 뺌. 그 값으로 0이거나 방향이 바뀌면 실제 차이로 */
const gapP = (p: number, q: number) => { const d = Math.round(parseFloat(eokM(p)) * 1e4) - q; return Math.sign(d) === Math.sign(p - q) ? d : p - q; };
export const gapW = (v: number) => (v >= 1e4 ? `${+(v / 1e4).toFixed(2)}억 원` : `${v.toLocaleString()}만 원`);

/** 그 단지를 살 때의 돈: 내 예산 칸·필요한 돈 칸(단지 화면)과 같은 계산. over 집값이 최대 집값을 넘음 · lack 모은 돈이 모자람(둘 다 화면 숫자로) */
export function moneyOf(f: Fact, x: Bud) {
  if (f.p == null) return null;
  const mx = budMax(f.reg, f.jb, x), gap = f.p / 1e4 - mx;
  const n = need({ price: f.p, first: x.first, over85: f.area != null && f.area > val("rural").area, etc: x.etc, pd: f.pd }, lim(f.reg, f.jb, x.rate, x.yrs, x), x.cash, x.rate, x.yrs);
  return { mx, gap, over: gap >= MIN, cash: Math.max(0, n.cash), short: n.short, lack: n.short >= MIN, pay: n.pay, loan: n.loan };
}
export const asmOf = (x: Bud | null) => (x ? `금리 ${x.rate}%(${(LTYPES.find(([k]) => k === x.ltype) ?? LTYPES[0])[1]}) · ${x.yrs}년 원리금균등 · 생애최초 ${x.first ? "맞음" : "아님"} 가정 · 참고용` : "참고용");
const NA = "자료 없음";
const stnT = (f: Fact) => (f.stn ? { v: f.stn.n, s: `${f.ap ? "≈" : ""}${dist(f.stn.d)}` } : { v: NA });
const schT = (f: Fact) => (f.es.length ? { v: f.es.join("·") + (f.esN > f.es.length ? " 외" : ""), s: f.sch != null ? `${f.ap ? "≈" : ""}${dist(f.sch)}` : undefined } : { v: NA });

/** 세대당 주차 대수(단지 상세·비교 화면과 같은 나눗셈). 자료가 없으면 null */
const parkR = (f: Fact) => (f.park && f.hh ? f.park / f.hh : null);

/** 단지 하나 요약. o.p 말한 집값(만 원) · o.foc 직접 물은 항목(전세·주차는 맨 위 줄로) */
export function aptAns(F: Facts, x: Bud | null, o: { p?: number; foc?: Foc } = {}): AptView {
  const f = F.fs[0], m = x && moneyOf(f, x), rows: Row[] = [], one = (t: string, v: string, s?: string) => rows.push({ t, c: [{ v, s }] });
  one("대표가", f.p != null ? eokM(f.p) : "거래 없음", f.rep || undefined);
  if (f.last) one("마지막 거래", eokM(f.last.p), `${f.last.d} · ${f.last.fl}층${f.last.r ? " · 직거래" : ""}`);
  if (m) {
    // 집값은 예산 안이라도 세금·중개비만큼 모은 돈이 모자랄 수 있음(최대 집값은 월 상환을 적었을 때만 그 비용을 뺀 값)
    one("내 예산", m.over ? `${eok(m.gap)} 초과` : m.lack ? "집값은 예산 안" : "예산 안", `최대 집값 ${eok(m.mx)}${!m.over && !m.lack && -m.gap >= MIN ? ` · ${eok(-m.gap)} 여유` : ""}`);
    one("필요 현금", eok(m.cash), m.lack ? `${m.over ? "모은 돈보다" : "세금·중개비까지"} ${eok(m.short)} 부족` : `모은 돈에서 ${eok(Math.max(0, -m.short))} 남아요`);
    one("월 상환", man(m.pay), `대출 ${eok(m.loan)}`);
  }
  if (F.work) one("출퇴근", f.cm != null ? `약 ${f.cm}분` : "계산 못 함", f.cm != null ? `${F.work} · 지하철 추정` : f.why);
  const st = stnT(f), sc = schT(f);
  one("가까운 역", st.v, st.s); one("배정 초등학교", sc.v, sc.s);
  one("전세가율", f.jr != null ? `${f.jr}%` : "-", f.jt || "거래가 적어 판단 어려움");
  const pk = parkR(f);
  if (o.foc === "jr") rows.unshift(rows.pop()!);
  if (o.foc === "park" && pk != null) rows.unshift({ t: "주차", c: [{ v: `세대당 ${pk.toFixed(1)}대`, s: `모두 ${f.park!.toLocaleString()}대` }] });
  const info = f.p == null ? [`${kTxt(F.want)} 거래가 없어요`] : f.area != null && !inBand(f.area, F.want) ? [`${kTxt(F.want)} 거래가 없어 ${f.area}㎡로 보여 드려요`] : [];
  if (o.p && f.p != null) { const g = f.p - o.p; info.push(`말한 ${sayP(o.p)}은 대표가${Math.abs(g) < 100 ? "와 같아요" : `보다 ${eok(Math.abs(gapP(f.p, o.p)) / 1e4)} ${g > 0 ? "낮아요" : "높아요"}`}`); }
  if (o.foc === "hh" && f.hh == null) info.push("세대수 자료가 없어요");
  if (o.foc === "park" && pk == null) info.push("이 단지 주차 자료는 없어요");
  return { t: f.n, s: [`${f.f} ${f.u}`, f.hh != null ? `${f.hh.toLocaleString()}세대` : "", f.age ? `${f.age}년차` : ""].filter(Boolean).join(" · "), rows, info, asm: asmOf(m ? x : null) };
}
const inBand = (a: number, k: BandK) => (k === "59" ? a >= 55 && a < 65 : k === "84" ? a >= 80 && a < 90 : a >= 100);

const FOC_ROW: Record<Foc, string[]> = { price: ["대표가", "최근 거래"], money: ["대표가", "최대 집값보다", "필요 현금", "모은 돈으로", "월 상환"], cm: ["출퇴근"], stn: ["가까운 역"], sch: ["초등학교"], age: ["연차"], hh: ["세대수"], jr: ["전세가율"], park: ["세대당 주차"] };
/** 2~4곳 비교표와 차이 1~3줄 */
export function cmpAns(F: Facts, x: Bud | null, foc?: Foc | null): CmpView {
  const fs = F.fs, nms = sideNames(fs), ms = x ? fs.map((f) => moneyOf(f, x)) : null, rows: Row[] = [];
  const row = (t: string, g: (f: Fact, i: number) => { v: string; s?: string } | string) => rows.push({ t, c: fs.map((f, i) => { const o = g(f, i); return typeof o === "string" ? { v: o } : o; }) });
  row("전용면적", (f) => (f.area != null ? `${f.area}㎡` : "거래 없음"));
  row("대표가", (f) => (f.p != null ? eokM(f.p) : "-"));
  row("최근 거래", (f) => (f.last ? { v: eokM(f.last.p), s: f.last.d } : "-"));
  if (ms) {
    row("최대 집값보다", (_f, i) => { const m = ms[i]; return !m ? "-" : m.over ? `${eok(m.gap)} 초과` : { v: "예산 안", s: !m.lack && -m.gap >= MIN ? `${eok(-m.gap)} 여유` : undefined }; });
    row("필요 현금", (_f, i) => (ms[i] ? eok(ms[i]!.cash) : "-"));
    row("모은 돈으로", (_f, i) => (!ms[i] ? "-" : ms[i]!.lack ? `${eok(ms[i]!.short)} 부족` : `${eok(Math.max(0, -ms[i]!.short))} 남음`));
    row("월 상환", (_f, i) => (ms[i] ? { v: man(ms[i]!.pay), s: `대출 ${eok(ms[i]!.loan)}` } : "-"));
  }
  if (F.work) row("출퇴근", (f) => (f.cm != null ? `약 ${f.cm}분` : { v: "-", s: f.why }));
  row("가까운 역", stnT); row("초등학교", schT);
  row("세대수", (f) => (f.hh != null ? f.hh.toLocaleString() : NA)); row("연차", (f) => (f.age ? `${f.age}년차` : NA));
  row("전세가율", (f) => (f.jr != null ? { v: `${f.jr}%`, s: f.jmd != null ? `전세 중위 ${eokM(f.jmd)}` : undefined } : { v: "-", s: "거래 적음" }));
  if (foc === "park") row("세대당 주차", (f) => { const r = parkR(f); return r != null ? `${r.toFixed(2)}대` : NA; }); // 비교 화면 '주차/세대'와 같은 자릿수. 물었을 때만
  const info: string[] = [], no = nms.filter((_n, i) => fs[i].p == null);
  if (!F.k) info.push("같은 면적 거래가 없어 단지마다 다른 면적이에요");
  else if (F.k !== F.want) info.push(`${kTxt(F.want)} 거래가 없는 곳이 있어 ${kTxt(F.k)}으로 비교했어요`);
  if (no.length) info.push(`${no.join("·")}${josa(no[no.length - 1], "은", "는")} ${F.k ? kTxt(F.k) + " " : ""}거래가 없어요`);
  if (foc === "cm" && !F.work) info.push("직장을 몰라 출퇴근은 비교하지 못했어요");
  if (foc === "money" && !x) info.push("내 돈을 몰라 필요한 돈은 비교하지 못했어요");
  const keep = foc ? new Set(["전용면적", ...FOC_ROW[foc]]) : null;
  // 모든 단지에 자료가 없는 줄은 뺌. 그 항목을 직접 물었으면 없다고 말함
  const has = (r: Row) => r.c.some((c) => c.v !== NA);
  const rs = (keep ? rows.filter((r) => keep.has(r.t) && (r.t !== "전용면적" || foc === "price" || foc === "money" || foc === "jr")) : rows).filter(has);
  if (foc && FOC_ROW[foc].every((t) => !rs.some((r) => r.t === t)) && rows.some((r) => FOC_ROW[foc].includes(r.t))) info.push(`${FOC_ROW[foc][0].replace("세대당 ", "")} 자료가 없어요`);
  return { t: F.k ? `${kTxt(F.k)} 비교` : "비교(면적 다름)", names: nms, rows: rs, diff: diffs(F, foc ?? null, ms && ms.map((m) => m && m.pay)), info, asm: `${F.work && (!foc || foc === "cm") ? `출퇴근은 ${F.work}까지 지하철 추정 · ` : ""}${asmOf(!foc || foc === "money" ? x : null)}` };
}

/** 앱이 계산한 차이만 1~3줄 */
export function diffs(F: Facts, foc: Foc | null, pay?: (number | null | false)[] | null): string[] {
  const fs = F.fs, nms = sideNames(fs), nm = (i: number) => nms[i], ga = (w: string) => w + josa(w, "이", "가");
  /** 값이 가장 작은·큰 곳. 자료 없는 곳이 있으면 null */
  const ext = (g: (f: Fact, i: number) => number | null) => {
    const v = fs.map(g);
    if (v.some((a) => a == null)) return null;
    const w = v as number[], lo = Math.min(...w), hi = Math.max(...w), at = (x: number) => w.flatMap((a, i) => (a === x ? [nm(i)] : [])).join("·");
    return { lo, hi, d: hi - lo, a: at(lo), b: at(hi) };
  };
  const two = fs.length === 2, same = !!F.k;
  // [이어 쓰는 꼴, 끝맺는 꼴]
  type S = [string, string] | null;
  const price = (): S => {
    const e = same ? ext((f) => (f.p != null ? r2(f.p) : null)) : null;
    if (!e) return null;
    if (e.d < 100) return ["대표가는 거의 같고", "대표가는 거의 같아요"];
    return two ? [`${ga(e.a)} ${gapW(e.d)} 싸고`, `${ga(e.a)} ${gapW(e.d)} 싸요`] : [`대표가는 ${ga(e.a)} 가장 낮고(${eokM(e.lo)}) ${ga(e.b)} 가장 높고(${eokM(e.hi)})`, `대표가는 ${ga(e.a)} 가장 낮고(${eokM(e.lo)}) ${ga(e.b)} 가장 높아요(${eokM(e.hi)})`];
  };
  const low = (g: (f: Fact, i: number) => number | null, t: string, un: (v: number) => string, adj: [string, string], min: number, tie: string): S => {
    const e = ext(g);
    if (!e) return null;
    if (e.d < min) return [`${t} ${tie}고`, `${t} ${tie}아요`];
    return two ? [`${t} ${ga(e.a)} ${un(e.d)} ${adj[0]}`, `${t} ${ga(e.a)} ${un(e.d)} ${adj[1]}`] : [`${t} ${ga(e.a)} 가장 ${adj[0]}`, `${t} ${ga(e.a)} 가장 ${adj[1]}(${un(e.lo)})`];
  };
  const m10 = (k: number | null | undefined) => (k == null ? null : Math.round(k * 100) * 10);
  const mt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}km` : `${v}m`);
  const cm = () => (F.work ? low((f) => f.cm, "출퇴근은", (v) => `${v}분`, ["짧고", "짧아요"], 5, "비슷하") : null);
  const stn = () => low((f) => m10(f.stn?.d), "역은", mt, ["가깝고", "가까워요"], 50, "비슷하게 가깝");
  const sch = () => low((f) => m10(f.sch), "초등학교는", mt, ["가깝고", "가까워요"], 50, "비슷하게 가깝");
  const age = () => low((f) => f.age, "연차는", (v) => `${v}년`, ["적고", "적어요"], 1, "같");
  const jr = () => low((f) => f.jr, "전세가율은", (v) => `${v}%${two ? "p" : ""}`, ["낮고", "낮아요"], 1, "같");
  const pays = () => (pay && same ? low((_f, i) => (typeof pay[i] === "number" ? Math.round(pay[i] as number) : null), "월 상환은", (v) => `${v.toLocaleString()}만 원`, ["적고", "적어요"], 1, "같") : null);
  const hh = (): S => { const e = ext((f) => f.hh); return !e ? null : e.d < 1 ? ["세대수는 같고", "세대수는 같아요"] : two ? [`세대수는 ${ga(e.b)} ${e.d.toLocaleString()}세대 많고`, `세대수는 ${ga(e.b)} ${e.d.toLocaleString()}세대 많아요`] : [`세대수는 ${ga(e.b)} 가장 많고`, `세대수는 ${ga(e.b)} 가장 많아요(${e.hi.toLocaleString()}세대)`]; };
  const park = (): S => { const e = ext((f) => { const r = parkR(f); return r == null ? null : Math.round(r * 100); }); return !e ? null : e.d < 1 ? ["주차는 같고", "주차는 같아요"] : two ? [`주차는 ${ga(e.b)} 세대당 ${e.d / 100}대 많고`, `주차는 ${ga(e.b)} 세대당 ${e.d / 100}대 많아요`] : [`주차는 ${ga(e.b)} 가장 많고`, `주차는 ${ga(e.b)} 가장 많아요(세대당 ${(e.hi / 100).toFixed(2)}대)`]; };
  const fix = (s: string) => s.replace(/비슷하아요/, "비슷해요").replace(/가깝아요/, "가까워요").replace(/비슷하고$/, "비슷하고") + ".";
  /** 두 가지를 한 줄로 */
  const join = (a: S, b: S) => (a && b ? (two ? `${a[0]}, ${b[1]}` : `${a[1]}. ${b[1]}`) : a ? a[1] : b ? b[1] : "");
  const G: Record<Foc, () => S> = { price, money: price, cm, stn, sch, age, hh, jr, park };
  const L = foc ? (foc === "money" ? [join(price(), pays())] : [G[foc]()?.[1] ?? ""]) : [join(price(), cm()), join(stn(), sch()), join(age(), hh())];
  return L.filter(Boolean).map(fix);
}
