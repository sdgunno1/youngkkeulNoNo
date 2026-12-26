// AI 대화의 GTX·개발계획 문답(순수 함수, 외부 AI 없음): 철도 노선·예정역·제5차 철도망(안)·택지지구
// - 값은 지도와 같은 자료(core.json RAIL·RSTN·PLAN5·TOWN) 그대로. 자료에 없으면 '앱 자료에 없어요', 발표 전이라고 적힌 것은 '공식 공지 없음'
// - 집값 전망은 답하지 않고 계획만 보여 준다. 집 찾기·청약·전세 말은 건드리지 않고 null(다른 대화가 봄)
// - 기억(DevSt)은 바로 앞 답이 이 문답일 때만 있음: '그럼 C는?'·'역 어디 있어?'·'거기 근처 7억 이하 아파트'
import { findRegion } from "./ai";
import { aptStep, curApt, type Help } from "./aptDlg";
import { inDong, josa, keyOf, mayName, type AptRef, type Ix } from "./aptName";
import { STOP, STOP_T, askOff } from "./askDlg";
import type { ABtn, View } from "./aplAns";
import type { Row } from "./aptAns";
import { todayKST } from "./policy";
import { CAPITAL } from "./sido";
import { ASKBAN, readSay } from "./say";
import { km, type LatLng } from "./util";
import type { Dlg, Env, Step } from "./dlg";

// ── 지도 화면(app.ts)과 같이 쓰는 것 ──
export interface DRail { n: string; short: string; st: string; open?: string; src?: string; lines: [number, number][][] }
export type DStn = [name: string, lat: number, lng: number, rail: string];
export interface DPlan { n: string; g: string; pts: [string, number, number][] }
export interface DTown { n: string; t: string; loc: string; lat: number; lng: number; area: number; pop: number; hh: number; stage: string; dates: [string, string][]; chg?: string; upd: string }
/** 구·시(번호 = 자리). poly 경계(여러 조각) */
export interface DLeaf { s: string; f: string; lat: number; lng: number; bb?: number[]; poly?: [number, number][][] }
export interface DevData { rail: DRail[]; rstn: DStn[]; plan5: DPlan[]; town: DTown[]; leaf: DLeaf[]; /** 지금 다니는 지하철 노선의 역 */ run: { n: string; st: [string, number, number][] }[]; /** 앱 자료를 만든 날 */ built: string; /** 택지 고시 반영 달 */ gosi: string }
export interface NearD { k: "town" | "rail"; i: number; ic: string; n: string; sub: string; d: string; /** 5km 밖이지만 그 구·시를 지나거나 안에 있음 */ inn?: true }
export const P5_T = "제5차 국가철도망 구축계획(안)", P5_S = "2026.12.4 공청회 계획안(고시 전)";
/** 주변 개발호재(구·시 화면과 같은 계산): 택지는 중심, 철도는 노선 점까지의 직선거리 */
export function nearDevOf(l: LatLng, town: DTown[], rail: DRail[], lim = 5): NearD[] {
  const out: NearD[] = [];
  town.forEach((d, i) => { const k = km(l, d); if (k <= lim) out.push({ k: "town", i, ic: "택지", n: d.n, sub: d.stage, d: k.toFixed(1) }); });
  rail.forEach((r, i) => { let best = 1e9; r.lines.forEach((ln) => ln.forEach((p) => { const k = km(l, { lat: p[0], lng: p[1] }); if (k < best) best = k; }));
    if (best <= lim) out.push({ k: "rail", i, ic: "철도", n: r.n, sub: r.st, d: best.toFixed(1) }); });
  return out;
}
/** 노선의 예정역 이름 */
export const stnsOf = (rstn: DStn[], n: string): string[] => rstn.filter((x) => x[3] === n).map((x) => x[0]);
/** 택지 면적 글 */
export const areaT = (m2: number): string => { const ha = m2 / 1e4; return ha >= 1 ? Math.round(ha).toLocaleString() + "ha" : Math.round(m2).toLocaleString() + "㎡"; };

// ── 기억 ──
type W = "all" | "rail" | "town";
type Foc = "sum" | "open" | "stn" | "pass" | "stage" | "hh" | "pop" | "size" | "move" | "loc" | "src";
type Cur = { k: "rail"; is: number[] } | { k: "town"; is: number[] } | { k: "p5"; is: number[] | null } | { k: "area"; n: string; li: number[]; w: W } | { k: "sido"; sd: string; w: W } | { k: "apt"; a: AptRef; w: W } | { k: "big"; gen: string } | { k: "none"; /** 되물은 구 이름 */ n?: string; w?: W };
export interface DevSt { c: Cur; f: Foc }
/** 단지 근처 개발계획: 화면이 단지 위치를 받아 aptDevView로 */
export interface DevOut { k: "dev"; a: AptRef; w: W }

const b = (t: string, say = t): ABtn => ({ t, say });
const MAP: ABtn = { t: "지도에서 보기", nav: "dev" };
const NO = "앱 자료에 없어요", NOFUT = "집값 전망은 답하지 않아요. 계획만 보여 드려요.";
const ymd = (s: string) => s.split("-").map(Number).join(".");
const nk = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^가-힣a-z0-9]/g, "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TODAY = (e: Env) => (e.ask?.d ?? todayKST()).replace(/-/g, ".");

// ── 노선 이름 ──
/** 흔히 부르는 이름(앞의 이름은 자료의 노선 이름). run: 이미 다니는 구간도 있어 '개통·연장' 같은 말이 함께일 때만 */
const RN: [string, RegExp, "run"?][] = [
  ["GTX-A", /(gtx|지티엑스)\s*-?\s*(a|에이)(?![a-z])|(^|[^a-z])a\s*노선/i], ["GTX-B", /(gtx|지티엑스)\s*-?\s*(b|비)(?![a-z가-힣]{2})|(^|[^a-z])b\s*노선/i], ["GTX-C", /(gtx|지티엑스)\s*-?\s*(c|씨)(?![a-z])|(^|[^a-z])c\s*노선/i],
  ["강동하남남양주선", /강동\s*하남\s*남양주\s*선?|9호선[^?]{0,12}(남양주|왕숙|미사|하남)|(남양주|왕숙|미사|하남)[^?]{0,8}9호선/], ["송파하남선", /송파\s*하남\s*선?|3호선[^?]{0,12}(하남|교산|감일)|(하남|교산|감일)[^?]{0,8}3호선/],
  ["경강선", /월곶\s*[~\-]?\s*판교\s*선?|월판\s*선/], ["경강선", /경강\s*선/, "run"], ["동탄인덕원선", /동탄\s*[~\-]?\s*인덕원\s*선?|인덕원\s*[~\-]?\s*동탄\s*선?|인덕원\s*선|인동\s*선|동인\s*선|신수원\s*선/],
  ["동탄트램 1호선", /동탄\s*(도시철도|트램)(?!\s*[23])/], ["동탄트램 2호선", /동탄\s*(도시철도|트램)(?!\s*[13])/], ["동탄트램 3호선", /동탄\s*(도시철도|트램)(?!\s*[12])/],
  ["광주 도시철도 2호선", /광주\s*(도시철도|지하철)?\s*2호선/], ["광주 도시철도 2호선 효천지선", /광주\s*(도시철도|지하철)?\s*2호선|효천\s*지선/], ["대구 도시철도 4호선", /대구\s*(도시철도|지하철)?\s*4호선|엑스코\s*선/],
  ["대전 도시철도 2호선", /대전\s*(도시철도|지하철)?\s*(2호선|트램)/], ["대전 도시철도 2호선 연축지선", /대전\s*(도시철도|지하철)?\s*(2호선|트램)|연축\s*지선/], ["대전 도시철도 2호선 진잠지선", /대전\s*(도시철도|지하철)?\s*(2호선|트램)|진잠\s*지선/],
  ["부산 도시철도 5호선", /부산\s*(도시철도|지하철)?\s*5호선|사상\s*[~\-]?\s*하단\s*선/], ["부전~마산 복선전철", /부전\s*[~\-]?\s*마산/], ["부전마산선", /부전\s*[~\-]?\s*마산/],
  ["대장홍대선", /대장\s*[~\-]?\s*홍대\s*선?/], ["남부내륙선", /남부\s*내륙/], ["대구산업선", /대구\s*산업\s*선/], ["수색-광명 고속철도", /수색\s*[~\-]?\s*광명/], ["수도권 전철 1호선 동탄 연장", /1호선[^?]{0,8}동탄|동탄[^?]{0,6}1호선(?!\s*트램)/],
  ["별내선", /8호선[^?]{0,8}별내|별내[^?]{0,8}8호선/], ["서울 지하철 8호선 의정부 연장안", /8호선\s*연장|8호선[^?]{0,8}의정부|의정부[^?]{0,6}8호선/], ["옥정포천선", /7호선[^?]{0,8}포천|포천[^?]{0,8}7호선/], ["도봉산옥정선", /7호선[^?]{0,8}(옥정|양주)|(옥정|양주)[^?]{0,8}7호선/], ["서울 지하철 7호선", /청라[^?]{0,8}(7호선|연장)|7호선[^?]{0,8}청라/], ["서울 지하철 7호선", /7호선/, "run"], ["9호선", /9호선/, "run"], ["신분당선", /신분당\s*선/, "run"], ["서해선", /서해\s*선/, "run"], ["동해선", /동해\s*(북부\s*)?선/, "run"],
  ["중앙본선", /중앙\s*본선/, "run"], ["장항선", /장항\s*선/, "run"], ["평택선", /평택\s*선/, "run"], ["호남고속선", /호남\s*고속/, "run"], ["우이신설 연장선", /우이\s*신설/, "run"], ["우이신설 연장선", /우이\s*신설[^?]{0,6}연장|방학\s*[~\-]?\s*우이/],
  ["위례선", /위례\s*(선|트램)/], ["위례선 지선", /위례\s*(선|트램)/], ["별내선", /별내\s*선/], ["도봉산옥정선", /도봉산\s*[~\-]?\s*옥정/], ["옥정포천선", /옥정\s*[~\-]?\s*포천/],
];
/** 새로 생기거나 늘어나는 철도 이야기 */
const NEWR = /개통|연장|착공|완공|공사|뚫|예정역|신설|생기|생겨|생길|계획|호재|추진/;
const RUNRE = /(^|[^가-힣\d])(수인\s*분당선|분당선|경의\s*중앙선|경춘선|공항철도|신림선|김포\s*골드라인|[1-9]호선)/;
/** ○○선·○○트램. 노선 이름이 아닌 낱말은 뺌 */
const LINE = /(?:^|[\s,])((?:제?\d\s?)?[가-힣]{2,8}(?:\s?(?:급행|순환|횡단))?(?:선|트램|경전철))(?=(?:은|는|이|가|도|을|를|의)?(?:[\s?!.,]|$))/, NOLINE = /^(우선|노선|시선|곡선|직선|동선|무선|유선|전선|최선|차선|개선|엄선|신선|수선|해안선|능선|지선|본선|복선|단선|경선|조망선|마지노선|가이드라인|신규\s?노선|새\s?노선|철도\s?노선|지하철\s?노선|예정\s?노선|[가-힣]*노선)$/;

