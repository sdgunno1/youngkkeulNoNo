// AI 대화의 청약 답 만들기(순수 함수). 공고는 apply.json 값 그대로, 계산은 청약 화면과 같은 apl.ts·policy.ts만 쓰고 여기서는 글과 표 모양만 만든다
// - 된다·안 된다를 단정하지 않는다: 자격은 청약 화면과 같은 말(가능성 있음·확인 필요·해당 없음)로만 보여 준다
// - 오늘(d, YYYY-MM-DD 한국 시간)은 부르는 쪽이 넘긴다
import { INC, SP_IDX, areaTxt, depNeed, depOut, depOutTxt, depRule, depRuleTxt, leafOf, noticeOf, pcShow, score, spIncome, spJudge, type AplMe, type Cond, type Notice, type SpKey, type St } from "./apl";
import { josa, type AptRef } from "./aptName";
import { SRC, uwOf, val } from "./policy";
import { CAPITAL, SIDO, sidoOf } from "./sido";
import { eokM } from "./util";
import type { Places } from "./ai";
import type { Row } from "./aptAns";
import type { Btn } from "./dlg";
import type { STEPS } from "./jeonse";

/** 공고 한 줄(docs/data/apply.json) */
export type AplRow = [id: string, name: string, addr: string, lat: number, lng: number, ap: number, kind: string, pub: string, hh: number, ann: string, from: string, to: string, win: string, move: string, url: string, cap: boolean, sup?: { sp: number[]; amt: number[]; ty: string[] } | null];
export interface AplData { asOf: string; rows: AplRow[] }
/** 구·시(지도 자료, 번호 = 자리) */
export interface AskLeaf { s: string; f: string; reg?: number; m?: number; /** 급지(0 = 거래 적음) */ g?: number; /** 84㎡형 실거래 중위가(만 원) */ p84?: number | null }
/** 앱 목록(app.ts rankPlaces)에서 구·시 이름·규제지역·수도권 여부 */
export const leafsOf = (P: Places): AskLeaf[] => P.lv.map((l) => { const r = P.rj?.[l[0]]; return { s: l[1], f: l[3], reg: r?.[0] ? 1 : 0, m: r?.[1] ? 0 : 1, g: r?.[3] ?? 0, p84: r?.[4] ?? null }; });
/** 접수 중 · 곧 접수 · 발표 대기 · 마감 */
export type ASt = "on" | "pre" | "ann" | "end";

/** 대화 버튼 + 공고 열기 · 공고 목록 · 밖의 공식 화면 · 내 청약 정보에 저장 */
export type ABtn = Btn | { t: string; apl: number } | { t: string; ids: number[]; h: string } | { t: string; url: string } | { t: string; save: true } | /** 지도에서 노선·택지 보기 */ { t: string; dev: { k: "rail" | "town"; is: number[] } };
export interface Card { i: number; n: string; /** 오른쪽 위(접수 기간) */ p: string; /** 아래 줄 */ s: string; /** 맞는 이유 */ why?: string; /** 순서 번호 */ r?: number; /** 단지 카드(누르면 그 단지 요약) */ a?: AptRef }
/** 답 한 장. cols가 있으면 여러 칸 표, 없으면 이름 + 값 */
export interface View { t: string; info?: string[]; cols?: string[]; rows?: Row[]; cards?: Card[]; steps?: typeof STEPS; p?: string[]; note?: string; /** 접어 두는 출처·기준 */ src?: string; btns: ABtn[]; /** 비교할 단지 고르기 */ pick?: AptRef[]; /** 내 돈으로 계산함(돈 칩을 보임) */ mon?: boolean }

export const SHORT: Record<SpKey, string> = { nw: "신혼", lf: "생애최초", bb: "신생아", mc: "다자녀", op: "노부모", yg: "청년" };
export const FULL: Record<SpKey, string> = { nw: "신혼부부", lf: "생애최초", bb: "신생아", mc: "다자녀", op: "노부모부양", yg: "청년" };
/** 청약 화면(AplMe)과 같은 말 */
export const ST_T: Record<St, string> = { ok: "가능성 있음", chk: "확인 필요", no: "해당 없음" };

// ── 글자 모양 ──
/** 2026-12-28 → 12.28 */
export const md = (s: string) => (s ? `${+s.slice(5, 7)}.${+s.slice(8, 10)}` : "-");
/** 2026-12-28 → 12월 28일 */
const mdK = (s: string) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
/** 접수 기간을 말로: 12월 28일~30일 */
const spanK = (a: string, b: string) => (a === b ? mdK(a) : a.slice(0, 7) === b.slice(0, 7) ? `${mdK(a)}~${+b.slice(8, 10)}일` : `${mdK(a)}~${mdK(b)}`);
/** 2025-10-16 → 2025.10.16 */
export const ymd = (s: string) => s.split("-").map(Number).join(".");
/** 만 원 → 3억·2.5억·300만 */
export const man = (v: number) => (v === 0 ? "0원" : Math.abs(v) >= 1e4 ? `${+(v / 1e4).toFixed(2)}억` : `${Math.round(v).toLocaleString()}만`);
/** 받침에 맞는 '으로/로' */
export const ro = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00, k = c >= 0 && c < 11172 ? c % 28 : 0; return k && k !== 8 ? "으로" : "로"; };
/** 0.5 → 6개월 · 2.5 → 2년 6개월 */
export const yrT = (y: number) => { const mo = Math.round(y * 12), a = Math.floor(mo / 12), b = mo % 12; return a && b ? `${a}년 ${b}개월` : a || !b ? `${a}년` : `${b}개월`; };
export const per = (mo: number) => yrT(mo / 12);

// ── 공고 ──
/** 화면(app.ts aplSt)과 같은 상태 */
export const stOf = (r: AplRow, d: string): ASt => (r[10] && d < r[10] ? "pre" : r[11] && d <= r[11] ? "on" : r[12] && d <= r[12] ? "ann" : "end");
/** 공고 이름(괄호 뺌) */
export const nmOf = (r: AplRow) => r[1].replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
const amtOf = (r: AplRow) => r[16]?.amt ?? [];
const amtT = (r: AplRow) => { const [a, b] = amtOf(r); return a == null ? "" : b !== a ? `${eokM(a)}~${eokM(b)}` : eokM(a); };
/** 공고 판정 정보: 청약 화면(app.ts aplN)과 같은 계산 */
export const ntOf = (r: AplRow, L: AskLeaf[]): Notice => noticeOf({ addr: r[2], name: r[1], pub: r[7] === "국민", ann: r[9] || "", ty: r[16]?.ty ?? [] }, leafOf(r[2], L));
/** 접수 기간: 접수 중이면 '접수 중 ~1.5' */
export function whenT(r: AplRow, d: string): string {
  const k = stOf(r, d);
  return k === "on" ? `접수 중 ~${md(r[11])}` : k === "ann" ? `발표 ${md(r[12])}` : k === "end" ? `${md(r[11])} 마감` : `${md(r[10])}~${md(r[11])}`;
}
export function cardOf(r: AplRow, i: number, d: string, L: AskLeaf[], why?: string): Card {
  const l = leafOf(r[2], L), at = l ? (l.s === "세종" ? l.f : `${l.s} ${l.f}`) : r[2].split(" ").slice(0, 2).join(" ");
  return { i, n: nmOf(r), p: whenT(r, d), s: [at, r[8] ? `${r[8].toLocaleString()}세대` : "", amtT(r)].filter(Boolean).join(" · "), ...(why ? { why } : {}) };
}
/** 자료 날짜. 한 달 넘게 지난 자료면 그렇다고 알림 */
export const asOfT = (a: string, d?: string) => `청약홈 ${md(a)} 기준${d && Date.parse(d) - Date.parse(a) > 31 * 864e5 ? " · 한 달 넘게 지난 자료라 새 공고가 빠졌을 수 있어요" : ""}`;

