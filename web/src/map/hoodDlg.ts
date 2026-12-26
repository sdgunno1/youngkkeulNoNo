// AI 대화의 동네(구·시) 문답(순수 함수, 외부 AI 없음): 비교 2~4곳 · 한 곳 요약 · 기준을 정한 순서 5곳
// - 값은 구·시 화면과 같은 자료(core.json LEAF·D, 학원은 ACAD, 진학은 school.json)와 같은 계산(jrOf·mig12·indNote는 화면도 같이 씀)
// - 어디가 낫다·오른다고 말하지 않음. 순서는 기준 이름을 제목에 적음. 자료에 없으면 '앱 자료에 없어요'
// - 확실히 읽은 말만 답함: 뜻을 모르는 낱말이 남으면 null(다른 대화가 봄). 기억(HoodSt)은 바로 앞 답이 이 문답일 때만 있음
import { findRegion } from "./ai";
import { keyOf, josa } from "./aptName";
import { STOP, STOP_T, askOff } from "./askDlg";
import type { ABtn, View } from "./aplAns";
import type { Row } from "./aptAns";
import { ASKBAN, readSay } from "./say";
import { CAPITAL, SIDO_OF } from "./sido";
import { eokM } from "./util";
import type { Dlg, Env, Step } from "./dlg";

// ── 자료(app.ts hoodData) ──
export interface HLeaf { s: string; f: string; n: string; ri: number; lat: number; lng: number; med: Record<string, number | null>; nn: Record<string, number>; jmed?: number | null; mig?: { lv: string; n: string; m: (number | null)[] } | null; sup?: Record<string, number>; napt: number; bb?: number[]; poly?: [number, number][][] }
/** 지역 지표(KOSIS) 한 곳 */
export interface HInd { sido: string; name: string; main: { v: string; t: number }[]; detail: Record<string, [string, string][]> }
/** 구·시별 [중학교 졸업 인원, 과학고·외고·국제고·자사고에 간 인원, 학교 수] */
export type HSch = ([number, number, number] | null)[];
export interface HoodData { leaf: HLeaf[]; ind: HInd[]; /** 위도, 경도, 학원·교습소 전체, 입시·보습, 동, 구·시 번호 */ acad: [number, number, number, number, string, number][]; yr: [string, string][]; start: string; end: string; migYm: string[]; sup: string; aca: string; cr: string; /** 진학(school.json). 받기 전이면 null */ sch: HSch | null }

// ── 구·시 화면(app.ts leafFlow·indOf)과 같이 쓰는 계산 ──
/** 84㎡형 전세가율(%): 전세 중위 ÷ 매매 중위 */
export const jrOf = (l: { jmed?: number | null; med: Record<string, number | null> }): number | null => (l.jmed && l.med["84"] ? Math.round((l.jmed / l.med["84"]) * 100) : null);
/** 최근 12개월 순이동 합 */
export const mig12 = (g: { m: (number | null)[] } | null | undefined): number | null => (g ? g.m.slice(-12).reduce((s: number, x) => s + (x || 0), 0) : null);
/** 지표가 그 구·시가 아닌 곳의 값일 때의 설명(일반구 → 시 전체, 인천 새 구 → 옛 구) */
export const indNote = (l: { n: string; s: string }, r: { name: string }): string => (r.name === l.n ? "" : l.s === "인천" ? `옛 ${r.name} 기준 값(인천 구 개편 전 통계)` : `${r.name} 전체 값`);
/** 입주 예정을 보이는 네 해 */
export const supYrs = (end: string): number[] => [0, 1, 2, 3].map((k) => +end.slice(0, 4) + k);

const inPoly = (la: number, lo: number, l: HLeaf) => {
  if (l.bb && (la < l.bb[0] || lo < l.bb[1] || la > l.bb[2] || lo > l.bb[3])) return false;
  let c = false;
  for (const r of l.poly ?? []) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [yi, xi] = r[i], [yj, xj] = r[j]; if (yi > la !== yj > la && lo < ((xj - xi) * (la - yi)) / (yj - yi) + xi) c = !c; }
  return c;
};
/** 학교 자료(school.json)를 구·시별로 묶음: 중학교 위치가 든 경계. 경계 자료가 없는 구·시는 네모 범위로 */
export function schOf(rows: [string, string, number, number, string, string, number[] | null][], leaf: HLeaf[]): HSch {
  const o: HSch = leaf.map(() => null), bare = leaf.flatMap((l, i) => (!l.poly?.length && l.bb ? [i] : []));
  for (const [, lv, la, lo, , , cr] of rows) {
    if (lv !== "m" || !cr) continue;
    let li = leaf.findIndex((l) => inPoly(la, lo, l));
    if (li < 0) li = bare.find((i) => { const x = leaf[i].bb!; return la >= x[0] && lo >= x[1] && la <= x[2] && lo <= x[3]; }) ?? -1;
    if (li < 0) continue;
    const a = o[li] ?? (o[li] = [0, 0, 0]); a[0] += cr[0]; a[1] += cr[1] + cr[2] + cr[3]; a[2]++;
  }
  return o;
}

// ── 기준 ──
type MK = "p59" | "p84" | "pL" | "jm" | "jr" | "vol" | "napt" | "mig" | "sup" | "job" | "emp" | "comm" | "aca" | "cls" | "clsE" | "goto" | "green" | "life" | "inc" | "old" | "pop" | "popg";
/** t 표의 짧은 이름, n 제목에 쓰는 이름, w 순서 말, say 버튼이 보내는 말[많은 쪽, 적은 쪽], cap 수도권에만 있는 지표[자료 자리, 기준 연도 이름], d 뜻 */
interface MD { t: string; n: string; w: [string, string]; say: [string, string]; cap?: [number | [string, string], string]; d?: string }
const HL: [string, string] = ["높은", "낮은"], ML: [string, string] = ["많은", "적은"];
const MT: Record<MK, MD> = {
  p59: { t: "59㎡ 중위가", n: "59㎡ 매매 중위가", w: HL, say: ["59㎡ 집값 비싼 동네", "59㎡ 집값 싼 동네"] }, p84: { t: "84㎡ 중위가", n: "84㎡ 매매 중위가", w: HL, say: ["집값 비싼 동네", "집값 싼 동네"] }, pL: { t: "대형 중위가", n: "대형(100㎡ 이상) 매매 중위가", w: HL, say: ["대형 집값 비싼 동네", "대형 집값 싼 동네"] },
  jm: { t: "전세 중위", n: "84㎡ 전세 중위", w: HL, say: ["전세 비싼 동네", "전세 싼 동네"] }, jr: { t: "전세가율", n: "84㎡ 전세가율", w: HL, say: ["전세가율 높은 동네", "전세가율 낮은 동네"], d: "전세가율 = 전세 중위 ÷ 매매 중위" },
  vol: { t: "1년 거래", n: "1년 매매 거래", w: ML, say: ["거래 많은 동네", "거래 적은 동네"] }, napt: { t: "단지 수", n: "단지 수", w: ML, say: ["단지 수 많은 동네", "단지 수 적은 동네"] },
  mig: { t: "순이동", n: "최근 12개월 순이동", w: ML, say: ["순이동 많은 동네", "순이동 적은 동네"], d: "순이동 = 전입 − 전출" }, sup: { t: "입주 예정", n: "입주 예정 세대수", w: ML, say: ["입주 예정 많은 동네", "입주 예정 적은 동네"] },
  job: { t: "일자리 자족도", n: "일자리 자족도", w: HL, say: ["일자리 많은 동네", "일자리 적은 동네"], cap: [0, "급여·일자리 자족도"], d: "일자리 자족도 = 직장 기준 근로자 ÷ 거주 근로자" }, emp: { t: "고용률", n: "고용률", w: HL, say: ["고용률 높은 동네", "고용률 낮은 동네"], cap: [["일자리", "고용률"], "고용률·통근"] },
  comm: { t: "밖으로 통근", n: "다른 지역으로 통근하는 비율", w: HL, say: ["통근 비율 높은 동네", "통근 비율 낮은 동네"], cap: [["일자리", "다른 지역으로 통근"], "고용률·통근"] },
  aca: { t: "천 명당 학원", n: "인구 천 명당 학원", w: ML, say: ["학원 많은 동네", "학원 적은 동네"], cap: [1, "학원"], d: "천 명당 학원 = 인구 천 명당 사설학원 수" }, cls: { t: "학급당 학생", n: "학급당 학생", w: ML, say: ["학급당 학생 많은 동네", "학급당 학생 적은 동네"], cap: [["학군", "학급당 학생 수 (전체)"], "학급당 학생"] },
  clsE: { t: "초등 학급당", n: "초등학교 학급당 학생", w: ML, say: ["초등학교 학급당 학생 많은 동네", "초등학교 학급당 학생 적은 동네"], cap: [["학군", "학급당 학생 수 (초등학교)"], "학급당 학생"] },
  goto: { t: "특목 진학", n: "중학교 졸업생의 과학고·외고·국제고·자사고 진학 비율", w: HL, say: ["특목고 진학 많은 동네", "특목고 진학 적은 동네"], d: "특목 진학 = 중학교 졸업생 가운데 과학고·외고·국제고·자사고에 간 비율(학교 위치 기준이라 국제중처럼 따로 뽑는 학교가 있으면 높아요)" },
  green: { t: "녹지", n: "녹지지역 비율", w: HL, say: ["녹지 많은 동네", "녹지 적은 동네"], cap: [2, "녹지"], d: "녹지 = 도시지역 가운데 녹지지역 비율" }, life: { t: "문화시설", n: "인구 10만 명당 문화시설", w: ML, say: ["문화시설 많은 동네", "문화시설 적은 동네"], cap: [3, "문화시설"], d: "문화시설 = 인구 10만 명당 도서관·박물관·공연장 등" },
  inc: { t: "평균 급여", n: "주민 평균 급여", w: HL, say: ["주민 급여 높은 동네", "주민 급여 낮은 동네"], cap: [4, "급여·일자리 자족도"] }, old: { t: "노후주택", n: "30년 이상 노후주택 비율", w: HL, say: ["노후주택 많은 동네", "노후주택 적은 동네"], cap: [["인구·주택", "30년 이상"], "인구·노후주택"], d: "노후주택 = 지은 지 30년 넘은 주택 비율" },
  pop: { t: "인구", n: "주민등록인구", w: ML, say: ["인구 많은 동네", "인구 적은 동네"], cap: [["인구·주택", "주민등록인구"], "인구·노후주택"] }, popg: { t: "인구 증가", n: "인구증가율(전년 대비)", w: HL, say: ["인구증가율 높은 동네", "인구증가율 낮은 동네"], cap: [["인구·주택", "인구증가율"], "인구·노후주택"] },
};
const PR = new Set<MK>(["p59", "p84", "pL"]), RT = new Set<MK>(["p59", "p84", "pL", "jm", "jr", "vol", "napt"]);
/** 물은 기준 하나와 함께 보일 줄(물은 것이 맨 위) */
const TOPIC: MK[][] = [["p59", "p84", "pL"], ["jm", "jr", "p84"], ["vol", "napt"], ["mig", "popg", "pop"], ["job", "emp", "comm", "inc"], ["aca", "cls", "goto"], ["green", "life", "inc", "old", "pop"], ["clsE", "cls", "aca"]];
const EDU: MK[] = ["aca", "cls", "goto"], LIFE: MK[] = ["green", "life", "inc", "old", "pop"], BASE: MK[] = ["p84", "jm", "vol", "mig", "sup", "job", "aca"];
const topicOf = (m: MK): MK[] => { const t = m === "inc" ? LIFE : m === "p84" ? TOPIC[0] : TOPIC.find((x) => x.includes(m)) ?? [m]; return [m, ...t.filter((x) => x !== m)]; };
const NO = "앱 자료에 없어요", NA = "자료 없음", CAPN = "이 지표는 수도권만 있어요", TIER = ["상위", "중간", "하위"];
const NOBEST = "어디가 낫다고는 답하지 않아요. 차이는 이래요.", NOLIVE = "살기 좋은지는 답하지 않아요. 앱에 있는 값만 보여 드려요", NOTEST = "학업성취도 자료는 앱에 없어요.";
const b = (t: string, say = t): ABtn => ({ t, say });
const num = (v: string) => parseFloat(v.replace(/,/g, ""));

