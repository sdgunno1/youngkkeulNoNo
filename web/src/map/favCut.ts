// 관심단지 말의 조건(순수 함수): 빼는 말('강남 아닌 거'·'은마 빼고'·'신축 말고')과 방향이 있는 조건('10년 넘은 거'·'1500세대 이하')을 거르는 값으로 바꿈
// - 숫자에 붙은 빼는 말은 neg.ts flip이 먼저 바꿔 놓음('20억 넘는 거 빼고' → '20억 이하'). 여기서는 이름·지역·낱말만 봄
// - 무엇을 빼라는지 모르면 ask로 돌려줌: 반대로 답하지 않게 favDlg.ts가 되물음
import { readSay } from "./say";
import { SIDO_OF } from "./sido";
import { dist } from "./util";
import { alts, known } from "./aptDlg";
import type { AptRef } from "./aptName";
import type { Places } from "./ai";
import type { Env } from "./dlg";

/** 지역 하나. li 구·시 번호 · u 동 이름 */
export interface Area { li?: number[]; u?: string }
/** n·on 이 지역(동)만 · x·no 이 지역은 뺌 */
export interface Rn { n?: string; on?: Area[]; x?: string; no?: Area[] }
export const inRn = (r: Rn | null | undefined, f: AptRef): boolean => { const at = (a: Area) => (!a.li || a.li.includes(f.li)) && (!a.u || a.u === f.u); return !r || ((!r.on || r.on.some(at)) && !(r.no ?? []).some(at)); };
/** 숫자 조건. up 이상(없으면 이하) · ex 그 값은 빼고(초과·미만) */
export interface Lim { f: "age" | "hh" | "jr" | "stn" | "sch" | "park"; v: number; up?: boolean; ex?: boolean }
export const limOk = (l: Lim, v: number): boolean => (l.up ? (l.ex ? v > l.v : v >= l.v) : l.ex ? v < l.v : v <= l.v);
/** [이어 쓸 때, 단지 앞에서] '10년 이하' · '10년 이하인' */
export function limT(l: Lim): [string, string] {
  const b = l.f === "age" ? `${l.v}년` : l.f === "hh" ? `${l.v.toLocaleString()}세대` : l.f === "jr" ? `전세가율 ${l.v}%` : l.f === "park" ? `세대당 주차 ${l.v}대` : `${l.f === "stn" ? "역" : "초등학교"}에서 ${dist(l.v)}`, two = (t: string): [string, string] => [t, t];
  if (l.f === "stn" || l.f === "sch") return l.up ? two(`${b} 넘는`) : [`${b} 안`, `${b} 안에 있는`];
  if (l.ex) return l.up ? two(`${b} 넘${l.f === "age" ? "은" : "는"}`) : [`${b} 미만`, `${b} 미만인`];
  return l.up ? [`${b} 이상`, `${b} 이상인`] : [`${b} 이하`, `${b} 이하인`];
}

