// AI 대화의 전세대출 문답(순수 함수, 외부 AI 없음): 주택도시기금 4종(일반 버팀목·청년전용·신혼부부전용·신생아 특례)의 한도·금리·조건
// - 숫자는 policy.ts의 jl(기금포털 원문)만. 은행 전세대출은 앱에 숫자가 없다고 말함. '된다'고 단정하지 않고 '조건이 맞아요'·'최대 ○○'으로
// - 한도 = 상품 한도와 보증금 × 비율 중 작은 금액(만 원 미만 버림). 답이 달라지는 것만 하나씩 묻고, 모른다고 하면 '확인' 표시로 보임
// - 소득·나이·가족은 이 파일 밖으로 나가지 않음. 다른 문답(전세 안전·집 찾기·매매 대출·청약)의 말이면 null
import type { AplMe } from "./apl";
import { josa } from "./aptName";
import type { Row } from "./aptAns";
import { leafsOf, type ABtn, type View } from "./aplAns";
import { onlyAmt, otherOf, readMe, readReg } from "./aplDlg";
import { STOP, STOP_T, askOff } from "./askDlg";
import { isHug } from "./jeoDlg";
import { readMoney } from "./money";
import { SRC, val } from "./policy";
import { JALL, isJ } from "./rank";
import { ASKBAN, SHY, spot } from "./say";
import type { Dlg, Env, Step } from "./dlg";

// ── 상품 ──
/** 일반 버팀목 · 청년전용 · 신혼부부전용 · 신생아 특례 */
export type LP = "std" | "yg" | "nw" | "bb";
const LPS: LP[] = ["std", "yg", "nw", "bb"];
const NM: Record<LP, string> = { std: "일반 버팀목", yg: "청년전용", nw: "신혼부부전용", bb: "신생아 특례" }, SAY: Record<LP, string> = { std: "일반 버팀목", yg: "청년 전세대출", nw: "신혼부부 전세대출", bb: "신생아 특례 전세대출" };
const PAGE: Record<LP, string> = { std: SRC.jl.url, yg: SRC.jlYg.url, nw: SRC.jlNw.url, bb: SRC.jlBb.url };
/** 한 사람의 조건(모두 정해진 것) */
export interface LFact { /** 보증금(만 원). null이면 모름 */ dep: number | null; metro: boolean; nw: boolean; bb: boolean; k2: boolean; /** 부부 합산 연소득 */ inc: number; dual: boolean; /** 부부 중 한 명의 연소득이 5천만 원 이하 */ ap: boolean; age: number; /** 단독세대주 */ solo: boolean; /** 부부 중 많은 쪽 연소득(모르면 null) */ each: number | null }
type Why = "dep" | "who" | "inc" | "adult";
/** 상품 하나의 한도(만 원). 안 맞으면 까닭 */
export function loanOf(p: LP, f: LFact, d?: string): { ok: boolean; lim: number; no: Why[]; cap: number; inc: number } {
  const J = val("jl", d), at = f.metro ? 0 : 1, big = f.nw || f.k2 ? 1 : 0, kidInc = f.nw ? J.inc[2] : f.k2 ? J.inc[1] : J.inc[0], no: Why[] = [];
  const cap = p === "std" ? J.std.cap[big][at] : p === "yg" ? J.yg.cap : J[p].cap[at], inc = p === "nw" ? J.nw.inc : p === "bb" ? J.bb.inc[f.dual ? 1 : 0] : kidInc;
  if (f.age < J.adult) no.push("adult");
  if (f.dep != null && f.dep > cap) no.push("dep");
  if ((p === "yg" && (f.age < J.yg.age[0] || f.age > J.yg.age[1])) || (p === "nw" && !f.nw) || (p === "bb" && !f.bb)) no.push("who");
  if ((f.inc > inc && !(p === "nw" && f.ap)) || (p === "bb" && f.each != null && f.each > J.bb.inc[0])) no.push("inc");
  const top = p === "std" ? J.std.lim[big][at] : p === "yg" ? (f.age < J.yg.u25[0] && f.solo ? J.yg.u25[1] : J.yg.lim) : p === "nw" ? J.nw.lim[at] : J.bb.lim, pct = p === "std" ? J.std.pct[big] : J[p].pct;
  return { ok: !no.length, lim: f.dep == null ? top : Math.min(top, Math.floor((f.dep * pct) / 100 + 1e-6)), no, cap, inc };
}

// ── 들은 값 ──
/** 말한 값. dep 보증금 · metro 수도권 · age 만 나이 범위 · inc 부부 합산 연소득(만 원, incR 이하·초과로 말함) · want 말한 대출 금액 · cash 말한 내 돈 */
interface Said { dep?: number; metro?: boolean; me: Partial<AplMe>; age?: [number, number]; nw?: boolean; bb?: boolean; k2?: boolean; inc?: number; incR?: "이하" | "초과"; /** 물은 가족 조건이 모두 아니라고 함 */ none?: boolean; /** 결혼할 예정이라고만 함 */ plan?: boolean; dual?: boolean; ap?: boolean; each?: number; own?: boolean; solo?: boolean; want?: number; cash?: number }
type FK = "metro" | "nw" | "bb" | "k2" | "inc" | "dual" | "ap" | "age" | "solo";
/** 되물은 것. fam 신혼·출산·자녀를 한 번에, soon 3개월 안에 결혼하는지 */
type LQ = "dep" | "fam" | "soon" | FK;
/** 무엇을 물었나: 한도 · 필요한 내 돈 · 금리 · 조건 */
type LF = "lim" | "need" | "rate" | "cond";
export interface LoanSt { x: Said; pr: LP | null; f: LF; q: LQ | null; /** 모른다고 한 것 */ sk: LQ[]; /** 다른 사람 이야기라 내 저장값을 쓰지 않음 */ oth?: boolean }
/** 다음에 전세대출을 다시 물을 때 쓸 내 이야기(보증금·지역은 뺌) */
export type LoanMem = Said;

/** 저장한 값 < 청약 문답에서 들은 값 < 여기서 말한 값. 모르는 칸은 undefined */
interface Know { dep: number | null; metro?: boolean; nw?: boolean; bb?: boolean; k2?: boolean; inc?: number; dual?: boolean; ap?: boolean; each: number | null; age?: [number, number]; solo?: boolean; own: boolean; /** 저장한 값을 씀 */ sv: boolean; /** 미혼이라 아이가 없는 것으로 봄 */ noKid: boolean; m: Partial<AplMe> }
function know(st: LoanSt, d: Dlg, e: Env): Know {
  const x = st.x, my = !st.oth, sv: Partial<AplMe> = my ? { ...(e.ask?.me ?? {}) } : {}, h: Partial<AplMe> = { ...(my ? d.as.me : {}), ...x.me }, fam = my ? e.ask?.fam : null, J = val("jl", e.ask?.d);
  if (h.married != null && h.married !== sv.married) { delete sv.myr; }
  const m: Partial<AplMe> = { ...sv, ...h }, inc0 = my ? d.as.inc ?? d.inc ?? (e.saved ? e.bud.inc : null) : null, c = ctxOf(d, e), noKid = m.married === false && m.minors == null && x.bb == null && x.k2 == null && !x.nw;
  const nw = x.nw ?? (x.plan ? undefined : m.married === false ? false : m.married && m.myr != null ? m.myr <= J.nw.yrs : fam?.nw ? true : undefined);
  const bb = x.bb ?? (m.baby === false || m.minors === 0 || noKid ? false : fam?.bb ? true : undefined), k2 = x.k2 ?? (m.minors != null ? (m.minors >= 2 ? true : m.adults ? undefined : false) : noKid ? false : fam?.k2 ? true : undefined);
  const age = x.age ?? (m.age ? ([m.age, m.age] as [number, number]) : undefined), inc = x.inc ?? inc0 ?? undefined, dual = x.dual ?? (my ? d.as.dual ?? (e.ask?.dual || undefined) : undefined) ?? (m.married === false && !nw && !bb ? false : undefined);
  const solo = x.solo ?? (nw || bb || k2 || m.married || (m.minors ?? 0) > 0 ? false : undefined);
  return { dep: x.dep ?? (st.sk.includes("dep") ? null : c.dep), metro: x.metro ?? c.metro, nw, bb, k2, inc, dual, ap: x.ap ?? (inc != null && inc <= J.nw.ap ? true : undefined), each: x.each ?? null, age, solo, own: x.own ?? m.own === "now", noKid, m, sv: my && ((x.inc == null && d.as.inc == null && d.inc == null && inc != null) || (!x.age && !d.as.me.age && !!sv.age) || (x.nw == null && nw != null && h.married == null)) };
}
/** 전세로 찾던 조건이나 전세를 보던 단지의 보증금·지역 */
function ctxOf(d: Dlg, e: Env): { dep: number | null; metro?: boolean } {
  const cap = (li: number[]) => { const a = li.map((i) => !e.P.rj?.[i]?.[1]); return a.length && a.every((v) => v === a[0]) ? a[0] : undefined; };
  if (d.goal?.k === "apt" && d.goal.jeo && d.ap.cur) return { dep: d.goal.dep ?? null, metro: cap([d.ap.cur.li]) };
  if (!isJ(d.chips) || d.as.goal) return { dep: null };
  const j = d.chips.find((c) => c.t === "jmax") as { v: number }, li = d.chips.flatMap((c) => (c.t === "region" ? c.li : []));
  return { dep: j.v < JALL ? Math.round(j.v * 1e4) : null, metro: cap(li) };
}