// ── 공고 찾기 ──
/** 찾는 조건. rn 지역 이름, li 구·시 번호, sd 시·도, pn 기간 이름(a~b), past 지난 기간 */
export interface Filt { rn?: string; li?: number[]; sd?: string[]; pub?: boolean; /** 만 원 */ pmax?: number; /** '10억 이상'(만 원) */ pmin?: number; sp?: SpKey; st?: ASt; pn?: string; a?: string; b?: string; past?: boolean; /** 내 예산 최대 집값(억) 수도권·그 밖 */ bud?: { cap: number; loc: number } }
export const CAP_F: Pick<Filt, "rn" | "sd"> = { rn: "수도권", sd: [...CAPITAL] };
export const LOC_F: Pick<Filt, "rn" | "sd"> = { rn: "수도권 밖", sd: SIDO.map((x) => x[0]).filter((x) => !CAPITAL.has(x)) };
const O: Record<ASt, number> = { on: 0, pre: 1, ann: 2, end: 3 };
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 조건에 맞는 공고 번호: 접수 중 → 곧 접수(접수 시작일·이름 순). 발표 대기는 발표일 순. 상태를 말하지 않으면 접수 중·곧 접수만 */
export function pick(A: AplData, f: Filt, d: string, L: AskLeaf[]): number[] {
  const ok = (r: AplRow) => {
    const k = stOf(r, d), a = amtOf(r);
    if (f.st ? k !== f.st : !f.past && k !== "on" && k !== "pre") return false;
    if (f.li ? !f.li.includes(L.indexOf(leafOf(r[2], L)!)) : f.sd && !f.sd.includes(sidoOf(r[2]))) return false;
    if (f.pub != null && (r[7] === "국민") !== f.pub) return false;
    if (f.pmax != null && !(a.length && a[0] <= f.pmax)) return false;
    if (f.pmin != null && !(a.length && (a[1] ?? a[0]) >= f.pmin)) return false;
    if (f.bud && a.length && a[0] > (CAPITAL.has(sidoOf(r[2])) ? f.bud.cap : f.bud.loc) * 1e4) return false; // apl.ts match와 같은 비교
    if (f.sp && !((r[16]?.sp[SP_IDX[f.sp]] ?? 0) > 0)) return false;
    if (f.a) { const [x, y] = f.st === "ann" ? [r[12], r[12]] : [r[10], r[11]]; if (x > f.b! || y < f.a) return false; }
    return true;
  };
  return A.rows.map((r, i) => ({ r, i, k: stOf(r, d) })).filter((x) => ok(x.r))
    .sort((x, y) => O[x.k] - O[y.k] || (x.k === "end" ? cmp(y.r[11], x.r[11]) : cmp(x.r[x.k === "ann" ? 12 : 10], y.r[y.k === "ann" ? 12 : 10])) || cmp(x.r[1], y.r[1])).map((x) => x.i);
}
/** '5억 이상 8억 이하' */
const prT = (f: Filt) => [f.pmin ? `${man(f.pmin)} 이상` : "", f.pmax ? `${man(f.pmax)} 이하` : ""].filter(Boolean).join(" ");
/** 조건을 말로: '이번 달 수원시 청약' */
export function fTxt(f: Filt): string {
  return [f.pn, f.rn, prT(f), f.bud ? "내 예산 안" : "", f.sp ? `${SHORT[f.sp]} 특공이 있는` : "", f.st ? { on: "접수 중인", pre: "곧 접수할", ann: "발표를 기다리는", end: "마감된" }[f.st] : f.past ? "접수한" : "", f.pub ? "공공분양" : f.pub === false ? "민영 청약" : "청약"].filter(Boolean).join(" ");
}
/** 이름 뒤 은/는(괄호는 빼고 봄: 강서구(서울·부산)는) */
const nun = (n: string) => n + josa(n.replace(/\(.*?\)$/, ""), "은", "는");
/** 하나도 없을 때의 말: '서울은 지금 접수 중이거나 곧 접수할 공고가 없어요' */
function noneT(f: Filt): string {
  const when = f.st ? { on: "지금 접수 중인", pre: "곧 접수할", ann: "발표를 기다리는", end: "마감된" }[f.st] : f.pn ? `${f.pn}에 접수${f.past ? "한" : "하는"}` : "지금 접수 중이거나 곧 접수할";
  return [f.rn ? nun(f.rn) : "", f.st && f.pn ? f.pn : "", when, prT(f), f.bud ? "내 예산 안" : "", f.sp ? `${SHORT[f.sp]} 특공이 있는` : "", `${f.pub ? "공공분양이" : f.pub === false ? "민영 청약이" : "공고가"} 없어요`].filter(Boolean).join(" ");
}
/** 조건을 하나 넓힌 것: 덧붙인 조건부터 빼고, 없으면 지역을 구·시 → 시·도 → 수도권 → 전국으로. n곳 이상 나오는 첫 번째 */
function wider(A: AplData, f: Filt, d: string, L: AskLeaf[]): Btn | null {
  const { rn, li, sd, ...rest } = f, n = (g: Filt) => pick(A, g, d, L).length, own = [...new Set(li ? li.map((x) => L[x].s) : sd ?? [])];
  const drop: [string, Filt][] = [
    ...(f.pub != null ? [[f.pub ? "공공" : "민영", { ...f, pub: undefined }] as [string, Filt]] : []), ...(f.sp ? [[`${SHORT[f.sp]} 특공`, { ...f, sp: undefined }] as [string, Filt]] : []),
    ...(f.pmax || f.pmin ? [["가격", { ...f, pmax: undefined, pmin: undefined }] as [string, Filt]] : []), ...(f.bud ? [["예산", { ...f, bud: undefined }] as [string, Filt]] : []), ...(f.pn && !f.past ? [["기간", { ...f, pn: undefined, a: undefined, b: undefined }] as [string, Filt]] : []),
  ];
  for (const [t, g] of drop) { const c = n(g); if (c) return { t: `${t} 빼고 보기 (${c}곳)`, say: `${t} 빼고 보기` }; }
  if (!rn) return null;
  const up: [string, Filt][] = [...(li && own.length === 1 ? [[own[0], { ...rest, rn: own[0], sd: own }] as [string, Filt]] : []), ...(rn !== CAP_F.rn && own.every((x) => CAPITAL.has(x)) ? [["수도권", { ...rest, ...CAP_F }] as [string, Filt]] : []), ["전국", rest]];
  for (const [t, g] of up) { const c = n(g); if (c) return { t: `${t} ${c}곳 보기`, say: `${t}${ro(t)} 보기` }; }
  return null;
}
/** 카드로 보여 줄 수 */
export const CARDS = 5;
const MINE: Btn = { t: "내게 맞는 청약", say: "내게 맞는 청약 있어?" }, SAVE: ABtn = { t: "내 청약 정보에 저장", save: true }, PAR: ABtn = { t: "부모님과 살아요", say: "부모님과 살아요" }, SPQ: ABtn = { t: "특공 뭐 돼?", say: "특공 뭐 돼?" };
export function listAns(A: AplData, f: Filt, d: string, L: AskLeaf[], info: string[] = []): View {
  const ids = pick(A, f, d, L), n = ids.length, w = n ? null : wider(A, f, d, L), lo = A.rows.reduce((x, r) => (r[10] && r[10] < x ? r[10] : x), "9");
  if (!n && f.pn && f.b && f.b < lo) return { t: `${f.pn} 공고는 앱 자료에 없어요`, info, p: [`앱에는 ${lo.slice(0, 4)}년 ${+lo.slice(5, 7)}월부터 접수한 공고가 있어요.`], note: asOfT(A.asOf, d), btns: [{ t: "지금 청약 보기", say: "청약 뭐 있어?" }] };
  if (!n) return { t: noneT(f), info, note: asOfT(A.asOf, d), btns: w ? [w] : [] };
  return {
    t: `${fTxt(f)} ${n}곳이에요`, info, cards: ids.slice(0, CARDS).map((i) => cardOf(A.rows[i], i, d, L)), note: `${f.pmax || f.bud ? "가장 싼 주택형 분양가 기준 · " : f.pmin ? "가장 비싼 주택형 분양가 기준 · " : ""}${asOfT(A.asOf, d)}`,
    btns: [...(n > CARDS ? [{ t: `전체 ${n}곳 보기`, ids, h: fTxt(f) }] : []), ...(f.st === "ann" || f.st === "end" || f.past ? [] : [MINE])],
  };
}