// ── 한 가지 꼴로 ──
const NU = String.raw`(\d\s*(?:억(?:\s*\d+(?:\.\d+)?\s*[천백]?만?)?|천만?|만|원|년\s*차?|분|시간(?:\s*반)?|(?:천|백)?\s*세대|%|프로|퍼센트|km|m|미터|킬로|키로)(?:\s*원)?)\s*(?:이|가|을|를|은|는|도)?\s*`;
const PLAIN: [RegExp, string][] = [
  [new RegExp(NU + String.raw`안에\s*(?:가는|드는|들어오는|도착하는|다니는|갈\s*수\s*있는)`, "g"), "$1 이내"],
  [new RegExp(NU + String.raw`(?:안\s*넘(?:는|은|게|어가는)|넘지\s*않[가-힣]*|초과하지\s*않[가-힣]*)`, "g"), "$1 이하"],
  [new RegExp(NU + String.raw`(?:(?:안|못)\s*(?:되는|된|미치는|차는)|덜\s*(?:된|걸리는)|밑도는|보다\s*(?:더\s*)?(?:싼|저렴한|낮은|작은|적은|가까운|짧은|새|최신|최근)(?=\s|$))`, "g"), "$1 미만"],
  [new RegExp(NU + String.raw`(?:넘(?:는|은|게|어가는|어서는)|초과(?:하는|한|인)|보다\s*(?:더\s*)?(?:비싼|높은|큰|많은|먼|긴|오래\s*된|오래\s*걸리는))`, "g"), "$1 초과"],
  [/(예산|형편|한도)\s*(?:을|를|에|은|는)?\s*(?:안\s*넘[는은]|넘지\s*않[는은]|안\s*벗어나는|초과하지\s*않는)/g, "$1에 맞는"],
  [/안\s*비싼|비싸지\s*(?:는\s*|도\s*)?않(?:은|고)/g, "싼"], [/안\s*싼|싸지\s*(?:는\s*|도\s*)?않(?:은|고)/g, "비싼"],
  [/안\s*오래\s*된|오래\s*안\s*된|오래\s*되지\s*(?:는\s*)?않(?:은|고)|안\s*낡은|낡지\s*않은/g, "연식 최신순"],
  [/안\s*먼(?=\s)|멀지\s*(?:는\s*)?않(?:은|고)/g, "가까운"], [/안\s*가까운|가깝지\s*(?:는\s*)?않(?:은|고)/g, "먼"], [/안\s*높은|높지\s*않은/g, "낮은"], [/안\s*낮은|낮지\s*않은/g, "높은"], [/안\s*많은|많지\s*않은/g, "적은"], [/안\s*적은|적지\s*않은/g, "많은"],
];
/** 숫자 조건 뒤의 싫다는 말('20억 이하는 안 돼'·'10년 이내인 건 됐고'). '안 되겠지'·'힘들지'는 찾기 어렵겠다는 말일 수 있어 두고 물어봄(topicOf) */
const R_SOFT = new RegExp(String.raw`(\d\s*(?:억(?:\s*\d+(?:\.\d+)?\s*[천백]?만?)?|천만?|만|원|년\s*차?|분|시간(?:\s*반)?|(?:천|백)?\s*세대|%|프로|퍼센트|km|m|미터|킬로)\s*(?:이하|이내|미만|안쪽|밑|이상|초과))(?:인|의|짜리)?(?:\s*(?:거|것|건|곳|데|집|단지|아파트|애들?)(?:들)?)?(?:은|는|이|가|도)?\s*(?:다\s*)?(?:됐고[요는]?|안\s*(?:돼|됨|되고)[요]?|버리고|버려|접고|아웃|포기|사양|노)(?=\s*(?:[.,!~]|$)|\s)`, "g");
/** 이어 말한 조건의 이음말 */
const JOIN = /([^\s,]*?[가-힣A-Za-z\d%])(이랑|랑|하고|와|과)\s+/g, JOINW = /^(비교|정렬|확인|포함|추가|생각|참고|저장|제외|대신|그리|하|보|효|결|성|초|사)$/, JOINC = /((?:거|것|곳|데)(?:들)?)\s*,\s*(?=[^,]*(?:거|것|건|곳|데)(?:들)?(?:은|는|을|를|도|이|가)?\s*$)/g;
const R_NUMD = /\d\s*(?:억|천|만|년|분|시간|세대|%|프로|퍼센트|km|m|미터|킬로)[가-힣\s]{0,6}?(?:이하|이내|미만|이상|초과|넘|안\s|안쪽|밑|까지|되는)/;
/** '강남이랑 20억 넘는 거 빼고' → '강남 빼고 20억 넘는 거 빼고'(neg.ts는 빼는 말 바로 앞의 숫자만 봄) */
function split(s: string, e: Env): string {
  let out = "", p = 0;
  const isN = (t: string) => { const w = t.trim().split(/\s+/).pop()!.replace(/(아파트|단지)$/, ""); return w.length > 1 && (e.fav ?? []).some((f) => f.n.replace(/\s/g, "").includes(w)) && !areaOf(w, e); };
  /** 쉼표: '…거, …거'이거나 한쪽이 단지 이름이면 둘 다 뺌 */
  const comma = (g: string) => g.replace(JOINC, "$1 빼고 ").split(",").reduce((a, b) => (isN(a) || isN(b) ? `${a} 빼고 ${b}` : `${a},${b}`));
  for (const m of s.matchAll(XR)) { const at = m.index!, g = s.slice(p, at); if (at < p) continue; out += (R_NUMD.test(g) ? comma(g.replace(JOIN, (x, w) => (JOINW.test(w) ? x : `${w} 빼고 `))) : g) + m[0]; p = at + m[0].length; }
  return out + s.slice(p);
}
/** '20억보다 비싼' → '20억 초과' · '10년 안 된' → '10년 미만' · '안 비싼' → '싼' */
export const plain = (s: string, e: Env): string => split(PLAIN.reduce((x, [re, t]) => x.replace(re, t), s).replace(R_SOFT, "$1 빼고"), e);