// ── 값 ──
const indV = (r: HInd, m: MK): string => { const c = MT[m].cap![0]; return typeof c === "number" ? r.main[c].v : r.detail[c[0]]?.find((x) => x[0].startsWith(c[1]))?.[1] ?? ""; };
const YR = (H: HoodData) => supYrs(H.end), supN = (H: HoodData, l: HLeaf) => YR(H).reduce((s, y) => s + (l.sup?.[y] || 0), 0);
/** 순이동 값이 있는 달 수(최근 12개월 가운데) */
const migN = (l: HLeaf) => l.mig?.m.slice(-12).filter((x) => x != null).length ?? 0;
const sg = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString()}명`;
interface Cell { v: string; s?: string; /** 견주는 수(한 값일 때만) */ x: number | null }
/** 한 구·시의 값(수도권 지표 빼고) */
function leafX(H: HoodData, li: number, m: MK): number | null {
  const l = H.leaf[li];
  switch (m) {
    case "p59": return l.med["59"] ?? null; case "p84": return l.med["84"] ?? null; case "pL": return l.med.L ?? null;
    case "jm": return l.jmed || null; case "jr": return jrOf(l); case "vol": return l.nn.all; case "napt": return l.napt; case "sup": return supN(H, l); case "mig": return mig12(l.mig);
    case "goto": { const a = H.sch?.[li]; return a && a[0] ? (a[1] / a[0]) * 100 : null; }
    default: return l.ri >= 0 ? num(indV(H.ind[l.ri], m)) : null;
  }
}
const fmt = (m: MK, x: number): string => (PR.has(m) || m === "jm" ? eokM(x) : m === "jr" ? `${x}%` : m === "vol" ? `${x.toLocaleString()}건` : m === "napt" ? `${x.toLocaleString()}곳` : m === "sup" ? (x ? `${x.toLocaleString()}세대` : "-") : m === "mig" ? sg(x) : m === "goto" ? `${x.toFixed(1)}%` : String(x));
/** 여러 구를 함께 말한 곳의 범위: 5.2~8.1억 */
const range = (a: string, z: string) => (a === z ? a : `${a.replace(/[^\d.]+$/, "")}~${z}`);
/** 구·시(또는 구가 여럿인 시)의 값 */
function cell(H: HoodData, li: number[], m: MK): Cell {
  const L = li.map((i) => H.leaf[i]), one = li.length === 1;
  if (MT[m].cap) {
    const rs = [...new Set(L.map((l) => l.ri))].filter((x) => x >= 0); if (!rs.length) return { v: NA, x: null };
    if (rs.length > 1) { const vs = rs.map((r) => indV(H.ind[r], m)).sort((p, q) => num(p) - num(q)); return { v: range(vs[0], vs[vs.length - 1]), s: "구마다 달라요", x: null }; }
    const r = H.ind[rs[0]], all = H.leaf.every((l, i) => l.ri !== rs[0] || li.includes(i)), v = indV(r, m), nt = indNote(L[0], r);
    return { v: v.replace(/ \(.*\)$/, ""), ...(nt && !(all && L[0].s !== "인천") ? { s: L[0].s === "인천" ? `옛 ${r.name} 값` : nt } : {}), x: num(v) };
  }
  if (m === "mig") {
    const g = [...new Map(L.filter((l) => l.mig).map((l) => [`${l.mig!.lv === "시" ? l.mig!.n : l.f}`, l])).values()]; if (!g.length) return { v: NA, x: null };
    const x = g.reduce((s, l) => s + mig12(l.mig)!, 0), n = Math.min(...g.map(migN)), city = L.some((l) => l.mig?.lv === "시") && one;
    return { v: sg(x), ...(n < 12 ? { s: `최근 ${n}개월 값만` } : city ? { s: `${L[0].mig!.n} 전체 값` } : {}), x: n < 12 ? null : x };
  }
  if (m === "goto") { const a = li.map((i) => H.sch?.[i]).filter((x): x is [number, number, number] => !!x), g = a.reduce((s, x) => s + x[0], 0); return g ? { v: `${((a.reduce((s, x) => s + x[1], 0) / g) * 100).toFixed(1)}%`, s: `졸업 ${g.toLocaleString()}명`, x: Math.round((a.reduce((s, x) => s + x[1], 0) / g) * 1000) / 10 } : { v: NA, x: null }; }
  const xs = li.map((i) => leafX(H, i, m)).filter((x): x is number => x != null); if (!xs.length) return { v: PR.has(m) || m === "jm" || m === "jr" ? "거래 적음" : NA, x: null };
  if (PR.has(m) || m === "jm" || m === "jr") { const s = [...xs].sort((p, q) => p - q); return one ? { v: fmt(m, s[0]), x: s[0] } : { v: range(fmt(m, s[0]), fmt(m, s[s.length - 1])), x: null }; }
  const x = xs.reduce((s, y) => s + y, 0); return { v: fmt(m, x), x };
}

// ── 이름 ──
/** 말한 곳. n 보이는 이름, li 구·시 번호, say 버튼이 보낼 이름 */
export interface Pl { n: string; li: number[]; say: string }
const leafT = (H: HoodData, li: number, full = false) => { const l = H.leaf[li]; return l.s !== "세종" && (full || l.f === "광주시" || H.leaf.filter((x) => x.f === l.f).length > 1) ? `${l.s} ${l.f}` : l.f; };
const plOf = (H: HoodData, li: number[], v?: string): Pl => (li.length === 1 ? { n: leafT(H, li[0]), li, say: leafT(H, li[0], true) } : { n: v!, li, say: /^광주\(/.test(v!) ? "광주광역시" : v === "일산" || /^옛 /.test(v!) ? v!.replace(/^옛 /, "") : `${H.leaf[li[0]].s} ${v}` });
/** 구·시 이름은 아니지만 흔히 부르는 곳 → [시·도, 구·시들] */
const TOWNS: Record<string, [string, string[]]> = {
  판교: ["경기", ["성남시 분당구"]], 평촌: ["경기", ["안양시 동안구"]], 산본: ["경기", ["군포시"]], 미사: ["경기", ["하남시"]], 다산: ["경기", ["남양주시"]], 별내: ["경기", ["남양주시"]], 운정: ["경기", ["파주시"]], 철산: ["경기", ["광명시"]], 마곡: ["서울", ["강서구"]], 잠실: ["서울", ["송파구"]], 목동: ["서울", ["양천구"]], 여의도: ["서울", ["영등포구"]], 대치동: ["서울", ["강남구"]],
  송도: ["인천", ["연수구"]], 청라: ["인천", ["서해구"]], 일산: ["경기", ["고양시 일산동구", "고양시 일산서구"]],
};
/** 두 구·시 넘게 걸쳐 있는 곳 */
const SPLIT: Record<string, [string, string][]> = { 위례: [["서울 송파구", "서울 송파구"], ["성남시 수정구", "경기 성남시 수정구"], ["하남시", "경기 하남시"]], 광교: [["수원시 영통구", "경기 수원시 영통구"], ["용인시 수지구", "경기 용인시 수지구"]], 광주: [["경기 광주시", "경기 광주시"], ["옛 광주광역시 5개 구", "광주광역시"]] };
/** 흔한 낱말과 같은 구·시 이름: '구·시·군'까지 쓰거나 비교하는 말일 때만 */
const WORDY = new Set("예산 수정 동안 상당 동작 달성 고령 영양 음성 연수 수영 장수 보은 인제 사상 진도 중원 청원 성산 의성 영동 무주 만세 효행 단원 상록 서해 남동 동남 서북 서원 강화 양구 기장 완주 거창 영도 정선 고창 부안 하동 대덕 광산 유성 공주 구미 화순 진안 덕진 흥덕".split(" "));
const JOS = "이랑은 이랑도 이랑 랑은 랑도 랑 하고는 하고 과는 과 와는 와 보다는 보다도 보다 보단 에서는 에서도 에서 에선 서 에는 에도 에 의 은요 는요 은 는 이요 이고 이면 이나 이 가 도 을 를 만 쪽은 쪽이 쪽 으로는 으로 로는 로 면 나 요 인데 까지 이야 야".split(" ").sort((x, y) => y.length - x.length);
const CONJ = /^(이?랑|하고|과|와)/;
/** 구·시 이름에 바로 붙여 쓰는 말 */
const GLUE = /^(비교|차이|어때|어떤|어떰|집값|시세|매매가|아파트\s*값|전세|학군|학원|학급|일자리|동네|살기|살만|거래|녹지|인구|순이동|입주|고용|중에|중\s|어디|추가|빼고|말고|넣|소개|요약|정보|vs|둘)/i;
interface Hit extends Pl { a: number; z: number; j: string; amb?: [string, string][]; from?: string }
interface Names { ps: Hit[]; sds: string[]; /** 이름을 비운 글 */ w: string; info: string[] }
const AREA: Record<string, string[]> = { 수도권: [...CAPITAL], 전국: [], 비수도권: ["!"], 지방: ["!"], 수도권밖: ["!"] };
/** 글 속 구·시와 시·도 */
function names(s: string, e: Env, H: HoodData): Names {
  const cmp = CMPW.test(s) || /(이랑|랑|하고)\s/.test(s), ps: Hit[] = [], sds: string[] = [], info: string[] = []; let w = s, sd = "", sdAt = -9;
  const wipe = (a: number, z: number) => { w = w.slice(0, a) + " ".repeat(z - a) + w.slice(z); };
  const reg = (y: string, a: number): (Pl & { amb?: [string, string][]; from?: string }) | null => {
    const last = ps[ps.length - 1], adj = !!last && !last.j && !s.slice(last.z, a).trim(), up = sdAt >= 0 && !s.slice(sdAt, a).trim() ? sd : "";
    const mk = (g: { v: string; li: number[] } | null) => (g ? plOf(H, g.li, g.v) : null);
    if (up) {
      const g = findRegion(`${up} ${y}`, e.P); if (g && !(up === "전남광주" && y === "광주")) return mk(g);
      const old = up === "인천" ? H.leaf.flatMap((l, i) => (l.s === "인천" && l.ri >= 0 && H.ind[l.ri].name === (/구$/.test(y) ? y : y + "구") ? [i] : [])) : []; // 인천의 옛 구 이름
      if (old.length) return { n: `옛 인천 ${y}`, li: old, say: `인천 ${y}`, from: `인천 ${y}${josa(y, "은", "는")} 지금 ${old.map((i) => H.leaf[i].n).join("·")}로 나뉘었어요` };
    }
    if (adj) { const g = findRegion(`${last.n.replace(/^(서울|경기|인천|경남|경북|충남|충북|전북) /, "")} ${y}`, e.P); if (g) return mk(g); }
    if (y in SPLIT && !up) return { n: y, li: [], say: y, amb: SPLIT[y] };
    const t = TOWNS[y];
    if (t) { const li = t[1].map((f) => H.leaf.findIndex((l) => l.s === t[0] && l.f === f)).filter((i) => i >= 0); if (!li.length) return null; const p = plOf(H, li, y); return li.length > 1 ? { ...p, say: y } : { ...p, from: `${y}${josa(y, "은", "는")} ${p.n} 값으로 보여 드려요` }; }
    if (WORDY.has(y) && !cmp) return null;
    const amb: string[] = [], g = findRegion(y, e.P, amb);
    return g ? mk(g) : amb.length > 1 ? { n: y, li: [], say: y, amb: amb.map((x) => [`${x} ${y}`, `${x} ${y}`]) } : null;
  };
  /** '제주 서귀포 비교'의 제주는 제주시 */
  const jeju = (y: string, z: number) => y === "제주" && CMPW.test(s) && /^(이랑|랑|하고|과|와)?[\s,·]*서귀포(?!시)/.test(s.slice(z));
  /** 이름 뒤에 남은 글자가 조사나 이어 쓴 말인가. 조사를 돌려줌 */
  const tail = (r: string, a: number, dep: number): string | null => { if (!r) return ""; for (const j of [...JOS.filter((x) => r.startsWith(x)), ""]) { const q = r.slice(j.length); if (!q || GLUE.test(q) || (dep < 5 && (j ? q.length > 1 : q.length > 1) && at(q, a, dep + 1))) return j; } return null; };
  const at = (x: string, a: number, dep = 0): { k: number; j: string; sd?: string; p?: ReturnType<typeof reg> } | null => {
    for (let k = Math.min(x.length, 9); k > 1; k--) {
      const y = x.slice(0, k), S = y in AREA ? y : /^광주(광역시|시)?$/.test(y) && /^\s+(동|서|남|북|광산)구/.test(s.slice(a + k)) ? "전남광주" : jeju(y, a + k) ? "" : y in SIDO_OF && !(y === "광주" || y === "광주광역시" || y === "세종" || y === "세종시" || y === "광주시") ? SIDO_OF[y] : "", p = S ? null : jeju(y, a + k) ? reg("제주시", a) : y === "광주광역시" ? plOf(H, findRegion(y, e.P)?.li ?? [], "광주(5개 구)") : reg(y, a);
      if (!S && !p) continue;
      const j = tail(x.slice(k), a + k, dep); if (j == null || (y === "고양" && j === "이") || (y === "수도권" && x.slice(k).startsWith("밖"))) continue;
      return S ? { k, j, sd: S } : { k, j, p };
    }
    return null;
  };
  for (const m of s.matchAll(/[가-힣]+/g)) {
    let a = m.index!, x = m[0];
    while (x.length > 1) {
      const h = at(x, a); if (!h) break;
      const z = a + h.k;
      if (h.sd) { sds.push(h.sd); sd = h.sd; sdAt = h.j ? -9 : z; }
      else {
        const p = h.p!, last = ps[ps.length - 1];
        if (sdAt >= 0 && !s.slice(sdAt, a).trim()) { sds.pop(); sdAt = -9; }
        if (p.from) info.push(p.from);
        // '성남시 분당구'의 성남시
        if (last && !last.j && !last.n.startsWith("옛 ") && !s.slice(last.z, a).trim() && p.li.length && p.li.length < last.li.length && p.li.every((i) => last.li.includes(i))) ps.pop();
        if (!ps.some((q) => q.n === p.n)) ps.push({ ...p, a, z, j: h.j });
      }
      wipe(a, z + h.j.length); a = z + h.j.length; x = x.slice(h.k + h.j.length);
    }
  }
  // 이름이 같은 구: 함께 말한 곳과 같은 시·도에 있으면 그곳
  const own = [...new Set(ps.flatMap((p) => p.li.map((i) => H.leaf[i].s)))];
  for (const p of ps) if (p.amb && !(p.n in SPLIT) && own.length === 1) { const g = findRegion(`${own[0]} ${p.n}`, e.P); if (g) Object.assign(p, plOf(H, g.li, g.v), { amb: undefined }); }
  return { ps, sds: [...new Set(sds)], w, info };
}

// ── 말의 뜻 ──
const CMPW = /비교(?!적)|뭐가\s*달|뭐가\s*다|다른\s*점|어떻게\s*달|(^|\s|[가-힣])vs(\s|[가-힣]|$)|차이|견주|\s대\s/i;
const HI = "비쌈|많|높|넓|큰|크|비싼|비싸|비쌀|활발|풍부|빵빵|좋|우수|괜찮|나은|낫|나아|늘|증가|몰리|몰려|들어오|들어온", LO = "쌈|적|낮|좁|작|싼|싸|쌀|저렴|없|부족|뜸|덜|줄|감소|빠지|빠져|떠나";
const ADV = "(?:(?:제일|가장|더|좀|조금|많이|너무|진짜|정말|꽤|아주|얼마나|어디가|어디|어느\\s*쪽이|어느\\s*곳이|누가|뭐가|훨씬|그나마|별로|거의|그다지)\\s*)*", END = "(?:어드는|어든|어들고|어들어|은가요|은데요?|는데요?|은가|은지|나요|아요|어요|을까요|을까|으면|한가요|한가|한지|한데|한|해요?|하고|습니까|은|는|고|아|어|나|지|면|니|냐|다|음|요|네|이|인|데)?";
const ADJ = `(?:\\s*(?:이|가|은|는|도|을|를|에|으로|로)?\\s*${ADV}(${HI}|${LO})${END})?`;
const M1: [MK | "edu", string][] = [
  ["goto", "(?:특목고?|자사고|외고|국제고|과학고|영재고)(?:\\s*[·,/]?\\s*(?:특목고?|자사고|외고|국제고|과학고))*(?:\\s*(?:많이\\s*)?(?:진학|합격|보내|가는)[가-힣]*)?(?:\\s*(?:비율|실적|현황|률|율|수))?|진학\\s*(?:률|율|실적|현황|비율)?"],
  ["clsE", "초등(?:학교|학생)?\\s*(?:학급\\s*당(?:\\s*(?:학생|인원))?(?:\\s*(?:개?수|인원))?|(?:한\\s*)?반\\s*(?:에|당)?\\s*(?:학생|애들|인원)(?:\\s*(?:수|인원))?|학급\\s*(?:학생|인원|과밀)(?:\\s*수)?|과밀(?:\\s*학급)?|콩나물\\s*(?:교실|학급)?)"],
  ["cls", "학급\\s*당(?:\\s*(?:학생|인원))?(?:\\s*(?:개?수|인원))?|(?:한\\s*)?반\\s*(?:에|당)?\\s*(?:학생|애들|인원)(?:\\s*(?:수|인원))?|학급\\s*(?:학생|인원|과밀)(?:\\s*수)?|과밀(?:\\s*학급)?|콩나물\\s*(?:교실|학급)?"],
  ["aca", "(?:인구\\s*)?(?:천\\s*명\\s*당\\s*)?(?:사설\\s*|입시\\s*|보습\\s*)*(?:학원가?|사교육)(?!비)(?:\\s*(?:개수|숫자|비율|인프라|수))?"],
  ["edu", "학군지?|교육(?:\\s*(?:환경|여건|열|수준|열기))?|학교\\s*수준|면학\\s*분위기"],
  ["emp", "고용[률율]|취업[률율]"], ["comm", "(?:다른\\s*지역(?:으로)?\\s*|밖으로\\s*)?통근\\s*(?:하는\\s*)?비율|베드\\s*타운"],
  ["job", "일자리(?:\\s*자족도)?|자족도|자족\\s*(?:도시|기능)|(?:직장|회사|기업)(?=\\s*(?:이|가|도)?\\s*(?:제일\\s*|가장\\s*|더\\s*)*(?:많|적|몰))"],
  ["inc", "(?:주민\\s*)?(?:평균\\s*)?(?:급여|소득|연봉|월급)(?:\\s*(?:수준|높낮이))?|부자|부촌|잘\\s*사는"],
  ["old", "(?:30년\\s*(?:이상|넘은)\\s*)?노후(?:\\s*(?:주택|도|화|아파트|건물))+(?:\\s*비율)?|(?:오래된|낡은)\\s*(?:집|주택|아파트|건물|단지)|구축(?:\\s*(?:아파트|단지))?(?=\\s*(?:이|가)?\\s*(?:제일\\s*|가장\\s*)*(?:많|적))|(?:신축|새\\s*아파트|새\\s*집)(?:\\s*(?:아파트|단지|비율))?(?=\\s*(?:이|가)?\\s*(?:제일\\s*|가장\\s*)*(?:많|적))"],
  ["popg", "인구\\s*(?:증가|감소)(?:\\s*[률율])?|인구(?=\\s*(?:이|가|는|도)?\\s*(?:제일\\s*|가장\\s*|많이\\s*|계속\\s*)*(?:늘|줄))"],
  ["mig", "순\\s*(?:이동|유입|전입)|인구\\s*(?:유입|유출|이동)|전입|전출|(?:이사\\s*(?:를|을)?\\s*(?:제일\\s*|가장\\s*|많이\\s*)*(?:많이\\s*)?(?:오는|가는|들))|사람(?:들)?(?:이)?(?=\\s*(?:제일\\s*|가장\\s*|많이\\s*)*(?:몰|들어|빠|떠))"],
  ["green", "녹지(?:\\s*(?:지역|비율|율|공간))*|공원(?!역|로)|자연(?:\\s*환경)?|숲"], ["life", "(?:문화|생활)\\s*(?:시설|생활|공간)|도서관|공연장|박물관|미술관"],
  ["pop", "인구(?:\\s*수)?|사람(?:들)?(?=\\s*(?:이)?\\s*(?:제일\\s*|가장\\s*)*많)"],
  ["sup", "입주\\s*(?:예정|물량)(?:\\s*(?:물량|세대\\s*수?|아파트|단지))?|입주(?=\\s*(?:가|이|는|도)?\\s*(?:제일\\s*|가장\\s*)*(?:많|적|없|얼마))|(?:주택\\s*|아파트\\s*)?공급\\s*(?:물량|량)|공급(?=\\s*(?:이|은)?\\s*(?:제일\\s*|가장\\s*)*(?:많|적))"],
  ["vol", "(?:아파트\\s*|매매\\s*)?거래\\s*(?:량|건수|수)?(?!\\s*(?:가격|내역|소식|있))|매매\\s*건수"],
  ["jr", "전세\\s*가\\s*[율률]|전세가?\\s*비율"], ["jm", "(?:아파트\\s*)?(?:전셋값|전세\\s*(?:값|가격|시세|중위값?|보증금|금액|가|금)?)"],
  ["napt", "(?:아파트\\s*)?단지\\s*(?:개수|수)"],
  ["p84", "(?:평균\\s*|중위\\s*)?(?:(?:집|아파트|주택|땅)\\s*(?:값|가격|시세)|매매\\s*(?:가격?|시세|중위가?|값)|(?:시세|중위가|매매가)|매매(?=\\s*(?:제일\\s*|가장\\s*)?(?:싼|비싼|싸|비싸|저렴))|매매(?=\\s*(?:는|은|로는)?\\s*[?？]*$)|(?:아파트|집)(?=\\s*(?:이|가)?\\s*(?:제일\\s*|가장\\s*|더\\s*|좀\\s*)*(?:싼|싸|비싼|비싸|저렴))|가격(?:대)?)"],
];
const MR = M1.map(([k, p]) => [k, new RegExp(`(?:${p})${ADJ}`, "i")] as const), BARE = new RegExp(`(?:^|\\s)${ADV}(비싼|비싸|비쌀|비쌈|쌈|싼|싸|쌀|저렴)${END}`);
const isLo = (x: string) => new RegExp(`^(?:${LO})$`).test(x);
/** 구·시마다의 수가 앱에 없는 것 */
const NX: [string, RegExp][] = [["치안·범죄", /치안|범죄(\s*율)?/], ["병원", /병원|의료(\s*시설)?/], ["마트·백화점", /대형\s*마트|마트|백화점|쇼핑(몰)?/], ["상권", /상권|맛집|카페|스타벅스|번화가?/], ["교통", /교통(\s*편)?|지하철(역)?|버스/], ["공기", /공기|미세\s*먼지/], ["소음", /소음/], ["학업성취도", /학업\s*성취도|(학교\s*)?성적|공부(\s*잘[가-힣]*)?|서울대|의대/], ["어린이집·유치원", /어린이집|유치원/], ["물가", /물가/], ["주차", /주차/], ["조용함", /조용(한지?|하고|해)?/], ["평당가", /평당\s*가?/]];
/** 다른 대화의 몫: 집 찾기 조건·청약·대출·개발계획·단지 */
const HARD = /청약|분양|특공|가점|당첨|대출|예산|모은|현금|자금|내\s*돈|출퇴근|출근|통근(?!\s*비율)|\d\s*분|역세권|초품아|근처|주변|인근|부근|가까|관심\s*단지|찜|새\s*거래|개발|호재|gtx|노선|재건축|재개발|규제|투기|취득세|복비|월세|보증|깡통|사기|위험|안전|계약|매물|빌라|오피스텔|단지|아파트|(^|\s)집(?!\s*값)|평(대|형)|라인|신도시|택지|세대\s*(이상|수)|대단지|신축|구축|한강|뷰(?![가-힣])|전망|급지|번지|초등|중학교|고등학교|배정|호가|급매|갭|투자|DSR|LTV/i;
/** 구·시를 두루 가리키는 말 */
const HOODN = /동네|지역|도시(?!\s*(철도|가스|개발))|자치구|시군구|행정구역|(^|\s)(구|시|군|시군)(?=(는|가|이|를|별로?|들|야|로|만|중에?|에서|끼리)?(\s|$|[?!.]))|(구|시|동네|지역)\s*별/;
const SPOTN = /(^|\s|[가-힣])(곳|데)(?=[은는이가도야로\s?!.]|$)/, WHICH = /어디|어느|뭐가|누가|어딜|어딘/, TOP = /제일|가장|최고|최저|최대|최소|순위|순서|순으?로|랭킹|(^|[^가-힣])top|탑\s*\d|[1-9]\s*위|상위|하위/i;
const ONEQ = /어때|어떤|어떨|어떻|괜찮|살만|살\s*만|살기|살아도|요약|소개|설명|정보|특징|장단점|알려|궁금|자세히|개요|브리핑/, ASKQ = /어때|어떤|어떨|어떻|많|적|높|낮|비싸|비싼|싸|싼|얼마|몇|수준|정도|알려|보여|궁금|있어|있나|좋|괜찮|편이|활발|[?？]\s*$/;
const LIKE = /좋은|좋아|좋을|나은|나아|낫|나을|괜찮|살기|살만|살\s*만|추천|유리|이득/;
const HERE = /거기|그\s*(동네|지역|곳|구|시)(?!들)|이\s*(동네|지역|곳)(?!들)|여기|그쪽/, AMONG = /(이|그|저)?\s*(두|세|네)\s*(곳|동네|군데|지역)|(그|이|저|요|둘|셋|넷|앞에\s*본|위에?)\s*(중|가운데)(에서|에)?|이\s*(동네|곳|지역)들/;
/** 뜻을 바꾸지 않는 말. 이것만 남아야 답함 */
const FW = "동네|지역|도시|자치구|시군구|행정구역|구별|시별|별로|구|시|군|곳|데|쪽|편|중에서|중에|중|가운데|사이|둘다|둘|셋|넷|어디가|어디|어딘지|어딘가|어딘|어디야|어느|어딜|뭐가|뭐|달라요|달라|다른가|다른지|점이|누가|무엇|제일|가장|최고|최저|최대|최소|순위|순서|순으로|순|랭킹|위|상위|하위|탑|좋은|좋아|좋을까|좋을|좋고|좋나|나은|나아|낫|나을까|나을|괜찮은|괜찮아|괜찮|추천|찾아|찾고|찾는|알려|보여|소개|요약|설명|정보|특징|장단점|개요|브리핑|자세히|자세하게|궁금|어때|어떤|어떨까|어떨지|어떨|어떻게|어떻|어떠|얼마나|얼마|몇|수준|정도|살기에|살기|살만한|살만해|살만|만한|만해|살고|살면|살아도|살|사는|싶어|싶은데|싶은|수|있는|있어|있나|있을까|있|없|비교하면|비교해|비교|차이가|차이|견주|대|vs|해줘|해주세요|해주|해봐|해|하면|하는|하나|하고|할|줘|주세요|줄래|좀|더|덜|다|전부|모두|전체|그럼|그러면|그리고|근데|혹시|지금|현재|요즘|최근|진짜|정말|그냥|한번|나는|나|난|내가|우리|저는|저|이사가고|이사|가고|갈만한|갈|가려고|가려는데|가족이|가족|신혼부부가|신혼부부|신혼|아이|아기|애들|애|키우기에|키우기|키우는|혼자|부부|부모님|노후|보내기|이하인|이하|이내|미만|이상인|이상|인|안에서|안|많은|많아|많고|많|적은|적어|적|높은|높아|높|낮은|낮아|낮|비싼|비싸|싼|싸|큰|것|거|건|게|걸|점|만|은|는|이|가|도|을|를|에서|에|의|로|으로|랑|이랑|와|과|요|이요|야|이야|예요|이에요|인가요|인가|인지|일까|지|까|네|음|아|어|데요|면|편이야|편인가|데이터|자료|숫자|수치|기준|기준으로|통계|현황|비율|개|명|각각|다른|돼요|돼|되나요|되나|되|될까|상관없어요|상관없어|상관없음|상관|없음|아무데나|아무|함께|같이|서로|한눈에|표로|표|간단히|간단하게|대해서|대해|대한|관련|관해|느낌|추천해|부탁|부탁해|알고|말해|말고|봐|보고|볼|봐줘|보면|따지면|치면|따져|따지|직장인|사람|초보|1인가구|유리|이득|쌍|벌|빼고|빼줘|빼면|빼|제외하고|제외|말고|대신|추가해|비슷해|비슷한가|비슷한지|비슷|동별|동은|동이|동|그래서|그러니까|결국|결론은|결론|프로야|프로|퍼센트|퍼센트야|추가|넣어|넣고|넣|반대로|반대|거꾸로|역순|다음|나머지|이어서|계속|가기|가기에|이사가기|거야|건가|건지|뭔가|뭐야|뭔지";
const FILL = new RegExp(`^(?:${FW.split("|").sort((x, y) => y.length - x.length).join("|")})+$`);
/** 흔한 오타·줄임말 */
const TY: [RegExp, string][] = [[/강남\s*(3|삼)\s*구/g, "강남구 서초구 송파구"], [/마용성/g, "마포구 용산구 성동구"], [/노도강/g, "노원구 도봉구 강북구"], [/금관구/g, "금천구 관악구 구로구"], [/조은|죠은|좋운/g, "좋은"], [/(학원|공원|일자리|거래|녹지|사람|인구|이|가)(\s*)(?:만은|마는|만흔)(?=\s|$|동)/g, "$1$2많은"], [/어떄|어떼|어뗘|어뗌|엇때|어떰|어떠니|어떠냐|어떠냥|오때/g, "어때"], [/학굔|학꾼|학군군|핵군/g, "학군"], [/일짜리|일자릐/g, "일자리"], [/젤(?=\s|좋|많|높|비|싼|싸|적|낮|살)/g, " 제일 "], [/(동네|지역|도시|곳|어디|구|시|데)임(?=\s|$|[?!.])/g, "$1야"], [/(명|개|얼마|건)임(?=\s|$|[?!.])/g, "$1야"], [/(좋|나|괜찮|많|높|낮|적|비싸|싸)음(?=\s|$|[?!.])/g, "$1아"], [/수도권\s*(밖|외)(?=\s|$|에|의|은|는)/g, "비수도권"], [/비굥|비겨(?=해|\s|$)|비교좀/g, "비교"], [/갯수/g, "개수"], [/집갑|집깝|집값값/g, "집값"], [/동내(?=[는은이가에로\s?!]|$)/g, "동네"], [/시새/g, "시세"], [/전새/g, "전세"], [/ㅣ+$/g, ""], [/어디임|어딤|어디냐|어디죠|어디니|어딜까|어딥니까/g, "어디야"], [/vs\.|브이에스|VS/g, "vs"], [/[ㅋㅎㅠㅜ\u1100-\u11ff\u3131-\u318e]+/g, " "]];
const tidy = (s: string) => TY.reduce((x, [re, y]) => x.replace(re, y), s).replace(/^(안녕(하세요)?|저기요?|혹시|근데|그런데|아니|음|아|오|헉)[\s,.!]+/, "").replace(/\s+/g, " ").trim();

/** 가격 조건(만 원) */
interface Cond { sz: "59" | "84" | "L"; j?: true; hi?: number; lo?: number }
/** '광명보다 싼': 그 구·시의 값보다 낮거나 높은 곳만 */
interface Rel { p: Pl; m: MK; up: boolean }
interface Sc { n: string; sd: string[] }
/** 순서 하나. up 많은(높은) 쪽부터 */
export interface Req { m: MK; up: boolean; sc: Sc | null; c?: Cond; r?: Rel; /** 이 구·시 안에서만 */ at?: Pl; /** 앞에서 본 곳들 안에서만 */ in?: number[][]; off?: number }
type Cur = { k: "one"; p: Pl; f: MK[] } | { k: "cmp"; ps: Pl[]; f: MK[] } | { k: "rank"; q: Req; g: Pl[] } | { k: "sc"; q: Req } | { k: "met"; q: Omit<Req, "m" | "up"> } | { k: "with"; p: Pl; f: MK[] } | { k: "amb"; s: string; n: string; o: [string, string][]; bk: Cur | null } | { k: "etc" };
export type HoodSt = Cur;

interface Rd extends Names { s: string; /** 물은 것과 앱 자료가 꼭 같지 않을 때 */ like: string[]; ms: { m: MK | "edu"; up: boolean | null; bare?: boolean }[]; nx: string[]; c: Cond | null; bad: boolean; hood: boolean; here: boolean; among: boolean; ord: number[]; rel: boolean; left: string; hard: boolean; adj: string }
const AMT = /(?:\d+(?:\.\d+)?|[일이삼사오육칠팔구십]+)\s*억(?:\s*\d+\s*(?:천|백)?\s*만?)?(?:\s*원)?|\d+\s*천(?:\s*만)?(?:\s*원)?(?!\s*(세대|명))/, AMTG = new RegExp(`(?:매매|전세|보증금)?\\s*(?:${AMT.source})\\s*(?:대|원)?\\s*(?:(?:이하|이내|미만|안쪽|아래|밑|까지|이상|초과|넘는|넘지\\s*않는|안\\s*넘는|안\\s*되는|언더|정도|짜리|선|으로|로|에서|부터|~|-|사이)\\s*)*(?:이면서|이면|이고|인데|면서|의|인|은|는|에|이|면|만|쯤)?`, "g"), SZ = /(전용\s*)?(59|74|84|114)\s*(㎡|제곱(미터)?|형|타입)*(짜리|기준(으로)?|으?로|은|는|에|의)?(?![\d가-힣]*(명|건|곳|년|개))|국평|국민\s*평형|(2\d|3\d|4\d)\s*평(대|형)?|대형(\s*(평수|평형|면적))?|소형/g;
const SZ1 = new RegExp(SZ.source + "|중대형|중형|평수");
/** 한 문장에서 구·시·기준·조건을 읽음 */
function read(s0: string, e: Env, H: HoodData): Rd {
  const s = tidy(s0), N = names(s, e, H); let w = N.w, c: Cond | null = null, bad = false;
  const gap = (x: string) => " ".repeat(x.length);
  const szM = w.match(SZ)?.[0] ?? "", sz: Cond["sz"] = /59|2\d\s*평|소형/.test(szM) ? "59" : /114|4\d\s*평|대형/.test(szM) ? "L" : "84";
  if (/74/.test(szM)) bad = true;
  if (AMT.test(w)) {
    const r = readSay(w, e.P, [], { j: true }), hi = r.chips.find((x) => x.t === "pmax") as { v: number } | undefined, jh = r.chips.find((x) => x.t === "jmax") as { v: number } | undefined, lo = r.amts.find((a) => a.lo && (a.k === "price" || a.k === "jeonse" || a.j));
    c = { sz, ...(r.js ? { j: true as const } : {}), ...(jh && jh.v < 100 ? { hi: jh.v * 1e4 } : hi ? { hi: hi.v * 1e4 } : {}), ...(lo ? { lo: lo.v } : {}) };
    if ((c.hi == null && c.lo == null) || r.amts.some((a) => ["cash", "inc", "minc", "loan", "debt", "mpay"].includes(a.k)) || r.amts.length > (c.hi != null && c.lo != null ? 2 : 1)) bad = true;
    w = w.replace(AMTG, gap);
    if (c.j) w = w.replace(/전세(가|금|보증금)?/, gap);
  }
  const w1 = w; w = w.replace(SZ, gap);
  const ms: Rd["ms"] = [], add = (m: MK | "edu", up: boolean | null, bare?: boolean) => { if (!ms.some((x) => x.m === m)) ms.push({ m, up, ...(bare ? { bare } : {}) }); };
  const found: { at: number; f: () => void }[] = [];
  for (const [k, re] of MR) for (let n = 0; n < 2; n++) {
    const m = w.match(re); if (!m || m.index == null) break;
    const x = m[0], a = m[1], at = m.index; let up: boolean | null = a ? !isLo(a) : null;
    if (k === "cls" || k === "clsE") up = a && /많|높|크|큰/.test(a) ? true : a ? false : /과밀|콩나물/.test(x) ? true : null;
    if (k === "old") { const nw = /신축|새\s*(아파트|집)/.test(x); if (nw) up = up == null ? false : !up; else if (a && /좋|괜찮|나/.test(a)) up = false; }
    if (k === "comm" && /베드/.test(x)) up = true;
    if (k === "mig") { if (/전출|유출|가는|빠지|빠져|떠나/.test(x)) up = !(up != null && /적|낮|없/.test(a ?? "")) ? false : true; }
    if (k === "popg") up = /감소|줄/.test(x) ? false : /증가|늘/.test(x) ? true : up;
    if (k === "goto" && up == null && /많이/.test(x)) up = true;
    if ((k === "p84" || k === "jm") && a && /좋|괜찮|나은|낫|나아/.test(a)) up = false;
    const mk = k === "p84" ? ({ "59": "p59", "84": "p84", L: "pL" } as const)[c ? "84" : sz] : k;
    found.push({ at, f: () => add(mk, up) }); w = w.slice(0, at) + gap(x) + w.slice(at + x.length);
  }
  const like = [/공원|숲|자연/.test(s) && !/녹지/.test(s) && found.some(() => true) && !/공원역/.test(s) ? "공원만 따로 센 자료는 없어 녹지지역 비율로 보여 드려요" : "", /도서관|공연장|박물관|미술관/.test(s) ? "문화시설을 하나씩 나눈 자료는 없어 모두 합친 수로 보여 드려요" : ""].filter(Boolean);
  found.sort((x, y) => x.at - y.at).forEach((x) => x.f());
  const bm = w.match(BARE); if (bm) { const hasP = ms.find((x) => x.m !== "edu" && (PR.has(x.m) || x.m === "jm")); if (hasP) hasP.up ??= !isLo(bm[1]); else add(sz === "59" && !c ? "p59" : sz === "L" && !c ? "pL" : "p84", !isLo(bm[1]), true); w = w.replace(bm[0], gap(bm[0])); }
  if (c) for (const k of [["p59", "p84", "pL"], c.j ? ["jm"] : []].flat()) { const i = ms.findIndex((x) => x.m === k && x.up == null); if (i >= 0) ms.splice(i, 1); } // '집값 8억 이하'의 집값은 기준이 아니라 조건
  const nx: string[] = []; for (const [n, re] of NX) { const m = w.match(re); if (m) { nx.push(n); w = w.replace(m[0], gap(m[0])); } }
  const among = AMONG.test(w), here = !among && HERE.test(w) && !/우리\s*동네/.test(w), rel = N.ps.some((p) => /^보(다|단)/.test(p.j)), adj = w.match(new RegExp(`(${HI}|${LO})`))?.[1] ?? "";
  const ord = [...w.matchAll(/(\d)\s*(위|번째|번|등)(?!지)/g)].map((m) => +m[1]); if (/첫\s*번?째/.test(w)) ord.push(1); if (/두\s*번째/.test(w)) ord.push(2);
  const hard = HARD.test(w), rest = w.replace(AMONG, gap).replace(HERE, gap).replace(/(\d)\s*(위|번째|번|등|곳|개)|첫\s*번?째|두\s*번째|top\s*\d*/gi, gap);
  const left = rest.split(/[\s,.·/!?~()'"“”‘’…？&+:;\-]+/).filter((x) => x && !FILL.test(x) && !/^(더|이|그)$/.test(x)).join(" ");
  return { ...N, s, like, ms, nx, c: c ?? (szM && ms.length && !ms.some((x) => x.m !== "edu" && PR.has(x.m)) ? null : null), bad, hood: HOODN.test(w1), here, among, ord, rel, left, hard, adj };
}

// ── 답 ──
type Res = { v: View; hv: Cur } | { say: string } | { need: "sch" } | { stop: true } | null;
const ym = (x: string) => `${x.slice(0, 4)}.${x.slice(4)}`, day = (x: string) => x.split("-").map(Number).join(".");
/** 기준들의 출처 한 줄 */
function srcT(H: HoodData, ms: MK[]): string {
  const o: string[] = [], yr = ms.flatMap((m) => { const y = MT[m].cap && H.yr.find((x) => x[0] === MT[m].cap![1])?.[1]; return y ? [`${MT[m].t} ${y}`] : []; });
  if (ms.some((m) => RT.has(m))) o.push(`국토교통부 실거래 ${ym(H.start)}~${ym(H.end)}`);
  if (ms.includes("mig") && H.migYm.length) yr.unshift(`순이동 ${ym(H.migYm[Math.max(0, H.migYm.length - 12)])}~${ym(H.migYm[H.migYm.length - 1])}`);
  if (yr.length) o.push(`통계청 KOSIS(${yr.join(", ")})`);
  if (ms.includes("sup")) o.push(`입주는 청약홈 모집공고${H.sup ? `(${day(H.sup)})` : ""}`);
  if (ms.includes("goto")) o.push(`학교알리미 ${H.cr}년 공시`);
  return o.join(" · ");
}
const defs = (ms: MK[]) => ms.flatMap((m) => (MT[m].d ? [MT[m].d!] : []));
const isCap = (H: HoodData, li: number[]) => li.some((i) => H.leaf[i].ri >= 0);
/** 표에 넣을 기준: 물은 것이 없으면 기본 일곱 줄. 하나를 물으면 그 갈래, 여럿이면 물은 것만 */
const rowsOf = (H: HoodData, ps: Pl[], f: MK[]): MK[] => (f.length ? (f.length === 1 ? topicOf(f[0]) : f) : BASE).filter((m) => (!MT[m].cap || ps.some((p) => isCap(H, p.li))) && (m !== "goto" || H.sch));
const topicN = (f: MK[]) => (f.join() === EDU.join() ? "학군 자료" : f.length === 1 ? MT[f[0]].n : f.map((m) => MT[m].t).join("·"));
const capP = (H: HoodData, ps: Pl[], f: MK[]): string[] => { const no = ps.filter((p) => !isCap(H, p.li)); return no.length && (!f.length || f.some((m) => MT[m].cap)) ? [`${no.map((p) => p.n).join("·")}${josa(no[no.length - 1].n.replace(/\(.*\)$/, ""), "은", "는")} ${f.length === 1 ? "이 지표가" : "일자리·학원 같은 지표가"} ${NO}. ${CAPN}.`] : []; };
/** 해마다의 입주 예정 */
const supRows = (H: HoodData, ps: Pl[]): Row[] => YR(H).map((y) => ({ t: `${y}년`, c: ps.map((p) => { const n = p.li.reduce((s, i) => s + (H.leaf[i].sup?.[y] || 0), 0); return { v: n ? `${n.toLocaleString()}세대` : "-" }; }) }));
const leafB = (p: Pl, t: string): ABtn[] => (p.li.length === 1 ? [{ t, nav: "leaf", li: p.li[0] }] : []);
/** 두 곳의 차이 한 줄(물은 기준 하나일 때) */
function gapT(H: HoodData, ps: Pl[], m: MK): string {
  const [p, q] = ps, a = cell(H, p.li, m), z = cell(H, q.li, m); if (a.x == null || z.x == null) return "";
  const r = (x: number) => (PR.has(m) || m === "jm" ? Math.round(num(eokM(x)) * 100) / 100 : x), d = Math.round((r(a.x) - r(z.x)) * 100) / 100, hi = d > 0 ? p : q, W = MT[m].w[0] === "많은" ? "많아요" : "높아요", u = PR.has(m) || m === "jm" ? "억" : a.v.replace(/^[+\-\d.,]+/, "");
  if (!d) return `${MT[m].n}${josa(MT[m].n.replace(/\(.*\)$/, ""), "은", "는")} 두 곳이 같아요.`;
  return `${MT[m].n}${josa(MT[m].n.replace(/\(.*\)$/, ""), "은", "는")} ${hi.n}${josa(hi.n.replace(/\(.*\)$/, ""), "이", "가")} ${Math.abs(d).toLocaleString()}${u === "%" ? "%p" : u} ${W}.`;
}
function cmpView(H: HoodData, ps0: Pl[], f: MK[], info: string[]): Res {
  const ps = ps0.slice(0, 4), ms = rowsOf(H, ps, f), sup = f.length === 1 && f[0] === "sup", inf = [...info, ...(ps0.length > 4 ? ["한 번에 네 곳까지 비교해요"] : [])], names = ps.map((p) => p.n);
  const rows: Row[] = sup ? supRows(H, ps) : ms.map((m) => ({ t: MT[m].t, c: ps.map((p) => { const c = cell(H, p.li, m), s = m === "jm" && !f.length ? cell(H, p.li, "jr") : null; return { v: c.v, ...(c.s ? { s: c.s } : s && s.v !== "거래 적음" ? { s: `전세가율 ${s.v}` } : {}) }; }) }));
  if (!rows.length) { const n = topicN(f); return { v: { t: `${names.join("·")} ${n}${josa(n.replace(/\(.*\)$/, ""), "은", "는")} ${NO}`, info: inf, p: [`${CAPN}.`], btns: [b("전체 비교", `${ps.map((p) => p.say).join(", ")} 비교`)] }, hv: { k: "cmp", ps, f } }; }
  const g = f.length === 1 && ps.length === 2 ? gapT(H, ps, f[0]) : "", say = ps.map((p) => p.say).join(", ");
  const btns: ABtn[] = f.length ? [b("전체 비교", `${say} 비교`), ...(f.join() !== EDU.join() ? [b("학군 자료 비교", `${say} 학군 비교`)] : [])] : [b("학군 자료 비교", `${say} 학군 비교`), b("녹지·생활 비교", `${say} 녹지 비교`)];
  return { v: { t: sup ? `${names.join("·")} 입주 예정 세대수예요` : `${names.join("·")} ${f.length ? topicN(f) : ""} 비교예요`.replace(/\s+/g, " "), info: inf, ...(rows.length ? { cols: names, rows } : {}), p: [...(g ? [g] : []), ...capP(H, ps, f), ...(f.includes("aca") && f.length > 1 ? [NOTEST] : [])], ...(ms.includes("goto") ? { note: MT.goto.d } : {}), src: [...defs(sup ? [] : ms.filter((m) => m !== "goto" && (f.length || m === "job" || m === "aca"))), srcT(H, sup ? ["sup"] : ms)].join(" · "), btns: [...btns, ...(ps.length === 2 ? ps.flatMap((p) => leafB(p, `${p.n} 화면`)) : [])].slice(0, 4) }, hv: { k: "cmp", ps, f } };
}
function oneView(H: HoodData, p: Pl, f: MK[], info: string[]): Res {
  const ms = rowsOf(H, [p], f), cap = isCap(H, p.li), sup = f.length === 1 && f[0] === "sup", many = p.li.length > 1, l = H.leaf[p.li[0]];
  const each = (m: MK) => (many && p.li.length <= 4 && (PR.has(m) || m === "jm" || m === "jr") ? p.li.map((i) => { const x = leafX(H, i, m); return `${H.leaf[i].n} ${x == null ? "-" : fmt(m, x)}`; }).join(" · ") : "");
  const ex = (m: MK): string => {
    const c = cell(H, p.li, m), d = MT[m].cap, r = d && typeof d[0] === "number" && l.ri >= 0 ? H.ind[l.ri].main[d[0]].t : null;
    return [c.s ?? "", each(m), PR.has(m) && !many ? `1년 ${l.nn[m === "p59" ? "59" : m === "p84" ? "84" : "L"].toLocaleString()}건` : "", m === "jm" && !f.length ? `전세가율 ${cell(H, p.li, "jr").v}` : "", m === "vol" && !f.length ? `단지 ${cell(H, p.li, "napt").v}` : "", m === "mig" && !c.s ? "최근 12개월" : "", m === "sup" ? `${YR(H)[0]}~${YR(H)[3]}년` : "", m === "life" ? "10만 명당" : "", r != null && !(c.s ?? "").includes("구마다") ? `수도권 ${TIER[r]}` : ""].filter(Boolean).join(" · ");
  };
  const rows = sup ? supRows(H, [p]) : ms.map((m) => { const s = ex(m); return { t: MT[m].t, c: [{ v: cell(H, p.li, m).v, ...(s ? { s } : {}) }] }; });
  const miss = f.length > 0 && !cap && f.every((m) => MT[m].cap), one = f.length === 1 && !miss ? cell(H, p.li, f[0]) : null;
  const t = miss ? `${p.n} ${topicN(f)}${josa(topicN(f).replace(/\(.*\)$/, ""), "은", "는")} ${NO}` : !f.length ? `${p.n} 요약이에요` : sup ? `${p.n} 입주 예정 세대수예요` : one ? (one.v === NA || one.v === "거래 적음" ? `${p.n} ${MT[f[0]].n}${josa(MT[f[0]].n.replace(/\(.*\)$/, ""), "은", "는")} ${NO}` : `${p.n} ${MT[f[0]].n}: ${one.v}`) : `${p.n} ${topicN(f)}예요`.replace(/(자료)예요$/, "$1예요");
  return { v: { t, info, ...(rows.length && !miss ? { rows } : {}), p: [...(miss ? [`${CAPN}.`] : capP(H, [p], f)), ...(f.includes("aca") && f.length > 1 ? [NOTEST] : [])], ...(miss ? {} : { ...(ms.includes("goto") ? { note: MT.goto.d } : {}), src: [...defs(sup ? [] : ms.filter((m) => m !== "goto" && (f.length || m === "job" || m === "aca"))), srcT(H, sup ? ["sup"] : ms)].join(" · ") }),
    btns: [...(f.length ? [b("동네 요약", `${p.say} 어때?`)] : cap ? [b("학군 자료", `${p.say} 학군 어때?`)] : []), ...(many && p.li.length <= 3 ? p.li.map((i) => b(H.leaf[i].n, `${leafT(H, i, true)} 어때?`)) : leafB(p, "구·시 화면 보기")), b("다른 곳과 비교", `${p.say} 다른 동네와 비교`), ...(many ? [] : [b("아파트 찾기", `${p.say} 아파트`)])].slice(0, 4) }, hv: { k: "one", p, f } };
}

// ── 순서 ──
const condT = (c: Cond) => `${c.j ? "84㎡ 전세 중위" : MT[c.sz === "59" ? "p59" : c.sz === "L" ? "pL" : "p84"].t} ${[c.lo != null ? `${eokT(c.lo)} 이상` : "", c.hi != null ? `${eokT(c.hi)} 이하` : ""].filter(Boolean).join(" ")}`;
const eokT = (v: number) => (v >= 1e4 ? `${+(v / 1e4).toFixed(2)}억` : `${v.toLocaleString()}만 원`);
const relT = (r: Rel) => `${r.p.n}보다 ${MT[r.m].t}${josa(MT[r.m].t, "이", "가")} ${MT[r.m].w[r.up ? 0 : 1]}`;
/** 같은 순서를 다시 부르는 말 */
export function reqSay(q: Omit<Req, "m" | "up">, m: MK, up: boolean): string {
  const c = q.c, cs = c ? `${c.j ? "전세" : c.sz === "L" ? "대형" : c.sz + "㎡"} ${[c.lo != null ? `${eokT(c.lo)} 이상` : "", c.hi != null ? `${eokT(c.hi)} 이하` : ""].filter(Boolean).join(" ")} 동네 중 ` : "";
  return `${q.at ? q.at.say + "에서 " : q.sc ? (q.sc.n === "수도권 밖" ? "비수도권" : q.sc.n.replace(/·/g, " ")) + "에서 " : ""}${q.r ? `${q.r.p.say}보다 ${MT[q.r.m].say[q.r.up ? 0 : 1]} 중 ` : ""}${cs}${MT[m].say[up ? 0 : 1]}`;
}
const inSc = (sc: Sc | null, l: HLeaf) => !sc || !sc.sd.length || (sc.sd[0] === "!" ? !CAPITAL.has(l.s) : sc.sd.includes(l.s));
interface Unit { li: number[]; n: string; x: number; v: string; s: string }
function units(H: HoodData, q: Req): Unit[] {
  const pk = (c: Cond, l: HLeaf) => (c.j ? l.jmed || null : l.med[c.sz] ?? null), ref = q.r ? cell(H, q.r.p.li, q.r.m).x : null, inn = q.in ? new Set(q.in.flat()) : null, full = !!q.sc && q.sc.sd.length !== 1 && q.sc.n !== "수도권" || !!q.sc && q.sc.sd[0] === "!";
  const ok = H.leaf.map((_l, i) => i).filter((i) => { const l = H.leaf[i], x = q.c ? pk(q.c, l) : 0, y = q.r ? leafX(H, i, q.r.m) : 0; return inSc(q.sc, l) && (!inn || inn.has(i)) && (!q.at || q.at.li.includes(i)) && x != null && (!q.c || ((q.c.hi == null || x <= q.c.hi) && (q.c.lo == null || x >= q.c.lo))) && (!q.r || (y != null && ref != null && (q.r.up ? y > ref : y < ref))); });
  const g = new Map<string, number[]>(), key = (i: number) => { const l = H.leaf[i]; return MT[q.m].cap ? (l.ri < 0 ? null : `r${l.ri}`) : q.m === "mig" ? (migN(l) < 12 ? null : l.mig!.lv === "시" ? `c${l.s}${l.mig!.n}` : `${i}`) : q.m === "goto" ? ((H.sch?.[i]?.[0] ?? 0) < 100 ? null : `${i}`) : leafX(H, i, q.m) == null || (q.m === "sup" && !supN(H, l) && q.up) ? null : `${i}`; };
  for (const i of ok) { const k = key(i); if (k == null) continue; const a = g.get(k); a ? a.push(i) : g.set(k, [i]); }
  return [...g].map(([k, li]) => {
    const l = H.leaf[li[0]], c = cell(H, li, q.m), all = k[0] === "r" ? H.leaf.filter((y) => y.ri === l.ri).length : k[0] === "c" ? H.leaf.filter((y) => y.s === l.s && y.f.startsWith(l.mig!.n + " ")).length : 1, city = l.f.split(" ")[0], gu = li.map((i) => H.leaf[i].n).join("·");
    const gs = li.length > 2 ? `${H.leaf[li[0]].n} 등 ${li.length}개 구` : gu;
    const n = li.length === 1 && all === 1 ? leafT(H, li[0], full) : l.s === "인천" ? gu : li.length === all ? `${full ? l.s + " " : ""}${city}` : `${city} ${gs}`;
    const price = q.c ? li.map((i) => pk(q.c!, H.leaf[i])!).sort((a, z) => a - z) : [];
    const s = [PR.has(q.m) ? `1년 ${l.nn[q.m === "p59" ? "59" : q.m === "p84" ? "84" : "L"].toLocaleString()}건` : q.m === "jr" ? `전세 중위 ${fmt("jm", l.jmed!)}` : q.m === "goto" ? c.s! : all > li.length || l.s === "인천" ? c.s ?? "" : "", price.length && !PR.has(q.m) && !(q.c!.j && q.m === "jm") ? `${q.c!.j ? "84㎡ 전세" : q.c!.sz === "L" ? "대형" : q.c!.sz + "㎡"} ${range(eokM(price[0]), eokM(price[price.length - 1]))}` : ""].filter(Boolean).join(" · ");
    return { li, n, x: q.m === "goto" ? leafX(H, li[0], q.m)! : c.x!, v: q.m === "sup" && !c.x ? "0세대" : c.v, s };
  }).filter((x) => x.x != null).sort((a, z) => (q.up ? z.x - a.x : a.x - z.x) || a.li[0] - z.li[0]);
}
const TOPN = 5;
function rankView(H: HoodData, q: Req, info: string[]): Res {
  const U = units(H, q), off = q.off ?? 0, M = MT[q.m], at = q.in ? "앞에서 본 곳 가운데 " : q.at ? `${q.at.n}에서 ` : q.sc ? `${q.sc.n}에서 ` : "", lim = [q.r ? relT(q.r) : "", q.c ? `${condT(q.c)}인` : ""].filter(Boolean).join(", ");
  const nm = M.n.replace(/\(.*\)$/, ""), ttl = `${at}${lim ? `${lim} 동네 가운데 ` : ""}${M.n}${josa(nm, "이", "가")} ${M.w[q.up ? 0 : 1]} 순서예요`, top = U.slice(off, off + TOPN), rk = (u: Unit) => 1 + U.filter((y) => (q.up ? y.x > u.x : y.x < u.x)).length;
  if (!top.length) return { v: { t: off ? "더 보여 드릴 곳이 없어요" : `${at}${lim ? `${lim} 동네 가운데 ` : ""}맞는 구·시가 없어요`, info, p: M.cap && !off ? [`${CAPN}.`] : [], btns: [...(q.c || q.r ? [b("조건 빼고 보기", reqSay({ sc: q.sc }, q.m, q.up))] : []), ...(M.cap && q.sc?.n !== "수도권" ? [b("수도권에서 보기", reqSay({ ...q, sc: { n: "수도권", sd: [...CAPITAL] }, at: undefined }, q.m, q.up))] : [])] }, hv: { k: "etc" } };
  const last = top[top.length - 1], tie = U.slice(off + TOPN).filter((u) => u.x === last.x).length, g: Pl[] = U.slice(0, off + top.length).map((u) => (u.li.length === 1 ? plOf(H, u.li) : { n: u.n, li: u.li, say: u.n.includes("·") ? leafT(H, u.li[0], true) : `${H.leaf[u.li[0]].s} ${u.n.split(" ").pop()}` }));
  const G = g.slice(off), two = G.length > 1 && !G.slice(0, 2).some((p) => /·/.test(p.n)) ? [b(`${off + 1}·${off + 2}번째 비교`, `${G[0].say}, ${G[1].say} 비교`)] : [];
  return { v: { t: ttl, info, rows: top.map((u) => ({ t: `${rk(u)}. ${u.n}`, c: [{ v: u.v, ...(u.s ? { s: u.s } : {}) }] })), p: [...(tie ? [`값이 같은 곳이 ${tie}곳 더 있어요.`] : []), ...(EDU.includes(q.m) ? [NOTEST] : [])], note: [`모두 ${U.length}곳`, ...(M.cap ? [CAPN] : []), ...(q.m === "mig" && H.leaf.some((l) => inSc(q.sc, l) && migN(l) < 12) ? ["12개월 값이 다 없는 곳은 뺐어요"] : []), ...(q.m === "goto" ? defs([q.m]) : [])].join(" · "), src: [...(q.m === "goto" ? [] : defs([q.m])), srcT(H, [q.m, ...(q.c ? [q.c.j ? "jm" : "p84"] : []) as MK[]])].join(" · "),
    btns: [...(U.length > off + TOPN ? [b("다음 순서 보기", "다음 순서 보여줘")] : []), b(`${G[0].n.split("·")[0]} 요약`, `${G[0].say} 어때?`), ...two] }, hv: { k: "rank", q, g } };
}
/** 한 구·시 안의 동마다 학원 수 */
function dongView(H: HoodData, p: Pl, up: boolean, info: string[]): Res {
  const A = H.acad.filter((a) => p.li.includes(a[5])).sort((x, y) => (up ? y[3] - x[3] : x[3] - y[3]) || y[2] - x[2]), many = p.li.length > 1, t = A.slice(0, TOPN);
  if (!t.length) return { v: { t: `${p.n}의 동별 학원 수는 ${NO}`, info, btns: [b(`${p.n} 요약`, `${p.say} 어때?`)] }, hv: { k: "one", p, f: [] } };
  return { v: { t: `${p.n}에서 입시·보습 학원이 ${up ? "많은" : "적은"} 동 순서예요`, info, rows: t.map((a, i) => ({ t: `${i + 1}. ${a[4]}`, c: [{ v: `${a[3].toLocaleString()}곳`, s: [many ? H.leaf[a[5]].n : "", `학원·교습소 모두 ${a[2].toLocaleString()}곳`].filter(Boolean).join(" · ") }] })), p: [NOTEST], note: "동 위치를 찾은 학원만 셌어요", src: `나이스 학원교습소정보${H.aca ? ` ${day(H.aca)}` : ""}`, btns: [b(`${p.n} 학군 자료`, `${p.say} 학군 어때?`), b("다른 구·시 순서", "학원 많은 동네")] }, hv: { k: "one", p, f: EDU } };
}
const SCB = (q: Omit<Req, "m" | "up">, m: MK, up: boolean): ABtn[] => (["수도권", "서울", "경기", "전국"] as const).map((n) => b(n, reqSay({ ...q, sc: { n, sd: AREA[n] ?? [n] } }, m, up)));
const metB = (q: Omit<Req, "m" | "up">, xs: [string, MK, boolean][]): ABtn[] => xs.map(([t, m, up]) => b(t, reqSay(q, m, up)));
const EDUB: [string, MK, boolean][] = [["천 명당 학원 수", "aca", true], ["학급당 학생 수", "cls", false], ["특목·자사고 진학", "goto", true]], GENB: [string, MK, boolean][] = [["일자리", "job", true], ["학원", "aca", true], ["녹지", "green", true], ["낮은 집값", "p84", false]];

/** 순서를 매기거나, 범위를 모르면 물음 */
function rank(H: HoodData, q0: Req, info: string[], ns: boolean): Res {
  const M = MT[q0.m]; let q = q0;
  if (q.r && cell(H, q.r.p.li, q.r.m).x == null) { // 구마다 값이 다른 시
    const p = q.r.p; if (p.li.length > 1 && p.li.some((i) => leafX(H, i, q.r!.m) != null)) return { v: { t: `${p.n}${josa(p.n, "은", "는")} 구마다 값이 달라요. 어느 구와 견줄까요?`, info, btns: p.li.slice(0, 5).map((i) => b(H.leaf[i].n, reqSay({ ...q, r: { ...q.r!, p: plOf(H, [i]) } }, q.m, q.up).replace(/ 중 [^중]*$/, ""))) }, hv: { k: "etc" } };
    return { v: { t: `${p.n} ${MT[q.r.m].n}${josa(MT[q.r.m].n, "은", "는")} ${NO}`, info, p: M.cap ? [`${CAPN}.`] : [], btns: [b(`${p.n} 요약`, `${p.say} 어때?`)] }, hv: { k: "one", p, f: [] } };
  }
  if (q.at) {
    if (q.m === "aca" && !q.c && !q.r) return dongView(H, q.at, q.up, info);
    if (q.at.li.length < 2 || M.cap || (q.m === "mig" && H.leaf[q.at.li[0]].mig?.lv === "시")) { const r = oneView(H, q.at, [q.m], [...info, `${q.at.n} 안을 더 나눈 ${MT[q.m].t} 자료는 ${NO}`]); return r; }
  }
  if (!q.sc && !q.at && !q.in) { if (M.cap) q = { ...q, sc: { n: "수도권", sd: [...CAPITAL] } }; else return { v: { t: "어디에서 찾을까요?", info: [...info, `기준은 ${q.r ? relT(q.r) + " 동네, " : ""}${M.n}${josa(M.n.replace(/\(.*\)$/, ""), "이에요", "예요")}`], btns: SCB(q, q.m, q.up) }, hv: { k: "sc", q } }; }
  if (M.cap && q.sc) {
    if (!q.sc.sd.length || q.sc.n === "수도권 밖") { info = [...info, `${q.sc.n === "수도권 밖" ? "수도권 밖" : "전국"} 자료는 없어 수도권에서 찾았어요`]; q = { ...q, sc: { n: "수도권", sd: [...CAPITAL] } }; }
    else if (!H.leaf.some((l) => l.ri >= 0 && inSc(q.sc, l))) return { v: { t: `${q.sc.n}의 ${M.n}${josa(M.n.replace(/\(.*\)$/, ""), "은", "는")} ${NO}`, info, p: [`${CAPN}.`], btns: [b("수도권에서 보기", reqSay({ ...q, sc: { n: "수도권", sd: [...CAPITAL] } }, q.m, q.up)), b(`${q.sc.n} 집값 순서`, reqSay({ sc: q.sc }, "p84", true))] }, hv: { k: "sc", q } };
  }
  if (q.m === "goto" && !H.sch) return ns ? { v: { t: "학교 진학 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요.", btns: [] }, hv: { k: "etc" } } : { need: "sch" };
  return rankView(H, q, info);
}
const scOf = (sds: string[]): Sc | null => { if (!sds.length) return null; const n = sds.map((x) => (AREA[x]?.[0] === "!" ? "수도권 밖" : x)); return { n: [...new Set(n)].join("·"), sd: sds.some((x) => x === "전국") ? [] : sds.some((x) => AREA[x]?.[0] === "!") ? ["!"] : [...new Set(sds.flatMap((x) => AREA[x] ?? [x]))] }; };
const defUp = (m: MK) => m !== "cls" && m !== "clsE" && m !== "old";

// ── 오타 ──
const CHO = 588, JUNG = 28, jamo = (s: string) => [...s].flatMap((c) => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? [c] : [`a${Math.floor(n / CHO)}`, `b${Math.floor((n % CHO) / JUNG)}`, ...(n % JUNG ? [`c${n % JUNG}`] : [])]; });
const near1 = (x: string[], y: string[]) => { if (Math.abs(x.length - y.length) > 1) return false; let i = 0; while (i < x.length && x[i] === y[i]) i++; let p = x.length - 1, q = y.length - 1; while (p >= i && q >= i && x[p] === y[q]) { p--; q--; } return p - i < 1 && q - i < 1; };
/** 글자 하나가 틀린 구·시 이름('광멍'). 셋까지 */
function like(t: string, H: HoodData): Pl[] {
  for (const j of ["", ...JOS.filter((x) => t.endsWith(x) && t.length - x.length > 1)]) {
    const w = jamo(t.slice(0, t.length - j.length)), hs = new Map<string, Pl>();
    H.leaf.forEach((l, i) => { for (const n of [l.n, l.f.split(" ")[0]]) for (const k of [n, n.replace(/(시|구|군)$/, "")]) if (k.length > 1 && !WORDY.has(k) && near1(w, jamo(k))) { const li = n === l.n ? [i] : H.leaf.flatMap((x, y) => (x.s === l.s && x.f.startsWith(n + " ") ? [y] : [])); hs.set(li.join(), plOf(H, li, n)); } });
    if (hs.size && hs.size < 4) return [...hs.values()];
  }
  return [];
}

/** 지난 값의 변화 · 앞날을 묻는 말 · 집을 찾는 말 */
const PAST = /올랐|오른(?!쪽)|올라간|뛴|뛰었|내린(?!천)|내렸|떨어진|떨어졌|(상승|하락|변동)\s*[률율]/, NEXT = /오를|앞으로|전망|예상|예측|유망|투자|내년|미래|만한|떨어질|내릴/, HOUSE = /아파트(?!\s*값)|단지|매물|(^|\s)집(?!\s*값)/;

/** 이 문답이 답할 말이면 답, 아니면 null. ns 학교 자료를 더 받지 않음 */
export function hoodTurn(d: Dlg, s0: string, e: Env, ns = false, dep = 0): Res {
  const H = e.hood; if (!H || s0.length > 80) return null;
  const was = d.hv ?? null;
  if (was && STOP.test(s0)) return { stop: true };
  const r = read(s0, e, H), s = r.s, ban = ASKBAN.test(s0), M = r.ms.filter((x) => x.m !== "edu") as { m: MK; up: boolean | null; bare?: boolean }[], edu = r.ms.some((x) => x.m === "edu"), info = [...r.info, ...r.like];
  // 지난 값의 변화('작년에 많이 오른 동네'): 순서는 만들지 않고 볼 수 있는 화면을 알림. 앞날을 묻는 말은 아래 전망 답으로
  if (PAST.test(s) && !NEXT.test(s) && !r.c && !HOUSE.test(s)) {
    if (r.ps.length === 1 && r.ps[0].li.length === 1 && s.replace(/\s/g, "").length <= 24) return { v: { t: "시세 흐름은 구·시 화면에서 볼 수 있어요", btns: [...leafB(r.ps[0], `${r.ps[0].n} 시세 보기`), b("동네 요약", `${r.ps[0].say} 어때?`)] }, hv: { k: "one", p: r.ps[0], f: ["p84"] } };
    if (r.ps.length > 1 && r.ps.every((p) => p.li.length)) return { v: { t: "값이 바뀐 모습은 구·시 화면에서 볼 수 있어요", btns: r.ps.filter((p) => p.li.length === 1).slice(0, 4).flatMap((p) => leafB(p, `${p.n} 시세 보기`)).concat(b("지금 값 비교", `${r.ps.slice(0, 4).map((p) => p.say).join(", ")} 집값 비교`)) }, hv: { k: "cmp", ps: r.ps.slice(0, 4), f: ["p84"] } };
    if (!r.ps.length && r.hood) return { v: { t: "집값이 오르내린 순서는 아직 없어요", p: ["구·시마다의 시세 흐름은 구·시 화면에서, 급지가 바뀐 모습은 지도 오른쪽 '급지 흐름'에서 볼 수 있어요."], btns: metB({ sc: scOf(r.sds) }, [["지금 비싼 순서", "p84", true], ["지금 싼 순서", "p84", false]]) }, hv: { k: "etc" } };
  }
  // 전망·살지 말지와 '○○ 빼고'(비교하던 곳을 빼는 말은 제외)는 원래 답으로
  if (ban || (/빼(고|줘|면|\s|$)|제외|말고|대신/.test(s) && !(was?.k === "cmp" && r.ps.length))) return null;
  const P = r.ps.filter((p) => p.li.length), amb = r.ps.find((p) => p.amb), sc = scOf(r.sds), foc: MK[] = edu && M.length < 1 ? EDU : [...M.map((x) => x.m), ...(edu ? EDU.filter((m) => !M.some((x) => x.m === m)) : [])];
  const word = (re: RegExp) => re.test(s), short = s.replace(/\s/g, "").length <= 24, clean = !r.left && !r.bad, best = word(LIKE) && !M.length && !edu;
  const nxI = r.nx.length ? [`${r.nx.join("·")} 자료는 구·시 단위로 ${NO}`] : [];
  const cmp = (ps: Pl[], f: MK[], more: string[] = []): Res => (f.includes("goto") || (f.length === 1 && EDU.includes(f[0])) ? !H.sch && !ns : false) ? { need: "sch" } : cmpView(H, ps, f, [...info, ...nxI, ...more]);
  const one = (p: Pl, f: MK[]): Res => (f.includes("goto") || (f.length === 1 && EDU.includes(f[0]))) && !H.sch && !ns ? { need: "sch" } : oneView(H, p, f, [...info, ...nxI]);
  const askAmb = (): Res => ({ v: { t: `${amb!.n}${josa(amb!.n, "은", "는")} 여러 곳에 있어요. 어디예요?`, btns: amb!.amb!.slice(0, 7).map(([t, x]) => b(t, s.slice(0, amb!.a) + x + s.slice(amb!.z))) }, hv: { k: "amb", s, n: amb!.n, o: amb!.amb!, bk: was?.k === "amb" ? was.bk : was } });

  // 0) 어느 시·도인지 물은 것의 답
  if (was?.k === "amb" && short && dep < 2) { const t = s.replace(/\s/g, ""), o = was.o.filter(([x]) => { const y = x.replace(/\s/g, ""), sd = x.split(" ")[0]; return t.includes(y) || (t.startsWith(sd) && t.length <= sd.length + 4) || (t.length > 1 && t !== was.n && y.includes(t)) || (was.n in SPLIT && x.split(" ").some((z) => z.length > 2 && t.includes(z.replace(/(시|구)$/, "")))); }); if (o.length === 1) return hoodTurn({ ...d, hv: was.bk ?? undefined }, was.s.replace(was.n, o[0][1]), e, ns, dep + 1); }

  const hoodW = r.hood;
  // 1) 이어서 집 찾기: '거기 7억 이하 아파트'
  const house = /아파트|단지|(^|\s)집(?!\s*값)|매물|역세권|신축|구축/.test(s.replace(/(아파트|집)\s*(값|시세|가격)/g, "")), go = word(/찾|추천|보여|있어|있나|알려/), ctxP: Pl[] = was?.k === "one" ? [was.p] : was?.k === "cmp" ? was.ps : was?.k === "rank" ? was.g.slice(-TOPN) : [];
  if (ctxP.length && !r.ps.length && !r.sds.length && (r.here || r.among || was?.k !== "rank") && ((house && (r.c || go || r.here || /역세권|신축/.test(s))) || (r.here && (r.hard || r.c)) || (was?.k === "one" && r.c && !M.length && !edu && clean))) {
    const rest = s.replace(new RegExp(`(${AMONG.source}|${HERE.source})(에서는|에서|에|의|은|는|도)?`, "g"), " ").replace(/^(그럼|그러면|그래도)\s+/, "").replace(/\s+/g, " ").trim(), k = r.ord[0], q = k && ctxP[k - 1] ? [ctxP[k - 1]] : ctxP;
    if (q.length === 1) return { say: `${q[0].say} ${rest}` };
    return { v: { t: "어느 구·시에서 찾을까요?", btns: q.slice(0, 5).map((p) => b(p.n, `${p.say} ${rest}`)) }, hv: was! };
  }
  if (r.hard) return null;
  // '단지 이름과 헷갈리면 단지가 먼저'
  if (e.ix && r.left && r.left.split(" ").some((x) => { const k = keyOf(x); return k.length > 2 && e.ix!.by.has(k) && !e.ix!.loc.has(k); })) return null;

  // 순서의 번호: '1위 동네 집값은?'
  if (was?.k === "rank" && r.ord.length === 1 && was.g[r.ord[0] - 1] && clean && !r.ps.length && !r.sds.length && !r.among && !r.c && foc.length) return one(was.g[r.ord[0] - 1], foc);

  // 2) 앞에서 물은 것의 답
  if (was?.k === "with" && r.ps.length && clean && !M.length) { if (amb) return askAmb(); return cmp([was.p, ...P.filter((p) => p.n !== was.p.n)], was.f); }
  if (was?.k === "met" && short && clean && !edu && sc && !M.length && !r.ps.length && !r.c && !r.ord.length && !hoodW) { const q = { ...was.q, sc }; return { v: { t: `${sc.n}에서 무엇으로 볼까요?`, btns: metB(q, [EDUB[0], GENB[0], GENB[2], GENB[3]]) }, hv: { k: "met", q } }; }
  if (was?.k === "met" && short && clean && edu && !M.length && !r.ps.length) { const q = { ...was.q, ...(sc ? { sc } : {}) }; return { v: { t: "학군은 무엇으로 볼까요?", p: [NOTEST], btns: metB(q, EDUB) }, hv: { k: "met", q } }; }
  if (was?.k === "met" && short && clean && !r.ps.length && (M.length === 1 || r.ord.length === 1)) { const m = M[0]?.m ?? EDUB[r.ord[0] - 1]?.[1]; if (m) return rank(H, { ...was.q, ...(sc ? { sc } : {}), ...(r.c ? { c: r.c } : {}), m, up: M[0]?.up ?? defUp(m) }, info, ns); }
  if (was?.k === "sc" && short && clean && !edu && (sc || word(/상관\s*없|아무|다\s|전부|전체|모두/) || (P.length === 1 && !M.length))) {
    if (P.length === 1 && !sc) return rank(H, { ...was.q, at: P[0] }, info, ns);
    const m = M[0]?.m ?? was.q.m; return rank(H, { ...was.q, m, up: M[0]?.up ?? (M[0] ? defUp(m) : was.q.up), sc: sc ?? { n: "전국", sd: [] }, ...(r.c ? { c: r.c } : {}) }, info, ns);
  }

  const busy = !was && (!!d.ask || !!d.as.goal || !!d.as.q || d.chips.length > 0 || d.goal?.k === "money" || d.goal?.k === "fav"), ask = word(WHICH) || word(TOP) || word(/추천|알려|보여|찾아|뭐\s*있|있어|있나|[?？]\s*$/);
  const hood = (r.hood && !/(우리|이|그|저|내)\s*동네/.test(s)) || (P.length === 1 && M.length === 1 && M[0].m === "aca" && word(/\s동(별|은|이|는)?(?=\s|$|[?!.])/));
  // 3) 두 곳 넘게 말하고 견줌
  const link = r.ps.some((p) => CONJ.test(p.j)), cmpW = word(CMPW), relTwo = r.rel && r.ps.length > 1 && (M.length > 0 || edu || word(WHICH));
  if (r.ps.length > 1 && (cmpW || relTwo || ((link || /[,/]/.test(s) || word(/중에?\s|둘/)) && (M.length || edu || word(WHICH) || word(ONEQ) || word(LIKE))) || (!busy && word(LIKE) && word(/어디/)) || ((M.length || edu) && !hood && !word(SPOTN) && !busy)) && (clean || cmpW) && !(r.c && !clean)) {
    if (amb) return askAmb();
    if (r.c) return null;
    const add = was?.k === "cmp" && word(/추가|넣/) ? was.ps : [];
    return cmp([...add, ...P], foc, [...(best || word(/어디가?\s*(더\s*)?(좋|나|낫)/) ? [NOBEST] : []), ...(r.left ? [`못 읽은 말: ${r.left}`] : [])]);
  }
  // '서울이랑 경기 비교': 시·도끼리는 하지 않음
  if (r.sds.length > 1 && !r.ps.length && cmpW && clean) return { v: { t: "시·도끼리 비교는 아직 없어요. 구·시 이름을 두 곳 이상 말해 주세요.", btns: [b("광명시·구리시 비교", "광명시, 구리시 비교"), ...r.sds.filter((x) => !(x in AREA)).slice(0, 2).map((x) => b(`${x} 집값 순서`, `${x}에서 집값 비싼 동네`))] }, hv: { k: "etc" } };
  // 4) '광명보다 싼 동네'
  if (r.rel && r.ps.length === 1 && (hood || (M.length && !M[0].bare && word(SPOTN)) || word(/구|시(?=\s|$)/) && hood) && clean && !edu && M.length && M.length < 3) {
    if (amb) return askAmb();
    const [m0, m1] = M, up = m0.up ?? true, rl: Rel = { p: P[0], m: m0.m, up }, q = m1 ? { m: m1.m, up: m1.up ?? defUp(m1.m) } : { m: m0.m, up: PR.has(m0.m) || m0.m === "jm" ? !up : up }; // 값은 그 구·시와 가까운 순
    return rank(H, { ...q, r: rl, sc: sc ?? (was?.k === "rank" ? was.q.sc : null), ...(r.c ? { c: r.c } : {}) }, info, ns);
  }
  // 5) '학원 많은 동네'
  const refine = busy && !word(WHICH) && !word(TOP) && !word(/추천|알려|순/), spotOk = !(was?.k === "rank" || was?.k === "cmp") && word(SPOTN) && !r.ps.length && M.length > 0 && !M.some((x) => x.bare || x.m === "aca" || x.m === "old" || x.m === "jm" || x.m === "green") && ask;
  const ctxW = !hood && !sc && (was?.k === "cmp" || was?.k === "rank" || was?.k === "one"), whichOk = !ctxW && !r.ps.length && (!word(SPOTN) || (!!sc && word(TOP))) && (M.length > 0 || edu) && (word(/어디(?!\s*(로|에서\s*(찾|봐|봅|확인)))/) || (sc && (word(TOP) || word(WHICH))) || (word(/순위|랭킹/) && !busy)) && !M.some((x) => (x.m === "jm" || x.bare) && !sc);
  const keep = was?.k === "rank" && (word(/^(그럼|그러면)/) || r.among || word(/(동네|지역|도시|구|시|군)(은|는)\s*[?？]*\s*$/)) ? was.q : null, base = { sc: sc ?? keep?.sc ?? null, ...(r.c ? { c: r.c } : keep?.c ? { c: keep.c } : {}), ...(keep?.r ? { r: keep.r } : {}), ...(P.length === 1 ? { at: P[0], sc: null } : {}) };
  if ((hood || spotOk || whichOk) && r.ps.length < 2 && !r.here && !r.among && !refine && !d.ask && clean && !r.rel && !cmpW) {
    const gen = !M.length && !edu && !r.nx.length && !r.c && !r.ps.length && word(/(좋은|괜찮은|살만한|살기\s*좋|나은|추천)|(어느|어떤)\s*(동네|지역|도시|구|시)가?\s*(더\s*|제일\s*|가장\s*)?(좋|나|낫|괜찮)/) && !word(/분위기/), k = M.length + (edu ? 1 : 0), dir = r.ps.length ? M.some((x) => x.up != null) || (edu && word(LIKE)) || word(TOP) : true;
    if (r.ps.length && !dir) { /* '광명 동네 학원 어때'는 아래 한 곳 답 */ }
    else if (k > 1) { if (amb) return askAmb(); const xs = [...M.map((x) => [MT[x.m].n.replace(/\(.*\)$/, ""), x.m, x.up ?? defUp(x.m)] as [string, MK, boolean]), ...(edu ? EDUB.slice(0, 2) : [])].slice(0, 4); return { v: { t: "순서는 한 가지 기준으로만 매겨요. 무엇으로 볼까요?", info: nxI, btns: metB(base, xs) }, hv: { k: "met", q: base } }; }
    else if (edu) {
      if (amb) return askAmb();
      if (P.length === 1) return rank(H, { ...base, m: "aca", up: true }, [...info, ...nxI, "학군은 동별 학원 수로만 볼 수 있어요"], ns);
      return { v: { t: "학군은 무엇으로 볼까요?", info: nxI, p: [NOTEST], btns: metB(base, EDUB) }, hv: { k: "met", q: base } };
    } else if (k === 1 && (M[0].up != null || word(TOP) || word(WHICH) || word(LIKE) || word(/순|별|추천/) || /부자|부촌|잘\s*사는|베드\s*타운|과밀|이사|전출/.test(s))) { if (amb) return askAmb(); return rank(H, { ...base, m: M[0].bare && was?.k === "rank" && (PR.has(was.q.m) || was.q.m === "jm") ? was.q.m : M[0].m, up: M[0].up ?? defUp(M[0].m) }, [...info, ...nxI], ns); }
    else if (gen && !busy) return { v: { t: "동네는 무엇으로 볼까요?", p: ["좋은 동네는 사람마다 달라요. 기준을 하나 고르면 순서로 보여 드려요."], btns: metB(base, GENB) }, hv: { k: "met", q: base } };
    else if (!k && r.nx.length && !r.ps.length && !/^(교통|주차|조용함)$/.test(r.nx.join())) return { v: { t: `${r.nx.join("·")} 자료는 구·시 단위로 ${NO}`, p: ["앱에 있는 기준으로는 순서를 보여 드려요."], btns: metB(base, GENB) }, hv: { k: "met", q: base } };
    else if (!k && !r.nx.length && r.c && !r.ps.length && !busy && ask && (word(WHICH) || word(/뭐|있어|있나|알려/))) return rank(H, { ...base, m: r.c.j ? "jm" : r.c.sz === "59" ? "p59" : r.c.sz === "L" ? "pL" : "p84", up: true }, info, ns);
  }
  // 6) 앞 답에 이어서
  if (was && short) {
    const pure = s.replace(/^(그럼|그러면|그리고|음|아)\s*/, ""), only = r.ps.length > 0 && !M.length && !edu && !r.c && !r.nx.length;
    if ((was.k === "one" || was.k === "cmp") && r.ps.length && clean && (cmpW || (r.ps.length === 1 && /^(이랑은?|랑은?|하고는?|과는?|와는?)/.test(r.ps[0].j)))) { if (amb) return askAmb(); return cmp([...(was.k === "one" ? [was.p] : was.ps), ...P.filter((p) => !ctxP.some((q) => q.n === p.n))], foc.length ? foc : was.f); }
    if (was.k === "cmp" && r.ps.length && clean && !M.length && !edu) {
      if (amb) return askAmb();
      const out = word(/빼|제외|말고|대신|지우|지워/), old = P.filter((p) => was.ps.some((q) => q.n === p.n)), nw = P.filter((p) => !old.includes(p)); if (out && !old.length) return null;
      if (out && old.length) { const ps = [...was.ps.filter((q) => !old.some((p) => p.n === q.n)), ...nw]; return ps.length > 1 ? cmp(ps, was.f) : ps.length ? one(ps[0], was.f) : null; }
      if (nw.length && !old.length && (/^(도|은|는|은요|는요|까지)/.test(r.ps[0].j) || word(/추가|넣/)) && !word(ONEQ)) return was.ps.length < 4 ? cmp([...was.ps, ...nw], was.f) : one(nw[0], was.f);
    }
    if (r.rel && r.ps.length === 1) { if (was.k !== "one" || !foc.length || !clean || r.c) return null; if (amb) return askAmb(); return cmp([was.p, ...P.filter((p) => p.n !== was.p.n)], foc); } // '노원보다 싸?'
    if (r.ps.length === 1 && clean && !r.c && (only ? /^[^\s]+(\s[^\s]+){0,2}\s*(은|는|도|은요|는요|은\s*어때요?|는\s*어때요?|도\s*(알려줘?|보여줘?)|요)?\s*[?？!.]*$/.test(pure) : true)) {
      if (amb) return askAmb();
      if (was.k === "etc" || was.k === "met" || was.k === "sc") { if (!foc.length && !word(ONEQ) && !/^(은|는)/.test(r.ps[0].j)) return null; }
      return one(P[0], foc.length ? foc : word(ONEQ) ? [] : was.k === "one" || was.k === "cmp" ? was.f : was.k === "rank" ? [was.q.m] : []);
    }
    if (!r.ps.length && !r.bad) {
      const flip = word(/반대|거꾸로|역순/), more = word(/^더\s*[?!.]*$|다음|나머지|더\s*(보여|알려|있|줘|봐|볼)|이어서|계속|(6|7|8|9|10)\s*위/) && !M.length && !(was.k === "rank" && r.ord.some((x) => x <= was.g.length));
      if (was.k === "rank") {
        if (r.c && was.q.m === "jm" && !/매매|집값/.test(s)) r.c.j = true;
        const q = was.q, k = r.ord.filter((x) => x > 0 && x <= was.g.length);
        if (k.length > 1 && (cmpW || word(/이랑|랑|하고/))) return cmp(k.map((x) => was.g[x - 1]), []);
        if (k.length === 1 && clean && !more && !M.length) return one(was.g[k[0] - 1], []);
        if (more && clean && !sc && !r.c) return rank(H, { ...q, off: (q.off ?? 0) + TOPN }, info, ns);
        if (clean && (sc || r.c || M.length === 1 || edu || flip || (r.adj && !word(LIKE))) && M.length < 2) {
          const n: Omit<Req, "m" | "up"> = { sc: sc ?? (r.among ? null : q.sc), ...(r.c ?? (r.among ? null : q.c) ? { c: r.c ?? q.c } : {}), ...(q.r && !r.among ? { r: q.r } : {}), ...(q.at && !sc ? { at: q.at } : {}), ...(r.among ? { in: was.g.slice(-TOPN).map((p) => p.li) } : q.in && !sc ? { in: q.in } : {}) };
          if (edu) return { v: { t: "학군은 무엇으로 볼까요?", p: [NOTEST], btns: metB({ ...n, in: undefined }, EDUB) }, hv: { k: "met", q: n } };
          const x = M[0], same = x?.bare && (PR.has(q.m) || q.m === "jm"), m = x && !same ? x.m : q.m, up = x ? x.up ?? defUp(m) : flip ? !q.up : r.adj && !word(LIKE) ? !isLo(r.adj) : q.up;
          return rank(H, { ...n, m, up }, info, ns);
        }
      }
      if ((was.k === "one" || was.k === "cmp") && clean) {
        const f = was.k === "one" ? (x: MK[]) => one(was.p, x) : (x: MK[]) => cmp(was.ps, x, word(/(좋|나아|나은|낫|나을)/) && !M.length ? [NOBEST] : []), k = r.ord.filter((x) => was.k === "cmp" && x > 0 && x <= was.ps.length);
        if (r.c) return null;
        if (k.length === 1 && !M.length && was.k === "cmp") return one(was.ps[k[0] - 1], []);
        if ((M.length || edu) && !sc && !(hood && !r.here && !r.among)) return f(M.length === 1 && M[0].bare && was.f.length === 1 && was.f[0] === "jm" ? ["jm"] : foc);
        if (!sc && !M.length && !r.nx.length && (word(/전체|전부|자세히|다른\s*(거|것|지표|자료)|요약/) || (was.k === "cmp" && word(LIKE) && word(/어디|어느|뭐|둘|중|이\s*중|살|오/)))) return f(word(/어디|어느|둘/) ? was.f : []);
        if (was.k === "one" && !sc && !M.length && !r.nx.length && !hood && word(/살기|살만|살\s*만|괜찮|어때/)) { info.push(NOLIVE); return f([]); }
        if (r.nx.length && !sc && !hood) return f(was.f);
        if (cmpW && was.k === "one") return { v: { t: `${was.p.n}${josa(was.p.n.replace(/\(.*\)$/, ""), "을", "를")} 어느 구·시와 비교할까요?`, btns: [] }, hv: { k: "with", p: was.p, f: was.f } };
      }
    }
  }
  // 7) 한 곳
  if (r.ps.length === 1 && !r.rel && clean && !r.c) {
    const strong = word(/동네|살기|살만|살\s*만/), p = P[0];
    if (cmpW) { if (r.nx.length) return null; if (amb) return askAmb(); if (busy && !word(/동네|구|시/)) return null; return { v: { t: `${p.n}${josa(p.n.replace(/\(.*\)$/, ""), "을", "를")} 어느 구·시와 비교할까요?`, btns: [] }, hv: { k: "with", p, f: foc } }; }
    if (busy && !(strong && !d.ask)) return null;
    const noun = s.slice(r.ps[0].z).replace(/^\s*(은|는|이|가|의|도)?\s*/, "");
    if (foc.length) { if (!word(ASKQ) && !/(율|률|비율|급여|소득|중위가|순이동|자족도|물량|거래량|시세|집값)\s*$/.test(noun)) return null; if (M.some((x) => x.m === "jm") && !/전셋값|전세\s*(값|시세|중위|가격)/.test(s)) return null; if (word(SPOTN) || word(/찾아|추천|매매(는|은|로는)?\s*[?？]*$/)) return null; if (amb) return askAmb(); return one(p, foc); }
    if (r.nx.length && (!word(ASKQ) || word(SPOTN) || r.nx.some((x) => /^(교통|주차|조용함)$/.test(x)))) return null;
    if (r.nx.length) { if (amb) return askAmb(); return one(p, []); } // 없는 자료라고 말하고 있는 값을 보임
    if (word(/가족|신혼|부부|(아이|애)\s*(하나|둘|셋)|식구|[1-9]\s*인/) || SZ1.test(s)) return null; // 자기 이야기나 집 크기는 집 찾기로
    if (word(ONEQ) && (!word(SPOTN) || word(/어떤\s*(곳|데)/)) && !word(/찾아|추천/) && !(word(/알려|궁금/) && !word(/동네|어때|어떤|정보|요약|소개|특징/))) { if (amb) return askAmb(); if (word(LIKE)) info.push(NOLIVE); return one(p, []); }
  }
  // '부산 어때?': 시·도 전체는 요약하지 않음
  if (!busy && !r.ps.length && r.sds.length === 1 && !(r.sds[0] in AREA) && clean && !M.length && !edu && !r.c && !r.nx.length && word(ONEQ) && !word(SPOTN) && !hood) { const x = r.sds[0], top = H.leaf.map((l, i) => i).filter((i) => H.leaf[i].s === x).sort((p, q) => H.leaf[q].napt - H.leaf[p].napt).slice(0, 3); return { v: { t: `${x}${josa(x, "은", "는")} 구·시마다 달라요. 어느 구·시예요?`, btns: [...top.map((i) => b(H.leaf[i].f, `${leafT(H, i, true)} 어때?`)), b(`${x} 집값 순서`, `${x}에서 집값 비싼 동네`)] }, hv: { k: "etc" } }; }
  // 8) 비교하는데 한 이름을 못 찾음: '광멍이랑 구리 비교'
  if (cmpW && r.ps.length === 1 && P.length === 1 && !r.c && r.left && !/\s/.test(r.left) && !(d.goal?.k === "apt" || d.goal?.k === "cmp")) { const hs = like(r.left, H).filter((h) => h.n !== P[0].n), x = r.left.replace(/(이랑|랑|하고|과|와)$/, ""); if (hs.length) return { v: { t: `${x}${josa(x, "을", "를")} 찾지 못했어요. ${hs.length > 1 ? "어디를 말한 거예요?" : `${hs[0].n}${josa(hs[0].n, "을", "를")} 말한 거예요?`}`, btns: hs.map((h) => b(`${h.n}·${P[0].n} 비교`, `${h.say}, ${P[0].say} 비교`)) }, hv: { k: "with", p: P[0], f: foc } }; }
  return null;
}

/** 앞에서 본 동네를 가리키는 말('거기 개발계획'). 이때는 이 문답이 먼저 봄 */
export const HOODH = HERE;
/** 못 읽었어도 밖(외부 AI)으로 보내지 않을 말 */
export const HOODW = /(동네|구|시)(끼리|별로)|동네\s*(비교|순위|요약)|(순이동|자족도|중위가|학급당|고용률)/;
/** 학교 진학 자료(school.json)가 있어야 답하는 말인가 */
export const hoodNeed = (d: Dlg, s: string, e: Env): boolean => { const r = hoodTurn(d, s, e); return !!r && "need" in r; };
/** 이 말을 읽는 데 단지 이름 자료가 필요한가. 이 문답이 답할 말이 아니면 null */
export const hoodWantsIx = (d: Dlg, s: string, e: Env): boolean | null => { const r = hoodTurn(d, s, e, true); return !r || "say" in r ? null : !e.ix && !!read(s, e, e.hood!).left; };
/** 이 문답의 말이면 다음 단계, 아니면 null. find 집 찾기로 넘김(외부 AI로 보내지 않는 길) */
export function hoodStep(d0: Dlg, s: string, e: Env, find: (d: Dlg, s: string) => Step): Step | null {
  const r = hoodTurn(d0, s, e, true); if (!r || "need" in r) return null;
  const d: Dlg = { ...d0, hv: undefined, as: askOff(d0.as), ask: null, todo: [], left: "", plus: 0, info: [], ap: { ...d0.ap, seen: e.view?.i ?? null } };
  if ("stop" in r) return { d, out: { k: "txt", t: STOP_T } };
  if ("say" in r) return find(d, r.say);
  return { d: { ...d, hv: r.hv }, out: { k: "ask", v: r.v } };
}