/** 내게 맞는 공고(청약 화면 '내게 맞는 공고만'과 같은 판정, apl.ts match). why 이유, f 함께 말한 조건 */
export function matchAns(A: AplData, L0: { i: number; why: string[] }[], d: string, L: AskLeaf[], o: { f: Filt; bud: boolean; area: boolean; unsaved: boolean; par: boolean; acct: number; /** 말하면 '확인 필요'가 풀리는 것 */ ask: string[]; /** 판단에 쓴 조건 */ use?: string; info?: string[] }): View {
  const n = L0.length, ids = L0.map((x) => x.i), { bud: _b, ...f } = o.f, at = [f.rn ? `${f.rn}에서` : "", f.pn ? `${f.pn}에` : "", prT(f) ? `${prT(f)}로` : "", o.bud ? "예산 안에서" : "", o.area ? "사는 지역에서" : ""].filter(Boolean).join(" ");
  const CK = "(확인 필요)", sh = (ws: string[]) => { const x = ws.map((w) => w.replace(/^신혼부부/, "신혼").replace(/^노부모부양/, "노부모")), all = x.length > 0 && x.every((w) => w.endsWith(CK)); return all ? x.map((w) => w.slice(0, -CK.length)).join(" · ") + " " + CK : x.join(" · "); };
  const chk = L0.some((x) => x.why.some((w) => w.endsWith(CK))), btns: ABtn[] = [...(o.bud ? [] : [{ t: "예산 안에서", say: "예산 안에서" }]), ...(o.area ? [] : [{ t: "사는 지역만", say: "사는 지역만" }])], save = o.unsaved ? [SAVE] : [], par = o.par ? [PAR] : [];
  if (!n) return { t: `${at ? at + " " : ""}내게 맞는 청약이 지금은 없어요`, info: o.info, p: o.acct > 0 ? [] : ["청약통장이 있어야 넣을 수 있어요."], note: base(o.use, asOfT(A.asOf, d)), btns: [...(o.bud ? [{ t: "예산 빼고 보기", say: "예산 빼고 보기" }] : []), ...(o.area ? [{ t: "지역 빼고 보기", say: "지역 빼고 보기" }] : []), ...save, ...par].slice(0, 4) };
  return {
    t: `${at ? at + " " : ""}내게 맞는 청약 ${n}곳이에요`, info: o.info, cards: L0.slice(0, CARDS).map((x) => cardOf(A.rows[x.i], x.i, d, L, sh(x.why))), p: chk ? askT(o.ask) : [], note: base(o.use, INC, asOfT(A.asOf, d)),
    btns: [...(n > CARDS ? [{ t: `전체 ${n}곳 보기`, ids, h: `${at ? at + " " : ""}내게 맞는 청약` }] : []), ...btns, ...save, ...par].slice(0, 4),
  };
}