// ── 답이 달라지는지 ──
const QF: FK[] = ["metro", "nw", "bb", "k2", "inc", "dual", "ap", "age", "solo"];
interface Case { f: LFact; r: ReturnType<typeof loanOf>[] }
/** 모르는 칸을 모두 바꿔 가며 계산한 결과 */
function cases(K: Know, ps: LP[], d?: string): Case[] {
  const J = val("jl", d), B = [true, false], one = <T,>(v: T | undefined, all: T[]): T[] => (v === undefined ? all : [v]), o: Case[] = [], ages = [[J.adult, J.yg.u25[0] - 1], [J.yg.u25[0], J.yg.age[1]], [J.yg.age[1] + 1, 99]];
  const A = K.age ? (K.age[0] === K.age[1] ? [K.age[0]] : ages.filter(([a, z]) => K.age![0] <= z && K.age![1] >= a).map(([a]) => Math.max(a, K.age![0]))) : ages.map(([a]) => a), I = one(K.inc, [...J.inc, ...J.bb.inc, J.bb.inc[1] + 1]);
  for (const metro of one(K.metro, B)) for (const nw of one(K.nw, B)) for (const bb of one(K.bb, B)) for (const k2 of one(K.k2, B)) for (const inc of I) for (const dual of one(K.dual, B)) for (const ap of one(K.ap, inc <= J.nw.ap ? [true] : B)) for (const age of A) for (const solo of nw || bb || k2 ? [false] : one(K.solo, B)) {
    const f: LFact = { dep: K.dep, metro, nw, bb, k2, inc, dual, ap, age, solo, each: K.each };
    o.push({ f, r: ps.map((p) => loanOf(p, f, d)) });
  }
  return o;
}
/** 그 칸에 따라 답(맞는지·한도)이 달라지는 상품이 있나. i를 주면 그 상품만 */
function matters(cs: Case[], k: FK, i?: number): boolean {
  const m = new Map<string, string>(), sig = (c: Case) => (i != null ? [c.r[i]] : c.r).map((r) => (r.ok ? r.lim : "x")).join();
  for (const c of cs) { const key = QF.map((q) => (q === k ? "" : String(c.f[q]))).join("|"), s = sig(c), w = m.get(key); if (w == null) m.set(key, s); else if (w !== s) return true; }
  return false;
}
/** 답이 달라지는 연소득 경계 */
function incCut(K: Know, st: LoanSt, d?: string): number[] {
  const J = val("jl", d), sig = (n: number) => cases({ ...K, inc: n }, st.pr ? [st.pr] : LPS, d).map((c) => c.r.map((r) => (r.ok ? r.lim : "x")).join()).filter((v, i, a) => a.indexOf(v) === i).sort().join("|");
  return [...J.inc, ...J.bb.inc].filter((n) => sig(n) !== sig(n + 1));
}
/** 다음에 물을 것 */
function nextQ(st: LoanSt, K: Know, d?: string): LQ | null {
  if (K.dep == null && !st.sk.includes("dep")) return "dep";
  if (st.q === "soon" && K.nw == null && !st.sk.includes("nw")) return "soon";
  if (st.sk.filter((k) => !["nw", "bb", "k2"].includes(k) || !st.sk.includes("fam")).length > 1) return null; // 두 번 모른다고 하면 그만 묻고 보여 줌
  const cs = cases(K, st.pr ? [st.pr] : LPS, d), on = (k: FK) => K[k] === undefined && !st.sk.includes(k) && matters(cs, k);
  if (on("metro")) return "metro";
  const fam = (["nw", "bb", "k2"] as const).filter(on);
  if (fam.length) return fam.length > 1 && K.m.married !== true ? "fam" : fam[0];
  if (on("inc") && incCut(K, st, d).length > 3) return null; // 가족을 몰라 소득 기준이 여럿이면 조건을 적어 보여 줌
  for (const k of ["inc", "dual", "ap"] as const) if (on(k) && !st.sk.includes("inc")) return k; // 소득을 모르면 맞벌이·신청인 소득도 묻지 않음
  const a = K.age; if ((!a || a[0] !== a[1]) && !st.sk.includes("age") && matters(cs, "age")) return "age";
  return on("solo") && !st.sk.includes("age") ? "solo" : null;
}

// ── 글자 ──
/** 만 원 → 2.4억 · 1억 2,345만 · 8,000만(반올림하지 않음) */
export const won = (v0: number): string => { const v = Math.floor(v0 + 1e-6), a = Math.floor(v / 1e4), b = v % 1e4; return !v ? "0원" : !a ? `${b.toLocaleString()}만` : b % 100 ? `${a}억 ${b.toLocaleString()}만` : `${+(v / 1e4).toFixed(2)}억`; };
const wonW = (v: number) => { const x = won(v); return /만$/.test(x) ? x + " 원" : x; };
const b = (...x: string[]): ABtn[] => x.map((t) => ({ t, say: t })), say = (t: string, s: string): ABtn => ({ t, say: s });
const rate = (p: LP, d?: string) => { const r = val("jl", d)[p].r; return `${r[0].toFixed(1)}~${r[1].toFixed(1)}%`; };
const two = (a: number[]) => (a[0] === a[1] ? won(a[0]) : `수도권 ${won(a[0])} · 그 외 ${won(a[1])}`);
const GUIDE = (p: LP | null): ABtn => ({ t: "공식 안내", url: PAGE[p ?? "std"] }), LIST = say("상품별 조건", "전세대출 종류 알려줘"), CALC = say("내 조건으로 계산", "전세대출 얼마까지 돼?");
const CUT = "보증 심사에서 줄 수 있어요.", BANK = "은행 전세대출은 보증기관·은행마다 달라 앱에 숫자가 없어요.";
function srcT(d?: string): string {
  const J = val("jl", d);
  return `주택도시기금 기금포털(2026.12.26 확인) · 새로 계약할 때 기준 · 한도는 상품 한도와 보증금의 ${J.std.pct[1]}%(일반 버팀목은 ${J.std.pct[0]}%, 신혼·2자녀 이상이면 ${J.std.pct[1]}%) 중 작은 금액 · 세대원 모두 무주택 · 부부 순자산 ${won(J.net)} 이하 · 전용 ${J.area}㎡ 이하(청년전용 말고는 수도권 밖 읍·면 ${J.areaR}㎡, 만 ${J.yg.u25[0]}세 미만 단독세대주는 ${J.yg.u25[2]}㎡) · 기금대출, 전세대출, 주택담보대출을 이미 쓰고 있으면 안 맞음(예외 있음)`;
}
/** 답에 쓴 값 한 줄 */
function useT(st: LoanSt, K: Know): string {
  const a = K.age, o = [K.dep != null ? `보증금 ${won(K.dep)}` : "", K.metro != null ? (K.metro ? "수도권" : "수도권 밖") : "", K.nw ? "신혼" : K.nw === false && K.m.married === false ? "미혼" : "", K.bb ? "2년 안 출산" : "", K.k2 ? "자녀 2명 이상" : "", K.inc != null ? (K.inc ? `연소득 ${st.x.incR === "초과" ? `${won(K.inc - 1)} 초과` : `${won(K.inc)}${st.x.incR ? " 이하" : ""}`}` : "소득 없음") : "", K.dual && K.inc != null ? "맞벌이" : "", a ? (a[0] === a[1] ? `만 ${a[0]}세` : a[1] >= 90 ? `만 ${a[0]}세 이상` : `만 ${a[0]}~${a[1]}세`) : "", "무주택"];
  return `${o.filter(Boolean).join(" · ")} 기준${K.sv ? "(저장한 내 정보 포함)" : ""}${K.noKid ? " · 아이는 없는 것으로 계산했어요" : ""}`;
}
/** 안 맞는 까닭 한마디 */
function whyT(p: LP, c: Case[], i: number, d?: string): string {
  const J = val("jl", d), all = (w: Why) => c.every((x) => x.r[i].no.includes(w)), r = c.map((x) => x.r[i]), mx = (f: (x: (typeof r)[number]) => number) => Math.max(...r.map(f));
  if (all("adult")) return `만 ${J.adult}세부터`;
  if (all("dep")) return `보증금 ${won(mx((x) => x.cap))}까지`;
  if (all("who")) return p === "yg" ? `만 ${J.yg.age[0]}~${J.yg.age[1]}세` : p === "nw" ? `혼인 ${J.nw.yrs}년 이내` : `${J.bb.yrs}년 안 출산`;
  return `연소득 ${won(mx((x) => x.inc))}까지`;
}
const WT: Record<FK, string> = { metro: "지역", nw: "신혼인지", bb: "출산", k2: "자녀 수", inc: "연소득", dual: "맞벌이", ap: "신청인 소득", age: "나이", solo: "세대" };