// ── 방향이 있는 숫자 ──
/** 수 뒤의 방향 [이하, 미만, 초과, 이상] */
const D4 = String.raw`(?:\s*(?:된|짜리|정도|쯤|거리))?(?:\s*(?:이(?![하상내전후])|가|을|를|은|는|도))?\s*(?:(이하|이내|까지|안쪽|안에|안(?!\s*[되된돼넘차])(?=\s|$|인|의|으로)|아래|밑|내(?=\s|$|인|의))|(미만)|(초과)|(이상|부터|위))?(?:인데|이면서|이고|인|의|만|짜리)?`;
const dir = (a: (string | undefined)[]): { up?: boolean; ex?: boolean } | null => (a[0] ? {} : a[1] ? { ex: true } : a[2] ? { up: true, ex: true } : a[3] ? { up: true } : null);
const KN: Record<string, number> = { 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const R_YR = /((?:19|20)\d{2})\s*년(?:식|도)?(?:에)?\s*(이후|부터|이전|전(?=\s|$|에)|까지|초과|미만)(?:에)?(?:\s*(?:지은|지어진|준공|입주|완공)[가-힣]*)?/g, R_AGE = new RegExp(String.raw`(\d{1,2})\s*년\s*(?:차|식)?${D4}`, "g"), R_HH = new RegExp(String.raw`(\d{1,5}|[이삼사오육칠팔구]?(?=\s*[천백]\s*세대))\s*(천|백)?\s*세대(?:수)?${D4}`, "g"), R_JR = new RegExp(String.raw`(?:전세\s*(?:가율|비율)\s*(?:이|은|가)?\s*)?(\d{1,3})\s*(?:%|프로|퍼센트)${D4}`, "g");
const R_KM = new RegExp(String.raw`(초등학교|초등|학교|(?:^|\s)(?:지하철\s*역?|전철역?|역세권|역))\s*(?:까지|에서|이|은|가|의|에)?\s*(?:거리\s*(?:가|는)?\s*)?(\d+(?:\.\d+)?)\s*(km|킬로미터|킬로|키로|m|미터)${D4}`, "gi"), R_WALK = new RegExp(String.raw`(?:(?:^|\s)(?:지하철\s*)?역\s*(?:까지|에서|이|은)?\s*)?(?:도보|걸어서?)\s*(?:로\s*)?(\d{1,2})\s*분${D4}`, "g"), R_PARK = new RegExp(String.raw`(?:주차|세대\s*당)[가-힣\s]{0,8}(\d(?:\.\d+)?)\s*대${D4}`, "g");
/** 출퇴근 분의 방향 */
const R_MIN = new RegExp(String.raw`(?:\d+|한|두|세)\s*(?:시간(?:\s*반|\s*\d+\s*분)?|분)(?:\s*(?:걸리는|거리))?${D4}`);
export const minDir = (t: string) => { const m = t.match(R_MIN); return m ? dir(m.slice(1, 5)) : null; };
/** 글 속 숫자 조건. t는 읽은 자리를 비운 글 · y 올해 */
export function limsOf(t: string, y: number, P: Places): { lim: Lim[]; t: string } {
  const lim: Lim[] = [];
  let w = t;
  const take = (re: RegExp, f: (a: string[]) => Lim | null) => { w = w.replace(re, (...a) => { const l = f(a as string[]); if (!l || !(l.v > 0)) return a[0]; lim.push(l); return " ".repeat(a[0].length); }); };
  // '2015년 이후' = 올해 − 2015 + 1년차까지
  take(R_YR, (a) => { const v = y - +a[1] + 1, up = /이전|전|까지|미만/.test(a[2]); return { f: "age", v, ...(up ? { up } : {}), ...(/초과|미만|^전/.test(a[2]) ? { ex: true } : {}) }; });
  take(R_AGE, (a) => { const g = dir(a.slice(2, 6)); return g && { f: "age", v: +a[1], ...g }; });
  take(R_HH, (a) => ({ f: "hh", v: (a[1] ? +a[1] || KN[a[1]] : 1) * (a[2] === "천" ? 1000 : a[2] === "백" ? 100 : 1), ...(dir(a.slice(3, 7)) ?? { up: true }) }));
  if (/전세\s*(가율|비율)/.test(t)) take(R_JR, (a) => ({ f: "jr", v: +a[1], ...dir(a.slice(2, 6)) }));
  take(R_KM, (a) => ({ f: /학교|초등/.test(a[1]) ? "sch" : "stn", v: /^(km|킬|키)/i.test(a[3]) ? +a[2] : +a[2] / 1000, ...dir(a.slice(4, 8)) }));
  take(R_WALK, (a) => { const c = readSay(`역 도보 ${a[1]}분`, P).chips.find((x) => x.t === "stn") as { v: number } | undefined; return c ? { f: "stn", v: c.v, ...dir(a.slice(2, 6)) } : null; });
  take(R_PARK, (a) => ({ f: "park", v: +a[1], ...(dir(a.slice(2, 6)) ?? { up: true }) }));
  return { lim, t: w };
}
/** 숫자 없이 말한 조건('신축'·'대단지'·'역세권'·'초품아'). 값은 집 찾기 조건과 같음(say.ts) */
export const KW = /준\s*신축|신축|새\s*아파트|대단지|초?역세권|초품아|초세권/, KWG = new RegExp(`(?:${KW.source})(?:이면서|인데|이고|인|은|는|이|가|만|도|아파트|단지)?`, "g");
export const kwLim = (w: string, P: Places): Lim | null => { const c = readSay(w, P).chips.find((x) => /^(age|hh|stn|sch)$/.test(x.t)) as { t: Lim["f"]; v: number } | undefined; return c ? { f: c.t, v: c.v, ...(c.t === "hh" ? { up: true } : {}) } : null; };

// ── 지역 ──
const CAP = /^(서울|경기|인천)$/;
/** 지역 낱말('강남'·'철산동'·'서울'·'수도권'). raw 끝말이 없는 그대로만 */
export function areaOf(w: string, e: Env, raw = false): { n: string; a: Area } | null {
  const of = (f: (l: Places["lv"][number]) => boolean) => e.P.lv.filter(f).map((l) => l[0]), fav = e.fav ?? [], cut = (x: string) => x.replace(/^(.{2,})(시|구|군)$/, "$1");
  for (const y0 of raw ? [w] : [...alts(w), ...alts(w.replace(/인$/, ""))]) {
    const y = y0.replace(/^(.{2,})(쪽|권|지역)$/, (m, a, b) => (b === "권" && a === "수도" ? m : a));
    if (y.length < 2 || /\d/.test(y)) continue;
    if (y === "수도권") return { n: y, a: { li: of((l) => CAP.test(l[1])) } };
    if (y === "지방" || y === "비수도권") return { n: y, a: { li: of((l) => !CAP.test(l[1])) } };
    if (y in SIDO_OF) { const s = SIDO_OF[y as keyof typeof SIDO_OF]; return { n: /^광주/.test(y) ? "광주" : s, a: { li: of((l) => l[1] === s || (/^광주/.test(y) && l[2] === "광주시")) } }; }
    const r = readSay(y, e.P), c = r.chips.find((x) => x.t === "region") as { v: string; li: number[] } | undefined;
    if (c && (!raw || c.v.includes(y))) return { n: c.v, a: { li: c.li } };
    // 여러 시·도에 있는 이름('중구')은 담은 단지가 있는 곳으로
    const own = fav.filter((f) => f.f.split(" ").some((x) => x === y || cut(x) === y)); if (own.length) return { n: own[0].f.split(" ").find((x) => x === y || cut(x) === y)!, a: { li: [...new Set(own.map((f) => f.li))] } };
    const u = dongOf(y, e); if (u) return { n: u, a: { u } };
    if (r.amb) return { n: r.amb.n, a: { li: of((l) => l[2] === y || cut(l[2]) === y) } };
    if (/^[가-힣]{2,}\d?(동|읍|면)$/.test(y) && !known(y)) return { n: y, a: { u: y } };
  }
  return null;
}
/** 담은 단지가 있는 동 이름 */
export const dongOf = (y: string, e: Env): string | undefined => (y.length < 2 ? undefined : (e.fav ?? []).find((f) => f.u === y || f.u.split(" ").some((x) => x === y || x.replace(/^(.{2,})(동|읍|면|리)$/, "$1") === y))?.u);

// ── 빼는 말 ──
/** 빼고 보자는 말 · 시키는 말 · 싫다는 말 */
const XR = new RegExp(String.raw`(빼고(?!\s*싶)[요는도]?|빼구|빼면|뺀(?=\s*(?:나머지|거|것|곳|데|단지))|제외\s*하(?:고|구|면)[요는도]?|제외한|제외(?=\s*(?:[,.!?~]|$))|말고[요는도]?|말구|아니고|아니구|아니라|아닌(?!가|지|데)|없이(?=\s|$)|(?:이\s*)?외에[는도]?(?=\s|$)|걸러\s*(?:내고|서|내\s*줘|줘|주세요)[요]?|거르[고면])|(빼\s*(?:줘|주|자|라|봐|놔)[가-힣]*|빼(?=[\s.!~]*$)|제외\s*(?:해|시켜|부탁)[가-힣]*(?:\s*(?:줘|주세요))?[가-힣]*|치워\s*(?:줘|주세요)?|제거\s*(?:해|부탁)[가-힣]*(?:\s*(?:줘|주세요))?)|(됐고[요는]?|(?:필요|관심|생각)\s*없(?!이)[가-힣]*|싫(?:어|은|다|고|음|네|거든)[가-힣]*|안\s*(?:돼|됨|되고|볼래|봐도\s*(?:돼|되))[가-힣]*|(?:패스|스킵|사양|제껴|제쳐|쳐내|버려|버리|버릴|접고|접을|아웃|포기|금지)[가-힣]*(?:\s*(?:줘|주세요))?|(?:노|그만)(?=\s*(?:[.!~,]|$))|(?:보여\s*주|보이|나오|넣|찾|추천하)지\s*(?:도\s*)?(?:마|말)[가-힣]*|별로(?:야|다|고|라|임|인데|예요)?(?=\s*(?:[.!?~,]|$)))`, "g");
/** '강남 아닌 거'의 거 */
const XT = /^\s*(?:(?:거|것|걸|건|곳|데|단지|아파트|집|매물|나머지)(?:들)?(?:만|은|는|을|를|로|으로|이|가|도)?)?(?:\s*중(?:에서는|에서|에)?)?(?=[\s.,!?~]|$)/;
/** 빼는 말 바로 앞의 뜻 없는 낱말 */
const FT = /^(?:쪽|거|것|건|게|걸|곳|데|집|단지|아파트|지역|동네|매물|애|놈|조건|부분|종류)(?:들)?(?:은|는|이|가|을|를|도|만|로|으로|랑)?$|^(?:다|전부|모두|싹|좀|그냥|일단|이제|제발|아예|꼭)$/, FT2 = /^(?:있는|위치한|속한|인|되는|나오는)$/;
const NONEW = String.raw`새\s*(?:실\s*)?거래(?:가|도|는)?\s*(?:하나도\s*)?(?:없는|없던|없었던|안\s*된|안\s*나온|안\s*뜬|안\s*생긴)`, HASNEW = String.raw`새\s*(?:실\s*)?거래(?:가|도|는)?\s*(?:있는|있던|난|된|나온|생긴|뜬)`;
export const R_NONEW = new RegExp(NONEW);
const MY = String.raw`(?:(?:내|제|우리|모은)\s*)?(?:예산|형편|한도|자금|돈)`, OVERS = String.raw`(?:${MY}(?:을|를|에|에는|에서|으로|으로는|로|로는|이|은|보다)?\s*(?:많이\s*|좀\s*)?(?:넘[는은]|넘어가는|초과하는|초과한|초과인?|벗어나는|밖(?:인|의)?|비싼|안\s*맞는|안\s*되는|못\s*맞추는|모자라는|모자란|부족한|못\s*사는|못\s*살|살\s*수\s*없는|안\s*드는|안\s*들어오는)|못\s*사는|못\s*살|살\s*수\s*없는|감당\s*(?:이\s*)?(?:안\s*되는|못\s*하는|못\s*할))`;
/** 내 예산을 넘는 곳('예산 넘는'·'못 사는') */
export const R_OVER = new RegExp(OVERS);
const INB = String.raw`(?:${MY}(?:에|에는|으로|로|이|안에|안에서)?\s*(?:안에\s*|안\s*)?(?:딱\s*)?(?:맞는|드는|들어오는|들어가는|되는|가능한|안|이내|이하|살\s*수\s*있는)|살\s*수\s*있는|감당\s*(?:이\s*)?되는)`;
const end = (x: string) => new RegExp(`(?:^|\\s)(?:${x})$`), E_NO = end(NONEW), E_HAS = end(HASNEW), E_OVER = end(OVERS), E_IN = end(INB);
const E_SUP = end(String.raw`(?:제일|가장|젤|최고로)\s*[가-힣\s]{1,8}`), E_VIEW = end(String.raw`(?:새\s*(?:실\s*)?거래|비교|목록|가격|시세|대표가|출퇴근|전세가율|학교|학군|역|세대수|주차|연차|연식|소식|실거래가?|예산|요약|순서|정렬)(?:은|는|이|가|을|를|도|으로|로|순으로|순)?`);
const E_OLD = end(String.raw`(?:구축(?:은|이|도)?|오래\s*된|낡은|헌|옛날)`), E_DEAR = end("비싼|고가(?:의|인)?|가격\\s*높은"), E_CHEAP = end("싼|저렴한|저가(?:의|인)?|가격\\s*낮은"), E_SIZE = end(String.raw`(?:(?:대형|중형|소형|국평|큰\s*평수|작은\s*평수|(?:59|74|84|114)\s*(?:㎡|형|타입)?|\d{2}\s*평(?:대|형)?)(?:은|는|이|도|로|으로)?)`);
const E_MISS = /^(재건축|재개발|리모델링|주차|언덕|층|\d층|저층|고층|탑층)/;
const PLUS = /(이랑|랑|하고|와|과|이나|나|도|및)$/, AND = /^(그리고|및|또는|하고|이랑)$/;

export interface Cut {
  /** 읽어서 비울 자리 */ at: { s: number; e: number }[]; /** 뺀 단지 */ ex: AptRef[]; /** 뺀 지역 */ no: { n: string; a: Area }[]; lim: Lim[];
  /** 내 예산 1 안 · -1 넘는 곳 */ own: 0 | 1 | -1; /** 새 거래 1 있는 곳 · -1 없는 곳 */ nw: 0 | 1 | -1;
  /** 이름만 말하고 '빼줘'라고 시킴: 관심단지에서 지우라는 말일 수 있어 비우지 않음 */ cmd: boolean;
  /** 무엇을 뺄지 되물을 것(w 그 말) */ ask: { k: "age" | "dear" | "cheap" | "name" | "size" | "miss" | "what"; w: string; cmd: boolean } | null;
}
/** 좋다는 말·묻는 말(neg.ts와 같은 뜻): 이 말이 있으면 보자는 말 */
const POSI = /있|얼마|어디|어때|어떨|어떤|어떻|몇|뭐|무엇|언제|왜|누가|찾|보여|보고\s*싶|추천|알려|골라|좋|괜찮|상관|가능|오케|ok|(^|\s)(돼|되|될|된)|가자|볼게|볼래|원해|비교|차이|거래|가격|시세|순|싼|까$|까\s|[가-힣]나$|나요|니$|냐$|죠$|(제일|가장|젤)/i;
const NEGI = /힘들|어렵|어려|곤란|무리|부담|비싸|비쌈|못|안\s|버거|노답|제외|빼|멀어|낡/, NOMI = /(거|것|곳|데|집|단지|아파트|애들?|이하|이내|미만|이상|초과)$/;
/** '강남은 노답'·'20억 이하는 힘들지'처럼 조건 뒤에 모르는 말이 붙음: 보자는지 빼자는지 알 수 없어 물어봄. t 그 조건 · nm 단지 이름인가 · tail 붙은 말 */
export function topicOf(z: string, ps: Nm[], e: Env): { t: string; nm: boolean; tail: string } | null {
  for (const m of z.matchAll(/([^\s,.?!]+?)(은|는|건)(?=\s)/g)) {
    const i = m.index!, j = i + m[0].length, w = m[1] + (m[2] === "건" ? " 거" : ""), nm = ps.some((p) => p.i < j && p.j > i);
    if (!nm && !NOMI.test(w) && !KW.test(w) && !areaOf(m[1], e)) continue;
    const [, tail, end] = z.slice(j).match(/^\s+([^,.?!]*)([,.?!]?)/) ?? [], s0 = Math.max(0, ...[",", ".", "!"].map((x) => z.lastIndexOf(x, i) + 1));
    if (!tail || end === "?" || !/[가-힣]/.test(tail) || POSI.test(tail)) return null;
    return { t: (z.slice(s0, i) + w).replace(/\s+/g, " ").trim(), nm, tail: tail.trim() };
  }
  return null;
}
export const negish = (t: string) => NEGI.test(t);
interface Nm { a?: AptRef; hs?: AptRef[]; i: number; j: number }
/** z(관심단지라는 말을 비운 글)에서 빼는 말을 읽음. ps 글 속 단지 이름의 자리 */
export function cutX(z: string, ps: Nm[], e: Env): Cut {
  const c: Cut = { at: [], ex: [], no: [], lim: [], own: 0, nw: 0, cmd: false, ask: null };
  let p0 = 0;
  for (const m of z.matchAll(XR)) {
    const at = m.index!, soft = !!m[3], cmd = !!m[2], e1 = at + m[0].length;
    if (at < p0 || (/^없이/.test(m[0]) && /(상관|관계|문제|빠짐|막힘)\s*$/.test(z.slice(0, at)))) continue;
    const to = e1 + (/^(아닌|뺀|제외한)/.test(m[0]) ? z.slice(e1).match(XT)?.[0].length ?? 0 : 0), aft = z.slice(to);
    const ts = [...z.slice(p0, at).matchAll(/[^\s,·/&+?!.~]+/g)].map((x) => ({ w: x[0], i: p0 + x.index!, j: p0 + x.index! + x[0].length })), nmAt = (t: { i: number; j: number }) => ps.filter((p) => p.i < t.j && p.j > t.i);
    while (ts.length && FT.test(ts[ts.length - 1].w) && !nmAt(ts[ts.length - 1]).length) ts.pop();
    if (!ts.length || /^(그게|그거|그건|그것|이게|이거|이건|아니|응|네|그런)$/.test(ts[ts.length - 1].w)) { // 가리키는 것이 없음
      if (!cmd && !soft && /^(빼고|빼구|제외)/.test(m[0]) && !ts.length) { c.at.push({ s: at, e: to }); c.ask ??= { k: "what", w: "", cmd }; } else if (cmd && !ts.length && !ps.length && /[가-힣]{2}/.test(aft)) c.ask ??= { k: "what", w: "", cmd }; else if (ts.length && !cmd && !soft) c.at.push({ s: ts[ts.length - 1].i, e: to });
      p0 = to; continue;
    }
    let kd = "";
    const g: Pick<Cut, "ex" | "no" | "lim" | "own" | "nw" | "ask"> = { ex: [], no: [], lim: [], own: 0, nw: 0, ask: null };
    let nm = 0;
    /** k번째 낱말(에서 끝나는 말)이 뺄 것이면 읽고, 그 말이 시작하는 낱말 번호 */
    const hit = (k: number, first: boolean): number | null => {
      const t = ts[k], ns = nmAt(t);
      if (ns.length) { const i0 = Math.min(...ns.map((p) => p.i)); g.ex.push(...ns.flatMap((p) => (p.a ? [p.a] : p.hs ?? []))); nm++; kd = "m"; let x = k; if (!/(^|\s)중(에서|에)?\s*$|(에서|에)\s+$/.test(z.slice(i0, t.i))) while (x > 0 && ts[x - 1].j > i0) x--; return x; }
      if (first) {
        const u = z.slice(ts[0].i, t.j), q = (re: RegExp) => { const x = u.match(re); if (!x) return null; const i = ts[0].i + x.index! + (/^\s/.test(x[0]) ? 1 : 0); let n = k; while (n > 0 && ts[n].i > i) n--; return n; };
        const ask = (n: number | null, kd: NonNullable<Cut["ask"]>["k"], gone?: RegExp) => { if (n != null && !(gone && gone.test(aft))) g.ask = { k: kd, w: z.slice(ts[n].i, t.j), cmd }; return n; };
        let n = q(E_NO); if (n != null) { g.nw = 1; kd = "w"; return n; }
        if ((n = q(E_HAS)) != null) { g.nw = -1; kd = "w"; return n; }
        if ((n = q(E_OVER)) != null) { g.own = 1; kd = "o"; return n; }
        if ((n = q(E_IN)) != null) { g.own = -1; kd = "o"; return n; }
        if ((n = q(E_SUP)) != null) return ask(n, "name");
        if ((n = q(E_VIEW)) != null) return n;
        // '비싼 거 말고 싼 거'처럼 뒤에 찾는 말이 또 있으면 그 말만 봄
        if ((n = q(E_OLD)) != null) return ask(n, "age", /신축|새\s*(아파트|집|거)|최신|\d\s*년/);
        if ((n = q(E_DEAR)) != null) return ask(n, "dear", /싼|싸|저렴|낮은/);
        if ((n = q(E_CHEAP)) != null) return ask(n, "cheap", /비싼|비싸|높은|고가/);
        if ((n = q(E_SIZE)) != null) return ask(n, "size", /국평|[대중소]형|\d{2}\s*(㎡|형|타입|평)|(^|\s)(59|74|84|114)(?=\D|$)/);
      }
      const w = k > 0 && ts[k - 1].w === "준" ? "준" + t.w : t.w, l = KW.test(w) || /^새$/.test(w) ? kwLim(w === "새" ? "새 아파트" : w, e.P) : null;
      if (l) { kd = "k"; g.lim.push({ f: l.f, v: l.v, ...(l.up ? {} : { up: true }), ex: true }); return w === t.w ? k : k - 1; }
      const a = areaOf(t.w, e);
      if (a) { kd = "r"; // '강남구 대치동'·'서울 강남': 앞의 큰 지역은 함께
        const up = k > 0 && /^\s+$/.test(z.slice(ts[k - 1].j, t.i)) ? areaOf(ts[k - 1].w, e, true) : null, big = !!up?.a.li && ((!a.a.li && (e.fav ?? []).some((f) => f.u === a.a.u && up.a.li!.includes(f.li))) || (!!a.a.li && a.a.li.length < up.a.li.length && a.a.li.every((x) => up.a.li!.includes(x))));
        g.no.push({ n: a.n, a: big && !a.a.li ? { ...a.a, li: up!.a.li } : a.a }); return big ? k - 1 : k;
      }
      if (first && E_MISS.test(t.w)) { g.ask = { k: "miss", w: t.w.match(E_MISS)![1], cmd }; return k; }
      return null;
    };
    let k = hit(ts.length - 1, true);
    if (k == null && FT2.test(ts[ts.length - 1].w) && ts.length > 1) { ts.pop(); k = hit(ts.length - 1, true); }
    if (k == null) { // 무엇인지 모름. 시킨 말은 이름을 찾아보게 남겨 둠
      if (!cmd && !soft) { const t = ts[ts.length - 1]; c.at.push({ s: t.i, e: to }); c.ask ??= { k: "what", w: t.w, cmd }; }
      p0 = to; continue;
    }
    // '강남이랑 은마 빼고'·'광명, 강남 말고': 이어 말한 것도 함께
    while (k > 0) {
      const pv = ts[k - 1], nom = /^(거|것|곳|데)(들)?(이랑|랑|하고|와|과|도)?$/.test(pv.w), n = AND.test(pv.w) || nom ? k - 2 : k - 1, j = PLUS.test(pv.w) || AND.test(pv.w), k0 = kd, g0 = [g.ex.length, g.no.length, g.lim.length, g.own, g.nw] as const;
      if (n < 0 || !(j || /[,·/&]/.test(z.slice(pv.j, ts[k].i)))) break;
      const x = hit(n, nom);
      if (x != null && !j && kd !== k0 && kd !== "m" && k0 !== "m") { g.ex.length = g0[0]; g.no.length = g0[1]; g.lim.length = g0[2]; g.own = g0[3]; g.nw = g0[4]; g.ask = null; break; }
      if (x == null) { if (nom && j) c.ask ??= { k: "what", w: pv.w, cmd }; break; }
      k = x;
    }
    if (cmd && nm > 0 && !g.no.length && !g.lim.length && !g.own && !g.nw && !g.ask) { c.cmd = true; p0 = to; continue; }
    c.at.push({ s: ts[k].i, e: to }); c.ex.push(...g.ex.reverse()); c.no.push(...g.no.reverse()); c.lim.push(...g.lim.reverse());
    if (g.own) c.own = g.own; if (g.nw) c.nw = g.nw; if (g.ask) c.ask ??= g.ask;
    p0 = to;
  }
  return c;
}