/** 물은 것: 접수일 · 접수 마감일 · 발표일 · 분양가 · 세대수 · 입주 */
export type NFoc = "date" | "due" | "ann" | "price" | "hh" | "move";
/** 방금 본 공고를 이어서 물으면 이 줄만 */
const MORE: Record<NFoc, string[]> = { date: ["당첨자 발표"], due: ["접수", "당첨자 발표"], ann: [], price: [], hh: ["일반공급", "특별공급"], move: [] };
const FOC_T: Record<NFoc, string> = { date: "접수 기간", due: "접수 마감일", ann: "당첨자 발표일", price: "분양가", hh: "세대수", move: "입주 시기" };
const moveT = (r: AplRow) => (r[13] ? `${r[13].slice(0, 4)}.${+r[13].slice(4)}` : "");
/** 주택형의 전용면적(㎡, 소수점 뗌): 084.9956A → 84 */
const tyN = (r: AplRow) => [...new Set((r[16]?.ty ?? []).map((t) => Math.floor(parseFloat(t))))].filter((x) => x > 0).sort((a, b) => a - b);
/** 공고 여러 곳의 물은 값만: 카드 오른쪽 위에. ty 주택형 */
export function focAns(A: AplData, ids: number[], d: string, L: AskLeaf[], foc: NFoc | "ty", info: string[] = []): View {
  const FT = foc === "ty" ? "주택형" : FOC_T[foc], v = (r: AplRow) => (foc === "ty" ? (tyN(r).length ? `${tyN(r).join("·")}㎡` : "자료 없음") : foc === "date" ? whenT(r, d) : foc === "due" ? (stOf(r, d) === "ann" || stOf(r, d) === "end" ? `${md(r[11])} 마감` : `~${md(r[11])}`) : foc === "ann" ? `발표 ${md(r[12])}` : foc === "price" ? amtT(r) || "자료 없음" : foc === "hh" ? `${r[8].toLocaleString()}세대` : moveT(r) || "자료 없음"), n = ids.length;
  return {
    t: `${n}곳의 ${FT}${josa(FT, "이에요", "예요")}`, info, cards: ids.slice(0, CARDS).map((i) => { const c = cardOf(A.rows[i], i, d, L), p = v(A.rows[i]); return { ...c, p, s: c.s.split(" · ").filter((x) => x !== p).join(" · ") }; }), p: foc === "price" ? ["주택형별 최고가예요."] : [], note: asOfT(A.asOf, d),
    btns: n > CARDS ? [{ t: `전체 ${n}곳 보기`, ids, h: "청약" }] : [],
  };
}
/** 공고의 주택형. sz '84 있어?'처럼 말한 면적 */
export function tyAns(A: AplData, i: number, sz: number | null): View {
  const r = A.rows[i], ns = tyN(r), nm = nmOf(r), amt = amtT(r), ty = [...new Set((r[16]?.ty ?? []).map((t) => `${Math.floor(parseFloat(t))}${t.replace(/^[\d.]+/, "")}`))], one = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
  return {
    t: !ns.length ? `${nm} 주택형 자료가 없어요` : sz != null ? `${nm}에 ${sz}㎡는 ${ns.includes(sz) ? "있어요" : "없어요"}` : `${nm} 주택형은 전용 ${ns.join("·")}㎡예요`,
    rows: [...(ty.length ? [one("주택형", ty.join(" · "))] : []), ...(amt ? [one("분양가", amt, "주택형별 최고가")] : [])], p: ["주택형마다의 분양가와 세대수는 모집공고에서 확인해 주세요."], note: asOfT(A.asOf), btns: [{ t: "공고 화면 보기", apl: i }],
  };
}
/** 공고의 가장 싼 주택형 분양가와 내 예산의 최대 집값(억): '예산 안에서'로 거를 때와 같은 비교 */
export function budOne(A: AplData, i: number, max: { cap: number; loc: number }): View {
  const r = A.rows[i], a = amtOf(r), cap = CAPITAL.has(sidoOf(r[2])), m = Math.round((cap ? max.cap : max.loc) * 1e4), btns: ABtn[] = [{ t: "공고 화면 보기", apl: i }, { t: "내 예산 보기", nav: "bud" }];
  if (!a.length) return { t: `${nmOf(r)} 분양가 자료가 없어요`, note: asOfT(A.asOf), btns };
  return {
    t: `${nmOf(r)} 분양가는 ${a[0] > m ? "내 예산보다 비싸요" : (a[1] ?? a[0]) > m ? "일부 주택형만 내 예산 안이에요" : "내 예산 안이에요"}`,
    rows: [{ t: "분양가", c: [{ v: amtT(r), s: "주택형별 최고가" }] }, { t: "내 예산 최대 집값", c: [{ v: eokM(m), s: `${cap ? "수도권" : "수도권 밖"} · 비규제 기준` }] }],
    p: ["분양가는 계약금·중도금으로 나눠 내니 자금 계획은 공고문에서 확인해 주세요."], note: asOfT(A.asOf), btns,
  };
}
/** 공고의 위치 */
export function atAns(A: AplData, i: number, L: AskLeaf[]): View {
  const r = A.rows[i], l = leafOf(r[2], L);
  return { t: `${nmOf(r)} 위치예요`, rows: [{ t: "공급 위치", c: [{ v: r[2] }] }], note: asOfT(A.asOf), btns: [{ t: "공고 화면 보기", apl: i }, ...(l ? [{ t: `${l.f} 보기`, nav: "leaf" as const, li: L.indexOf(l) }] : [])] };
}
/** 목록에서 하나를 고르는 말: 가장 싼 · 비싼 · 세대수 많은 · 먼저 접수·발표·입주하는 */
export type Sup = "cheap" | "dear" | "big" | "soon" | "ann" | "move";
const SUP_T: Record<Sup, [NFoc, string]> = { cheap: ["price", "분양가가 가장 싼"], dear: ["price", "분양가가 가장 비싼"], big: ["hh", "세대수가 가장 많은"], soon: ["date", "가장 먼저 접수하는"], ann: ["ann", "가장 먼저 발표하는"], move: ["move", "가장 먼저 입주하는"] };
/** 그 조건으로 고른 공고와 보여 줄 값. 자료가 없으면 null */
export function supOne(A: AplData, ids: number[], k: Sup): { i: number; foc: NFoc; info: string } | null {
  const v = (r: AplRow) => (k === "cheap" ? amtOf(r)[0] : k === "dear" ? -(amtOf(r)[1] ?? amtOf(r)[0]) : k === "big" ? -r[8] : +(k === "soon" ? r[10] : k === "ann" ? r[12] : r[13]).replace(/-/g, "") || NaN), L = ids.map((i) => ({ i, v: v(A.rows[i]) })).filter((x) => Number.isFinite(x.v));
  if (!L.length) return null;
  const b = Math.min(...L.map((x) => x.v)), same = L.filter((x) => x.v === b).length;
  return { i: L.find((x) => x.v === b)!.i, foc: SUP_T[k][0], info: ids.length > 1 ? `${ids.length}곳 가운데 ${SUP_T[k][1]} 공고예요${same > 1 ? `(같은 곳 ${same}곳)` : ""}` : "" };
}
/** 공고 하나. more: 방금 본 공고를 이어서 물음(표를 되풀이하지 않음) */
export function noticeAns(A: AplData, i: number, d: string, L: AskLeaf[], foc: NFoc | null, info: string[] = [], more = false): View {
  const r = A.rows[i], k = stOf(r, d), sp = r[16]?.sp, amt = amtT(r), mv = moveT(r), nm = nmOf(r), l = leafOf(r[2], L);
  const sps = sp ? (["nw", "lf", "bb", "mc", "op", "yg"] as SpKey[]).filter((x) => sp[SP_IDX[x]] > 0).map((x) => `${SHORT[x]} ${sp[SP_IDX[x]]}`) : [], rest = sp ? sp[1] - (["nw", "lf", "bb", "mc", "op", "yg"] as SpKey[]).reduce((a, x) => a + (sp[SP_IDX[x]] || 0), 0) : 0;
  const head: Record<NFoc, string> = {
    due: k === "ann" || k === "end" ? `접수는 ${mdK(r[11])}에 끝났어요` : `접수는 ${mdK(r[11])}까지예요`, date: k === "pre" ? `접수는 ${spanK(r[10], r[11])}이에요` : k === "on" ? `접수는 ${mdK(r[11])}까지예요` : `접수는 ${mdK(r[11])}에 끝났어요`,
    ann: `당첨자 발표는 ${mdK(r[12])}이에요`, price: amt ? `분양가는 ${amt}이에요` : "분양가 자료가 없어요", hh: `${r[8].toLocaleString()}세대예요`, move: mv ? `입주는 ${mv} 예정이에요` : "입주 시기 자료가 없어요",
  };
  const one = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
  const rows: Row[] = [
      one("접수", `${md(r[10])}~${md(r[11])}`, { on: "접수 중", pre: "곧 접수", ann: "발표 대기", end: "마감" }[k]), one("당첨자 발표", md(r[12])),
      one("세대수", `${r[8].toLocaleString()}세대`, `${r[7] === "국민" ? "공공" : "민영"}${l ? ` · ${l.s === "세종" ? l.f : `${l.s} ${l.f}`}` : ""}`), ...(amt ? [one("분양가", amt, "주택형별 최고가")] : []),
      ...(sp ? [...(sp[0] > 0 ? [one("일반공급", `${sp[0]}세대`)] : []), ...(sp[1] > 0 ? [one("특별공급", `${sp[1]}세대`, [...sps, ...(rest > 0 && sps.length ? [`그 밖 ${rest}`] : [])].join(" · "))] : [])] : []),
  ], few = more && !!foc;
  return {
    t: foc ? `${nm} ${head[foc]}` : nm, info: [...info, ...(k === "end" && !few ? ["접수가 끝난 공고예요"] : [])], rows: few ? rows.filter((x) => MORE[foc!].includes(x.t)) : rows, p: few && foc === "price" && amt ? ["주택형별 최고가예요."] : [],
    note: asOfT(A.asOf, d), btns: [{ t: "공고 화면 보기", apl: i }, ...(k === "on" || k === "pre" ? [{ t: "나 특공 돼?", say: "여기 특공 뭐 돼?" }, { t: "1순위 돼?", say: "여기 1순위 돼?" }] : [])],
  };
}