// ── 답 ──
function limView(st: LoanSt, K: Know, d: string | undefined, info: string[]): View {
  const ps = st.pr ? [st.pr] : LPS, cs = cases(K, ps, d), J = val("jl", d), dep = K.dep;
  const L = ps.map((p, i) => { const ok = cs.filter((c) => c.r[i].ok), lims = [...new Set(ok.map((c) => c.r[i].lim))]; return { p, i, all: ok.length === cs.length, any: ok.length > 0, max: Math.max(0, ...lims), wh: ok.length === cs.length && lims.length < 2 ? [] : QF.filter((k) => (k === "age" ? !K.age || K.age[0] !== K.age[1] : K[k] === undefined) && matters(cs, k, i)).map((k) => WT[k]) }; });
  const Y = L.filter((x) => x.any).sort((a, z) => z.max - a.max || val("jl", d)[a.p].r[0] - val("jl", d)[z.p].r[0]), N = L.filter((x) => !x.any), nt = N.map((x) => `${NM[x.p]}(${whyT(x.p, cs, x.i, d)})`).join(", ");
  const top = Y[0], one = st.pr ? NM[st.pr] + " " : "", src = srcT(d), note = useT(st, K);
  if (!top) {
    const over = dep != null && cs.every((c) => c.r.every((r) => r.no.includes("dep"))), cap = Math.max(...cs.flatMap((c) => c.r.map((r) => r.cap)));
    return { t: over ? `보증금 ${won(dep!)}${josa(won(dep!).replace(/원$/, ""), "은", "는")} 대상이 아니에요` : st.pr ? `${NM[st.pr]}${josa(NM[st.pr], "은", "는")} 조건이 안 맞아요` : "조건이 맞는 상품이 없어요", info, p: [over ? `${one || "주택도시기금 전세대출은 "}보증금 ${won(cap)}까지예요.` : st.pr ? `이 상품 기준: ${whyT(st.pr, cs, 0, d)}` : `안 맞는 상품: ${nt}`, BANK], note, src, btns: [...(st.pr ? [say("다른 상품도 보기", "다른 상품은?")] : []), LIST, GUIDE(st.pr)] };
  }
  const sure = Y.some((x) => x.all && !x.wh.length && x.max === top.max), pick = sure ? "" : "조건에 따라 ", mx = top.max, need = dep != null ? dep - mx : 0;
  const cell = (x: (typeof Y)[number]) => ({ v: `${x.wh.length ? "최대 " : ""}${won(x.max)}`, ...(x.wh.length ? { s: `${x.wh.join("·")} 확인` } : {}) });
  const rows: Row[] = Y.map((x) => ({ t: NM[x.p], c: [cell(x), { v: rate(x.p, d) }, ...(dep != null ? [{ v: won(dep - x.max) }] : [])] })), p: string[] = [];
  if (st.x.want) p.push(`말한 대출 ${won(st.x.want)}${josa(won(st.x.want).replace(/원$/, ""), "은", "는")} ${st.x.want <= mx ? "최대 한도 안이에요" : "최대 한도보다 커요"}.`);
  if (st.x.cash != null && dep != null) p.push(need > st.x.cash ? `한도까지 빌려도 내 돈 ${won(st.x.cash)}으로는 ${wonW(need - st.x.cash)} 모자라요.` : `한도까지 빌리면 내 돈 ${won(st.x.cash)} 안이에요.`);
  p.push(CUT); if (nt) p.push(`안 맞는 상품: ${nt}`);
  if (dep == null) p.push(`보증금의 ${J.std.pct[0]}~${J.std.pct[1]}%가 한도보다 작으면 그 금액까지예요.`);
  return {
    t: st.f === "need" && dep != null ? `${one}${pick}내 돈은 적어도 ${wonW(need)}${josa(wonW(need), "이", "가")} 필요해요` : `${one}${dep != null ? `보증금 ${won(dep)}이면 ` : ""}${pick}한도는 최대 ${wonW(mx)}${josa(wonW(mx), "이에요", "예요")}`,
    info, cols: ["한도", "금리(연)", ...(dep != null ? ["필요한 내 돈"] : [])], rows, p, note, src,
    btns: [...(st.pr ? [say("다른 상품도 보기", "다른 상품은?")] : []), LIST, ...(dep != null && dep >= 1e4 && !st.pr ? [say(`전세 ${won(dep)} 이하 찾기`, `전세 ${won(dep)} 이하로 찾아줘`)] : []), GUIDE(top.p)],
  };
}
/** 상품 하나의 조건, 또는 네 가지 */
function condView(pr: LP | null, d: string | undefined, info: string[]): View {
  const J = val("jl", d), i3 = `${won(J.inc[0])} 이하`, incS = `2자녀 이상 ${won(J.inc[1])}, 신혼 ${won(J.inc[2])}`, one = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
  const D: Record<LP, { who: string; inc: [string, string?]; cap: [string, string?]; lim: [string, string?]; pct: string; top: number }> = {
    std: { who: `만 ${J.adult}세 이상 세대주`, inc: [i3, incS], cap: [two(J.std.cap[0]), `신혼·2자녀 이상 ${two(J.std.cap[1])}`], lim: [two(J.std.lim[0]), `신혼·2자녀 이상 ${two(J.std.lim[1])}`], pct: `${J.std.pct[0]}%, 신혼·2자녀 이상 ${J.std.pct[1]}%`, top: J.std.lim[1][0] },
    yg: { who: `만 ${J.yg.age[0]}~${J.yg.age[1]}세 세대주(예비 포함)`, inc: [i3, incS], cap: [won(J.yg.cap)], lim: [won(J.yg.lim), `만 ${J.yg.u25[0]}세 미만 단독세대주 ${won(J.yg.u25[1])}`], pct: `${J.yg.pct}%`, top: J.yg.lim },
    nw: { who: `혼인 ${J.nw.yrs}년 이내 또는 ${J.nw.mon}개월 안 결혼 예정`, inc: [`${won(J.nw.inc)} 이하`, `넘으면 신청인 소득이 ${won(J.nw.ap)} 이하일 때`], cap: [two(J.nw.cap)], lim: [two(J.nw.lim)], pct: `${J.nw.pct}%`, top: J.nw.lim[0] },
    bb: { who: `${J.bb.yrs}년 안에 출산·입양(임신 중은 빠짐)`, inc: [`${won(J.bb.inc[0])} 이하`, `맞벌이 ${won(J.bb.inc[1])}(각자 ${won(J.bb.inc[0])} 이하)`], cap: [two(J.bb.cap)], lim: [won(J.bb.lim)], pct: `${J.bb.pct}%`, top: J.bb.lim },
  };
  if (pr) { const x = D[pr]; return { t: `${NM[pr]} 전세대출 조건이에요`, info, rows: [one("대상", x.who), one("부부 연소득", ...x.inc), one("보증금", ...x.cap), one("한도", ...x.lim), one("보증금 대비", x.pct), one("금리", `연 ${rate(pr, d)}`)], p: [CUT], src: srcT(d), btns: [say("내 조건으로 계산", `${SAY[pr]} 계산해줘`), say("다른 상품 보기", "전세대출 종류 알려줘"), GUIDE(pr)] }; }
  return { t: "주택도시기금 전세대출은 4가지예요", info, rows: LPS.map((p) => one(NM[p], `최대 ${won(D[p].top)} · 연 ${rate(p, d)}`, D[p].who)), p: [`모두 무주택 세대만, 부부 순자산 ${won(J.net)} 이하, 전용 ${J.area}㎡ 이하예요.`], src: srcT(d), btns: [CALC, ...LPS.slice(1).map((p) => say(`${NM[p]} 조건`, `${SAY[p]} 조건`))] };
}
function rateView(pr: LP | null, d: string | undefined, info: string[], month: boolean): View {
  const ps = pr ? [pr] : LPS;
  return { t: pr ? `${NM[pr]} 금리는 연 ${rate(pr, d)}예요` : "주택도시기금 전세대출 금리예요", info, ...(pr ? {} : { rows: ps.map((p) => ({ t: NM[p], c: [{ v: `연 ${rate(p, d)}` }] })) }), p: ["소득과 보증금에 따라 달라요.", ...(month ? ["달마다 낼 이자 계산은 아직 없어요."] : [])], src: srcT(d), btns: [pr ? say("이 상품 조건", `${SAY[pr]} 조건`) : LIST, CALC, GUIDE(pr)] };
}
const ownView = (saved: boolean, d?: string): View => ({ t: "주택도시기금 전세대출은 무주택 세대만 대상이에요", p: [BANK], ...(saved ? { note: "저장한 내 청약 정보에 집이 있다고 되어 있어요" } : {}), src: srcT(d), btns: [...(saved ? [say("지금은 무주택이에요", "지금은 무주택이에요")] : []), GUIDE(null)] });
const bankView = (d?: string): View => ({ t: BANK.replace(/\.$/, ""), p: ["주택도시기금 전세대출 4종은 계산해 드려요."], src: srcT(d), btns: [CALC, LIST, GUIDE(null)] });
const etcView = (d?: string): View => ({ t: "그 내용은 앱 자료에 없어요", p: ["공식 안내에서 확인해 주세요. 한도와 금리, 조건은 보여 드려요."], src: srcT(d), btns: [CALC, LIST, GUIDE(null)] });
const dupView = (d?: string): View => ({ t: "이미 쓰는 대출이 있으면 조건이 안 맞을 수 있어요", p: ["기금대출, 전세대출, 주택담보대출을 쓰고 있으면 주택도시기금 전세대출 4종은 대상이 아니에요. 예외가 있어 공식 안내에서 확인해 주세요."], src: srcT(d), btns: [LIST, GUIDE(null)] });
/** 되묻는 글 */
function qView(st: LoanSt, K: Know, d: string | undefined, info: string[] = [], pre = ""): View {
  const J = val("jl", d), at = pre ? pre + " " : "", IDK = "몰라요", v = (t: string, bs: ABtn[], p?: string): View => ({ t: at + t, info, ...(p ? { p: [p] } : {}), btns: bs });
  const cs = st.q === "dep" ? [] : cases(K, st.pr ? [st.pr] : LPS, d), on = (k: FK) => K[k] === undefined && matters(cs, k);
  switch (st.q!) {
    case "dep": return v("전세 보증금은 얼마예요?", b("1억", "2억", "3억", "4억", "아직 몰라요"));
    case "metro": return v("집이 수도권에 있어요?", b("수도권", "수도권 밖", IDK));
    case "fam": return v(K.nw || K.bb || K.k2 ? "또 해당하는 게 있어요?" : "해당하는 게 있어요?", [...(on("nw") ? b("신혼이에요") : []), ...(on("bb") ? b(`${J.bb.yrs}년 안에 출산했어요`) : []), ...(on("k2") ? b("자녀가 2명 이상이에요") : []), ...b("해당 없어요")], on("nw") ? `신혼은 혼인 ${J.nw.yrs}년 이내거나 ${J.nw.mon}개월 안에 결혼할 때예요.` : undefined);
    case "nw": return v(`혼인 ${J.nw.yrs}년 이내거나 ${J.nw.mon}개월 안에 결혼해요?`, b("네", "아니요", IDK));
    case "soon": return v(`${J.nw.mon}개월 안에 결혼해요?`, b("네", "아니요", IDK));
    case "bb": return v(`${J.bb.yrs}년 안에 출산하거나 입양했어요?`, b("네", "아니요"));
    case "k2": return v("자녀가 2명 이상이에요?", b("네", "아니요"));
    case "inc": {
      const S = incCut(K, st, d), X = S.length ? S : J.inc;
      return v("부부 합산 연소득은 얼마예요? 세전으로요.", b(...X.map((n) => `${wonW(n)} 이하`), `${wonW(X[X.length - 1])} 초과`, IDK));
    }
    case "dual": return v("맞벌이예요?", b("맞벌이예요", "외벌이예요", IDK));
    case "ap": return v(`부부 중 신청할 분의 연소득이 ${wonW(J.nw.ap)} 이하예요?`, b("네", "아니요", IDK));
    case "age": { const [a, z] = J.yg.age, u = J.yg.u25[0], two5 = !K.age && cs.some((c) => c.f.age < u && c.f.solo && c.r.some((r, i) => r.ok && r.lim !== (cs.find((y) => y.f.age >= u && y.f.age <= z && QF.every((k) => k === "age" || y.f[k] === c.f[k]))?.r[i].lim ?? r.lim))); return v("만 나이가 어떻게 돼요?", b(...(two5 || K.age ? [`만 ${a}~${u - 1}세`, `만 ${u}~${z}세`] : [`만 ${a}~${z}세`]), ...(!K.age || K.age[1] > z ? [`만 ${z + 1}세 이상`] : []), IDK)); }
    case "solo": return v("혼자 사는 세대주예요?", b("네, 혼자예요", "아니요", IDK));
  }
}

