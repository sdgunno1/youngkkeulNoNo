// AI 대화의 구·시 급지·토지거래허가구역 답(순수 함수, 외부 AI 없음). 급지 기준은 grade.ts, 허가구역 목록·기간은 policy.ts만 쓴다
// - 급지는 이 앱의 기준이라고 늘 밝히고, 앞으로 바뀔지는 말하지 않는다
// - 허가구역이 아닌 곳도 개발 예정지처럼 일부 땅만 묶인 곳이 있을 수 있어 '확인' 안내를 붙인다
// 점검: ask.check.ts
import { ymd, type AskLeaf, type View } from "./aplAns";
import type { Row } from "./aptAns";
import { josa } from "./aptName";
import { CUTS, TOP4_N } from "./grade";
import { guT, isReg, regAns } from "./jeoDlg";
import { SRC, permitOf } from "./policy";
import { eokM } from "./util";

/** reg 규제지역 · per 토지거래허가구역 · gr 급지 */
export type AreaK = "reg" | "per" | "gr";
type Btns = View["btns"];
const one = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
const nav = (L: AskLeaf[], i: number): Btns[number] => ({ t: `${L[i].f} 보기`, nav: "leaf", li: i });
const allOf = (li: number[] | null, L: AskLeaf[]) => li ?? L.map((_x, i) => i);
/** 모두 한 시의 구면 '구', 아니면 '지역' */
const unit = (L: AskLeaf[], li: number[]) => (new Set(li.map((i) => (L[i].f.includes(" ") ? L[i].f.split(" ")[0] : i))).size === 1 ? "구" : "지역");
/** 시 이름을 말했으면 구 이름만(수원 → 장안구) */
const short = (rn: string, L: AskLeaf[], i: number) => { const f = L[i].f, [c, g] = f.split(" "); return g && rn && c.startsWith(rn.replace(/시$/, "")) ? g : f; };

// ── 말 읽기 ──
export const PER_RE = /토지\s*거래\s*허가|토허(\s*(구역|제|지역))?(?![가-힣]*\s*동)/;
/** 집을 찾는 말이 아니고 허가구역을 묻는 말 */
export const isPer = (s: string) => PER_RE.test(s) && !/찾아|추천|매물|\d\s*억|아닌\s*(곳|데|동네|아파트|단지)|빼고|제외/.test(s);
const GR_NO = /찾|추천|매물|\d\s*억|이하|이내|미만|중에|중에서|가운데|싼|싸|비싼|제일|높은|낮은|청약|전세|대출/;
/** 앞날을 묻는 말: 지금 급지만 알려 주고 바뀔지는 답하지 않음 */
const GR_NEXT = /될까|되나|될\s*수|오를|오르|올라|내릴|떨어|전망|앞으로|미래|나중|언제/;
const GR_WAS = /(19|20)\d\d\s*년|예전|옛날|과거|작년|재작년|\d+\s*년\s*전|였|었|흐름|변화|바뀐|바뀌/;
/** 급지를 묻는 말('과천은 몇 급지야?'·'분당 급지 알려줘'·'경기 2급지 어디야?'). 급지의 뜻·기준과 집 찾는 말은 아님 */
export function isGr(s: string): boolean {
  if (!/급지/.test(s) || GR_NO.test(s)) return false;
  if (/^\s*(이\s*앱(의|에서)?\s*)?급지/.test(s) && !/비교/.test(s)) return false;
  if (/^\s*1\s*급지[^\d]*(기준|어디|어느)/.test(s) || /급지\S*\s*((나누는|정하는|나눈)\s*)?기준/.test(s)) return false;
  return /몇\s*급지/.test(s) || GR_WAS.test(s) || GR_NEXT.test(s) || /급지\s*(이?야|이?에요|예요|이?지|이?죠|인가|인지|인데|입니까|맞|아니|은|는|이|가|을|를|도|로|좀|알려|보여|확인|비교|차이|어때|어떻게|어떤|뭐|뭔|왜|어디|어느|목록|몇|얼마|지역|동네|구)?[가-힣\s]*[?？!.~]*\s*$/.test(s);
}
export const areaK = (s: string): AreaK | null => (isReg(s) ? "reg" : isPer(s) ? "per" : isGr(s) ? "gr" : null);