interface Txt { /** 노선 */ rail: number[]; /** GTX 셋을 두루 */ gtx: boolean; /** 앱에 없는 이름 */ un: string | null; town: number[]; /** 이름에 번호가 더 붙은 다른 지구 */ also: number[]; p5: boolean; p5i: number[]; /** 이름을 비운 글 */ rest: string }
const railAt = (D: DevData, n: string) => D.rail.findIndex((r) => r.n === n);

// ── 택지 이름 ──
const TYPE = /(공공지원민간임대주택공급촉진지구|도심공공주택복합지구|공공주택지구|도시개발구역|도시개발사업|도시개발|택지개발사업예정지구|택지개발사업|택지개발지구|택지개발|건설사업|개발사업|개발계획|친수구역|국제화계획지구|테크노밸리|신도시|지구|사업)$/;
/** 이름 뒤에 붙여 말하는 갈래 */
const TW = "(?:신도시|공공주택지구|공공택지|택지(?:지구|개발지구)?|지구|도시개발구역)";
interface TIx { al: { i: number; k: string; /** 구·시 이름과 같은 말이라 '신도시·지구'가 붙어야 함 */ reg: boolean }[]; /** 구·시 이름 */ pre: string[] }
const TC = new WeakMap<DevData, TIx>();
function townIx(D: DevData): TIx {
  const was = TC.get(D); if (was) return was;
  const cut = (x: string) => x.replace(/(특별자치시|특별시|광역시|시|군|구)$/, ""), regs = new Set<string>();
  for (const l of D.leaf) for (const w of [l.s, ...l.f.split(" ")]) { regs.add(nk(w)); if (cut(w).length > 1) regs.add(nk(cut(w))); }
  const pre = [...regs].filter((x) => x.length > 1).sort((x, y) => y.length - x.length), al: TIx["al"] = [];
  const core = (x: string) => { let y = nk(x); for (let n = 0; n < 4; n++) { const z = y.replace(TYPE, ""); if (z === y || z.length < 2) break; y = z; } return y; };
  D.town.forEach((t, i) => {
    const ks = new Set<string>(), add = (x: string) => { if (x.length < 2 || /^(도청|시청|군청|혁신?)$/.test(x)) return; ks.add(x); for (const p of pre) if (x.startsWith(p) && x.length > p.length + 1) { if (!/^(도청|시청|군청)/.test(x.slice(p.length))) ks.add(x.slice(p.length)); break; } };
    const m = t.n.match(/^([^(]*)\(([^)]*)\)/), n = t.n.replace(/\([^)]*\)/g, "");
    add(core(n)); add(nk(n)); const w0 = core(n.split(/\s+/)[0]); if (w0.length > 2 && !regs.has(w0) && !/(동|가|로|길|리|읍|면)\d*$/.test(w0)) add(w0);
    if (/^[가-힣]+\s국제화/.test(n)) { add(w0); add(`${w0}국제`); }
    if (/도청이전/.test(n)) add(core(n).replace(/이전$/, ""));
    if (m && /^[가-힣]{2,4}$/.test(m[2])) add(m[2]);
    if (/행정중심복합도시/.test(t.n)) ks.add("행복도시");
    ks.forEach((k) => al.push({ i, k, reg: regs.has(k) }));
  });
  const v = { al, pre }; TC.set(D, v); return v;
}
const T3 = new Set(["왕숙", "왕숙2", "교산", "창릉"]);
/** 이름 뒤에 이어 붙을 수 있는 말. 다른 글자가 붙으면('검단신도시디에트르') 단지 이름 */
const TAIL = new RegExp(`^(${TW.slice(3, -1)}|도시개발사업|택지개발사업|테크노밸리|사업|개발|[1-4]단계)*(이랑|랑|하고|과|와|에서는|에서|에는|에|의|은|는|이|가|도|을|를|만|요|이요|이야|야|인데|쪽|근처|주변|때문에|입주|준공|인구|면적|세대수?|규모|언제)*$`);
/** 택지를 묻는 말 */
const TQ = /신도시|지구|택지|공공\s*주택|세대|몇\s*(호|채|명)|가구|입주|준공|완공|단계|진행|조성|개발|언제|규모|면적|인구|사업|승인|계획|들어오|들어서|생기/;
function townsIn(D: DevData, s: string): { is: number[]; also: number[]; hit: string } {
  const k = nk(s), pos = [...s].flatMap((c, i) => (nk(c) ? [i] : [])), S = [...s], T = townIx(D), hs: { i: number; k: string; at: number }[] = [];
  for (const a of T.al) {
    const at = k.indexOf(a.k); if (at < 0 || (/\d$/.test(a.k) && /\d/.test(k[at + a.k.length] ?? ""))) continue;
    if (at > 0 && T.pre.some((p) => { for (let j = Math.max(0, at - p.length + 1); j < at; j++) if (j + p.length > at && k.startsWith(p, j)) return true; return false; })) continue; // '남양주 신도시'의 '양주'
    if (pos.length === k.length) { // 낱말의 앞뒤에 남는 글자가 없어야 함
      const p0 = pos[at], p1 = pos[at + a.k.length - 1]; let x = p0, y = p1 + 1; while (x > 0 && /[가-힣a-z0-9]/i.test(S[x - 1])) x--; while (y < S.length && /[가-힣a-z0-9]/i.test(S[y])) y++;
      const hd = nk(S.slice(x, p0).join("")), tl = nk(S.slice(p1 + 1, y).join(""));
      if (!TAIL.test(tl) || (hd && !T.pre.some((p) => p === hd || (hd.startsWith(p) && T.pre.includes(hd.slice(p.length)))) && !T.al.some((z) => z.i === a.i && z.k.endsWith(a.k) && z.k.endsWith(hd + a.k)))) continue;
    }
    const typed = new RegExp(`^${esc(a.k)}${TW}`).test(k.slice(at));
    if (D.town[a.i].area < 1e6 && !/신도시/.test(D.town[a.i].n) && k.startsWith("신도시", at + a.k.length)) continue; // '평촌신도시'는 작은 '평촌지구'(대전)가 아님
    if (!typed && (a.reg || (a.k.length < 3 && !T3.has(a.k)))) continue;
    if (at > 0 && !typed && a.k.length < 4 && /[가-힣]/.test(k[at - 1]) && !/\s/.test(s[s.indexOf(a.k[0]) - 1] ?? " ")) continue;
    hs.push({ i: a.i, k: a.k, at });
  }
  if (!hs.length) { // '운정신도시' → 운정3
    const m = k.match(new RegExp(`([가-힣]{2,6}?)${TW}`));
    if (m) { const xs = T.al.filter((a) => new RegExp(`^${esc(m[1])}\\d$`).test(a.k)); if (xs.length) return { is: [...new Set(xs.map((x) => x.i))], also: [], hit: m[1] }; }
    return { is: [], also: [], hit: "" };
  }
  const L = Math.max(...hs.map((h) => h.k.length)), top = hs.filter((h) => h.k.length === L), is = [...new Set(top.map((h) => h.i))], stem = top[0].k;
  const also = /\d$/.test(stem) ? [] : [...new Set(T.al.filter((a) => new RegExp(`^${esc(stem)}\\d$`).test(a.k) && !is.includes(a.i)).map((a) => a.i))];
  return { is, also, hit: stem };
}

// ── 말에서 이름 읽기 ──
const P5 = /(제?\s*5차|5\s*차)\s*(국가)?\s*(철도|계획|안\b)|국가\s*철도망|철도망/;
const P5N: RegExp[] = [/전주\s*[~\-]?\s*김천/, /원주\s*[~\-]?\s*춘천|춘천\s*[~\-]?\s*원주/, /가덕도?\s*(신공항)?[^?]{0,8}(철도|울산|노선)/, /신정\s*지선|(2호선|까치산)[^?]{0,8}김포|김포[^?]{0,8}2호선/, /위례\s*신사/, /수서\s*[~\-]\s*평택|수서\s*평택/, /의왕\s*[~\-]\s*천안|의왕\s*천안/];
const P5K = ["전주~김천", "원주~춘천", "가덕도신공항~울산", "신정지선", "위례신사선", "수서~평택", "의왕~천안"];
function names(D: DevData, s: string): Txt {
  let rest = s; const rail: number[] = [], wipe = (re: RegExp) => { rest = rest.replace(re, (m) => " ".repeat(m.length)); }, fresh = NEWR.test(s);
  for (const [n, re, run] of RN) { const i = railAt(D, n); if (i < 0 || !re.test(s) || (run && !fresh) || rail.includes(i)) continue; if (run && !re.test(rest)) continue; rail.push(i); }
  for (const [, re, run] of RN) if (!run || fresh) wipe(new RegExp(re.source, re.flags.includes("i") ? "gi" : "g"));
  D.rail.forEach((r, i) => { const k = nk(r.n); if (!RN.some(([n]) => n === r.n) && k.length > 2 && nk(s).includes(k)) { rail.push(i); wipe(new RegExp(esc(r.n), "g")); } });
  const other = s.match(/(?:gtx|지티엑스)\s*-?\s*([d-h]|디|이(?=\s*노선)|에프|플러스)(?![a-z])/i) ?? s.match(/(서부권)\s*(?:광역\s*)?급행/), gtxW = /gtx|지티엑스|광역\s*급행\s*철도/i.test(s), g3 = ["GTX-A", "GTX-B", "GTX-C"].map((n) => railAt(D, n)).filter((i) => i >= 0);
  // 'GTX A B C' · 'GTX B랑 C'
  if (gtxW) { const m = s.match(/(?:gtx|지티엑스)[\s-]*([abc](?:\s*(?:[,·/&]|랑|이랑|와|과|하고)?\s*-?\s*[abc](?![a-z]))+)/i); if (m) for (const c of m[1].toUpperCase().match(/[ABC]/g)!) { const i = railAt(D, `GTX-${c}`); if (i >= 0 && !rail.includes(i)) rail.push(i); } }
  const gtx = gtxW && !other && !rail.some((i) => g3.includes(i)) && !(D.rstn.some((y) => s.includes(`${y[0]}역`) && g3.includes(railAt(D, y[3])))), one = gtxW && !other && !gtx && !rail.some((i) => g3.includes(i)); if (gtx || one) { const x = D.rstn.find((y) => s.includes(`${y[0]}역`) && g3.includes(railAt(D, y[3]))); rail.push(...(x ? [railAt(D, x[3])] : g3)); }
  wipe(/gtx|지티엑스|(수도권\s*)?광역\s*급행\s*철도/gi);
  // '창릉역 언제 개통해?': 예정역 이름으로
  if (!rail.length && !other && NEWR.test(s) && !/역\s*(근처|주변|인근|부근|옆)/.test(s)) { const m = s.match(/([가-힣·]{2,8})역/); if (m) for (const x of D.rstn) if (m[1].endsWith(x[0]) && (m[1] === x[0] || x[0].length > 2)) { const i = railAt(D, x[3]); if (i >= 0 && !rail.includes(i)) rail.push(i); } if (rail.length) wipe(/[가-힣·]{2,8}역/g); }
  const p5i = P5N.flatMap((re, j) => { const i = D.plan5.findIndex((p) => p.n.startsWith(P5K[j]) || p.n.includes(P5K[j])); return i >= 0 && re.test(s) ? [i] : []; }), oldP = s.match(/([1-46-9])\s*차\s*(?:국가)?\s*철도망?/), p5 = P5.test(s) && !oldP;
  const ln = !rail.length && !p5i.length ? rest.match(LINE)?.[1] ?? "" : "", own = ln.length > 4 && ln.endsWith("선") && !NOLINE.test(ln) && !RUNRE.test(" " + ln); // '광명시흥선'은 택지가 아님
  const t = own || rail.length && !/신도시|지구|택지|공공\s*주택/.test(s) ? { is: [], also: [], hit: "" } : townsIn(D, s);
  let un: string | null = other?.[1] === "서부권" ? "서부권 광역급행철도" : other ? `GTX-${({ 디: "D", 이: "E", 에프: "F", 플러스: "플러스" } as Record<string, string>)[other[1]] ?? other[1].toUpperCase()}` : null;
  if (oldP && !/5\s*차/.test(s)) un = `제${oldP[1]}차 철도망`;
  if (!un && !rail.length && !p5i.length) { const m = s.match(/((?:서울|인천|부산|대구|대전|광주)?\s*(?:도시철도|지하철)?\s*[1-9]호선)\s*(?:(?:[가-힣]{2,6}\s*)?연장|(?=[^?]{0,10}(?:언제|생기|생겨|생길|뚫|착공|개통|완공)))/); if (m) un = m[0].replace(/\s+/g, " ").trim(); }
  if (!un && !rail.length && !p5i.length) { const m = s.match(/((?:김포\s*)?골드라인|수인\s*분당선|분당선|경의\s*중앙선|경춘선|공항철도|신림선)\s*(?:[가-힣]{2,6}\s*)?연장/) ?? s.match(/(?:^|\s)(?!새|신설|신규)([가-힣]{2,5}\s*트램)(?=(?:은|는|이|가|도)?(?:[\s?？.!]|$))/); if (m) un = m[1].replace(/\s+/g, " ").trim(); }
  if (!un && !rail.length && !p5i.length) { const m = rest.match(LINE); if (m && !NOLINE.test(m[1]) && !RUNRE.test(" " + m[1])) un = m[1]; }
  if (un && !other) for (const [n, re, run] of RN) if (run && re.test(un)) { const i = railAt(D, n); if (i >= 0) { if (!rail.includes(i)) rail.push(i); un = null; break; } } // 다니는 노선도 계획 자료에 있으면 '없어요'라고 하지 않음
  return { rail, gtx, un, town: t.is, also: t.also, p5, p5i, rest };
}