// ── 가점 ──
/** 답에 쓴 조건: 들은 값 m, nh 지금 집이 없다고만 들음, aLow 통장이 1년이 안 됐다고만 들음, spPast 예전 집이 배우자 것, par1 부모님이 몇 분인지는 모름 */
export interface Used { m: Partial<AplMe>; nh?: boolean; aLow?: boolean; spPast?: boolean; par1?: boolean }
export type UseK = "age" | "mar" | "kid" | "baby" | "par" | "head" | "own" | "tax" | "acct" | "sp" | "pay" | "dep" | "sido";
const USE: Record<UseK, (m: Partial<AplMe>, x: Used) => string | false | null | undefined> = {
  age: (m) => !!m.age && `${m.age}세`, mar: (m) => (m.married ? `혼인${m.myr != null ? ` ${yrT(m.myr)}` : ""}` : m.married === false && "미혼"),
  kid: (m) => m.minors != null && (m.minors ? `아이 ${m.minors}명` : "아이 없음"), baby: (m) => m.baby != null && `2세 미만 아이·임신 ${m.baby ? "있음" : "없음"}`,
  par: (m, x) => m.par != null && (x.par1 ? "65세 이상 부모 모심" : m.par ? `모시는 부모 ${m.par}명${m.par65 ? "(65세 이상)" : m.par65 === false ? "(65세 미만)" : ""}` : "모시는 부모 없음"), head: (m) => m.head != null && (m.head ? "세대주" : "세대주 아님"),
  own: (m, x) => (m.own === "none" ? "집 가진 적 없음" : m.own === "now" ? ((m.homes ?? 0) > 1 ? "집 2채 이상" : "집 있음") : m.own ? (x.spPast ? "배우자가 예전에 집 있었음" : m.sold != null ? `집 판 지 ${yrT(m.sold)}` : "예전에 집 있었음") : x.nh && "지금 집 없음"),
  tax: (m) => m.tax5 != null && `소득세 5년 ${m.tax5 ? "이상" : "미만"}`, acct: (m, x) => m.acct != null && (x.aLow ? "통장 1년 안 됨" : m.acct ? `통장 ${yrT(m.acct)}` : "통장 없음"),
  sp: (m) => m.married && m.spAcct != null && (m.spAcct ? `배우자 통장 ${yrT(m.spAcct)}` : "배우자 통장 없음"),
  pay: (m) => m.pays != null && `납입 ${m.pays}회`, dep: (m) => m.dep != null && `통장에 ${m.dep.toLocaleString()}만 원`, sido: (m) => m.sido && `${m.sido} 거주`,
};
/** 들은 값을 한 줄로(잘못 읽었으면 알아보고 고쳐 말하게): '36세 · 혼인 3년 · 통장 5년' */
export const useTxt = (x: Used, ks: UseK[] = Object.keys(USE) as UseK[]): string => ks.filter((k) => k !== "baby" || x.m.baby || x.m.minors !== 0 || !ks.includes("kid")).map((k) => USE[k](x.m, x)).filter(Boolean).join(" · ");
/** 저장한 값을 한 줄로(대화 화면이 저장한 뒤 보임) */
export const meTxt = (m: Partial<AplMe>, _all?: boolean): string => useTxt({ m });
/** '… 기준'과 다른 안내를 한 줄로 */
const base = (use: string | undefined, ...a: (string | false | undefined)[]) => [use ? `${use} 기준` : "", ...a].filter(Boolean).join(" · ") || undefined;
/** 아이나 모시는 부모님을 넣어 계산했으면: 빼야 하는 가족 한 줄 */
const outAns = (m: AplMe, d: string): string[] => { if (m.own === "now") return []; const P = m.par > 0 && m.head === true, K = m.minors + m.adults > 0 && !!depOut("kid", d); return P ? [K ? "요양시설에 있거나 해외에 90일 넘게 있는 가족은 빼고 말해야 점수가 맞아요." : `부모님 가운데 ${depOut("par", d)}.`] : K ? ["해외에 90일 넘게 있는 자녀는 빼고 말해야 점수가 맞아요."] : []; };
export function scoreAns(m: AplMe, x: Used, d: string, o: { unsaved: boolean; info?: string[] }): View {
  const known = x.m, s = score(m, d), S = val("score", d), one = (t: string, p: number, max: number, x: string): Row => ({ t, c: [{ v: `${p}점`, s: `/ ${max}점${x ? ` · ${x}` : ""}` }] });
  const hy = s.homeOwner ? "지금 집이 있음" : s.hy == null ? "30세 미만 미혼" : yrT(Math.floor(s.hy));
  return {
    t: `${s.total}점 / ${S.total}점`, info: o.info,
    rows: [one("무주택기간", s.hp, S.home, hy), one("부양가족", s.dp, S.dep, `${s.dn}명`), one("청약통장", s.acc, S.acct, `${m.acct ? yrT(m.acct) : "없음"}${s.sp ? " · 배우자 통장 더함" : ""}`)],
    p: [...(s.homeOwner ? ["집이 있으면 가점제가 아니라 추첨제로만 들어가요."] : []), ...(m.par > 0 && m.head !== true ? ["모시는 부모님은 세대주일 때만 부양가족에 들어가요."] : []), ...outAns(m, d)],
    note: base(useTxt(x, ["age", "mar", "kid", ...(known.par ? ["par", "head"] as UseK[] : []), "own", "acct", "sp"]), known.minors == null && "아이는 없는 것으로 계산했어요"),
    btns: [...(o.unsaved ? [SAVE] : []), SPQ, MINE, ...(known.par == null ? [PAR] : [])],
  };
}
/** 가점 만점 */
export function fullAns(d: string): View {
  const S = val("score", d), one = (t: string, v: number): Row => ({ t, c: [{ v: `${v}점` }] });
  return { t: `가점 만점은 ${S.total}점이에요`, rows: [one("무주택기간", S.home), one("부양가족", S.dep), one("청약통장", S.acct)], btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "출처", url: SRC.byl1.url }] };
}