// ── 말 읽기 ──
/** 전세대출이라고 말함 */
export const LOANW = /(전\s?월?세|임차)\s*(보증금\s*)?(자금\s*)?(대출|론(?![가-힣]))|버팀목|전세\s*자금(?!\s*(마련|모으|모아))/;
const JW = /전세|전셋|보증금|임차/, LW = /대출|빌리|빌려|빌릴/;
/** 다른 문답이 답할 말: 집 사는 대출 · 청약 · 세금 · 월세 */
const BUY = /매매|매수|매입|주담대|담보\s*대출|디딤돌|보금자리|생애\s*최초|생초|잔금|중도금|취득세|복비|중개|분양|청약|특공|특별\s*공급|DSR|DTI|LTV|디에스알|스트레스|규제\s*지역|갭\s*투|전세\s*(를|을)?\s*(끼고|껴서|안고)|(집|아파트|주택)\s*(을|를|도)?\s*(한\s*채\s*)?(사(?=[고면야는려서도]|\s|$)|산(?=\s)|살\s*(때|돈|까|려|수)|구매|구입|장만)|자가로|내\s*집\s*마련/i;
const RENT = /월세(?!\s*(말고|아니|대신))/, SAFE = /근저당|융자|선순위|깡통|사기|위험|안전|안심(?!\s*(전세\s*)?대출)|등기부|압류|가등기|경매|(집주인|임대인)[^,.]{0,6}(대출|빚)|대출\s*(이|도)?\s*(많|있는\s*(집|아파트|곳|단지)|낀|껴|잡힌|잡혀)/;
/** 이미 받은 대출 이야기 */
const HAVE = /대출\s*(이|을|금|은|도)?\s*(이미\s*|지금\s*)?(\d[\d.,\s]*[억천만]*\s*(원|만)?\s*(이|을)?\s*)?(갚|남|상환|받았(?!을)|받은\s*(거|게|상태|지)|받고\s*(있|살|들어와)|받아(서)?\s*살고|끼고|껴서|안고|빼|로\s*(살고|사는|들어와))|(전세|보증금)[^,.]{0,14}(살고\s*있|사는\s*중|거주\s*중|만기|빼서|빼면|빼고|돌려)/;
const DUP = /(전세\s*대출|버팀목|주담대|담보\s*대출|기금\s*대출|대출)\s*(대출\s*)?(이|을|도)?\s*(이미\s*|지금\s*|하나\s*)?(있는데|있어도|있으면|받았는데|받은\s*(상태|게\s*있)|쓰고\s*있|쓰는\s*중|받고\s*있|이용\s*중)[^,.]{0,14}(또|추가|더|하나|중복|버팀목|전세\s*대출|새로)|(또|중복으?로?|추가로)\s*(받|돼|되|가능)/;
const BANKW = /((국민|신한|하나|우리|농협|기업|시중|일반)\s*은행|(신한|국민|농협|기업|SC|씨티|KB)\s*(전세|버팀목)|카카오\s*(뱅크)?|카뱅|토스|케이\s*뱅크|케뱅|새마을|수협|SGI|서울\s*보증|HF|주금공|주택\s*금융\s*공사|안심\s*(전세\s*)?대출|HUG|허그|은행)/i;
const NODATA = /서류|준비물|신청\s*(방법|기간|시기|은|는|하려|하는\s*(법|곳))|(어디서|어디에서|어디에|어떻게|언제)\s*(까지\s*)?(신청|받|해|하|가)|얼마나\s*걸|며칠|연장|갱신|재계약|대환|갈아\s*타|갈아탈|중도\s*상환|대출\s*기간|기간\s*(은|이|얼마)|몇\s*년\s*(까지|동안|쓸|빌)|만기|우대|거절|부결|탈락|심사|신용\s*(등급|점수|불량)|외국인|오피스텔|빌라|다가구|원룸|고시원|반지하|집주인|임대인|중기청|중소기업|한도\s*조회|전입|계약서|계약금|이사|퇴사|이직|휴직|신탁|특약|질권|보증료|수수료|인지세|공동\s*명의|미성년/;
const LIMW = /얼마|한도|최대|몇\s*(억|천)|어디까지|까지\s*(돼|되|나와|가능)/, RATEW = /금리|이자|이율|몇\s*(프로|퍼센트|%|퍼)|(한\s*달|매달|매월|다달이)[가-힣\s]{0,8}얼마|얼마씩/, CONDW = /(혼인|결혼|출산)[^,.]{0,6}몇\s*년|조건|자격|대상|종류|기준|누가|누구|뭐\s*(가\s*)?(있|예요|에요|야|지)|뭐가|뭐야|어떤\s*(게|거|것|상품|대출|사람)|무슨|목록|상품|(보증금|전세금|소득|연봉|나이|면적|평수|자산|재산)\s*(은|는|이|가)?\s*(얼마|몇|한도|제한|상한|기준|조건)|몇\s*(살|평|세(?!대))|차이/;
const NEEDW = /(내|제|자기|필요한?|있어야\s*(하는|할)?|들어가는|드는|준비할)\s*(돈|현금|자금|자본)|(돈|현금|자금)\S*\s*(은|는|이|가)?\s*(얼마나?|총)?\s*(필요|있어야|들|준비)/, CALCW = /계산/;
/** 집 찾기로 넘길 말 */
const HUNT = /찾아|찾는|찾고|추천|보여|구해|구하|있는\s*(곳|동네)|(되는|나오는|가능한|있는)\s*(곳|집|아파트|단지|매물|전세(?!\s*(자금|대출)))/, HOUSE = /곳|집|아파트|단지|매물|동네|전세(?!\s*(자금|대출))/, PRODW = /(상품|대출|금리|조건|종류|버팀목|한도)\s*(을|를|좀|도|은|는|이)?\s*(뭐\s*|좀\s*|다\s*)?(찾아|추천|보여|알려)/;
/** 바로 앞 답이 전세대출이어도 다른 문답이 볼 말 */
const OTHERW = /청약|가점|특공|통장|순위|매매|아파트|단지|찾|추천|보여|역(?=\s|까지|에서|$)|역세권|출퇴근|\d\s*분|\d\s*평|㎡|신축|구축|근처|학교|학군|학원|비교|시세|집값|GTX|개발|노선|취득세|복비|보증\s*보험|어때|규제|DSR|LTV|관심|주차|세대수|동네|전세가율|(?!조건|자격|대상|종류|상품|기준|차이|버팀목)[가-힣A-Z]{2,}\s*(이|가|은|는)?\s*(뭐야|뭐예요|뭐에요|뭔가요|뭐죠|무슨\s*뜻)|곳(?=\s|$|[?은이도])/i;
const SKIPA = /(다|전부|모두)\s*(몰라|모르|건너|넘어|패스)|건너뛰고|그냥\s*(다\s*)?(보여|알려|계산)|그만\s*(묻|물)/, IDKW = /몰라|모르|모름|글쎄|패스|스킵|넘어가|건너|미정|안\s*정|아직/, YES = /^\s*((네|넵|넹|예|응|어|ㅇㅇ|맞아요?|맞습니다|그래요?|그렇습니다)(?=[\s.,!~]|$)|있어|있습|했어|이하|해요)/, NO = /^\s*(아직\s*(은|도)?\s*)?(아니|아뇨|노(?=[\s.!]|$)|ㄴㄴ|(하나도\s*|아무\s*것도\s*)?없|안\s|못|(다\s*|모두\s*|전부\s*|하나도\s*|아무\s*것도\s*)?해당\s*(사항\s*)?(은\s*|이\s*)?없|둘\s*다\s*아니|모두\s*아니|전부\s*아니|초과|넘)/;
/** 네·아니요만 있는 말 */
const YN = /^\s*(네|넵|예|응|어|ㅇㅇ|아니|아니요|아니오|아뇨|ㄴㄴ|없어요?)[\s.!~]*$/;
const IFQ = /(이?면|라면|다면)(은|요)?(?=[\s?,.!]|$)/;