// ── 노선이 지나는 구·시 ──
const PC = new WeakMap<DevData, Map<number, number[]>>();
const inPoly = (la: number, lo: number, l: DLeaf) => {
  if (l.bb && (la < l.bb[0] || lo < l.bb[1] || la > l.bb[2] || lo > l.bb[3])) return false;
  let c = false;
  for (const r of l.poly ?? []) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [yi, xi] = r[i], [yj, xj] = r[j]; if ((yi > la) !== (yj > la) && lo < ((xj - xi) * (la - yi)) / (yj - yi) + xi) c = !c; }
  return c;
};
export const leafAt = (D: DevData, la: number, lo: number) => D.leaf.findIndex((l) => inPoly(la, lo, l));
/** 지도에 그린 노선이 300m 넘게 지나는 구·시(북→남 또는 서→동 순) */
export function passOf(D: DevData, i: number): number[] {
  let m = PC.get(D); if (!m) PC.set(D, (m = new Map()));
  const was = m.get(i); if (was) return was;
  const len = new Map<number, [number, number, number]>(), all = D.rail[i].lines.flat(); let last = -1;
  for (const ln of D.rail[i].lines) for (let a = 0; a + 1 < ln.length; a++) {
    const [y0, x0] = ln[a], [y1, x1] = ln[a + 1], L = km({ lat: y0, lng: x0 }, { lat: y1, lng: x1 }), n = Math.max(1, Math.ceil(L / 0.15));
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, la = y0 + (y1 - y0) * t, lo = x0 + (x1 - x0) * t; if (last < 0 || !inPoly(la, lo, D.leaf[last])) last = leafAt(D, la, lo); if (last < 0) continue; const o = len.get(last) ?? [0, 0, 0], w = L / n; len.set(last, [o[0] + w, o[1] + la * w, o[2] + lo * w]); }
  }
  if (/운행/.test(D.rail[i].st)) for (const [, la, lo] of runOf(D, D.rail[i])) { const l = leafAt(D, la, lo); all.push([la, lo]); if (l >= 0 && !len.has(l)) len.set(l, [1, la, lo]); } // 다니는 구간은 역으로 채움
  const ys = all.map((p) => p[0]), xs = all.map((p) => p[1]), ns = (Math.max(...ys) - Math.min(...ys)) * 111 > (Math.max(...xs) - Math.min(...xs)) * 88;
  const o = [...len].filter(([, v]) => v[0] >= 0.3).sort(([, p], [, q]) => (ns ? q[1] / q[0] - p[1] / p[0] : p[2] / p[0] - q[2] / q[0])).map(([li]) => li);
  m.set(i, o); return o;
}
/** 구·시 이름. 같은 이름이 다른 시·도에도 있으면 시·도를 붙임 */
const leafT = (D: DevData, li: number) => { const l = D.leaf[li]; return D.leaf.filter((x) => x.f === l.f).length > 1 ? `${l.s} ${l.f}` : l.f; };
const passT = (D: DevData, i: number) => passOf(D, i).map((x) => leafT(D, x)).join(" · ");