// ── 급지 ──
const eokW = CUTS.map((v) => `${v / 1e4}억`);
/** 급지의 가격 구간 글 */
const band = (g: number) => (g === 2 ? `${eokW[0]} 원 이상` : g === 5 ? `${eokW[2]} 원 미만` : `${eokW[g - 2]} 원 이상 ${eokW[g - 3]} 원 미만`);
const OWN = "이 앱의 기준이고 공식 등급은 아니에요";
const G_ASK: View = { t: "어느 구·시의 급지를 볼까요?", p: ["급지는 구·시마다 나눠요. 과천, 성남 분당구처럼 말해 주세요."], btns: ["과천", "분당", "마포"].map((x) => ({ t: x, say: `${x} 몇 급지야?` })) };
const gT = (l: AskLeaf) => (l.g ? `${l.g}급지` : "거래 적음"), pT = (l: AskLeaf) => (l.p84 ? `84㎡ ${eokM(l.p84)}` : undefined);
function grAns(s: string, li: number[] | null, rn: string, L: AskLeaf[]): View {
  if (GR_NEXT.test(s) && !GR_WAS.test(s)) { const v = grAns("", li, rn, L); return { ...v, p: ["앞으로 급지가 바뀔지는 답하지 않아요. 지금 급지만 보여 드려요.", ...(v.p ?? [])] }; }
  const rule: Btns[number] = { t: "급지 기준", say: "급지 기준이 뭐야?" };
  if (GR_WAS.test(s)) return { t: "예전 급지는 '급지 흐름'에서 볼 수 있어요", p: ["지도 오른쪽 '급지 흐름'을 누르고 연도를 움직이면 2006년부터 바뀐 모습이 나와요."], btns: li?.length === 1 ? [{ t: "지금 급지", say: `${L[li[0]].f} 몇 급지야?` }, nav(L, li[0])] : [rule] };
  // '2급지 어디야?'·'경기 3급지 어디?'
  const n = s.match(/([1-5])\s*급지/), k = n && /어디|어느|목록|지역|동네|몇\s*(곳|군데)|뭐뭐/.test(s) && (!li || li.length > 1) ? +n[1] : 0;
  if (k) {
    const r = allOf(li, L).filter((i) => L[i].g === k), w = rn ? `${rn}에서 ` : "";
    if (!r.length) return { t: `${rn}에는 ${k}급지가 없어요`, btns: [rule], note: OWN };
    const by = new Map<string, number[]>(); for (const i of r) by.set(L[i].s, [...(by.get(L[i].s) ?? []), i]);
    return { t: `${w}${k}급지는 ${r.length}곳이에요`, ...(r.length <= 40 ? { rows: [...by].map(([x, is]) => one(`${x} ${is.length}곳`, guT(is.map((i) => L[i].f)))) } : {}), p: [k === 1 ? `${TOP4_N}가 1급지예요.` : `84㎡ 실거래 중위가가 ${band(k)}인 곳이에요.`], btns: [rule], note: OWN };
  }
  if (!li) return G_ASK;
  if (li.length === 1) {
    const l = L[li[0]], f = l.f;
    if (!l.g) return { t: `${f}${josa(f, "은", "는")} 84㎡ 거래가 적어 급지를 매기지 않았어요`, btns: [nav(L, li[0]), rule], note: OWN };
    return { t: `${f}${josa(f, "은", "는")} ${l.g}급지예요`, ...(l.p84 ? { rows: [one("84㎡ 실거래 중위가", eokM(l.p84))] } : {}), p: [l.g === 1 ? `${TOP4_N}는 가격과 상관없이 1급지로 둬요.` : `84㎡ 중위가가 ${band(l.g)}이면 ${l.g}급지예요.`], btns: [nav(L, li[0]), rule], note: OWN };
  }
  if (li.length <= 6) {
    const gs = [...new Set(li.map((i) => L[i].g || 0))];
    return { t: gs.length === 1 && gs[0] ? `${rn}${josa(rn, "은", "는")} 모두 ${gs[0]}급지예요` : `${rn}${josa(rn, "은", "는")} ${unit(L, li)}마다 급지가 달라요`, rows: [...li].sort((a, b) => (L[a].g || 9) - (L[b].g || 9) || (L[b].p84 ?? 0) - (L[a].p84 ?? 0)).map((i) => one(short(rn, L, i), gT(L[i]), pT(L[i]))), btns: [rule], note: OWN };
  }
  const rows: Row[] = []; for (let g = 1; g <= 5; g++) { const r = li.filter((i) => L[i].g === g); if (r.length) rows.push(one(`${g}급지 ${r.length}곳`, r.length > 25 ? band(g) : guT(r.map((i) => L[i].f)))); }
  return { t: `${rn} ${li.length}곳의 급지예요`, rows, btns: [rule], note: OWN };
}