/** 말한 상품. 뒤에 대출이 붙은 이름만('신혼부부 전세 3억 대출'은 내 이야기). on 전세대출을 이야기하던 중 */
function prOf(s: string, on: boolean, ask = false): LP | null {
  const T = "\\s*(전용\\s*|특례\\s*|용\\s*)?(전세\\s*(보증금\\s*)?(자금\\s*)?대출|버팀목|전세\\s*자금|대출)", t = (w: string) => new RegExp(w + T).test(s) || (on && new RegExp(`^(그럼\\s*|그러면\\s*)?${w}\\s*(전용|특례)?\\s*(상품)?\\s*(은|는|도|은요|는요|만)?\\s*(조건|금리|한도|이자|얼마\\S*|어때\\S*|보여\\S*|알려\\S*)?(은|는|이|요)?\\s*[?!.]*$`).test(s));
  if (/신생아\s*특례/.test(s) || t("신생아")) return "bb";
  if (ask ? /신혼(\s*부부)?\s*(전용\s*)?(전세\s*(자금\s*)?대출|버팀목|전세\s*자금)/.test(s) : t("신혼(\\s*부부)?")) return "nw";
  if (t("청년")) return "yg";
  return /(일반|기본|그냥)\s*(버팀목|전세\s*대출|기금)|버팀목\s*일반/.test(s) || (on && /^(그럼\s*)?일반(형|용)?\s*(은|는)?\s*[?!.]*$/.test(s)) ? "std" : null;
}
/** 상품 이름을 뺀 글(이름 속 '신혼부부'·'신생아'를 내 이야기로 읽지 않게) */
const bare = (s: string) => s.replace(/신생아\s*특례|신생아(?=\s*(전용|전세|버팀목|대출))|신혼(\s*부부)?\s*전용|신혼(\s*부부)?(?=\s*(전세\s*(보증금\s*)?(자금\s*)?대출|버팀목|대출))|청년\s*전용|청년(?=\s*(전세|버팀목|대출))/g, " ").replace(/\s+/g, " ").trim();
/** 글 속 금액: 보증금 · 받으려는 대출 · 가진 돈 */
function readAmt(s0: string, q: LQ | null, ask: boolean, only: boolean): Pick<Said, "dep" | "want" | "cash"> {
  const s = s0.replace(/전세금|전셋값|전세가(?!율)/g, "보증금"), o: Pick<Said, "dep" | "want" | "cash"> = {}, bareA: number[] = [], as = readMoney(s, q === "dep" ? { expect: "price" } : {}).filter((a) => !a.d && a.v >= 100);
  let pe = 0;
  for (const a of as) {
    const n0 = a.s + Math.max(0, s.slice(a.s, a.e).search(/[\d일이삼사오육칠팔구십백천]/)), b0 = s.slice(pe, n0), f = s.slice(n0).replace(/^[\d.,일이삼사오육칠팔구십백천만억원반\s]+/, " "); pe = a.e;
    if (a.k === "inc" || a.k === "minc" || a.k === "mpay" || a.k === "debt") continue;
    if (/(대출|버팀목|빌려|빌리는\s*돈)(은|는|을|이|금)?\s*(한|약|최대)?\s*$/.test(b0)) { o.want = a.v; continue; }
    if (/(전세|보증금|전셋집|전세집|임차)[가-힣]{0,2}\s*(약|한|대략|최대|지금)?\s*$/.test(b0) || /^\s*(짜리|의|에|인|정도|대|쯤)?\s*(전세(?!\s*(자금\s*)?대출)|보증금|전셋집)/.test(f)) { if (o.dep == null) o.dep = a.v; else if (/더/.test(b0)) o.dep = a.v; continue; }
    if (a.k === "cash") { o.cash = a.v; continue; }
    if (/^\s*(정도|쯤|까지|만)?\s*(을|를)?\s*(대출(?!\s*(은|이|한도|얼마))|빌리|빌려|빌릴)|^\s*(짜리\s*)?(전세\s*(자금\s*)?대출)/.test(f) && !(ask && o.dep == null && LIMW.test(f))) { o.want = a.v; continue; }
    bareA.push(a.v);
  }
  if (bareA.length && o.dep == null && !only) o.dep = bareA[0]; // 다른 것을 묻는 중의 금액만 있는 말은 보증금으로 보지 않음
  if (o.dep != null && o.dep < 500) delete o.dep;
  return o;
}
/** 지역이 수도권인지. 모르거나 섞였으면 undefined */
function readMetro(s: string, e: Env): boolean | undefined {
  if (/비\s*수도권|수도권\s*(은|이|에)?\s*(밖|외(?!곽)|아니|아닌|말고)|지방(?!세|소득|법원)|시골/.test(s)) return false;
  if (/수도권/.test(s)) return true;
  if (/광주/.test(s) && !/경기|광역시|전남|전라/.test(s)) return undefined; // 경기 광주인지 광주광역시인지 모름
  const L = leafsOf(e.P), t = s.replace(/이?면(은|요)?\s*\??$/, " ").replace(/대출|전세|보증금|버팀목|신혼(부부)?|연봉|소득/g, " "), g = readReg(t, e.P, L), a = g ? (g.li ? g.li.map((i) => !!L[i].m) : (g.sd ?? []).map((x) => ["서울", "경기", "인천"].includes(x))) : [];
  if (a.length) return a.every((v) => v === a[0]) ? a[0] : undefined;
  const w = s.match(/(?:^|\s)([가-힣]{2,7}?)(?:에서|에|쪽)?\s+(?:\S*(?:아파트|빌라|집)\s*)?(?:전세|보증금)/)?.[1], p = w ? spot(w, e.P) : null;
  return !p ? undefined : p.lat > 36.96 && p.lat < 38.1 && p.lng > 126.3 && p.lng < 127.6 ? true : p.lat < 36.5 ? false : undefined;
}
interface Rd { x: Said; got: boolean; info: string[]; /** 곧 결혼한다고만 말함 */ soon: boolean; idk: boolean }
function read(s0: string, q: LQ | null, e: Env, ask: boolean): Rd {
  // '연봉 4500 인천'·'합산 7000 천안'의 '4500인'·'7000천'과 '2억 5천인 집'을 바로잡음
  const fix = (y: string) => y.replace(/((?:연봉|소득|합산|합쳐서?|합해서?|세전)[가-힣]{0,2}\s*\d{4,5})(?=,?\s+(?!만|억|원|천\s*만))/g, "$1만원").replace(/([\d억천만])인(?=\s*(집|데|전세|곳|아파트))/g, "$1짜리 ");
  const d = e.ask?.d ?? "2026-12-26", s = fix(bare(s0)), J = val("jl", d), x: Said = { me: {} }, info: string[] = [], yes = YES.test(s), no = NO.test(s) && !/안\s*정/.test(s), idk = (IDKW.test(s) || SKIPA.test(s)) && !/\d/.test(s) && !no;
  const mq = q === "inc" && !/전세|보증금|전셋/.test(s) || q === "ap" ? "inc" : q === "age" ? "age" : q === "dual" ? "dual" : null, sI = /연봉|소득|월급|수입/.test(s) ? s : s.replace(/(부부\s*)?(합산|합쳐서?|합해서?|세전)\s*(약|한)?\s*(?=[\d일이삼사오육칠팔구])/, "연소득 ").replace(/(연봉|소득)\s*(은|을|이)?\s*(둘이\s*)?(합쳐서?|합해서?|합산)\s*/, "연소득 ").replace(q === "inc" ? /^\s*월\s*(?=\d)/ : /$^/, "월급 ").replace(q === "inc" ? /이하|이내|안쪽|미만|이상|초과|넘[가-힣]*/g : /$^/, " "), r = readMe(sI, mq, d, !mq), m = { ...r.me };
  if (/미혼(?!\s*(은|이)?\s*아니)/.test(s)) m.married = false;
  if (m.age == null) { const a = s.match(/(\d{2})\s*(살|세)(?!\s*(~|-|이상|이하|부터|까지|미만|초과|넘|대|연하|아이|자녀))/); if (a && +a[1] >= 15) m.age = +a[1]; }
  if (m.minors == null && /(아기|아이|애기|애|딸|아들)(가|이|도|는)?\s*(있(?!으)|하나|한\s*명)/.test(s)) m.minors = 1;
  // 금액: 소득으로 읽은 것은 보증금이 아님
  if (q !== "inc" || /전세|보증금|전셋/.test(s)) { const a = readAmt(s, q, ask, q != null && q !== "dep"); if (a.dep != null) x.dep = a.dep; if (a.want != null) x.want = a.want; if (a.cash != null) x.cash = a.cash; }
  const mt = readMetro(s, e); if (mt != null) x.metro = mt; else if (q === "metro" && (yes || no)) x.metro = yes; else if (q === "metro" && /밖|그\s*외/.test(s)) x.metro = false;
  // 나이
  const ar = s.match(/만?\s*(\d{2})\s*(?:세|살)?\s*(?:~|-|에서|부터)\s*(?:만\s*)?(\d{2})\s*(?:세|살)/), au = s.match(/만?\s*(\d{2})\s*(?:세|살)\s*(이상|넘|부터|초과|이하|까지|미만)/), dc = s.match(/([2-6])0\s*대\s*(초반|중반|후반)?(?!\s*출)/);
  if (ar) x.age = [+ar[1], +ar[2]]; else if (au) x.age = /이하|까지/.test(au[2]) ? [J.adult, +au[1]] : au[2] === "미만" ? [J.adult, +au[1] - 1] : [+au[1], 99]; else if (m.age) x.age = [m.age, m.age]; else if (dc) { const a = +dc[1] * 10, k = dc[2]; x.age = k === "초반" ? [a, a + 3] : k === "중반" ? [a + 4, a + 6] : k === "후반" ? [a + 7, a + 9] : [a, a + 9]; } else if (/청년(이|인데|이고|이에요|이야|입니다|이면|임)/.test(s)) x.age = [...J.yg.age] as [number, number];
  // 혼인: 예비부부·결혼 예정은 3개월 안인지에 따라
  const plan = /예비\s*(신혼|부부|신랑|신부)|(결혼|혼인|식)\S*\s*(예정|앞두|앞둔|준비|할\s*(거|계획))|곧\s*(결혼|혼인|식)|(결혼|혼인|예식)[^,.]{0,6}(해요|합니다|한다|올려|잡았|잡혔)|(결혼|혼인)\s*(할|하는|해요|합니다|하면|하려)|^\s*(결혼|혼인)\s*$/.test(s) && !/결혼\s*(했|한\s*지|\d)/.test(s), near = s.match(/(\d{1,2}|한|두|세|네|다섯|여섯)\s*(개월|달)\s*(뒤|후|안|내|있)/), W: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6 };
  let soon = false;
  if (plan || ((q === "soon" || q === "nw") && !yes && !no && (near || /다음\s*(달|주)|담\s*달|이번\s*(달|주)|\d\s*월/.test(s)))) {
    const mo = near ? W[near[1]] ?? +near[1] : /이번\s*(달|주)|다음\s*(달|주)|담\s*달|내일/.test(s) ? 1 : null, at = s.match(/(내년|올해)?\s*(\d{1,2})\s*월/), n = mo ?? (at ? ((+at[2] - +d.slice(5, 7) + 12) % 12) + 0 : null);
    if (n != null) x.nw = n < J.nw.mon || (n === J.nw.mon && !at) ? true : at && n === J.nw.mon ? undefined : false; else soon = true;
    if (n != null && x.nw == null) soon = true;
  } else {
    if (/신혼(\s*부부)?\s*(은|는|이|도)?\s*(아니|아닌|아님|끝)/.test(s)) x.nw = false; else if (/신혼(?!\s*(희망|집))/.test(s)) x.nw = true;
    if (m.married != null) { x.me.married = m.married; if (m.myr != null) x.me.myr = m.myr; if (!/신혼/.test(s) && (m.married === false || m.myr != null)) delete x.nw; }
    if (m.married && m.myr != null) x.nw = m.myr <= J.nw.yrs;
    if (/싱글|독신|1\s*인\s*가구|혼자\s*(살|사)|자취|단독\s*세대(?!\s*(아니|이면|만))/.test(s)) { x.solo = true; if (m.married == null) x.me.married = false; }
  }
  if (soon) x.plan = true;
  // 아이: 임신 중은 '2년 안 출산'이 아님(기금포털)
  const preg = /임신|태아|뱃속|출산\s*(예정|앞)|곧\s*(아기|아이|출산)|만삭/.test(s);
  if (m.minors != null) x.me.minors = m.minors;
  if (preg && m.baby !== false) { x.bb = false; info.push("임신 중은 아이를 낳은 뒤부터 신생아 특례로 봐요"); } else if (m.baby === true) x.bb = true; else if (m.baby === false && m.minors) x.bb = false;
  if (/(2|이|두)\s*년\s*(안|이내|내)(에)?\s*(출산|아이|아기|낳)|(최근|얼마\s*전|올해|작년|지난달|이번\s*달)[^,.]{0,6}(출산|낳|태어)|출산\s*했|입양\s*했/.test(s) && !/안\s*(했|낳)/.test(s)) x.bb = true;
  if (/(자녀|아이|애)\S*\s*(2|두|둘)\s*(명|이상)|다자녀|[2-9]\s*자녀|(자녀|아이|애)\S*\s*(두|둘|셋|넷)(?=[\s이,.]|$)/.test(s)) x.k2 = true; else if (m.minors != null) x.k2 = m.minors >= 2;
  if (/(출산\s*하|낳으|낳고\s*나)(면|게)/.test(s)) x.bb = true;
  if (m.minors === 0 || +(s.match(/막내\S*\s*(?:만\s*)?(\d+)\s*살/)?.[1] ?? 0) > 3) x.bb = false;
  // 소득
  if (r.inc != null && !(r.net && r.inc == null)) {
    x.inc = r.inc; const f = s.match(/(이하|이내|안쪽|밑|초과|넘|이상)/)?.[1]; if (f && !/전세|보증금/.test(s)) { x.incR = /초과|넘/.test(f) ? "초과" : f === "이상" ? undefined : "이하"; if (x.incR === "초과") x.inc += 1; }
    const each = readMoney(sI).filter((a) => (a.k === "inc" || a.k === "minc") && !a.d).map((a) => (a.k === "minc" ? a.v * 12 : a.v)); if (each.length === 2 && Math.abs(each[0] + each[1] - r.inc) < 1) { x.ap = Math.min(...each) <= J.nw.ap; x.each = Math.max(...each); x.dual = true; }
    info.push(...r.info.filter((i) => /월급/.test(i)));
  } else if (/무직|백수|무소득|소득\s*(이|은)?\s*없|벌이\s*(가)?\s*없|취준|구직/.test(s)) x.inc = 0; else if (r.net) info.push("세후 금액은 연소득으로 바꾸지 않아요. 세전으로 말해 주세요");
  if (r.dual != null && !(r.dual && x.each == null && /합산/.test(s) && !/맞벌이|둘\s*다/.test(s))) x.dual = r.dual; // '부부 합산'만으로는 맞벌이인지 모름
  // '남편 4500 저 3800'처럼 두 사람 금액을 따로 말함
  const two = [...s.matchAll(/(남편|신랑|아내|와이프|배우자|여친|남친|여자친구|남자친구|저는?|나는?|제가?|내가?|본인)\s*(은|는|이|가)?\s*(연봉|소득)?\s*(이|은|는)?\s*(\d[\d.,]*\s*(억|천|만)?(\s*\d+)?\s*(천|만)?)/g)].map((g) => ({ me: /^[저나제내본]/.test(g[1]), v: readMoney(`연소득 ${g[5]}`).find((a) => a.k === "inc")?.v ?? 0 })).filter((y) => y.v >= 500);
  if (two.length === 2 && two[0].me !== two[1].me && !/월급|월\s*\d/.test(s)) { x.inc = two[0].v + two[1].v; x.ap = Math.min(two[0].v, two[1].v) <= J.nw.ap; x.each = Math.max(two[0].v, two[1].v); x.dual = true; }
  // 집
  if (/유주택/.test(s) || m.own === "now" || /(집|주택|아파트)\s*(을|이|도|를)?\s*(하나\s*|한\s*채\s*)?(가지고\s*있|갖고\s*있|보유|소유)|(^|나|저|제가|내가|이미|지금|현재)\s*집\s*(이|도)?\s*있(으면|는데|어도|어요?)/.test(s)) x.own = true; else if (r.nh || m.own === "none" || m.own === "past" || /무주택/.test(s)) x.own = false;
  // 네·아니요
  if (q === "nw" || q === "soon") { if (x.nw == null && (yes || no)) x.nw = yes; } else if (q === "bb") { if (x.bb == null && (yes || no)) x.bb = yes; } else if (q === "k2") { if (x.k2 == null && (yes || no)) x.k2 = yes; } else if (q === "ap") { if (yes || no) x.ap = yes; else if (x.inc != null) { x.ap = (/둘\s*다/.test(s) && x.dual ? x.inc / 2 : x.inc) <= J.nw.ap; delete x.inc; delete x.incR; } }
  else if (q === "solo") { if (yes || no) x.solo = yes; else if (/가족|부모|같이|함께|동생|형제/.test(s)) x.solo = false; } else if (q === "dual" && x.dual == null && (yes || no)) x.dual = yes; else if (q === "fam" && no) { x.none = true; }
  for (const k of Object.keys(x) as (keyof Said)[]) if (x[k] === undefined) delete x[k];
  return { x, got: Object.keys(x).some((k) => k !== "me") || Object.keys(x.me).length > 0 || !!r.net, info, soon, idk };
}
const merge = (a: Said, z: Said): Said => { const o: Said = { ...a, ...z, me: { ...a.me, ...z.me } }; if (z.inc != null && !z.incR) delete o.incR; if (z.inc != null && z.ap == null) { delete o.ap; delete o.each; } if (z.nw == null && (z.me.married === false || (z.me.married && a.nw === false))) delete o.nw; if (z.me.minors != null) { if (z.bb == null && z.me.minors === 0) o.bb = false; } if (z.me.married === false) delete o.me.myr; return o; };