// ── 답 ──
const row = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
const openT = (r: DRail) => r.open || NO;
const railNote = (D: DevData) => `상태·구간은 지도(오픈스트리트맵) 기준이라 공식 단계와 다르거나 빠진 곳이 있을 수 있어요 · 앱 자료 ${ymd(D.built)}`;
const devB = (k: "rail" | "town", is: number[]): ABtn => ({ t: "지도에서 보기", dev: { k, is } });
/** 다니는 역(노선 이름이 같은 지하철 자료) */
const runOf = (D: DevData, r: DRail) => D.run.find((x) => x.n === r.n || x.n === r.short)?.st ?? [];
const stnRows = (D: DevData, r: DRail): Row[] => {
  const p = stnsOf(D.rstn, r.n), g = runOf(D, r);
  return [...(p.length ? [row("예정역", p.join(" · "))] : []), ...(g.length ? [g.length > 12 ? row("다니는 역", `${g.length}곳`) : row("다니는 역", g.map((x) => x[0]).join(" · "))] : [])];
};
/** 이름들의 같은 앞부분('동탄트램')·없으면 모두 이음 */
const lcp = (xs: string[]) => { let n = 0; while (n < xs[0].length && xs.every((x) => x[n] === xs[0][n])) n++; const t = xs[0].slice(0, n).replace(/[\s~\d]+$/, ""); return t.length > 2 ? t : xs.join("·"); };
function railView(D: DevData, is: number[], f: Foc, info: string[], reg: { n: string; li: number[] } | null, s: string): View {
  if (is.length > 1) {
    const gx = is.every((i) => /^GTX/.test(D.rail[i].n)), nm = gx ? (is.length === 3 ? "GTX" : is.map((i) => D.rail[i].n).join("·")) : lcp(is.map((i) => D.rail[i].short));
    const rows = is.map((i) => { const r = D.rail[i], p = stnsOf(D.rstn, r.n), g = runOf(D, r), at = passT(D, i);
      if (f === "stn") return row(r.short, [p.length ? `예정 ${p.join(" · ")}` : "", g.length ? `다니는 역 ${g.length > 12 ? `${g.length}곳` : g.map((x) => x[0]).join(" · ")}` : ""].filter(Boolean).join(" / ") || "역 이름은 앱 자료에 없어요", at ? `지나는 곳 ${at}` : undefined);
      return row(r.short, r.open || `개통 목표는 ${NO}`, [r.st, f === "pass" && at ? `지나는 곳 ${at}` : ""].filter(Boolean).join(" · ")); });
    if (reg) { const hit = is.filter((i) => passOf(D, i).some((x) => reg.li.includes(x))); info = [...info, hit.length ? `${reg.n}${josa(reg.n, "을", "를")} 지나는 노선: ${hit.map((i) => D.rail[i].short).join("·")}(지도 노선 기준)` : `앱 지도에는 ${reg.n}${josa(reg.n, "을", "를")} 지나는 구간이 없어요. 아직 안 그린 구간이 있을 수 있어요`]; }
    return { t: f === "stn" ? `${nm} 노선별 역이에요` : f === "pass" ? `${nm} 단계와 개통 목표, 지나는 곳이에요` : `${nm} 단계와 개통 목표예요`, info, rows, note: railNote(D),
      btns: [...(f === "stn" ? [b("언제 개통해?", `${gx ? "GTX" : is.map((i) => D.rail[i].short)[0]} 언제 개통해?`)] : [b("노선별 역 보기", gx && is.length === 3 ? "GTX 노선별 역" : `${nm} 역 어디야?`)]), devB("rail", is)] };
  }
  const i = is[0], r = D.rail[i], n = r.short, eun = josa(n, "은", "는"), sr = stnRows(D, r), ps = stnsOf(D.rstn, r.n), at = passT(D, i), none = /미발표|미정/.test(r.open ?? "");
  const goal = row("개통 목표", none ? "공식 공지 없음" : openT(r), none ? r.open : undefined), src: ABtn[] = r.src ? [{ t: "공식 출처", url: r.src }] : [];
  if (r.n === "별내선" && D.run.some((x) => x.n === "8호선" && x.st.some((y) => y[0] === "별내"))) info = [...info, "8호선은 지금 별내역까지 다녀요. 아래는 그 뒤로 늘어나는 계획이에요"];
  let t = `${n} 계획이에요`;
  if (f === "open") t = none ? `${n} 개통 시기는 공식 공지가 없어요` : r.open ? `${n} 개통 목표: ${r.open.replace(/ 목표$/, "")}` : `${n} 개통 목표는 ${NO}`;
  else if (f === "stn") t = sr.length ? `${n} 역이에요` : `${n} 역 이름은 ${NO}`;
  else if (f === "pass") t = `${n}${josa(n, "이", "가")} 지나는 곳이에요`;
  else if (f === "stage") t = `${n}${eun} 지도에 '${r.st}'${/[가-힣]/.test(r.st.slice(-1)) ? josa(r.st, "으로", "로") : "로"} 나와요`;
  else if (f === "src") t = r.src ? `${n} 개통 목표의 공식 출처예요` : `${n} 공식 출처는 ${NO}`;
  // '신안산선 광명 지나?'
  if (reg) { const L = passOf(D, i), hit = L.filter((x) => reg.li.includes(x)); t = hit.length ? `${n}${eun} ${reg.n}${josa(reg.n, "을", "를")} 지나요` : `앱 지도의 ${n} 구간에는 ${reg.n}${josa(reg.n, "이", "가")} 없어요`; if (!hit.length) info = [...info, "지도에 아직 안 그린 구간이 있을 수 있어요"]; }
  // '창릉역 생겨?'
  const sm = !reg && s.match(/([가-힣]{2,8}?)\s?역(?=(이|은|는|도|에|을)?\s*(생|들어|있|언제|포함|서|정차|개통|열|추가))/);
  if (sm && !/^(예정|어느|무슨|노선별?|신규|새로운?|지하철|전철)$/.test(sm[1])) { const x = sm[1], p = ps.find((y) => y === x), g = runOf(D, r).find((y) => y[0] === x); if (p) info = [...info, `${x}${josa(x, "은", "는")} ${n} 예정역이에요. 역마다의 개통 시기는 ${NO}`]; else if (g) info = [...info, `${x}역은 지금 ${n}${josa(n, "이", "가")} 다녀요`]; else info = [...info, `${x}역은 앱의 ${n} 역 자료에 없어요`]; }
  const rows = [goal, row("지도상 상태", r.st), ...sr, ...(at ? [row("지나는 곳", at)] : [])], first = f === "stn" ? [...sr, ...rows.slice(sr.length ? 2 + sr.length : 2)] : f === "pass" ? [...rows.slice(-1), ...rows.slice(0, 2)] : rows;
  return { t, info, rows: first.length ? first : rows, note: railNote(D), btns: [f === "stn" || f === "pass" ? b("언제 개통해?", `${n} 언제 개통해?`) : b("역 보기", `${n} 역 어디야?`), devB("rail", is), ...src] };
}
const dateOf = (t: DTown, k: string) => t.dates.find((x) => x[0] === k)?.[1] ?? "", hhT = (t: DTown) => (t.hh ? `${t.hh.toLocaleString()}호` : "");
const townNm = (t: DTown) => t.n.replace(/ ?(공공주택지구|도시개발구역|택지개발지구|택지개발사업|지구)$/, "");
function townView(D: DevData, is: number[], also: number[], f: Foc, info: string[], e: Env): View {
  if (is.length > 1) return { t: "어느 지구예요?", info, rows: is.slice(0, 6).map((i) => { const t = D.town[i]; return row(t.n, hhT(t) || `세대수는 ${NO}`, [t.stage, dateOf(t, "준공예정") && `준공예정 ${dateOf(t, "준공예정")}`].filter(Boolean).join(" · ")); }), ...(is.length > 6 ? { p: [`이름이 비슷한 곳이 ${is.length - 6}곳 더 있어요`] } : {}), note: townNote(D, is[0]), btns: is.slice(0, 4).map((i) => b(townNm(D.town[i]), D.town[i].n)) };
  const d = D.town[is[0]], n = townNm(d), eun = josa(n, "은", "는"), end = dateOf(d, "준공예정"), past = end && end < TODAY(e) ? "지난 날짜예요" : undefined;
  const t = f === "hh" ? (d.hh ? `${n}${eun} ${hhT(d)} 계획이에요` : `${n} 세대수는 ${NO}`) : f === "pop" ? (d.pop ? `${n} 계획인구는 ${d.pop.toLocaleString()}명이에요` : `${n} 계획인구는 ${NO}`) : f === "size" ? `${n} 면적은 ${areaT(d.area)}예요`
    : f === "move" ? `${n} 입주 날짜는 ${NO}` : f === "open" ? (end ? `${n} 준공예정은 ${end}이에요` : `${n} 준공예정일은 ${NO}`) : f === "stage" ? (d.stage === "정보 없음" ? `${n} 단계는 ${NO}` : `${n}${eun} '${d.stage}' 단계예요`) : `${d.n} 계획이에요`;
  const rows = [row("현재 단계", d.stage === "정보 없음" ? NO : d.stage, dateOf(d, d.stage) || undefined), row("준공예정", end || NO, past), row("건설호수", hhT(d) || NO), row("계획인구", d.pop ? `${d.pop.toLocaleString()}명` : NO), row("면적", areaT(d.area)), row("위치", d.loc.trim())];
  return { t, info: also.length ? [...info, `${also.map((i) => `${townNm(D.town[i])}${hhT(D.town[i]) ? `(${hhT(D.town[i])})` : ""}`).join("·")}는 따로 있어요`] : info, rows, note: `준공예정은 계획상 날짜라 바뀔 수 있어요 · ${townNote(D, is[0])}`,
    btns: [devB("town", is), b("근처 철도 계획", `${d.n} 근처 철도 노선`), ...also.slice(0, 1).map((i) => b(townNm(D.town[i]), D.town[i].n))] };
}
const townNote = (D: DevData, i?: number) => `국토교통부·LH 택지정보${i != null ? ` ${ymd(D.town[i].upd)}` : D.gosi ? ` ${ymd(D.gosi)} 고시까지` : ""}`;
function p5View(D: DevData, is: number[] | null, f: Foc, info: string[], reg: { n: string; li: number[] } | null): View {
  const near = (p: DPlan) => !!reg && (p.pts.some((x) => reg.li.some((l) => km({ lat: x[1], lng: x[2] }, D.leaf[l]) <= 5 || inPoly(x[1], x[2], D.leaf[l]))) || reg.li.some((l) => p.n.includes(D.leaf[l].f.split(" ")[0].replace(/(시|군|구)$/, "")) && D.leaf[l].f.split(" ")[0].length > 2));
  const ps = is ? is.map((i) => D.plan5[i]) : reg ? D.plan5.filter(near) : D.plan5, g = [...new Set(ps.map((p) => p.g))].sort((x, y) => +(y === "수도권") - +(x === "수도권"));
  const when = f === "open" || f === "stage" ? [`확정 고시 날짜와 개통 시기는 ${NO}`] : [];
  if (reg && !ps.length) return { t: `앱에 있는 5차 계획(안)에 ${reg.n} 노선은 없어요`, info, note: P5_S, btns: [b("5차 전체 보기", "5차 철도망에 뭐 들어가?"), b(`${reg.n} 철도 계획`, `${reg.n} 철도 계획`)] };
  return { t: is ? `${ps.map((p) => p.n).join("·")}: ${P5_T}에 있어요` : `${P5_T}이에요. 확정 고시 전이에요`, info: [...info, ...when], rows: is ? ps.map((p) => row(p.n, "안(확정 고시 전)", p.g)) : g.map((x) => row(x, ps.filter((p) => p.g === x).map((p) => p.n).join(" · "))), note: `${P5_S} · 앱에 넣은 신규사업은 ${D.plan5.length}개예요`, btns: [MAP] };
}
const itemRow = (D: DevData, x: NearD): Row => { const r = x.k === "rail" ? D.rail[x.i] : null, t = x.k === "town" ? D.town[x.i] : null; return row(x.n, x.inn ? (r ? "구·시를 지나요" : "구·시 안") : `약 ${x.d}km`, r ? `${r.st} · ${/미발표|미정/.test(r.open ?? "") ? "개통 시기 공식 공지 없음" : !r.open ? "개통 목표 자료 없음" : /목표|예정|예상|계획|사업기간/.test(r.open) ? r.open : `개통 목표 ${r.open}`}` : [t!.stage, hhT(t!)].filter(Boolean).join(" · ")); };
/** 구·시나 단지 둘레. at: 어디를 기준으로 했는지 */
function nearView(D: DevData, n: string, xs: NearD[], w: W, info: string[], at: string, ap = false, p: string[] = [], max = 6): View {
  const R = xs.filter((x) => x.k === "rail").sort((x, y) => +x.d - +y.d), T = xs.filter((x) => x.k === "town").sort((x, y) => +x.d - +y.d), a = w === "town" ? [] : R.slice(0, max), t = w === "rail" ? [] : T.slice(0, w === "town" ? max : 4), kind = w === "rail" ? "철도 계획" : w === "town" ? "택지 계획" : "개발계획";
  if (!a.length && !t.length) return { t: `${at} ${kind}${josa(kind, "이", "가")} ${NO}`, info, p, btns: [MAP] };
  const more = [R.length > a.length && w !== "town" ? `철도 ${R.length - a.length}곳` : "", T.length > t.length && w !== "rail" ? `택지 ${T.length - t.length}곳` : ""].filter(Boolean);
  return { t: `${at} ${kind}이에요`, info, rows: [...a, ...t].map((x) => itemRow(D, x)), p: [...p, ...(more.length ? [`${more.join("·")}이 더 있어요`] : [])], note: `${ap ? "단지 위치는 동 중심 근사 · " : ""}직선거리${t.length ? ` · ${townNote(D)}` : ""}${a.length ? ` · ${railNote(D)}` : ""}`,
    btns: [...(w === "all" && R.length && T.length ? [b("철도만", `${n} 근처 철도 계획`), b("택지만", `${n} 근처 택지 계획`)] : []), MAP] };
}
/** 구·시: 화면의 '주변 개발호재'(중심에서 5km)에, 그 구·시를 지나는 노선·안에 있는 택지를 더함 */
export function areaItems(D: DevData, li: number[], w: W): NearD[] {
  const best = new Map<string, NearD>();
  for (const l of li) { const T = w === "rail" ? [] : D.town, W = w === "town" ? [] : D.rail, in5 = new Set(nearDevOf(D.leaf[l], T, W).map((x) => x.k + x.i)); for (const x of nearDevOf(D.leaf[l], T, W, 1e9)) {
    const i = x.i, ok = in5.has(x.k + i) || (x.k === "rail" ? +x.d < 60 && passOf(D, i).includes(l) : +x.d < 60 && inPoly(D.town[i].lat, D.town[i].lng, D.leaf[l])); if (!ok) continue;
    const k = x.k + i, o = best.get(k); if (!o || +x.d < +o.d) best.set(k, in5.has(k) ? x : { ...x, inn: true });
  } }
  return [...best.values()];
}
function areaView(D: DevData, c0: { n: string; li: number[]; w: W }, info: string[], max = 6): View {
  const c = c0.li.length === 1 ? { ...c0, n: leafT(D, c0.li[0]) } : c0;
  const q = c.w === "town" ? [] : D.plan5.filter((p) => p.pts.some((x) => c.li.some((l) => inPoly(x[1], x[2], D.leaf[l]) || km({ lat: x[1], lng: x[2] }, D.leaf[l]) <= 5)));
  return nearView(D, c.n, areaItems(D, c.li, c.w), c.w, info, `${c.n} 안이거나 중심에서 5km 안`, false, q.length ? [`5차 철도망 계획(안, 확정 고시 전)에는 ${q.map((p) => p.n).join("·")}도 있어요`] : [], max);
}
function sidoView(D: DevData, sd: string, w: W, info: string[]): View {
  const inS = (l: number) => l >= 0 && (sd === "수도권" ? CAPITAL.has(D.leaf[l].s) : D.leaf[l].s === sd), T = D.town.map((t, i) => [t, i] as const).filter(([t]) => inS(leafAt(D, t.lat, t.lng))).sort((x, y) => y[0].hh - x[0].hh);
  if (w === "town") return T.length ? { t: `${sd} 택지지구 ${T.length}곳 가운데 세대수가 많은 곳이에요`, info, rows: T.slice(0, 6).map(([t]) => row(t.n, hhT(t) || NO, [t.stage, dateOf(t, "준공예정") && `준공예정 ${dateOf(t, "준공예정")}`].filter(Boolean).join(" · "))), note: townNote(D), btns: [MAP] } : { t: `${sd} 택지지구는 ${NO}`, info, btns: [MAP] };
  const R = D.rail.map((r, i) => [r, i] as const).filter(([, i]) => passOf(D, i).some(inS));
  if (!R.length) return { t: `${sd}${josa(sd, "을", "를")} 지나는 철도 계획은 ${NO}`, info, btns: [...(T.length ? [b(`${sd} 택지 보기`, `${sd} 택지 계획`)] : []), MAP] };
  return { t: `${sd}${josa(sd, "을", "를")} 지나는 철도 계획 ${R.length}개예요`, info, rows: R.slice(0, 14).map(([r]) => row(r.short, r.open || `개통 목표는 ${NO}`, r.st)), ...(R.length > 14 ? { p: [`${R.length - 14}개 더 있어요`] } : {}), note: railNote(D), btns: [...(w === "all" && T.length ? [b(`${sd} 택지 보기`, `${sd} 택지 계획`)] : []), MAP] };
}
/** 'n기 신도시': 앱 자료에 그 구분이 없어 수도권 공공주택지구를 세대수 순으로 */
export function bigView(D: DevData, gen: string, f: Foc, info: string[]): View {
  const T = D.town.filter((t) => /공공주택지구$/.test(t.n) && t.hh > 0 && /^(서울|경기|인천)/.test(t.loc.trim())).sort((x, y) => y.hh - x.hh).slice(0, 8);
  return { t: `앱 자료에는 '${gen}' 구분이 없어요`, info: f === "move" ? [...info, `입주 날짜는 ${NO}. 준공예정(계획상 날짜)만 있어요`] : info, p: ["위는 수도권 공공주택지구를 세대수가 많은 순으로 8곳 보인 거예요. 지구 이름을 말하면 자세히 보여 드려요."], rows: T.map((t) => row(townNm(t), dateOf(t, "준공예정") ? `준공예정 ${dateOf(t, "준공예정")}` : `준공예정은 ${NO}`, `${hhT(t)} · ${t.stage}`)), note: townNote(D), btns: [...T.slice(0, 3).map((t) => b(townNm(t), t.n)), MAP] };
}
/** 단지 근처(화면이 받은 위치와 nearDevOf 값). ap 위치가 동 중심 근사 */
export const aptDevView = (D: DevData, a: AptRef, near: NearD[], w: W, ap: boolean): View => nearView(D, a.n, near, w, [], `${a.n}에서 5km 안`, ap);