// ── 토지거래허가구역 ──
export const PER_DO = "계약하기 전에 시·군·구청 허가를 받아야 하고, 산 뒤 2년은 직접 살아야 해요.", PER_EX = "대지 지분이 작은 집이나 세입자가 있는 집은 예외가 있을 수 있어요. 계약 전에 시·군·구청에 확인해 주세요.";
const PER_NO = "개발 예정지처럼 일부 땅만 따로 묶인 곳은 있을 수 있어요. 계약 전에 시·군·구청에 확인해 주세요.";
const endT = (x: { until: string; end: boolean }) => (x.end ? `${ymd(x.until)}에 끝남, 연장 확인 필요` : `${ymd(x.until)}까지`);
function perAns(li: number[] | null, rn: string, L: AskLeaf[], d: string): View {
  const at = (i: number) => permitOf(L[i].s, L[i].f, d), src: Btns = [{ t: "출처", url: SRC.per.url }], kind = (a: boolean) => (a ? "아파트만" : "아파트");
  if (li?.length === 1) {
    const i = li[0], f = L[i].f, x = at(i);
    if (!x) return { t: `${f}${josa(f, "은", "는")} 아파트 토지거래허가구역이 아니에요`, p: [PER_NO], btns: [nav(L, i), ...src] };
    return { t: `${f}${josa(f, "은", "는")} 토지거래허가구역이에요(${endT(x)})`, p: [`${x.apt ? "아파트만 해당돼요." : "아파트와, 아파트가 있는 단지의 연립·다세대가 해당돼요."} ${PER_DO}`, PER_EX], btns: [nav(L, i), { t: "출처", url: SRC[x.src].url }] };
  }
  const all = allOf(li, L), r = all.filter((i) => at(i));
  if (li && li.length <= 6) return { t: `${rn}${josa(rn, "은", "는")} ${r.length === li.length ? "모두 토지거래허가구역이에요" : r.length ? `${unit(L, li)}마다 달라요` : "아파트 토지거래허가구역이 아니에요"}`, rows: li.map((i) => { const x = at(i); return one(short(rn, L, i), x ? "허가구역" : "아님", x ? endT(x) : undefined); }), p: [r.length ? PER_DO : PER_NO], btns: src };
  if (!r.length) return { t: `${rn}에는 아파트 토지거래허가구역이 없어요`, p: [PER_NO], btns: src };
  const by = new Map<string, number[]>(); for (const i of r) { const x = at(i)!, k = `${L[i].s}|${x.until}|${x.apt ? 1 : 0}`; by.set(k, [...(by.get(k) ?? []), i]); }
  const n = (s: string) => L.filter((l) => l.s === s).length, sds = [...new Set(r.map((i) => L[i].s))].map((s) => { const c = r.filter((i) => L[i].s === s).length; return c === n(s) ? `${s} 전체` : `${s} ${c}곳`; });
  const rows = [...by].map(([k, is]) => { const [s, , a] = k.split("|"); return one(`${s} ${is.length}곳`, is.length === n(s) ? "모든 구" : guT(is.map((i) => L[i].f)), `${kind(a === "1")} · ${endT(at(is[0])!)}`); });
  return { t: li ? `${rn}${josa(rn, "은", "는")} ${r.length === li.length ? "모두 토지거래허가구역이에요" : `${r.length}곳이 토지거래허가구역이에요`}` : `아파트 토지거래허가구역은 ${sds.join(", ")}이에요`, rows, p: [PER_DO, PER_EX], btns: src };
}

/** s: 한 말, li: 말한 구·시(없으면 전체), rn: 말한 이름 */
export const areaAns = (k: AreaK, s: string, li: number[] | null, rn: string, L: AskLeaf[], d: string): View => (k === "reg" ? regAns(li, rn, L, d) : k === "per" ? perAns(li, rn, L, d) : grAns(s, li, rn, L));