// ── 앞날의 가점(지금 가점 계산 apl.ts score에 날짜와 햇수만 옮겨 넣음) ──
/** d에서 mo달 뒤의 날. 그 달에 없는 날이면 마지막 날(1.31 → 2.28) */
export function addMo(d: string, mo: number): string {
  const [y, m, x] = d.split("-").map(Number), k = y * 12 + m - 1 + mo, Y = Math.floor(k / 12), M = (k % 12) + 1, z = Math.min(x, new Date(Date.UTC(Y, M, 0)).getUTCDate());
  return `${Y}-${String(M).padStart(2, "0")}-${String(z).padStart(2, "0")}`;
}
/** mo달 뒤의 나: 나이와 햇수만 늘고 집·통장·가족 수는 그대로. 햇수는 소수 둘째 자리까지라 달 수로 바꿔 셈(4.08년 = 49개월) */
export function laterMe(m: AplMe, mo: number): AplMe {
  if (!mo) return m;
  const up = (y: number) => (Math.floor(y * 12 + 0.07) + mo) / 12;
  return { ...m, age: m.age + mo / 12, myr: m.married ? up(m.myr) : m.myr, sold: m.own === "past" ? up(m.sold) : m.sold, acct: m.acct > 0 ? up(m.acct) : 0, spAcct: m.spAcct > 0 ? up(m.spAcct) : 0 };
}
const ymK = (s: string) => `${+s.slice(0, 4)}년 ${+s.slice(5, 7)}월`;
export interface LaterO { unsaved: boolean; info?: string[] }
/** 지금 → 그때 항목별 표와 가정 */
function laterView(m: AplMe, x: Used, d: string, mos: number[], o: LaterO, t: string, p: string[]): View {
  const S = val("score", d), D = [0, ...mos].map((mo) => { const e = addMo(d, mo); return { mo, e, m: laterMe(m, mo), s: score(laterMe(m, mo), e) }; }), last = D[D.length - 1], now = D[0].s, rule = depRuleOf(d, last.e);
  const home = (s: (typeof D)[number]) => (s.s.homeOwner ? "집 있음" : s.s.hy == null ? "30세 미만 미혼" : yrT(Math.floor(s.s.hy)));
  const only = mos.length === 1 ? mos[0] : 0, more = [12, 24, 60, 120].filter((z) => !mos.includes(z)), nx = only >= 60 ? 120 : 60, go = more.includes(nx) ? nx : more[0];
  return {
    t, info: o.info, cols: ["지금", ...mos.map((mo) => `${per(mo)} 뒤`)],
    rows: [
      { t: "무주택기간", c: D.map((y) => ({ v: `${y.s.hp}점`, s: home(y) })) }, { t: "부양가족", c: D.map((y) => ({ v: `${y.s.dp}점`, s: `${y.s.dn}명` })) },
      { t: "청약통장", c: D.map((y) => ({ v: `${y.s.acc}점`, s: y.m.acct ? yrT(Math.floor(y.m.acct * 12 + 0.07) / 12) : "없음" })) }, { t: "합계", c: D.map((y) => ({ v: `${y.s.total}점` })) },
    ],
    p: [...p, now.homeOwner ? "집·통장·가족 수가 그대로일 때예요. 집이 있으면 무주택기간은 0점이고 추첨제로만 들어가요." : "무주택·통장·가족 수가 그대로일 때예요.", ...(rule && (m.adults > 0 || m.abroad > 0) ? [rule] : []), ...(m.par > 0 && m.head !== true ? ["모시는 부모님은 세대주일 때만 부양가족에 들어가요."] : [])],
    note: base(useTxt(x, ["age", "mar", "kid", ...(x.m.par ? ["par", "head"] as UseK[] : []), "own", "acct", "sp"]), x.m.minors == null && "아이는 없는 것으로 계산했어요"),
    src: `주택공급에 관한 규칙 별표1의 가점표로 계산했어요. 무주택기간 ${S.home}점, 부양가족 ${S.dep}점, 청약통장 ${S.acct}점(배우자 통장 포함)이 가장 높은 점수예요. 무주택기간은 만 30세나 그전의 혼인신고일부터 세요. 생일과 가입한 날을 몰라 말한 햇수로 계산했고, 규칙이 바뀌면 점수도 달라져요.`,
    btns: [...(o.unsaved ? [SAVE] : []), { t: "지금 가점", say: "내 청약 가점 몇 점이야?" }, { t: `${per(go)} 뒤 가점`, say: `${per(go)} 뒤 내 가점은?` }, ...(x.m.par == null ? [PAR] : [])],
  };
}
/** d와 e 사이에 부양가족 규칙이 바뀌면 알릴 글 */
const depRuleOf = (d: string, e: string): string => (depRule(d).yrs === depRule(e).yrs ? "" : `그때는 30세 이상 자녀를 ${depRule(e).yrs}년 이상 같은 등본일 때만 세요. ${depRule(e).yrs}년이 안 되면 점수가 낮아져요.`);
/** 몇 달 뒤의 가점. pt '2년 뒤면 60점 넘어?' */
export function laterAns(m: AplMe, x: Used, d: string, mo0: number[], pt: number | null, o: LaterO): View {
  const mos = mo0.slice(0, 2), left = mo0.slice(2);
  const T = mos.map((mo) => score(laterMe(m, mo), addMo(d, mo)).total), z = T[T.length - 1];
  const t = mos.length > 1 ? `가점은 ${mos.map((mo, i) => `${per(mo)} 뒤 ${T[i]}점`).join(", ")}이에요` : `${per(mos[0])} 뒤(${ymK(addMo(d, mos[0]))}) 가점은 ${z}점이에요`;
  const v = laterView(m, x, d, mos, o, t, pt == null ? left.length ? [`한 번에 두 때까지 보여 드려요. ${left.map((z) => `${per(z)} 뒤`).join("·")}는 아래 버튼으로 이어서 볼 수 있어요.`] : [] : [z === pt ? `딱 ${pt}점이에요.` : z > pt ? `${pt}점보다 ${z - pt}점 높아요.` : `${pt}점보다 ${pt - z}점 낮아요.`]);
  return left.length ? { ...v, btns: [...left.slice(0, 2).map((z) => ({ t: `${per(z)} 뒤 가점`, say: `${per(z)} 뒤 내 가점은?` })), ...(v.btns ?? []).filter((y) => !/뒤 가점$/.test(y.t))].slice(0, 4) } : v;
}
/** 그 점수가 처음 되는 달. it 한 항목만 · up 다음에 오를 때 · max 만점 */
export function whenAns(m: AplMe, x: Used, d: string, pt0: number | "up" | "max", it: "home" | "acct" | "dep" | undefined, o: LaterO): View {
  const S = val("score", d), IT = { home: "무주택기간", acct: "청약통장", dep: "부양가족" }, nm = it ? `${IT[it]} 점수` : "가점", top = it ? S[it] : S.total, f = (mo: number) => { const s = score(laterMe(m, mo), addMo(d, mo)); return it === "home" ? s.hp : it === "acct" ? s.acc : it === "dep" ? s.dp : s.total; }, now = f(0), pt = pt0 === "max" ? top : pt0 === "up" ? now + 1 : pt0;
  const nowV = (t: string, p: string[]): View => { const v = scoreAns(m, x, d, o); return { ...v, t, p: [...p, ...(v.p ?? [])] }; };
  if (pt0 !== "up" && pt > top) return nowV(`${it ? nm : "가점"} 만점은 ${top}점이에요`, [`지금 ${it ? nm + "는" : "가점은"} ${now}점이에요.`]);
  if (now >= pt) return nowV(now === pt ? `지금 ${nm}${it ? "가" : "이"} ${pt}점이에요` : `지금 ${nm}${it ? "가" : "이"} ${now}점이라 ${pt}점을 이미 넘었어요`, []);
  if (it === "dep") return nowV("부양가족 점수는 시간이 지나도 그대로예요", ["가족 수로만 정해져요."]);
  let hit = 0, best = 0, hi = now;
  for (let k = 1; k <= 720; k++) { const v = f(k); if (v >= pt) { hit = k; break; } if (v > hi) { hi = v; best = k; } }
  if (hit) { const v = f(hit); return laterView(m, x, d, [hit], o, `${ymK(addMo(d, hit))}쯤 ${nm}${it ? "가" : "이"} ${v}점이 돼요`, ["햇수로 계산해 실제로는 몇 달 다를 수 있어요."]); }
  const e = score(laterMe(m, best), addMo(d, best)), why = [...(e.homeOwner && it !== "acct" ? ["집이 있는 동안 무주택기간은 0점이에요."] : []), ...(!m.acct && it !== "home" ? ["통장이 없으면 통장 점수는 0점이에요."] : []), ...(!it && e.hp === S.home && e.acc === S.acct ? ["부양가족 말고는 더 오를 항목이 없어요."] : [])];
  if (!best) return nowV(`지금 조건으로는 ${nm}${it ? "가" : "이"} ${now}점에서 더 오르지 않아요`, why);
  return laterView(m, x, d, [best], o, `지금 조건으로는 ${hi}점까지라 ${pt}점에는 닿지 않아요`, [`${ymK(addMo(d, best))}쯤 ${hi}점이 돼요.${why.length === 1 && /^부양/.test(why[0]) ? ` ${why.pop()}` : ""}`, ...why]);
}
/** 몇 년 뒤인지 물음 */
export const laterAsk = (): View => ({ t: "몇 년 뒤 가점을 볼까요?", btns: [1, 2, 3, 5].map((y) => ({ t: `${y}년 뒤`, say: `${y}년 뒤 내 가점은?` })) });
/** 앞으로 바뀔 일이나 당첨을 함께 물음 */
export const laterNo = (k: "if" | "win", mo: number | null): View => { const z = per(mo || 24); return { t: k === "if" ? "결혼·집처럼 앞으로 바뀔 일은 넣지 않고 계산해요" : "당첨 여부는 답하지 않아요", p: ["지금 조건이 그대로일 때의 가점은 보여 드려요."], btns: [{ t: `${z} 뒤 가점`, say: `${z} 뒤 내 가점은?` }, { t: "지금 가점", say: "내 청약 가점 몇 점이야?" }] }; };
/** 점수를 둘 넘게 말함 */
export const laterTwo = (pts: number[]): View => ({ t: "한 번에 한 점수씩 볼 수 있어요. 몇 점을 볼까요?", btns: pts.map((v) => ({ t: `${v}점`, say: `언제 가점 ${v}점 돼?` })) });