// ── 말의 뜻 ──
/** 값·집·청약·전세를 묻거나 집을 찾는 말: 다른 대화의 몫 */
const HARD = /이하|이내|미만|넘지|안쪽|언더|\d\s*억|\d\s*만\s*원|천만|매물|구축(?!\s*계획)|신축|역세권(?!\s*(공공|도시|지구|택지|개발|몇|준공|세대|계획))|추천|찾아|찾고|전세|월세|매매(?!가)|시세|실거래|청약|분양|특공|특별\s*공급|가점|당첨|규제|출퇴근|출근|통근|직장|회사|\d\s*평|㎡|대출|예산|(^|\s)라인|살기|살\s*만|사려|비교(?!\s*말고)|괜찮|학군|학교|초품아|재건축|재개발|리모델링|미니\s*신도시|관심\s*단지|찜|타고|얼마짜리|취득세|복비|연봉|월급|소득|모은|현금/;
const SOFT = /아파트|단지(?!\s*조성)|(^|\s)집(?!\s*값)|(^|\s)(곳|데)(은|는|이|가)?\s*(어때|어떤)/;
const Q = /추진|추가|신설|생긴대|들어온대|다던데|다며|다는데|다는\s*(말|소식|얘기)|늦어|연기|들어온|새\s*(노선|역|지하철|철도)|언제|어디|어느|몇|뭐|뭘|무엇|무슨|어떤|어떻게|얼마나|있어|있나|있는지|있을까|있니|있는\s*거|알려|보여|설명|궁금|정보|현황|상황|단계|진행|계획|일정|시기|목표|개통|착공|완공|준공|입주|뚫|공사|생겨|생기|생길|들어서|들어오|들어와|지나|거쳐|경유|통과|구간|노선도|연장|세대|가구|인구|면적|규모|크기|예정|출처|근거|확정|고시|취소|지연|호재|목록|정리|노선별|역\s*(이름|위치)|맞아|[?？]\s*$/;
/** 새로 생기는 것을 두루 묻는 말 */
const GDEV = /발전\s*계획|교통(이|편이)?\s*(좋아지|편해지)|(노선|지하철|철도|전철|역)(이|은|도)?\s*(추가|신설)|신설되는|(새로운|신규)\s*(지하철|철도|전철|노선|역)|(뭐|뭔가|새로)(가)?\s*(새로\s*)?(생긴대|들어온대)|(^|[^재])개발\s*(소식|어떻게|어디|뭐|얼마나|언제|상황|현황|있|한다|된다|하나|하는|중|[?？.!]*$)|(철도|지하철|전철|노선)\s*(연장|개통)|(지하철|철도|전철|노선|역)(이|은|가|도)?\s*(새로\s*)?(생긴다|들어온다|뚫린다)|개발\s*(계획|호재|사업|예정|소식|지역|현황|정보)|호재|교통\s*(계획|호재|개발)|(철도|지하철|전철|노선|도로)\s*(신설|개발|확충)?\s*(계획|호재|예정)|예정(된|인)?\s*(노선|철도|지하철|전철|역|택지|신도시)|(새로|신규|앞으로|추가로|곧|조만간|새)\s*(운)?\s*([가-힣]+\s+)?(생기|생길|생겨|뚫|들어서|들어오|들어올|들어와|개통|놓|짓|만들|지어)[가-힣]*|(노선|지하철|철도|전철|트램|기차|역)(이|은|가|도)?\s*((새로|더|또|언제|곧|진짜|앞으로)\s*)*(생기|생길|생겨|뚫리|뚫려|들어서|들어오|들어올|들어와|신설)|신설\s*(노선|역|철도)|택지\s*(개발|지구|계획)?|공공\s*(주택\s*지구|택지)|신도시|개발\s*(되|돼|될|하)|뭐(가)?\s*(새로\s*)?(생기|생겨|생길|들어서|들어오|들어온|들어와)|새\s*(노선|지하철|철도)|(생기는|생길|들어오는|들어올|들어서는|뚫리는)\s*(새\s*)?(노선|지하철|철도|전철|트램|신도시|택지)/;
const RAILW = /기차|신설\s*역|노선|지하철|철도|전철|트램|열차|(^|\s)(새\s*)?역(?=[이은가도을\s?]|$)|교통|gtx/i, TOWNW = /택지|신도시|공공\s*주택|공공\s*택지|지구/;
/** 앱 자료에 없는 것 */
const XT: [RegExp, string][] = [[/요금|운임|삯/, "요금은"], [/몇\s*분|얼마나\s*걸|소요\s*시간|배차/, "소요 시간·배차는"], [/보상/, "보상 일정은"], [/착공/, "착공일은"], [/사업비|예산|돈\s*얼마/, "사업비는"], [/시공사|건설사/, "시공사는"], [/(^|\s)(왜|이유)|늦[가-힣]|지연|연기|미뤄|밀[려리렸]/, "늦어지는지와 그 이유는"]];
/** 앞 답에 이어 묻는 말임이 분명한 낱말 */
const FOLLOW = /어디서|지어|짓|다른|정차|확정|개통|완공|준공|착공|공사|정거장|(^|\s)역(은|이|도|들)?(\s|$|[?？])|지나|거쳐|노선|뚫|세대|가구|인구|몇\s*명|면적|얼마나\s*(커|넓|큰)|입주|단계|위치|출처|확실|맞아|왜|늦|연기|지연/;
function focOf(s: string, town: boolean): Foc | null {
  if (/출처|근거|어디서\s*(나온|본)|공식\s*자료/.test(s)) return "src";
  if (town || /몇\s*(세대|가구)|세대\s*수/.test(s)) {
    if (/몇\s*(세대|호|가구|채)|세대\s*수|호수|가구\s*수|세대|가구|규모/.test(s)) return "hh";
    if (/인구|몇\s*명/.test(s)) return "pop";
    if (/면적|넓이|크기|얼마나\s*(커|넓|큰|크)/.test(s)) return "size";
    if (/입주|들어가\s*살/.test(s)) return "move";
    if (/단계|어디까지|진행|상황|현황|승인|착공|공사/.test(s) && !/언제\s*(끝|완|준)/.test(s)) return "stage";
    if (/언제|준공|완공|끝나|몇\s*년|시기/.test(s)) return "open";
    if (/위치|어디/.test(s)) return "loc";
    return null;
  }
  if (/(^|[\s가-힣])역(들)?(이|은|을|도|들은|들이)?\s*(어디|뭐|몇|이름|목록|알려|있|보여|좀|위치|리스트|어느|정보)|노선별\s*역|(^|\s)역(이|은|도)?\s[^?]*(생기|생겨)|(^|\s)역(은|들은|들)?\s*[?？]?\s*$|정거장|정차|예정\s*역|(무슨|어느|어디|어떤)\s*역|역\s*(이름|목록|위치)/.test(s)) return "stn";
  if (/착공|단계|진행|상황|현황|어디까지\s*(왔|됐|된|했|진행)|공사(는|가)?\s*(중|하|시작)|(운행|다니)/.test(s) && !/언제\s*(개통|완공|뚫|끝|다\s)/.test(s)) return "stage";
  if (/언제|개통|완공|준공|뚫|몇\s*년|시기|목표|끝나/.test(s)) return /지나|거쳐|경유|통과/.test(s) ? "pass" : "open";
  if (/지나|거쳐|경유|통과|노선도|구간|코스|어디\s*(로|서|에서|부터|까지|에|를|다|가|연결|들어)|어디(야|예요|에요|죠|임)?\s*[?？]?\s*$|어느\s*(동네|지역|구|시)/.test(s)) return "pass";
  return null;
}
interface Reg { n: string; li: number[] }
/** 말 속 구·시 하나(여러 곳이면 합침) · 되물을 것 */
function regOf(s: string, e: Env): { r: Reg | null; sd: string | null; amb: { n: string; sd: string[] } | null } {
  const x = readSay(s, e.P, [], { j: true }), cs = x.chips.flatMap((c) => (c.t === "region" ? [c] : []));
  if (cs.length) return { r: { n: cs.map((c) => c.v).join("·"), li: [...new Set(cs.flatMap((c) => c.li))] }, sd: null, amb: null };
  return { r: null, sd: x.sido ?? null, amb: x.amb ?? null };
}
/** 단지 이름만 남기려고 비우는 말 */
const DROP = /수도권|(우리|내|저희|이|그)?\s*(동네|지역)|우리(?=\s|$)|발전\s*계획[가-힣]*|(좋아|편해)지는|(대규모\s*)?개발\s*(계획|호재|사업|예정|소식|지역|현황|정보)?(은|는|이|가|도|을)?(?=[\s?？]|$)|개발\s*(계획|호재|사업|예정|소식|지역|현황|정보)|교통\s*(계획|호재|개발)|연장[가-힣]*|(다던데|다며|다는데)|호재|(철도|지하철|전철|기차|노선|교통|도로|택지|신도시)\s*(신설|개발|계획|예정|지구)*|(^|\s)(새|더|또|진짜)(?=\s|$)|(새로|신규|앞으로|추가로|곧|조만간)|예정(된|인)?|신설(\s*역)?|(생기|생긴|생길|생겨|뚫리|뚫린|뚫려|들어서|들어오|들어온|들어올|들어와|개통|지어지|만들)[가-힣]*|(아파트|단지)?\s*(의|에서|에)?\s*(바로\s*)?(근처|주변|인근|부근|옆|쪽|가까이|둘레)(에|에는|에서|의|은|는)?|(뭐|무슨|어떤|어디|언제|어떻게|얼마나|몇)[가-힣]*|있[가-힣]*|알려[가-힣]*|보여[가-힣]*|궁금[가-힣]*|설명[가-힣]*|해\s*줘|줘|주세요|좀|혹시|그럼|그러면|(^|\s)(거|것|게|건)(은|는|이|가)?(?=[\s?？]|$)|(나|요)(?=\s*[?？.!]*$)|(^|\s)역(이|은|도|가)?(?=\s|$)|계획[가-힣]*|[?？!.,~]/g;
const nameIn = (s: string) => s.replace(DROP, " ").replace(/\s+/g, " ").trim();