type Res = { v: View; lo?: LoanSt; lm?: LoanMem } | { stop: true } | { find: string } | null;
/** 전세로 찾던 중의 짧은 '대출은?' */
const SHORT = /^(그럼\s*)?대출\s*(은|는|도)?[가-힣\s]{0,8}[?!.\s]*$/;
export function loanTurn(d: Dlg, s0: string, e: Env): Res {
  const was = d.lo ?? null, D = e.ask?.d, s = s0;
  if (s.length > 120) return null;
  if (was && STOP.test(s)) return { stop: true };
  if (ASKBAN.test(s)) return null;
  const w = s.replace(/(매매|월세|디딤돌|주담대)\s*(는|은)?\s*(말고|아니고|아니라|대신)/g, " "), exp = LOANW.test(w), ctxJ = !was && !d.ask && isJ(d.chips) && !d.as.goal && d.goal?.k !== "apt" && d.goal?.k !== "cmp" && SHORT.test(s);
  if (isHug(w) && !/안심\s*(전세\s*)?대출|(HUG|허그)\s*(전세\s*)?(자금\s*)?대출/i.test(w)) return null;
  if (BUY.test(w) || (RENT.test(w) && !/전월세/.test(w)) || SAFE.test(w)) return null;
  const pr0 = prOf(w, !!was, !!was?.q), ask = LIMW.test(w) || NEEDW.test(w) || RATEW.test(w) || CONDW.test(w) || CALCW.test(w) || /돼|되(?!는\s*(곳|집|아파트|단지|매물))|될|가능|나와|나오|나올|받을|받으|있어\?|있나|알려|궁금|[?？]\s*$/.test(w), done = (v: View, lo?: LoanSt): Res => ({ v, lo: lo ?? { x: was?.x ?? { me: {} }, pr: null, f: "lim", q: null, sk: was?.sk ?? [], ...(was?.oth ? { oth: true } : {}) } });
  if (exp && DUP.test(w) && ask) return done(dupView(D));
  if (exp && /연장|갱신|재계약|대환|갈아\s*타|갈아탈/.test(w) && !/얼마/.test(w)) return done(etcView(D));
  if (HAVE.test(w)) return null;
  // 집 찾기: '버팀목 되는 전세 3억 이하 찾아줘'는 대출 말만 빼고 찾기로
  if (exp && !LIMW.test(w) && /이하|이내/.test(w) && /(되는|나오는|가능한|받을\s*수\s*있는)\s/.test(w) && !HUNT.test(w)) return loanTurn(d, `${s} 찾아줘`, e);
  if (HUNT.test(w) && !/대출[^,.]{0,8}(얼마|한도|최대)/.test(w) && HOUSE.test(w.replace(LOANW, " ")) && !PRODW.test(w) && !NEEDW.test(w)) { if (!exp || LIMW.test(w)) { if (!exp) return null; } else { const r = w.replace(/(버팀목|전세\s*(자금\s*)?대출)(\s*대출)?\s*(이|을|도|로)?\s*(잘\s*)?(되는|나오는|가능한|받을\s*수\s*있는|받아서|받고|받는|으로|로)?/g, " ").replace(/\s+/g, " ").trim(); return { find: /전세/.test(r) ? r : `전세 ${r}` }; } }
  const live = JW.test(w) && LW.test(w) && (ask || /대출\s*[.!]*$/.test(w)) && !/이하|이내|미만/.test(w.replace(/.*(얼마|한도)/, "")) && !(/(이하|이내|미만)/.test(w) && !LIMW.test(w)), trig = exp || live || ctxJ;
  if (!was && !trig) return null;

  const oth = trig && !!otherOf(`${s} 돼`, { par: false, on: true }) || (trig && /(^|\s)(동생|친구|언니|누나|오빠|형|딸|아들|조카|부모님|엄마|아빠|지인)(이|가|은|는|도|네)\s/.test(s) && !/(이랑|같이|함께|모시)/.test(s));
  const nm = !!pr0 && !!was && !exp && !live && !/\d/.test(s), q = was?.q ?? null, r = read(nm && !q ? "" : s, trig && !(q && s.length < 14) ? null : q, e, ask), x = r.x;
  const f: LF = NEEDW.test(w) ? "need" : RATEW.test(w) && !/한도|최대/.test(w) ? "rate" : CONDW.test(w) && !CALCW.test(w) && !/(내|제|나의|우리)\s*조건/.test(w) && !(x.dep != null && !/조건|자격|종류/.test(w)) ? "cond" : "lim", foc = f !== "lim" || LIMW.test(w) || CALCW.test(w);
  // 이어 말하기: 묻던 것의 답·값 바꾸기·짧은 물음만
  if (!trig) {
    const other = OTHERW.test(w) && !SKIPA.test(w) && !pr0, only = q === "dep" && onlyAmt(s), it = q != null && (r.got || r.idk || SHY.test(s) || YN.test(s) || only || (/[억천만]|\d{4}/.test(s) && onlyAmt(s.replace(/이하|이내|초과|넘[가-힣]*/g, ""))));
    if (other && !only) return null;
    if (/이하|이내|미만/.test(w) && !only && q !== "inc" && q !== "ap" && !x.inc && !x.age) return null;
    if (!it && s.replace(/\s/g, "").length > 24) return null;
    const us = /(^|\s)(나|저|우리|저희|내가|제가)(도|는|두)?\s*(신청\s*)?(돼|되|될|가능|받)/.test(w);
    if (!it && !us && !r.got && !pr0 && !foc && !NODATA.test(w) && !/다른\s*(상품|거|것|대출)|전부|전체|모두|비교|둘|나아|나은|나을|좋|유리|낫|다시|또/.test(w)) return null;
  }
  const base: LoanSt = was && !oth ? { ...was, x: was.x } : { x: oth ? { me: {} } : { ...(d.lm ?? { me: {} }) }, pr: null, f: "lim", q: null, sk: [], ...(oth ? { oth: true } : {}) };
  const all = /다른\s*(상품|거|것|대출)|전부|전체|모두\s*(보|알)|비교|차이|뭐가\s*(달라|다른|다르)/.test(w);
  const st: LoanSt = { ...base, x: merge(base.x, x), pr: all ? null : pr0 ?? (trig && !(q && s.length < 14) ? null : base.pr), q: null, sk: base.sk.filter((k) => !(k in x)) };
  const lm: LoanMem | undefined = st.oth || (IFQ.test(s) && !q) ? d.lm : (({ none, dep: _a, metro: _b, want: _c, cash: _d, ...y }) => (none ? { ...y, nw: y.nw ?? false, bb: y.bb ?? false, k2: y.k2 ?? false } : y))(merge(d.lm ?? { me: {} }, x)), out = (v: View, z: LoanSt = st): Res => ({ v, lo: z, lm });
  if (!was || trig || x.want != null) { if (x.want == null) delete st.x.want; if (x.cash == null) delete st.x.cash; }
  const info = [...r.info];
  if (x.cash != null && st.x.dep == null && /(얼마|몇\s*억|어디)\s*까지|갈\s*수\s*있/.test(w)) info.push("내 돈에서 거꾸로 계산하는 건 아직 없어요. 보증금을 정하면 필요한 내 돈을 보여 드려요");

  // 자료가 없는 것
  if (exp && BANKW.test(w) && !/버팀목|기금/.test(w) && !NODATA.test(w.replace(BANKW, " "))) return done(bankView(D));
  if (/중기청|중소기업/.test(w) && exp) return done(etcView(D));
  if (NODATA.test(w) && !(x.dep != null || LIMW.test(w.replace(/얼마나\s*걸/, "")) || (q && r.got)) && !(CONDW.test(w) && !/우대|심사|신청|연장|대환|중기청|중소기업/.test(w)) && !/금리/.test(w.replace(/우대\s*금리/, "")) ) return done(etcView(D));
  if (!q && was && !r.got && /나아|나은|나을|낫|유리|좋(아|을|은)/.test(w)) info.push("무엇이 나은지는 답하지 않아요");
  // 조건·금리를 보던 중의 '한도는?'·'신혼은?'은 같은 것을 그 상품으로
  const same = was && !q && !CALCW.test(w) && was.x.dep == null && !r.got && ((pr0 && !/돼|되|될/.test(w)) || (was.pr && /^\s*(그럼\s*)?(최대\s*)?(한도|얼마)[가-힣\s]*[?!.]*$/.test(w)));
  if ((f === "rate" || (same && pr0 && was!.f === "rate" && f === "lim" && !LIMW.test(w))) && !(q && r.got)) return out(rateView(st.pr, D, info, /이자/.test(w) && /월|달|매|얼마/.test(w)), { ...st, f: "rate", q: null });
  if ((f === "cond" || same) && !(q && r.got)) return out(condView(st.pr, D, info), { ...st, f: "cond", q: null });
  if (!was && pr0 && x.dep == null && !CALCW.test(w) && !/(나|저|내가|제가|우리|저희)(도|는)?\s*[^?]*(돼|되|될|가능|받을)/.test(w) && !r.got) return out(condView(pr0, D, info), { ...st, f: "cond" });

  // 상품을 콕 집어 계산: 그 상품의 대상이라고 보고 계산
  if (st.pr === "nw" && know(st, d, e).nw == null) st.x = { ...st.x, nw: true }; if (st.pr === "bb" && know(st, d, e).bb == null) st.x = { ...st.x, bb: true };
  if (r.idk || (q && !r.got && SHY.test(s))) { if (q) st.sk = [...new Set([...st.sk, q, ...(q === "fam" ? (["nw", "bb", "k2"] as LQ[]) : q === "soon" ? (["nw"] as LQ[]) : [])])]; }
  if (SKIPA.test(s)) st.sk = ["dep", "metro", "fam", "nw", "bb", "k2", "inc", "dual", "ap", "age", "solo"];
  if (r.soon) st.q = "soon"; else if (q === "soon" && !r.got && !r.idk) st.q = "soon";
  st.f = foc && f === "need" ? "need" : trig || LIMW.test(w) ? "lim" : base.f;
  if (st.x.none) { const k = know({ ...st, x: { ...st.x, none: undefined } }, d, e), y = { ...st.x }; delete y.none; for (const z of ["nw", "bb", "k2"] as const) if (k[z] === undefined) y[z] = false; st.x = y; }
  const K = know(st, d, e);
  if (K.own) return out(ownView(st.x.own == null, D), { ...st, q: null });
  const nq = nextQ(st, K, D);
  if (nq) { const z = { ...st, q: nq }; return out(qView(z, K, D, info, q === nq && !r.got && !r.idk ? "잘 못 알아들었어요." : ""), z); }
  return out(limView(st, K, D, info), { ...st, q: null });
}
/** 못 읽었을 때 묻던 것을 다시 물음 */
export const loanAgain = (d: Dlg, e: Env): View => qView(d.lo!, know(d.lo!, d, e), e.ask?.d, [], "잘 못 알아들었어요.");

/** 이 문답의 말이면 다음 단계, 아니면 null. find 집 찾기로 넘김(외부 AI로 보내지 않는 길) */
export function loanStep(d0: Dlg, s: string, e: Env, find: (d: Dlg, s: string) => Step): Step | null {
  const r = loanTurn(d0, s, e); if (!r) return null;
  const off: Dlg = { ...d0, lo: undefined, hv: undefined, dv: undefined, as: askOff(d0.as), ask: null, todo: [], left: "", plus: 0, info: [] };
  if ("stop" in r) return { d: off, out: { k: "txt", t: STOP_T } };
  if ("find" in r) { const x = find(off, r.find); return "info" in x.out && x.out.info ? { ...x, out: { ...x.out, info: ["대출이 되는 집인지는 걸러 찾지 못해요", ...x.out.info] } as Step["out"] } : x; }
  return { d: { ...off, ap: { ...d0.ap, seen: e.view?.i ?? null }, lo: r.lo, ...(r.lm ? { lm: r.lm } : {}) }, out: { k: "ask", v: r.v } };
}