/** 무주택을 세는 법 */
export const noHomeAns = (): View => ({ t: "무주택은 나와 배우자, 같은 등본 가족이 모두 집이 없을 때예요", p: ["예외가 있을 수 있어요. 공고문에서 확인해 주세요."], btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "출처", url: SRC.byl1.url }] });
/** 무주택 기간을 세는 법(apl.ts homelessYears·homelessPts와 같은 규칙) */
export const homeYrAns = (d: string): View => ({
  t: "무주택 기간은 만 30세부터 계산해요", p: ["30세 전에 결혼했으면 혼인신고일부터, 집을 판 적이 있으면 판 뒤부터예요.", `가점은 1년마다 2점, 가장 많으면 ${val("score", d).home}점이에요. 지금 집이 있거나 30세 미만 미혼이면 0점이에요.`],
  btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "출처", url: SRC.byl1.url }],
});
/** 부양가족에 드는 사람 */
export const depFamAns = (d: string): View => ({
  t: "부양가족은 배우자와, 같은 등본에 사는 부모님·미혼 자녀예요", p: ["부모님·조부모님(배우자 쪽 포함)은 내가 세대주이고 3년 이상 같은 등본일 때만 들어가요.", `${depRuleTxt(d)} 들어가요.`, depOutTxt(d)],
  btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "출처", url: SRC.byl1.url }],
});

// ── 특별공급 자격 ──
/** 유형 하나의 판정. why 이유(짧은 것부터), c 이 공고의 물량 */
export interface SpR { k: SpKey; st: St; why: string[]; /** why 가운데 확인할 것(앞에서부터) */ ck?: number; c?: number }
export interface SpView { L: SpR[]; /** 하나만 물음 */ one: SpKey | null; unsaved: boolean; par: boolean; info?: string[]; /** 공고 이름 */ nm?: string; /** 이 공고의 일반공급 1순위 */ r1?: { st: St; why: string }; /** 판단에 쓴 조건 */ use?: string; /** 말하면 더 정확해지는 것 */ ask?: string[] }
/** '통장에 넣은 돈·사는 곳을 말하면 더 정확해요.' */
const askT = (a: string[] | undefined): string[] => (a?.length ? [`${a.join("·")}${josa(a[a.length - 1], "을", "를")} 말하면 더 정확해요.`] : []);
export function spAns(x: SpView): View {
  const b: ABtn[] = [{ t: "소득 기준 보기", say: `${x.one && x.one !== "yg" ? SHORT[x.one] + " " : ""}특공 소득 기준 돼?` }], save = x.unsaved ? [SAVE] : [], at = x.nm ? `${x.nm} ` : "";
  if (x.one) {
    const s = x.L[0];
    if (s.c === 0) return { t: `${at}${FULL[s.k]} 특공은 없어요`, info: x.info, p: ["이 공고에는 그 유형 물량이 없어요."], btns: [{ t: "이 공고 특공 보기", say: "여기 특공 뭐 돼?" }] };
    return { t: `${at}${FULL[s.k]} 특공 · ${ST_T[s.st]}${s.c ? ` (${s.c}세대)` : ""}`, info: x.info, p: [...(s.ck ? s.why.slice(0, Math.min(3, s.ck)) : s.why.slice(0, 2)), ...(s.st === "chk" ? askT(x.ask) : [])], note: base(x.use, s.st !== "no" && s.k !== "op" && INC), btns: [...(s.st === "no" ? [] : b), SPQ, ...save] };
  }
  const L = x.L.filter((s) => s.c !== 0), on = L.filter((s) => s.st === "ok"), chk = L.filter((s) => s.st === "chk"), nm = (a: SpR[]) => { const t = a.map((s) => SHORT[s.k]).join("·"); return t + josa(t, "은", "는"); };
  const rows: Row[] = [...L.map((s) => ({ t: FULL[s.k], c: [{ v: ST_T[s.st], s: [s.c ? `${s.c}세대` : "", s.why[0] ?? ""].filter(Boolean).join(" · ") }] })), ...(x.r1 ? [{ t: "일반 1순위", c: [{ v: ST_T[x.r1.st], s: x.r1.why }] }] : [])];
  return {
    t: at + (!L.length ? "특별공급 물량이 없어요" : on.length ? `${nm(on)} 가능성이 있어요` : chk.length ? `${nm(chk)} 확인이 필요해요` : "특공은 해당하는 유형이 없어요"), info: x.info, rows, p: chk.length || x.r1?.st === "chk" ? askT(x.ask) : [],
    note: base(x.use, !!(on.length || chk.length) && INC), btns: [...(on.length || chk.length ? b : []), ...(x.nm ? [] : [MINE]), ...save, ...(x.par ? [PAR] : [])],
  };
}