type R = { v: View; dv: DevSt } | { say: string; info: string } | { apt: string; w: W } | /** 앞 답의 그 단지 */ { at: AptRef; w: W } | { stop: true } | null;
/** 글 속 단지 이름(한 낱말이나 이어진 네 낱말까지가 자료의 이름과 같음) */
function aptTok(s: string, ix: Ix): string | null {
  const ws = s.replace(/[?？!.,]/g, " ").split(/\s+/).filter(Boolean);
  for (const n of [4, 3, 2, 1]) for (let i = 0; i + n <= ws.length; i++) for (const t of [ws.slice(i, i + n).join(" "), ws.slice(i, i + n).join(" ").replace(/(은|는|이|가|의|에|도)$/, "")]) if (keyOf(t).length > 4 && (!/(신도시|지구)$/.test(t) || keyOf(t).length > 7) && ix.by.has(keyOf(t)) && s.includes(t)) return t;
  return null;
}
/** 단지 이름이거나 여러 단지의 앞 이름('마포래미안푸르지오') */
const isName = (t: string, ix: Ix) => { const k = keyOf(t); return mayName(t, ix) || (k.length > 4 && [...ix.by.keys()].some((x) => x.startsWith(k))); };
const sdReg = (D: DevData, sd: string): Reg => ({ n: sd, li: D.leaf.flatMap((l, i) => (l.s === sd ? [i] : [])) });
/** 이 문답이 답할 말이면 답, 아니면 null */
export function devTurn(d: Dlg, s0: string, e: Env): R {
  const D = e.dev; if (!D) return null;
  // 이름에 '신도시·호재' 같은 글자가 든 단지: 이름을 가려도 개발계획을 묻는 말일 때만
  const xn = e.ix ? aptTok(s0, e.ix) : null;
  if (xn) { const r = s0.replace(xn, " "); if (/신도시|호재|지구|역세권|gtx|트램|개발|개통|연장/i.test(xn) || names(D, xn).town.length) return GDEV.test(r) && Q.test(r) && !HARD.test(r) && !names(D, r).rail.length ? { apt: xn, w: /택지|신도시|지구/.test(r) ? "town" : RAILW.test(r) ? "rail" : "all" } : null; }
  const s = s0.replace(/^(안녕(하세요)?|저기요?|혹시|그럼|그러면|근데|그런데|아니|음|아)[\s,.!]+/, ""), was = d.dv ?? null, ban = ASKBAN.test(s) || (!!was && /(집|아파트|땅)\s*값/.test(s) && !regOf(s, e).r) || /오를|오르|올라|오릅|떨어[질지져]|하락|급등|폭등|값\s*(이|은|도)?\s*(뛰|뛸|상승|어떻게|어찌|변|달라|내[리릴려])/.test(s), info = ban ? [NOFUT] : [];
  if (was && STOP.test(s)) return { stop: true };
  const T = names(D, s), h0 = ban ? s.replace(/(집|아파트|땅)\s*값|시세|매매가|가격/g, "") : s, hard = HARD.test(h0) || (/발표/.test(h0) && !/철도|노선|호선|지하철|GTX|신도시|계획|고시/i.test(h0)), soft = SOFT.test(h0), ans = (v: View, c: Cur, f: Foc): R => ({ v, dv: { c, f } });
  const point = /거기|그\s*(근처|쪽|동네|역|노선|지구|주변|지역|곳)|이\s*(근처|쪽|동네|지구|주변|지역|노선)|여기|^(근처|주변)/.test(s);

  // 1) 이어서 집 찾기: '거기 근처 7억 이하 아파트'
  if (was && point && (hard || soft) && !T.rail.length && !T.town.length) {
    const rest = s.replace(/(거기|여기|(그|이)\s*(근처|쪽|동네|역|노선|지구|주변|지역|곳))(에서는|에서|에|의|은|는)?|(^|\s)(근처|주변|인근|쪽)(에서는|에서|에|의|은|는)?(?=\s|$)/g, " ").replace(/\s+/g, " ").trim(), c = was.c;
    if (regOf(rest, e).r) return null;
    const li = c.k === "area" ? c.li : c.k === "apt" ? [c.a.li] : c.k === "town" && c.is.length === 1 ? [leafAt(D, D.town[c.is[0]].lat, D.town[c.is[0]].lng)].filter((x) => x >= 0) : c.k === "rail" && c.is.length === 1 ? passOf(D, c.is[0]) : [], one = c.k === "area" ? c.n : li.length === 1 ? leafT(D, li[0]) : "";
    if (one && li.length) return { say: `${li.length === 1 ? `${D.leaf[li[0]].s} ${D.leaf[li[0]].f}` : one} ${rest}`, info: c.k === "area" ? "" : `${c.k === "town" ? townNm(D.town[c.is[0]]) : c.k === "rail" ? D.rail[c.is[0]].short : (c as { a: AptRef }).a.n} 근처는 ${one}에서 찾았어요` };
    if (li.length > 1) return ans({ t: "어느 구·시에서 찾을까요?", info: li.length > 5 ? [`지나는 곳 ${li.length}곳 가운데 5곳이에요. 다른 구·시는 이름으로 말해 주세요`] : [], btns: li.slice(0, 5).map((x) => b(leafT(D, x), `${D.leaf[x].s} ${D.leaf[x].f} ${rest}`)) }, c, was.f);
    return null;
  }
  if (hard) return null;
  const ent = T.rail.length || T.town.length || T.p5 || T.p5i.length;
  const rg = () => regOf(T.rest, e);
  const x0 = XT.filter(([re]) => re.test(s)).map(([, t]) => `${t} ${NO}`);
  const only = (k: string) => new RegExp(`^${k}\\s*(은|는|이|가|도)?(요)?\\s*(어때|어떤가요?)?\\s*[?？!.]*$`, "i");
  const bare = s.replace(/\s+/g, " ").trim(), short = bare.length <= 26;

  // 2) 이름을 말함
  if (ent || T.un) {
    const q = Q.test(s) || ban, nameOnly = !nk(T.rest.replace(/(은|는|이|가|도|요|어때|노선|선|신도시|지구)/g, "")) || only("[^?]{2,30}").test(bare);
    if (soft && !ban && !/(지나|생기|들어오|뚫)|몇\s*채|언제[^?]*(지어|짓|완공|준공)/.test(s)) return null;
    if (T.p5 && !T.p5i.length) {
      if (T.un) return ans({ t: `${T.un}${josa(T.un, "은", "는")} 앱에 있는 5차 계획(안) 목록에 없어요`, info, note: P5_S, btns: [b("5차 전체 보기", "5차 철도망에 뭐 들어가?")] }, { k: "p5", is: null }, "sum");
      const gp = rg(), hit = gp.r ?? (gp.sd ? sdReg(D, gp.sd) : null);
      if (T.rail.length) { const n = T.gtx ? "GTX" : D.rail[T.rail[0]].short; return ans({ t: `앱에 있는 5차 계획(안) 목록에 ${n}${josa(n, "은", "는")} 없어요`, info, note: P5_S, btns: [b("5차 전체 보기", "5차 철도망에 뭐 들어가?"), b(`${n} 보기`, `${n} 언제 개통해?`)] }, { k: "p5", is: null }, "sum"); }
      const f = /언제|고시|확정|개통|시기/.test(s) ? "open" : "sum";
      return ans(p5View(D, null, f, info, hit), { k: "p5", is: null }, f);
    }
    if (T.p5i.length && !T.rail.length) { if (!q && !nameOnly) return null; const f = focOf(s, false) ?? "sum"; return ans(p5View(D, T.p5i, f === "sum" ? "open" : f === "pass" || f === "stn" ? "open" : f, info, null), { k: "p5", is: T.p5i }, f); }
    if (T.un && !ent) { // 앱에 없는 노선
      if (!q && !(was && nameOnly)) return null;
      if (!/^GTX/.test(T.un) && !NEWR.test(s) && !/언제|노선|역|지나|어디|단계|진행|철도망/.test(s) && !(was && nameOnly)) return null;
      return ans({ t: `${T.un}${josa(T.un, "은", "는")} 앱의 철도 계획 자료에 없어요`, info, btns: [b("GTX 보기", "GTX 언제 개통해?"), b("5차 철도망(안)", "5차 철도망에 뭐 들어가?"), MAP] }, { k: "none" }, "sum");
    }
    if (T.town.length) {
      if (!TQ.test(s) && !(nameOnly && (was || D.town.some((t) => nk(t.n) === nk(s))))) return null;
      if (!q && !nameOnly) return null;
      // '왕숙 근처 철도 노선'
      if (T.town.length === 1 && /근처|주변|인근|가까/.test(s) && RAILW.test(s)) { const t = D.town[T.town[0]], n = townNm(t); return ans(nearView(D, n, nearDevOf(t, [], D.rail), "rail", info, `${n} 중심에서 5km 안`), { k: "town", is: T.town }, "sum"); }
      if (T.town.length === 1 && /gtx|지하철|철도|전철|노선/i.test(s)) { const t = D.town[T.town[0]], n = townNm(t); return ans(nearView(D, n, nearDevOf(t, [], D.rail), "rail", info, `${n} 중심에서 5km 안`), { k: "town", is: T.town }, "sum"); }
      const f = focOf(s, true) ?? (nameOnly && was ? was.f : "sum");
      return ans(townView(D, T.town, T.also, f, [...info, ...x0], e), { k: "town", is: T.town }, f);
    }
    // '철산한신 근처에 GTX 들어와?'
    if (e.ix && /근처|주변|인근|부근|옆|가까/.test(s)) { const n = nameIn(T.rest.replace(/(가까|지나|거쳐|통과|정차)[가-힣]*/g, " ")).replace(/(은|는|이|가|에|의|도)$/, ""); if (keyOf(n).length > 2 && isName(n, e.ix)) return { apt: n, w: "rail" }; }
    // 노선
    if (!q && !nameOnly) return null;
    const g = rg(), f0 = focOf(s, false), f = f0 ?? (nameOnly && was && was.c.k === "rail" ? was.f : g.r || /지나|들어오|들어서/.test(s) ? "pass" : "sum");
    if (GDEV.test(s) && /호재/.test(s) && !f0 && !ban && g.r) return ans(areaView(D, { ...g.r, w: "rail" }, info), { k: "area", ...g.r, w: "rail" }, "sum");
    // 'GTX 김포에 들어와?'처럼 구·시를 함께 물으면 지나는지
    const reg = g.r && !/언제/.test(s) ? g.r : null;
    return ans(railView(D, T.rail, f, [...info, ...x0], reg, s), { k: "rail", is: T.rail }, f);
  }

  // 3) 앞 답에 이어서
  if (was && short && !soft) {
    const c = was.c, gx = c.k === "rail" && c.is.some((i) => /^GTX/.test(D.rail[i].n)), m = gx ? bare.match(/^([abc]|에이|비|씨)\s*(노선|선)?\s*(은|는|도|만)?(요)?(\s*(언제|역|어디|어떻게|어때|몇|뭐|개통|완공|착공|공사|단계|자세히|알려|보여)[가-힣\s]*)?\s*[?？!.]*$/i) : null;
    if (m) { const L = ({ 에이: "A", 비: "B", 씨: "C" } as Record<string, string>)[m[1]] ?? m[1].toUpperCase(), i = railAt(D, `GTX-${L}`), f0 = focOf(s, false), f = f0 === "pass" && was.f === "stn" && !/지나|거쳐|구간/.test(s) ? "stn" : f0 ?? was.f; if (i >= 0) return ans(railView(D, [i], f, info, null, s), { k: "rail", is: [i] }, f); }
    const g = rg(), left = nk(nameIn(s.replace(/철도|지하철|전철|교통|택지(지구)?|신도시|정차|노선별|출처|근거|공식|자료|지도|개통|착공|완공|준공|입주|공사|단계|진행[가-힣]*|상황|현황|세대[가-힣]*|가구|호수|인구|면적|규모|크기|위치|지나[가-힣]*|거쳐[가-힣]*|경유|구간|노선도?|시기|목표|정거장|역[가-힣]*|별|보기|됐[가-힣]*|돼|되[가-힣]*|끝나[가-힣]*|뚫[가-힣]*|확정[가-힣]*|고시|들어가[가-힣]*|거야|건가요?|지어[가-힣]*|짓[가-힣]*|타[가-힣]{0,2}(?=\s|[?？]|$)|거기|여기|거긴|여긴|이건|그건|했[가-힣]*|된[가-힣]*|이름|지금|현재|아직|벌써|이제|정확히|그래서|언제쯤|어때요?|어떤가요?|이거|그거|(집|아파트|땅)\s*값[가-힣]*|오를[가-힣]*|오르[가-힣]*|떨어[가-힣]*|뛸[가-힣]*|명(이|인)?|전체|만(?=\s|$)|다시|더|다른|자세히|야|예요|에요|이야|은|는|이|가|도|을|를|에|로|서|해|하[가-힣]*/g, " ")));
    // '하남은?'
    const fr = focOf(s, c.k === "town"), sr = RAILW.test(s), st = TOWNW.test(s), sw: W | null = sr && st ? "all" : sr ? "rail" : st ? "town" : null; // 이번 말에 '노선·신도시'가 있으면 그것만
    if ((g.r || g.amb || g.sd) && !/(집|아파트|땅)\s*값/.test(s) && (!fr || (c.k === "rail" && fr === "pass")) && left.length <= (g.r?.n.length ?? 6)) {
      if (g.r && c.k === "rail" && !fr && GDEV.test(s)) return ans(areaView(D, { ...g.r, w: "all" }, info), { k: "area", ...g.r, w: "all" }, "sum");
      if (g.r && c.k === "rail") return ans(railView(D, c.is, "pass", info, g.r, s), c, "pass");
      if (g.r && c.k === "p5") return ans(p5View(D, null, "sum", info, g.r), c, "sum");
      if (g.r) { const w = sw ?? (c.k === "area" || c.k === "sido" || c.k === "apt" ? c.w : c.k === "town" || c.k === "big" ? "town" : c.k === "none" ? c.w ?? "all" : "all"); return ans(areaView(D, { ...g.r, w }, info), { k: "area", ...g.r, w }, "sum"); }
      if (g.sd && c.k === "p5") return ans(p5View(D, null, "sum", info, sdReg(D, g.sd)), c, "sum");
      if (g.sd && (c.k === "area" || c.k === "sido" || c.k === "none")) { if (c.k === "none" && c.n) { const z = regOf(`${g.sd} ${c.n}`, e).r, w1 = sw ?? c.w ?? "all"; if (z) return ans(areaView(D, { ...z, w: w1 }, info), { k: "area", ...z, w: w1 }, "sum"); } const w = sw ?? c.w ?? "all"; return ans(sidoView(D, g.sd, w, info), { k: "sido", sd: g.sd, w }, "sum"); }
      if (g.amb && c.k !== "rail") { const w = sw ?? (c.k === "area" || c.k === "sido" ? c.w : "all"); return ans(ambView(g.amb, w), { k: "none", n: g.amb.n, w }, "sum"); }
    }
    // 단지 답 뒤에 '○○은?'
    if (c.k === "apt" && !fr && !g.r && !g.sd && !g.amb && e.ix && !ent) { const n = bare.replace(/[?？!.]+$/, "").replace(/(은|는|도)(요)?$/, ""); if (keyOf(n).length > 2 && !/\s/.test(n) && isName(n, e.ix)) return { apt: n, w: c.w }; }
    const oth = s.match(/(다른|딴)\s*(노선|철도|지하철|신도시|택지|지구)/);
    if (oth && !g.r && !g.amb && !g.sd) { const w1: W = /신도시|택지|지구/.test(oth[2]) ? "town" : "rail"; return ans(sidoView(D, "수도권", w1, info), { k: "sido", sd: "수도권", w: w1 }, "sum"); }
    if (!g.r && !g.amb && !g.sd && (!left || (left.length < 8 && FOLLOW.test(s) && !(e.ix && isName(left, e.ix))))) {
      const f = focOf(s, c.k === "town" || c.k === "big") ?? (/지도|확정|확실|맞아|왜|늦|연기|지연/.test(s) || ban ? was.f : c.k === "rail" && /노선/.test(s) ? "pass" : null);
      if (c.k === "rail" && f && f !== "hh") return ans(railView(D, c.is, f, [...info, ...x0], null, ""), c, f);
      if (c.k === "town" && c.is.length === 1 && /철도|지하철|노선|교통|역/.test(s)) { const t = D.town[c.is[0]], n = townNm(t); return ans(nearView(D, n, nearDevOf(t, [], D.rail), "rail", info, `${n} 중심에서 5km 안`), c, "sum"); }
      if (c.k === "town" && f) return ans(townView(D, c.is, [], f, [...info, ...x0], e), c, f);
      if (c.k === "p5" && f) return ans(p5View(D, c.is, f, info, null), c, f);
      if (c.k === "big" && f) return ans(bigView(D, c.gen, f, info), c, f);
      if ((c.k === "area" || c.k === "sido" || c.k === "apt") && !GDEV.test(s) && /더|전체|다른/.test(s) && c.k === "area") return ans(areaView(D, c, info, 20), c, "sum");
      const w: W | null = c.k === "area" || c.k === "sido" || c.k === "apt" ? (/철도|노선|지하철|전철|교통|역|개통|착공/.test(s) ? "rail" : /택지|신도시|지구/.test(s) ? "town" : null) : null;
      if (w && c.k === "apt") return { at: c.a, w };
      if (w && c.k === "area") return ans(areaView(D, { ...c, w }, info), { ...c, w }, "sum");
      if (w && c.k === "sido") return ans(sidoView(D, c.sd, w, info), { ...c, w }, "sum");
    }
  }

  // 4) 두루 묻는 말: '광명 개발계획', '철산한신 근처 호재 있어?', '3기 신도시 언제 입주해?'
  const gen = s.match(/([1-4]|일|이|삼|사)\s*기\s*신도시/);
  if (gen && (Q.test(s) || only("[^?]{2,30}").test(bare)) && !soft) { const n = `${({ 일: 1, 이: 2, 삼: 3, 사: 4 } as Record<string, number>)[gen[1]] ?? gen[1]}기 신도시`, f = focOf(s, true) ?? "sum"; return ans(bigView(D, n, f, info), { k: "big", gen: n }, f); }
  const un0 = s.match(/(?:^|\s)([가-힣]{2,6})\s*신도시(?=(?:이랑|랑|은|는|이|가|도|에|의|에는|요|이요|야)?(?:[\s?？.!]|$))/), un = un0 && !/혁$/.test(un0[1]) && !/^(주변|근처|인근|부근|옆|어느|어떤|무슨|새로운?|신규|수도권|요즘|앞으로|가까운)(에|에는)?$/.test(un0[1]) ? un0 : null, asked = Q.test(s);
  if (/(아기|아이|애기|애|둘째|셋째|첫째|자녀|돈|문제|직장|가족|여유|사정|일|차|빚)(이|가|도)\s*((곧|새로|더|또|하나)\s*)*(생|들어)/.test(s) || !(RAILW.test(s) || TOWNW.test(s) || /개발|호재|계획|신설|뭐|뭘|뭔|무엇|(거|게|것)(?=[이은가는\s?？]|$)|연장|gtx/i.test(s))) return null;
  if (!(GDEV.test(s) || /신설\s*역/.test(s)) || (!asked && (soft || bare.length > 24 || !/(계획|호재|택지|신도시|노선|지구|철도|지하철|연장|개발|사업|소식|정보|현황|상황)\s*[.!]*$/.test(bare))) || /(호재|계획)(이|가)?\s*(많은|있는|좋은)\s*(동네|지역|곳|데|아파트|단지|집)/.test(s) || /좋아(?!지)|좋은|좋을|나아|나은|낫/.test(s) || (soft && !/(근처|주변|인근|부근|옆)|이\s*단지|아파트\s*(에|개발|호재|교통)/.test(s))) return null;
  // 역·신도시라는 낱말만으로는 약함: 새로 생기거나 계획을 묻는 말이 있어야 함
  const strong = /개발|호재|계획|예정|신설|새로|신규|앞으로|생기|생길|생겨|뚫|들어서|들어오|들어온|들어올|들어와|생긴|추가|연장|개통|새로운|새\s*(노선|지하철|철도)|택지|공공|조성|신도시.*(입주|세대|준공|완공|언제|인구|면적|단계)/.test(s);
  const w: W = /개발\s*(계획|호재|사업|예정|소식|현황|정보)|(^|\s)호재/.test(s) && !/(철도|노선|지하철|전철|교통)/.test(s) && !TOWNW.test(s) ? "all" : TOWNW.test(s) && !RAILW.test(s) ? "town" : RAILW.test(s) && !TOWNW.test(s) ? "rail" : "all";
  if (asked && !strong && !(TOWNW.test(s) && /있|알려|뭐|어디/.test(s))) return null;
  if (/(마트|병원|백화점|학원|공원|스타벅스|카페|상가|도로|고속|터널|공장|공항|쇼핑|대학|도서관)/.test(s) && !/개발|호재|노선|지하철|철도|신도시|택지/.test(s)) return null;
  const g = regOf(s, e), nm = nameIn(s), nm1 = g.r || g.sd || g.amb ? nm.split(" ").filter((x) => { const y = x.replace(/(에서는|에서|에는|에|은|는|이|가|의|도)$/, ""), h = regOf(y, e), n = h.r?.n ?? h.sd ?? h.amb?.n ?? null; return !(n != null || findRegion(y, e.P)) || (y.length > Math.max(3, n?.length ?? 0) && !!e.ix && isName(y, e.ix)); }).join(" ") : nm;
  if (!asked && !g.r && !g.sd && !g.amb && !/역/.test(nm1) && !(e.ix && isName(nm1, e.ix))) return null;
  // '의왕역 근처 개발계획': 그 역이 있는 구·시
  const sm = (!g.r && !g.sd ? nm1 : nm).match(/^([가-힣]{2,8})역(에|에서)?$/), sr = sm ? D.run.flatMap((x) => x.st).find((x) => x[0] === sm[1] || x[0] === `${sm[1]}역`) : undefined, sl = sr ? leafAt(D, sr[1], sr[2]) : -1;
  if (sm && sl >= 0 && !(e.ix && mayName(nm1, e.ix))) { const n = leafT(D, sl); return ans(areaView(D, { n, li: [sl], w }, [...info, `${sm[1]}역이 있는 ${n} 기준이에요`]), { k: "area", n, li: [sl], w }, "sum"); }
  const here = /(이|그|저)\s*(단지|아파트|집)|여기|거기/.test(s), cur = curApt(d, e, false);
  if ((here || !nk(nm1)) && !g.r && !g.sd && !g.amb && cur && (here || /근처|주변|인근/.test(s) || d.goal?.k === "apt")) return { apt: "", w };
  const k1 = keyOf(nm1.replace(/(은|는|이|가|에|의|도)$/, ""));
  if ((k1.length > 2 || (k1.length === 2 && (e.ix ? isName(k1, e.ix) : /근처|주변|인근|부근|옆/.test(s)))) && (!g.r && !g.sd && !g.amb ? true : e.ix ? isName(nm1.replace(/(은|는|이|가|에|의|도)$/, ""), e.ix) : true)) {
    if (!e.ix) return { apt: nm1, w };
    const dg = !g.r && !g.amb ? inDong(nm1.replace(/(은|는|이|가|에|의|도)$/, ""), e.ix, 50) : [], ls = [...new Set(dg.map((a) => a.li))];
    if (ls.length === 1) { const n = leafT(D, ls[0]); return ans(areaView(D, { n, li: ls, w }, [...info, `${nm1.replace(/(은|는|이|가|에|의|도)$/, "")}${josa(nm1, "이", "가")} 있는 ${n} 기준이에요`]), { k: "area", n, li: ls, w }, "sum"); }
    if (!un) return { apt: nm1, w };
  }
  if (g.r) return ans(areaView(D, { ...g.r, w }, info), { k: "area", ...g.r, w }, "sum");
  if (g.amb) return ans(ambView(g.amb, w), { k: "none", n: g.amb.n, w }, "sum");
  if (g.sd) return ans(sidoView(D, g.sd, w, info), { k: "sido", sd: g.sd, w }, "sum");
  // '다산신도시': 이름이 그 말로 시작하는 지구들(다산진건·다산지금)
  if (un) { const xs = D.town.flatMap((t, i) => (t.n.split(/[\s(]+/).some((x) => nk(x).startsWith(un[1]) && nk(x).length > un[1].length) && /공공주택지구|택지|도시개발|신도시/.test(t.n) ? [i] : [])); if (xs.length > 1 && xs.length < 7 && new Set(xs.map((i) => leafAt(D, D.town[i].lat, D.town[i].lng))).size === 1) { const f = focOf(s, true) ?? "sum"; return ans(townView(D, xs, [], f, [...info, ...x0], e), { k: "town", is: xs }, f); } }
  if (un && TQ.test(s.replace("신도시", ""))) return ans({ t: `${un[1]} 신도시는 앱의 택지 자료에 없어요`, info, btns: [b("3기 신도시", "3기 신도시 언제 입주해?"), MAP] }, { k: "none" }, "sum");
  if (/수도권/.test(s)) return ans(sidoView(D, "수도권", w, info), { k: "sido", sd: "수도권", w }, "sum");
  if (nk(nm1).length > 6) return null;
  return ans({ t: "어느 구·시나 노선이 궁금해요?", info, btns: [b("GTX", "GTX 언제 개통해?"), b("5차 철도망(안)", "5차 철도망에 뭐 들어가?"), { t: "개발계획 켜기", nav: "dev" }] }, { k: "none", w }, "sum");
}
const ambView = (a: { n: string; sd: string[] }, w: W): View => ({ t: `${a.n}${josa(a.n, "은", "는")} 여러 곳에 있어요. 어디예요?`, btns: a.sd.slice(0, 6).map((x) => b(`${x} ${a.n}`, `${x} ${a.n} ${w === "rail" ? "철도 계획" : w === "town" ? "택지 계획" : "개발계획"}`)) });

/** 못 읽었어도 밖(외부 AI)으로 보내지 않을 말 */
export const DEVW = /개통|착공|예정역|철도망|(노선|지하철|철도|전철|트램|신도시|동네에?\s*뭐|여기\s*뭐)[^?]*(뚫리|뚫려|생겨|생기|생길|들어서|들어오|들어와)/;
/** 이 말을 읽는 데 단지 이름 자료가 필요한가. 이 문답이 답할 말이 아니면 null */
export function devWantsIx(d: Dlg, s: string, e: Env): boolean | null { const r = devTurn(d, s, e); if (!r || "say" in r) return null; if ("apt" in r) return !!r.apt && !e.ix;
  // 택지 이름 말고 모르는 낱말이 남으면 단지 이름일 수 있음('고덕국제신도시 포레스트자이 입주 언제야')
  return !e.ix && !!e.dev && "dv" in r && (r.dv.c.k !== "rail" || /근처|주변|인근|부근|옆|가까/.test(s)) && nameIn(s).split(" ").some((x) => nk(x).length > 3 && !names(e.dev!, `${x}지구`).town.length && !/신도시|지구|택지|세대|준공|입주|인구|면적|철도|3기|5차/.test(x)); }
/** 이 문답의 말이면 다음 단계, 아니면 null. find 집 찾기로 넘김(외부 AI로 보내지 않는 길) */
export function devStep(d0: Dlg, s: string, e: Env, h: Help, find: (d: Dlg, s: string) => Step): Step | null {
  const r = devTurn(d0, s, e); if (!r) return null;
  const d: Dlg = { ...d0, dv: undefined, as: askOff(d0.as), ask: null, todo: [], left: "", plus: 0, info: [], ap: { ...d0.ap, seen: e.view?.i ?? null } };
  if ("stop" in r) return { d, out: { k: "txt", t: STOP_T } };
  if ("say" in r) { const x = find(d, r.say); if (r.info && "info" in x.out && x.out.k !== "txt") x.out = { ...x.out, info: [r.info, ...(x.out.info ?? [])] } as Step["out"]; return x; }
  if ("apt" in r || "at" in r) {
    const at = "at" in r ? r.at : curApt(d0, e, false), go = (x: Step): Step => ({ ...x, d: { ...x.d, dv: x.out.k === "dev" ? { c: { k: "apt", a: x.out.a, w: r.w }, f: "sum" } : undefined } });
    if (!("apt" in r) || !r.apt) return at ? go({ d: { ...d, goal: { k: "apt" }, ap: { ...d.ap, cur: at } }, out: { k: "dev", a: at, w: r.w } }) : null;
    // 이름 찾기·되묻기는 단지 대화(aptDlg.ts)와 같은 길: '○○ 전세 위험해?'로 단지를 정한 뒤 여기 답으로 바꿈
    const x = aptStep({ ...d, goal: null }, `${r.apt} 전세 위험해?`, e, h);
    if (!x || !("out" in x)) return null;
    if (x.out.k === "jeo") return go({ d: { ...x.d, goal: { k: "apt" } }, out: { k: "dev", a: x.out.as[0], w: r.w } });
    if (x.d.ask?.k === "apt") return { ...x, d: { ...x.d, ask: { ...x.d.ask, x: { ...x.d.ask.x, to: "dev", w1: r.w } } } };
    return x;
  }
  return { d: { ...d, dv: r.dv }, out: { k: "ask", v: r.v } };
}