// ── 특별공급 소득 ──
/** 소득 구간. pub: 공고가 정해졌으면 그 종류만, 아니면 민영·공공 둘 다 */
export function incAns(x: { inc: number; dual: boolean; hm: number; one: SpKey | null; pub?: boolean; nm?: string; name?: string; sp?: number[] | null; d: string; info?: string[] }): View {
  const uw = uwOf(x.hm, x.d), pc = ((x.inc * 1e4) / 12 / uw) * 100, kinds = x.pub == null ? [false, true] : [x.pub], T = kinds.map((p) => spIncome(p, x.name ?? "", Array(11).fill(1), x.dual, x.d).rows), show = pcShow(pc, T.flat());
  const ks = (["nw", "lf", "bb", "mc", "op"] as SpKey[]).filter((k) => (!x.one || k === x.one) && (!x.sp || (x.sp[SP_IDX[k]] || 0) > 0)), cell = (k: number, t: SpKey) => { const j = spJudge(kinds[k], T[k].find((r) => r.k === t)!, pc); return { v: j.t, ...(j.s ? { s: j.s } : {}) }; };
  const kn = (p: boolean) => (p ? "공공" : "민영");
  const rows: Row[] = ks.length === 1 ? kinds.map((p, k) => ({ t: `${kn(p)} ${SHORT[ks[0]]}`, c: [cell(k, ks[0])] })) : ks.map((t) => ({ t: SHORT[t], c: kinds.map((_p, k) => cell(k, t)) }));
  return {
    t: `${x.nm ? x.nm + " " : ""}우리 집 소득은 기준의 ${show}%예요`, info: x.info, ...(ks.length > 1 && kinds.length > 1 ? { cols: kinds.map(kn) } : {}), rows,
    note: `${x.hm}인 가족 · ${x.dual ? "맞벌이" : "외벌이"} · 세전 연봉 ${man(x.inc)} · 100% = 월 ${Math.round(uw / 1e4).toLocaleString()}만 원 · 자산 기준은 공고문 확인`,
    btns: [{ t: x.dual ? "외벌이면?" : "맞벌이면?", say: x.dual ? "외벌이면?" : "맞벌이면?" }, { t: "특공 자격 보기", say: x.one ? `${SHORT[x.one]} 특공 돼?` : "특공 뭐 돼?" }],
  };
}

// ── 1순위·예치금 ──
/** 1순위 조건 표(수도권·그 밖·규제지역) */
export function rankAns(d: string, acct: number | null, low = false): View {
  const R = val("rank1", d), row = (t: string, q: { mo: number; pay: number }, more: string[] = []): Row => ({ t, c: [{ v: `통장 ${per(q.mo)}`, s: [`공공은 ${q.pay}회 납입`, ...more].join(" · ") }] });
  return {
    t: "청약 1순위 조건이에요", rows: [row("수도권", R.cap), row("그 밖", R.loc), row("규제지역", R.hot, ["세대주", "5년 안 당첨 없음", "민영은 2주택 이상 제외"])],
    note: `민영은 예치금도 있어야 해요${acct != null ? ` · 내 통장 ${low ? "1년 안 됨" : acct ? yrT(acct) : "없음"}` : ""}`, btns: [{ t: "예치금 얼마?", say: "예치금 얼마 필요해?" }, { t: "출처", url: SRC.r27.url }],
  };
}
/** 이 공고의 1순위 조건 */
export function rank1Ans(nm: string, st: St, conds: Cond[], note: string | undefined, n: Notice, sido: string, info: string[] = [], ask: string[] = [], use = ""): View {
  const T: Record<St, string> = { ok: "채움", chk: "확인 필요", no: "못 채움" };
  return {
    t: `${nm} 1순위 · ${st === "ok" ? "조건을 채워요" : st === "chk" ? "확인할 것이 있어요" : "못 채운 조건이 있어요"}`, info,
    rows: conds.map((c) => ({ t: c.t, c: [{ v: T[c.st], ...(c.d ? { s: c.d.split(" · ")[0] } : {}) }] })), p: st === "chk" ? askT(ask) : [], note: base(use, note ?? (sido && areaTxt(sido, n))), btns: [{ t: "특공은?", say: "여기 특공 뭐 돼?" }],
  };
}
/** 예치금: 사는 곳 + 면적이면 한 값, 면적이 없으면 면적별 */
export function depAns(res: string | null, area: number | null, d: string): View {
  const D = val("deposit", d), cap = (k: number) => (k < 3 ? `${D.area[k]}㎡ 이하` : "모든 면적"), won = (v: number) => `${v.toLocaleString()}만 원`, at = (k: number) => (k < 3 ? D.area[k] : D.area[2] + 1), src: ABtn = { t: "출처", url: SRC.byl2.url };
  const note = "민영주택 1순위에 필요한 통장 잔액이에요. 사는 곳 기준이에요.";
  if (!res) return { t: "예치금은 사는 곳과 면적에 따라 달라요", cols: ["서울·부산", "그 밖 광역시", "그 외"], rows: [0, 1, 2, 3].map((k) => ({ t: cap(k), c: [D.A[k], D.B[k], D.C[k]].map((v) => ({ v: man(v) })) })), note, btns: [src] };
  if (depNeed(res, 1, d) == null) return { t: `${res}${josa(res, "은", "는")} 예치금 등급을 확인하지 못했어요`, p: ["공고문이나 통장을 만든 은행에서 확인해 주세요."], btns: [src] };
  const all = [0, 1, 2, 3].map((k) => ({ t: cap(k), c: [{ v: won(depNeed(res, at(k), d)!) }] }));
  if (area == null) return { t: `${res}에 살면 이만큼 필요해요`, rows: all, note, btns: [src] };
  const v = depNeed(res, area, d)!, k = D.area.findIndex((x) => area <= x);
  return { t: `${won(v)}이에요`, rows: [{ t: "사는 곳", c: [{ v: res }] }, { t: "면적", c: [{ v: cap(k < 0 ? 3 : k) }] }, { t: "예치금", c: [{ v: won(v) }] }], note, btns: [{ t: "면적별로 보기", say: `${res} 예치금 전체` }, src] };
}
