// AI 대화의 머리(순수 함수, 화면 없음): 지금까지 기억한 것(Dlg) + 새 말 → 다음 기억 + 할 일(Out)
// - 순서: 앱이 직접 읽기(say.ts·money.ts) → 뜻이 갈리거나 꼭 필요한 값이 없으면 하나만 되묻기 → 못 읽은 말만 AI → 찾기 또는 돈 계산
// - 기억은 화면(React 상태)에만 있다. 저장한 내 예산은 읽기만 하고 고치지 않음(저장은 화면의 버튼)
// - 연봉·모은 돈은 AI로 보내지 않음(보내는 글은 left를 money.ts safeOut으로 거른 것뿐)
import { ASKBAN, NOSAY, OKAY, addAi, addPri, cutW, leftTxt, readSay, type Read, type Rm } from "./say";
import { findPlace, findRegion, type Places } from "./ai";
import { isFamily, norm, readMoney, safeOut, type Amt, type SafeText } from "./money";
import type { Bud } from "./budget";
import { KINDS, costAns, incTxt, loanAns, maxAns, priceAns, saveAns, type Kind, type Table } from "./dlgMoney";
import { PRI0, PRI_KEYS, chipTxt, mergeChips, type Chip, type Pri } from "./rank";
import { band, eok, eokM } from "./util";
import { AP0, REG_T, RISK_T, aptAskOut, aptStep, dropNames, putCmp, type ApSt, type AptAsk, type AptGoal, type Help, type Near, type Wk } from "./aptDlg";
import { josa, type AptRef, type Ix } from "./aptName";
import type { Foc } from "./aptAns";
import type { BandK } from "./aptVal";

/** 말 속 금액(6.0억 대신 6억) */
export const eokT = (v: number) => (v >= 1e4 ? `${+(v / 1e4).toFixed(2)}억` : `${v.toLocaleString()}만 원`);

/** 되묻기 하나. v는 만 원 */
export type Ask =
  | { k: "amt"; v: number; m?: boolean } | { k: "net"; v: number } | { k: "inc"; why?: "net" } | { k: "cash" }
  | { k: "region"; n: string; sd: string[] } | { k: "sido"; sd: string } | { k: "bw" } | { k: "work"; n?: string } | { k: "price" } | AptAsk;
/** 하려던 일. need: 돈 계산 종류, p: 집값(만 원), yr: 몇 년 뒤 */
export type Goal = { k: "find"; /** 이 단지 대표가보다 싼 곳만 */ than?: AptRef } | { k: "money"; q: "max" | "price" | "cost" | "loan" | "save"; p?: number; yr?: number | null } | AptGoal;
export interface Dlg {
  chips: Chip[]; pri: Pri;
  /** 대화에서 말한 값(null이면 저장한 내 예산을 씀) */ inc: number | null; cash: number | null; first: boolean | null; mpay: number | null;
  /** 사용자가 '예산 안'을 뺐음 */ noBud: boolean;
  goal: Goal | null; ask: Ask | null; todo: Ask[]; /** 아직 못 읽은 말 */ left: string;
  /** 모은 돈을 모르는 채로 더해 달라고 한 돈 */ plus: number; info: string[];
  /** 단지 요약·비교 기억 */ ap: ApSt;
}
export const DLG0: Dlg = { chips: [], pri: PRI0, inc: null, cash: null, first: null, mpay: null, noBud: false, goal: null, ask: null, todo: [], left: "", plus: 0, info: [], ap: AP0 };
export interface Env { P: Places; /** 저장한 내 예산이 있으면 true */ saved: boolean; /** 내 예산 값(저장본이 없으면 금리·기간 같은 앱 가정만 씀) */ bud: Bud; /** 내 예산의 직장 */ work: string | null;
  /** 단지 이름 자료(받기 전이면 없음) */ ix?: Ix | null; /** 지금 보고 있는 단지 상세 */ view?: AptRef | null }

/** 버튼: say = 그 말을 보낸 것과 같음, nav = 앱 화면으로 */
export type Btn = { t: string; say: string } | { t: string; nav: "bud" | "apl" | "fav" | "srch" | "dev" | "pick" | "leaf"; li?: number }
  /** 비교에 넣기 */ | { t: string; put: AptRef } /** 단지 상세 보기 */ | { t: string; apt: AptRef };
export type Out =
  | { k: "txt"; t: string; btns?: Btn[]; info?: string[] }
  /** than: 이 단지 값을 받아 afterThan으로 이어감 · head: 맨 위 한 줄[찾았을 때, 없을 때] */
  | { k: "find"; info: string[]; than?: AptRef; head?: [string, string] }
  | { k: "money"; a: Table; btns: Btn[]; info: string[] }
  /** 단지 요약·비교: 값을 받은 뒤 aptAns.ts가 표로 */
  | { k: "apt"; a: AptRef; size: BandK | null; /** 단지 이야기에서 고른 면적(찾기 조건의 면적이 아님) */ hard: boolean; work: Wk | null; /** 직접 물은 항목(세대수) */ foc?: Foc; /** 말한 집값(만 원) */ p?: number; info: string[] }
  | { k: "cmp"; as: AptRef[]; size: BandK | null; hard: boolean; work: Wk | null; foc?: Foc; ban?: boolean; info: string[] }
  | { k: "ai"; q: SafeText }
  | { k: "reset" };
export interface Step { d: Dlg; out: Out }

export const EX = ["내 돈으로 얼마까지 살 수 있어?", "광명 7억 이하 역 가까운 곳", "철산한신 어때?", "철산한신이랑 광명푸르지오 비교"];
const RESET = /^\s*(처음부터(\s*다시)?|다시|초기화|리셋|새로)\s*(시작|할래|하자|해|해줘|해 줘)?\s*[.!]?\s*$/;
export const HOME = "집 조건, 단지 이름, 내 돈 중에 하나를 말해 주세요";

// ── 지금 쓰는 값 ──
export const incOf = (d: Dlg, e: Env) => d.inc ?? (e.saved ? e.bud.inc : null);
export const cashOf = (d: Dlg, e: Env) => d.cash ?? (e.saved ? e.bud.cash : null);
/** 계산에 넣을 값. 소득·모은 돈을 모르면 null */
export function budOf(d: Dlg, e: Env): Bud | null {
  const inc = incOf(d, e), cash = cashOf(d, e);
  return inc == null || cash == null ? null : withMoney(d, e, inc, cash);
}
const withMoney = (d: Dlg, e: Env, inc: number, cash: number): Bud => ({ ...e.bud, inc, cash, first: d.first ?? e.bud.first, mpay: d.mpay ?? e.bud.mpay });
/** 대화에서 말한 돈이 저장한 내 예산과 다름(저장 버튼을 보일지) */
export const unsaved = (d: Dlg, e: Env) => (d.inc != null || d.cash != null) && budOf(d, e) != null && (!e.saved || (["inc", "cash", "first", "mpay"] as const).some((k) => d[k] != null && d[k] !== e.bud[k]));

// ── 범위 밖 ──
const SRCH: Btn = { t: "단지 검색", nav: "srch" };
/** first: 돈 계산보다 먼저 볼 것(청약·정책대출·전세)만 */
function outside(s: string, r: Read, first = false): Out | null {
  const li = r.chips.find((c) => c.t === "region") as Extract<Chip, { t: "region" }> | undefined;
  const t = (x: string, ...btns: Btn[]): Out => ({ k: "txt", t: x, btns });
  if (/청약(?!\s*통장)|분양|특별\s*공급|특공|가점/.test(s)) return t("청약은 대화로 찾지 못해요. 청약 화면에서 공고와 내 가점을 볼 수 있어요.", { t: "청약 보기", nav: "apl" });
  if (/디딤돌|보금자리|신생아\s*특례|정책\s*대출|버팀목|신혼\s*부부\s*대출/.test(s)) return t("정책대출은 내 예산에서 가구 조건을 고르면 대상과 한도가 나와요.", { t: "내 예산 열기", nav: "bud" });
  if (/보증\s*보험|전세\s*(사기|위험|계약|가\s*위험|.{0,4}안전)|깡통|계약\s*(할|하기|전|서|때)/.test(s)) return t(RISK_T, SRCH);
  if (/전세\s*(를\s*)?끼|갭\s*(투자)?/.test(s)) return t("전세를 끼고 사는 계산은 아직 없어요. 대출로 살 때 필요한 돈은 계산해 드려요.", { t: "내 돈으로 얼마까지?", say: "내 돈으로 얼마까지 살 수 있어?" });
  const rent = !/(전세|월세|보증금)[^,.]{0,12}(살고|사는데|살아|사는\s*중|만기)/.test(s) && /전세(?!\s*가율|\s*금|\s*가\b|\s*끼)|월세|반전세/.test(s);
  if (rent && !r.amts.some((a) => a.k === "cash" && /전세/.test(s.slice(a.s, a.e)))) return t("전세·월세로 찾기는 아직 없어요. 지금은 매매만 찾아요.", ...(li ? [{ t: `${li.v} 매매로 찾기`, say: `${li.v} 매매로 찾아줘` }] : []));
  if (first) return null;
  if (/규제\s*지역|투기\s*과열|조정\s*대상/.test(s)) return t(REG_T, ...(li ? [{ t: `${li.v} 보기`, nav: "leaf" as const, li: li.li[0] }] : []));
  if (/GTX|지티엑스|신분당선|호재|개발\s*(계획|지역)|노선|신도시|택지/i.test(s) && !/역세권|근처|가까/.test(s)) return t("철도·택지 계획은 지도에서 볼 수 있어요.", { t: "개발계획 켜기", nav: "dev" });
  if (/(뭐|무엇|뭘|어떤\s*걸?)\s*(를|을)?\s*(할\s*수|물어|해\s*줄)|누구(야|세요|니)|도움말|사용법|어떻게\s*(써|쓰|사용)/.test(s)) return t("단지 찾기, 단지 요약·비교, 최대 집값·대출·세금 계산을 해 드려요.", ...EX.map((x) => ({ t: x, say: x })));
  if (/관심\s*단지|새\s*거래|찜/.test(s)) return t("관심단지의 새 거래는 관심단지 탭에 모아 두었어요.", { t: "관심단지 열기", nav: "fav" });
  if (/비교|\bvs\b|중에\s*(어디|어느|뭐|무엇)|(어디|어느|뭐)\S*\s*(더\s*)?(나아|나은|낫)/i.test(s)) return t("비교할 단지 이름을 두 곳 이상 말해 주세요. 관심단지에 담아 둔 곳도 비교할 수 있어요.", { t: "관심단지 열기", nav: "fav" }, SRCH);
  if (/(집값|시세|분위기|거래량|흐름)\s*(은|는|이|가)?\s*(요즘|지금|최근)?\s*(어때|어떤|어떻|알려|얼마)|요즘\s*어때/.test(s) && !r.amts.length) return t("시세 흐름은 구·시 화면에서 볼 수 있어요.", ...(li ? [{ t: `${li.v} 시세 보기`, nav: "leaf" as const, li: li.li[0] }] : [SRCH]));
  if (/(이|그|저)\s*(단지|아파트|집)|배정\s*(초|학교)|학교\s*배정|어느\s*초등/.test(s)) return t("단지 하나에 대한 내용은 단지 화면에서 볼 수 있어요.", SRCH);
  if (/얼마나\s*(걸려|걸리)|몇\s*분\s*(걸려|걸리)/.test(s)) {
    const c = r.chips.find((x) => x.t === "cm" && x.n) as Extract<Chip, { t: "cm" }> | undefined;
    return t("출퇴근 시간은 단지마다 달라요. 시간 안에 드는 단지는 찾아 드려요.", ...(c ? [{ t: `${c.n} 40분 안 찾기`, say: `${c.n}까지 40분` }, { t: `${c.n} 60분 안 찾기`, say: `${c.n}까지 60분` }] : []));
  }
  if (/(뭐야|뭔가요|뭐예요|무엇|무슨\s*(뜻|말)|뜻이|이란|설명)/.test(s) && /DSR|LTV|DTI|스트레스|원리금|금리|취득세|갭|재건축|용적률|급지|전세가율|[A-Z]{3}/i.test(s)) return t("용어 풀이는 아직 없어요. 대출 규칙 값과 출처는 내 예산의 '근거'에 있어요.", { t: "내 예산 열기", nav: "bud" });
  if (/\S{2,}(래미안|자이|힐스테이트|푸르지오|더샵|캐슬|아이파크|편한세상|롯데|현대|주공|아파트)\S*\s*(은|는)?\s*어때/.test(s) || (/(래미안|자이|힐스테이트|푸르지오|더샵|캐슬|아이파크|편한세상)\S*/.test(s) && /어때|어떤가/.test(s))) return t("단지 하나에 대한 내용은 단지 화면에서 볼 수 있어요.", SRCH);
  return null;
}

// ── 돈 질문 ──
function moneyGoal(s: string, r: Read, d: Dlg): Goal | null {
  const price = r.amts.find((a) => a.k === "price" && !a.d), loan = r.amts.find((a) => a.k === "loan" && !a.d), unk = r.amts.find((a) => a.k === "unk" && !a.m);
  const p = price?.v ?? (d.goal?.k === "money" ? d.goal.p : undefined);
  const yr = s.match(/(\d{1,2})\s*년\s*(뒤|후|안에|동안)/);
  const pay = /(한\s*달|매달|매월|다달이|월)[^,.]{0,12}(갚|내야|내\s*(면|\?|$|나|지)|나가|부담|이자|상환|얼마)|월\s*상환|원리금|상환액|상환금|이자\s*(가|는)?\s*얼마/.test(s);
  if (/얼마\S*\s*(더\s*)?(모아|저축|모으)|몇\s*년\s*(모|저축|걸)/.test(s) && p) return { k: "money", q: "save", p, yr: yr ? +yr[1] : null };
  if (loan && pay) return { k: "money", q: "loan", p: loan.v };
  // '6억 집 살 수 있어?'
  if (price && !price.lo && /살\s*수\s*(있(어|을까|나|는지|을지|을)|있\S*\?)|가능\S*\s*\?|살\s*만/.test(s) && !/이하|이내|미만|아래|찾|보여|곳|단지|어디|지역|동네/.test(s)) return { k: "money", q: "price", p: price.v };
  if (pay && (p ?? unk?.v)) return { k: "money", q: "price", p: p ?? unk!.v };
  if (/취득세|복비|중개\s*(보수|수수료|비)|세금|부대\s*비용|수수료/.test(s)) return p ?? unk?.v ? { k: "money", q: "cost", p: p ?? unk!.v } : { k: "money", q: "cost" };
  if (/(필요한?|있어야|들어가는|드는)\s*(현금|돈|자금)|(현금|돈|자금)\S*\s*(은|는|이|가)?\s*(얼마나?|총)?\s*(필요|있어야|들어|드나|들까)|얼마\S*\s*(필요|있어야|들어|들까|드나)/.test(s) && (p ?? unk?.v)) return { k: "money", q: "price", p: p ?? unk!.v };
  if (/(얼마|몇\s*억)\S*\s*(있어야|있으면|필요)/.test(s)) return { k: "money", q: "price" };
  if (/대출|빌릴|빌려/.test(s) && /얼마|한도|까지|최대|가능|나와|나올|나오|받을/.test(s)) return price || (p && !/최대|한도/.test(s) && d.goal?.k === "money" && d.goal.q === "price") ? { k: "money", q: "price", p } : { k: "money", q: "max" };
  // 가격 조건으로 찾던 중이면 그 가격으로
  const pm = d.chips.find((c) => c.t === "pmax") as { v: number } | undefined;
  if (pay && pm) return { k: "money", q: "price", p: pm.v * 1e4 };
  if (pay) return { k: "money", q: "max" };
  if (/얼마\s*(까지|짜리|정도\s*(까지|집|의?\s*집))|최대\s*(집값|얼마|가격)|(집값|가격)\s*(이|은)?\s*얼마(까지)?\s*(가능|살)|예산(이|은)?\s*얼마|살\s*수\s*있는\s*(집값|가격|금액)|(내|제|이)\s*돈(으로)?\s*어디까지|최대\s*몇\s*억|몇\s*억\s*(까지|짜리)/.test(s) && !price) return { k: "money", q: "max" };
  return null;
}

/** 말한 돈을 기억에 넣음. 뜻을 모르는 것은 되묻기로 */
function takeMoney(d: Dlg, as: Amt[], s: string, e: Env, r: Read): { own: boolean } {
  let own = false;
  const inc = as.filter((a) => (a.k === "inc" || a.k === "minc") && !a.d), cash = as.filter((a) => a.k === "cash" && !a.d);
  const add = (q: Ask) => { if (!d.todo.some((x) => x.k === q.k)) d.todo.push(q); };
  // 세후이거나 세전·세후를 모르는 월급은 연봉으로 바꾸지 않고 물어봄
  const asInc = (a: Amt): number | null => {
    if (a.gross === false) { add({ k: "inc", why: "net" }); return null; }
    if (a.k === "minc" && a.gross == null) { add({ k: "net", v: a.v }); return null; }
    return a.k === "minc" ? a.v * 12 : a.v;
  };
  if (inc.length) {
    own = true;
    const vs = inc.map(asInc);
    if (vs.every((v) => v != null)) { d.inc = Math.round(inc.length > 1 && isFamily(s) ? (vs as number[]).reduce((a, b) => a + b, 0) : vs[vs.length - 1]!); if (inc.some((a) => a.k === "minc")) d.info.push(`세전 월급 × 12 = 연봉 ${incTxt(d.inc)}으로 계산했어요(상여 제외)`); }
  }
  if (cash.length) { own = true; d.cash = Math.round(cash.reduce((a, b) => a + b.v, 0)) / 1e4; }
  const pay = as.find((a) => a.k === "mpay" && !a.d); if (pay) { d.mpay = pay.v; own = true; }
  // 지금 전세로 사는 돈은 모은 돈인지 몰라서 모은 돈을 따로 물어봄
  if (as.some((a) => a.k === "jeonse") && !cash.length) r.bud = true;
  if (as.some((a) => a.k === "debt")) d.info.push("기존 대출은 계산에 넣지 못했어요. 실제 한도는 더 작을 수 있어요");
  for (const a of as.filter((x) => x.d)) {
    const bud = (r.chips.find((c) => c.t === "pmax") ?? d.chips.find((c) => c.t === "pmax")) as Extract<Chip, { t: "pmax" }> | undefined;
    const toPrice = bud && (a.k === "price" || ((a.k === "unk" || a.k === "cash") && !own && !d.chips.some((c) => c.t === "bud") && cashOf(d, e) == null));
    if (toPrice) { const v = Math.max(0.5, Math.round((bud.v + (a.d * a.v) / 1e4) * 100) / 100); r.chips = [...r.chips.filter((c) => c.t !== "pmax"), { t: "pmax", v }]; continue; }
    if (a.k === "inc") { const b = incOf(d, e); if (b != null) { d.inc = Math.max(0, b + a.d * a.v); own = true; } else add({ k: "inc" }); continue; }
    own = true;
    const b = cashOf(d, e);
    if (b != null) d.cash = Math.max(0, Math.round((b + (a.d * a.v) / 1e4) * 1e4) / 1e4); else d.plus += (a.d * a.v) / 1e4;
  }
  for (const a of as.filter((x) => x.k === "unk" && !x.d)) {
    // 방금 집값으로 이야기하던 중이면 새 집값('7억이면?')
    if (d.goal?.k === "money" && d.goal.p && !a.m) { d.goal = { ...d.goal, p: a.v }; continue; }
    if (d.chips.some((c) => c.t === "pmax") && !a.m && a.v >= 5e3) { r.chips = [...r.chips.filter((c) => c.t !== "pmax"), { t: "pmax", v: a.v / 1e4 }]; continue; }
    d.todo.push({ k: "amt", v: a.v, ...(a.m ? { m: true } : {}) });
  }
  return { own };
}

/** 빼 달라는 조건. 없는 조건이면 이름을 돌려줌 */
function remove(d: Dlg, rm: Rm[]): string[] {
  const no: string[] = [];
  for (const x of rm) {
    const n0 = d.chips.length;
    if (x.t === "all") { d.chips = []; d.noBud = true; d.pri = PRI0; continue; }
    if (x.t === "money") { const has = d.chips.some((c) => c.t === "bud"); d.chips = d.chips.filter((c) => c.t !== (has ? "bud" : "pmax")); d.noBud = true; if (n0 === d.chips.length) no.push("예산"); continue; }
    if (x.t === "region" && x.li) d.chips = d.chips.filter((c) => !(c.t === "region" && c.li.some((l) => x.li!.includes(l))));
    else if (x.t === "stn") d.chips = d.chips.filter((c) => c.t !== "stn" && c.t !== "place");
    else if (x.t === "pmax") { const has = d.chips.some((c) => c.t === "pmax"); d.chips = d.chips.filter((c) => c.t !== (has ? "pmax" : "bud")); if (!has) d.noBud = true; }
    else d.chips = d.chips.filter((c) => c.t !== x.t);
    if (n0 === d.chips.length) no.push(({ cm: "출퇴근", stn: "역", sch: "학교", aca: "학원가", age: "연식", size: "면적", hh: "세대수", jr: "전세가율", pmax: "가격", region: x.n ?? "지역" } as Record<string, string>)[x.t] ?? "그");
  }
  return no;
}

/** 새 조건 더하기: 지역은 바꾸고('수원도'처럼 말하면 더함), 나머지는 같은 종류만 바꿈 */
function putChips(d: Dlg, r: Pick<Read, "chips" | "addR" | "cmD">) {
  if (r.chips.some((c) => c.t === "region") && !r.addR) d.chips = d.chips.filter((c) => c.t !== "region");
  if (r.chips.some((c) => c.t === "pmax")) d.chips = d.chips.filter((c) => c.t !== "bud" || d.inc != null || d.cash != null);
  d.chips = mergeChips(d.chips, r.chips);
  if (r.cmD) d.chips = d.chips.map((c) => (c.t === "cm" ? { ...c, v: Math.min(150, Math.max(10, c.v + r.cmD)) } : c));
}

const uncertain = (t: string) => /몰라|모르|글쎄|잘\s*모/.test(t);
/** 되물은 것에 대한 답. 답으로 읽었으면 true */
function answer(d: Dlg, t: string, e: Env): boolean {
  const q = d.ask!, s = norm(t);
  const done = () => { d.ask = null; d.todo = d.todo.filter((x) => x !== q && x.k !== q.k); return true; };
  if (q.k === "cash" || q.k === "inc" || q.k === "price") {
    const as = readMoney(s, { expect: q.k }), a = as.find((x) => x.k === q.k || (x.k === "unk" && !x.m) || (q.k === "inc" && x.k === "minc") || (q.k === "price" && x.k === "price"));
    if (q.k === "cash" && !as.length && /^(없|0|제로|아직\s*없|하나도|한\s*푼도)/.test(s.replace(/^(모은\s*돈은?|돈은?|현금은?)\s*/, ""))) { d.cash = Math.max(0, d.plus); d.plus = 0; return done(); }
    if (!a || a.d) return false;
    if (q.k === "price") { if (a.v < 5e3) return false; d.chips = mergeChips(d.chips.filter((c) => c.t !== "bud"), [{ t: "pmax", v: a.v / 1e4 }]); d.noBud = true; return done(); }
    if (q.k === "cash") { d.cash = Math.round((a.v / 1e4 + d.plus) * 1e4) / 1e4; d.plus = 0; const o = as.filter((x) => x !== a && (x.k === "inc" || x.k === "minc")); done(); if (o.length) takeMoney(d, o, s, e, { chips: [] } as unknown as Read); return true; }
    done();
    if (a.gross === false) { d.todo.unshift({ k: "inc", why: "net" }); return true; }
    if (a.k === "minc" || a.v < 1000) { if (a.gross) d.inc = Math.round(a.v * 12); else d.todo.unshift({ k: "net", v: a.v }); } else d.inc = Math.round(a.v);
    const c = as.find((x) => x.k === "cash"); if (c) d.cash = c.v / 1e4;
    return true;
  }
  if (q.k === "net") {
    if (/세전/.test(s) || /^(네|응|예|맞)/.test(s)) { d.inc = Math.round(q.v * 12); d.info.push(`세전 월급 × 12 = 연봉 ${incTxt(d.inc)}으로 계산했어요(상여 제외)`); return done(); }
    if (/세후|실\s*수령|통장|손에|떼고/.test(s) || uncertain(s)) { done(); d.todo.unshift({ k: "inc", why: "net" }); return true; }
    const a = readMoney(s, { expect: "inc" }).find((x) => x.k === "inc" || x.k === "unk"); if (a && a.v >= 1000) { d.inc = a.v; return done(); }
    return false;
  }
  if (q.k === "amt") {
    if (readMoney(s).length) return false; // 금액을 다시 말하면 새 말로 읽음
    // 단지 이야기 중이면 어느 쪽이든 그 단지로: 내 돈이면 필요한 돈까지, 집값이면 대표가와 견줌
    const apt = d.goal?.k === "apt" || d.goal?.k === "cmp" ? d.goal : null, own = () => { if (apt) d.goal = { ...apt, m: true }; };
    if (q.m) {
      if (/월급|소득|벌|받/.test(s)) { own(); done(); d.todo.unshift({ k: "net", v: q.v }); return true; }
      if (/갚|상환|내|대출/.test(s)) { own(); d.mpay = q.v; return done(); }
      return false;
    }
    if (/연봉|소득|월급/.test(s)) { own(); done(); if (q.v < 1000 || /월급/.test(s)) d.todo.unshift({ k: "net", v: q.v }); else d.inc = q.v; return true; }
    if (/모은|현금|있(는|어)|가진|내\s*돈|저축|자금|예산/.test(s)) { own(); d.cash = Math.round((q.v / 1e4 + (apt ? d.plus : 0)) * 1e4) / 1e4; if (apt) d.plus = 0; return done(); }
    if (/집값|가격|집|매매|이하|시세/.test(s)) { if (apt) { if (apt.k === "apt") d.goal = { ...apt, p: q.v }; } else if (d.goal?.k === "money") d.goal = { ...d.goal, q: d.goal.q === "max" ? "price" : d.goal.q, p: q.v }; else d.chips = mergeChips(d.chips, [{ t: "pmax", v: q.v / 1e4 }]); return done(); }
    return false;
  }
  if (q.k === "region" || q.k === "sido") {
    const opts = q.k === "region" ? q.sd : [q.sd];
    if (q.k === "region") {
      const sd = opts.find((x) => s.includes(x)), g = sd ? findRegion(`${sd} ${q.n}`, e.P) : null;
      if (g) { d.chips = mergeChips(d.chips, [{ t: "region", ...g }]); return done(); }
    } else {
      if (/지도|화면|여기/.test(s)) return done();
      for (const w of s.split(/[\s,]+/)) { const g = findRegion(`${q.sd} ${w.replace(/(이요|요|은|는|이|가|에서|으로|로|쪽)$/, "")}`, e.P) ?? findRegion(`${q.sd} ${w}`, e.P); if (g) { d.chips = mergeChips(d.chips, [{ t: "region", ...g }]); return done(); } }
    }
    return false;
  }
  if (q.k === "bw") {
    if (/군|충남|지역|시골/.test(s)) { const g = findRegion("예산군", e.P); if (g) d.chips = mergeChips(d.chips, [{ t: "region", ...g }]); return done(); }
    if (/내|돈|모은|예산/.test(s)) { d.chips = mergeChips(d.chips, [{ t: "bud" }]); d.noBud = false; return done(); }
    return false;
  }
  // 직장
  if (/빼|없|안\s*다|재택|상관/.test(s)) { d.chips = d.chips.filter((c) => c.t !== "cm"); return done(); }
  for (const w of [s, ...s.split(/[\s,]+/)]) {
    const x = w.replace(/^(직장|회사)(은|는|이|가)?\s*/, ""), y = [x, x.replace(/(이에요|예요|입니다|이요|요|이야|야|쪽|근처|으로|로|에서|이|에)+$/, "")];
    const p = y.map((z) => (z.length >= 2 ? findPlace(z, e.P) ?? findPlace(z + "역", e.P) : null)).find(Boolean);
    if (p) { const c = d.chips.find((k) => k.t === "cm") as Extract<Chip, { t: "cm" }> | undefined; d.chips = mergeChips(d.chips, [{ t: "cm", v: c?.v ?? 60, ...p }]); return done(); }
  }
  return false;
}

// ── 되묻는 글 ──
const eokW = eokT;
export function askOut(q: Ask, d: Dlg, e: Env): Out {
  const b = (t: string, say = t): Btn => ({ t, say });
  const T = (t: string, ...btns: Btn[]): Out => ({ k: "txt", t, btns, info: d.info });
  switch (q.k) {
    case "apt": case "with": case "cw": return aptAskOut(q, d, e);
    case "amt": return q.m ? T(`월 ${eokW(q.v)}은 어떤 돈이에요?`, b("월급"), b("매달 갚을 수 있는 돈")) : T(`${eokW(q.v)}은 어떤 돈이에요?`, ...(q.v >= 5e3 ? [b("모은 돈"), b("집값")] : [b("모은 돈")]), ...(q.v >= 1e4 && (d.goal?.k === "apt" || d.goal?.k === "cmp") ? [] : q.v >= 1000 && q.v <= 3e4 ? [b("연봉")] : q.v < 1000 ? [b("월급")] : []));
    case "net": return T(`월급 ${eokW(q.v)}은 세전이에요, 세후예요?`, b("세전"), b("세후"));
    case "inc": return T(q.why === "net" ? "세후 금액은 세전으로 정확히 바꿀 수 없어요. 세전 연봉은 얼마예요?" : "세전 연봉(가구 합계)은 얼마예요?", b("4천만 원"), b("6천만 원"), b("8천만 원"), b("1억 원"));
    case "cash": return T("모은 돈은 얼마예요?", b("5천만 원"), b("1억 원"), b("2억 원"), b("3억 원"));
    case "price": { const p = d.chips.find((c) => c.t === "pmax") as { v: number } | undefined, vs = p ? [p.v - 1, p.v - 2, p.v - 3].filter((v) => v >= 1) : [3, 5, 7]; return T("얼마 이하로 찾을까요?", ...vs.map((v) => b(`${+v.toFixed(2)}억 이하`))); }
    case "region": return T(`${q.n}는 여러 곳에 있어요. 어디예요?`, ...q.sd.slice(0, 6).map((s) => b(`${s} ${q.n}`)));
    case "sido": { const top = e.P.lv.filter((l) => l[1] === q.sd).sort((x, y) => (e.P.rj?.[y[0]]?.[2] ?? 0) - (e.P.rj?.[x[0]]?.[2] ?? 0)).slice(0, 3); return T(`${q.sd} 전체는 한 번에 못 찾아요. 어느 구·시예요?`, ...top.map((l) => b(l[3])), b("지금 지도 화면에서")); }
    case "bw": return T("예산이 내 예산이에요, 충남 예산군이에요?", b("내 예산"), b("충남 예산군"));
    case "work": return T(q.n ? `'${q.n}'의 위치를 찾지 못했어요. 직장에서 가까운 역이 어디예요?` : "직장에서 가까운 역이 어디예요?", b("강남역"), b("여의도역"), b("판교역"), b("출퇴근 조건 빼기"));
  }
}

/** 지금 기억으로 다음 할 일 정하기: 되묻기 → AI → 찾기·계산 */
function go(d: Dlg, e: Env): Step {
  const info = () => { const x = d.info; d.info = []; return x; };
  const ask = (q: Ask): Step => { d.ask = q; const out = askOut(q, d, e); d.info = []; return { d, out }; };
  if (d.todo.length) return ask(d.todo[0]);
  const g = d.goal ?? { k: "find" as const };
  if (g.k === "apt" || g.k === "cmp") {
    d.left = "";
    if ((g.m || d.plus) && cashOf(d, e) == null) return ask({ k: "cash" });
    if (g.m && incOf(d, e) == null) return ask({ k: "inc" });
    const c = d.chips.find((x) => x.t === "cm") as Extract<Chip, { t: "cm" }> | undefined, work = d.ap.work ?? (c?.n ? { n: c.n, lat: c.lat!, lng: c.lng! } : null), sc = d.chips.find((x) => x.t === "size") as { v: string } | undefined, size = d.ap.size ?? (sc && sc.v !== "all" ? (sc.v as BandK) : null), hard = !!d.ap.size;
    if (g.w && !work && !e.work) return ask({ k: "cw" });
    // 말한 집값·안내 줄·직접 물은 항목은 이번 답에만
    const { p, note, ...was } = g, say = [...info(), ...(note ?? [])];
    d.goal = g.k === "apt" ? { ...was, foc: undefined } : was;
    if (g.k === "cmp") d.ap = { ...d.ap, nset: true };
    return { d, out: g.k === "apt" ? { k: "apt", a: d.ap.cur!, size, hard, work, ...(g.foc ? { foc: g.foc } : {}), ...(p ? { p } : {}), info: say } : { k: "cmp", as: d.ap.set, size, hard, work, foc: g.foc, ban: g.ban, info: say } };
  }
  if (g.k === "money") {
    d.left = "";
    const inc = incOf(d, e), cash = cashOf(d, e), li = (d.chips.find((c) => c.t === "region") as { li: number[] } | undefined)?.li[0], rj = li != null ? e.P.rj?.[li] : undefined;
    const ks: Kind[] = rj && g.q !== "max" ? [KINDS[rj[0] ? 1 : rj[1] ? 2 : 0]] : KINDS, big = d.chips.some((c) => c.t === "size" && c.v === "L");
    const find: Btn = { t: "맞는 단지 보기", say: g.q === "max" ? "이 예산으로 찾아줘" : `${eokT(g.p ?? 0)} 이하로 찾아줘` };
    if (g.q === "loan") return { d, out: { k: "money", a: loanAns(g.p!, e.bud), btns: [], info: info() } };
    if (!g.p && (g.q === "cost" || g.q === "price")) { d.goal = null; return { d, out: { k: "txt", t: "집값을 함께 말해 주세요.", btns: ["5억", "7억", "10억"].map((x) => ({ t: `${x} 집`, say: `${x}짜리 집 ${g.q === "cost" ? "취득세랑 복비" : "사려면 얼마 필요해?"}` })) } }; }
    if (g.q === "cost") {
      return { d, out: { k: "money", a: costAns(g.p!, d.first ?? (e.saved && e.bud.first), big), btns: [{ t: "월 상환도 보기", say: `${eokT(g.p!)} 집 사면 한 달에 얼마 내?` }], info: info() } };
    }
    if (g.q !== "price" && cash == null) return ask({ k: "cash" });
    if (inc == null) return ask({ k: "inc" });
    const x = withMoney(d, e, inc, cash ?? 0);
    const a = g.q === "max" ? maxAns(x) : g.q === "save" ? saveAns(g.p!, g.yr ?? null, x, ks[0]) : priceAns(g.p!, x, ks, cash != null, big);
    return { d, out: { k: "money", a, btns: [find], info: info() } };
  }
  const than = g.k === "find" ? g.than : undefined;
  if (d.plus && !d.chips.some((c) => c.t === "bud")) d.chips = [...d.chips, { t: "bud" }];
  // 찾기: 말한 돈이 있으면 '예산 안'으로(가격을 따로 말했거나 뺐으면 아님)
  if ((d.inc != null || d.cash != null) && !d.noBud && !than && !d.chips.some((c) => c.t === "bud" || c.t === "pmax")) d.chips = [...d.chips, { t: "bud" }];
  if (d.left) { const x = dropNames(d.left, e.ix, e); if (x.no.length) { d.left = x.t; d.info.push(`못 읽은 말: ${cutW(x.no.join(" "))}`); } } // 단지 이름은 보내지 않음
  if (d.left) { const q = safeOut(d.left); if (q) return { d, out: { k: "ai", q } }; if (/\d/.test(d.left)) d.info.push(`숫자 뜻을 몰라 뺐어요: ${cutW(d.left)}`); else noRead(d, d.left); d.left = ""; }
  const cm = d.chips.find((c) => c.t === "cm") as Extract<Chip, { t: "cm" }> | undefined;
  if (d.chips.some((c) => c.t === "bud")) { if (cashOf(d, e) == null) return ask({ k: "cash" }); if (incOf(d, e) == null) return ask({ k: "inc" }); }
  if (cm && !cm.n && d.ap.work) { const w = d.ap.work; d.chips = d.chips.map((c) => (c === cm ? { ...cm, n: w.n, lat: w.lat, lng: w.lng } : c)); } // 비교에서 말한 직장
  else if (cm && !cm.n && !e.work) return ask({ k: "work" });
  if (!d.chips.length && PRI_KEYS.every((k) => d.pri[k] === PRI0[k])) {
    const x = info(); d.goal = null;
    return { d, out: { k: "txt", t: x.length ? `${x.join(". ")}. ${HOME}.` : `${HOME}.`, btns: EX.slice(0, 2).map((y) => ({ t: y, say: y })) } };
  }
  d.ap = { ...d.ap, nset: false };
  return { d, out: { k: "find", info: info(), ...(than ? { than } : {}) } };
}
/** '못 읽은 말' 한 줄(잘린 조각뿐이면 넣지 않음) */
function noRead(d: Dlg, t: string) { const x = leftTxt(t); if (x) d.info.push(`못 읽은 말: ${x}`); }
/** '○○보다 싼 곳': 그 단지 값(aptFacts)을 받은 뒤 가격·면적 조건을 넣어 찾음. sz 지금 찾는 면적 */
export function afterThan(d0: Dlg, a: AptRef, v: { p: number | null; area: number | null }, sz: string, info: string[]): Step {
  const d: Dlg = { ...d0, chips: [...d0.chips], info: [] };
  if (v.p == null) return { d, out: { k: "txt", t: `${a.n}${josa(a.n, "은", "는")} 거래가 없어 값을 견줄 수 없어요.`, info } };
  // 단지의 면적대가 찾는 면적과 다르면 같은 면적대끼리 견줌
  const k = v.area == null ? "etc" : band(v.area), dif = k !== "etc" && k !== sz, w = k === "etc" ? (v.area != null ? `${v.area}㎡ ` : "") : dif ? `${k === "L" ? "대형" : k + "㎡형"} ` : "";
  putChips(d, { chips: [{ t: "pmax", v: Math.floor((v.p - 1) / 100) / 100 }, ...(dif ? [{ t: "size", v: k } as Chip] : [])], addR: false, cmD: 0 });
  const at = d.chips.flatMap((c) => (c.t === "region" ? [c.v] : [])).join("·"), p = eokM(v.p);
  return { d, out: { k: "find", info, head: [`${a.n}(${w}${p})보다 싼 ${at ? at + " " : ""}단지예요`, `${a.n} ${w}대표가는 ${p}이에요`] } };
}

const HELP: Help = { go, take: takeMoney, other: (s, r, d) => !!moneyGoal(s, r, d) || !!outside(s, r), loan: (v, e) => `대출 ${eokT(v)}이면 월 ${loanAns(v, e.bud).rows[0][1]} 갚아요` };
/** 단지를 비교에 넣기(버튼) */
export const addCmp = (d: Dlg, a: AptRef, e: Env): Step => putCmp(d, a, e, HELP);

/** 새 말 하나 */
export function step(d0: Dlg, t: string, e: Env): Step {
  const s = norm(t), d: Dlg = { ...d0, chips: [...d0.chips], todo: [...d0.todo], info: [], ap: { ...d0.ap, seen: e.view?.i ?? null } };
  if (RESET.test(s)) return { d: DLG0, out: { k: "reset" } };
  // 단지 요약·비교 말이면 여기서 끝(외부 AI 없음). 돈을 되묻는 중이면 단지를 새로 꺼낸 말만. '○○ 근처 신축'이면 이름을 뺀 말로 찾기
  const own = d.ask?.k === "apt" || d.ask?.k === "with" || d.ask?.k === "cw";
  const ap = aptStep(d0, s, e, HELP, !!d.ask && !own), near = (x: Near) => { d.todo = []; d.plus = 0; return talk(d, d0, norm(x.rest), e, x.near, x.than); };
  if (ap) return "out" in ap ? ap : near(ap);
  if (own) { d.ask = null; d.todo = []; d.plus = 0; }
  if (d.ask && !ASKBAN.test(s)) {
    const nx = readSay(s, e.P, d.chips), g = d.goal;
    // 단지 이야기 중 돈을 말하기 싫거나 모르면 돈을 빼고 그 단지로
    if ((g?.k === "apt" || g?.k === "cmp") && ["cash", "inc", "net", "amt"].includes(d.ask.k) && !nx.amts.length && (NOSAY.test(s) || (d.ask.k !== "net" && uncertain(s)))) { d.ask = null; d.todo = []; d.plus = 0; d.goal = { ...g, m: undefined }; return go(d, e); }
    // 되물은 것과 다른 말을 새로 꺼내면(지역·조건·다른 질문) 그 말로
    const q = d.ask, other = (q.k === "cash" || q.k === "inc") && nx.chips.some((c) => c.t !== "miss" && c.t !== "cm" && c.t !== "pmax") || nx.rm.length > 0 && q.k !== "work";
    if (answer(d, s, e)) { if (other) { putChips(d, nx); } return go(d, e); }
    if (!other && !nx.chips.length && !nx.amts.length && !nx.bud && !moneyGoal(s, nx, d) && !outside(s, nx)) {
      const o = askOut(q, d, e);
      return { d, out: o.k === "txt" ? { ...o, t: (uncertain(s) ? "대략이어도 괜찮아요. " : "잘 못 알아들었어요. ") + o.t } : o };
    }
    d.ask = null; d.todo = []; d.plus = 0;
    const a2 = aptStep(d, s, e, HELP);
    if (a2) return "out" in a2 ? a2 : near(a2);
  }
  return talk(d, d0, s, e, null);
}
/** 집 찾기·돈 계산. near: 이 단지의 구·시에서 찾기 · than: 그 단지보다 싼 곳만 */
function talk(d: Dlg, d0: Dlg, s: string, e: Env, near: AptRef | null, than = false): Step {
  d.ask = null;
  if (ASKBAN.test(s)) return { d, out: { k: "txt", t: "집값 전망이나 살지 말지는 답하지 않아요. 조건에 맞는 단지와 필요한 돈은 찾아 드려요.", btns: [{ t: "내 돈으로 얼마까지?", say: "내 돈으로 얼마까지 살 수 있어?" }] } };
  if (/^(고마워|고맙|감사|땡큐|수고)/.test(s)) return { d: d0, out: { k: "txt", t: "또 궁금하면 말해 주세요." } };
  if (OKAY.test(s)) return { d: d0, out: { k: "txt", t: "네, 또 궁금하면 말해 주세요." } };
  const wk = d.ap.work, r = readSay(s, e.P, wk && !d.chips.some((c) => c.t === "cm") ? [...d.chips, { t: "cm", v: 60, ...wk }] : d.chips);
  if (near && !r.chips.some((c) => c.t === "region" || (than && c.t === "place")) && !r.sido && !r.amb) {
    d.chips = d.chips.filter((c) => c.t !== "place"); r.addR = false;
    r.chips.push({ t: "region", v: near.f, li: [near.li] });
    if (!than) d.info.push(`${near.n}${josa(near.n, "이", "가")} 있는 ${near.f}에서 찾았어요`);
  }
  const o1 = outside(s, r, true); if (o1) return { d, out: o1 };
  const mg = moneyGoal(s, r, d);
  if (!mg) { const o = outside(s, r); if (o) return { d, out: o }; }
  const last = d.goal;
  if (r.first != null) d.first = r.first;

  // 돈 계산
  const cond = r.chips.some((c) => c.t !== "miss" && c.t !== "pmax" && c.t !== "region" && c.t !== "size") || r.rm.length > 0 || Object.keys(r.pri).length > 0;
  if (mg && mg.k === "money") {
    d.goal = mg;
    const am = r.amts.filter((a) => !(a.k === "price" || a.k === "loan" || (a.k === "unk" && a.v === mg.p)));
    takeMoney(d, am, s, e, r);
    putChips(d, { ...r, chips: r.chips.filter((c) => c.t === "region" || c.t === "size") });
    if (r.amb) d.todo.push({ k: "region", ...r.amb });
    return go(d, e);
  }
  const wants = /찾아|보여|어디|단지|아파트|(^|\s)집(?!값)|곳/.test(s);
  const only = !r.chips.length && !r.rm.length && !r.left && !r.bud && !r.budQ && !r.cheaper && !r.cmD;
  if (last?.k === "money" && only && !wants && (r.amts.length || r.first != null) && !r.amts.some((a) => a.k === "price" && !last.p)) {
    // '5천만 원 더 있으면?' '7억이면?' → 같은 계산을 다시
    takeMoney(d, r.amts, s, e, r);
    return go(d, e);
  }
  if (last?.k === "money" && last.p && !wants && r.chips.length === 1 && r.chips[0].t === "pmax" && r.amts.length === 1) { d.goal = { ...last, p: r.amts[0].v }; return go(d, e); }

  // 찾기
  d.goal = { k: "find", ...(than && near ? { than: near } : {}) };
  const no = remove(d, r.rm);
  const m = takeMoney(d, r.amts, s, e, r);
  if (r.bud || m.own) d.noBud = false;
  if (m.own && !r.chips.some((c) => c.t === "pmax") && d.chips.some((c) => c.t === "pmax") && !d.chips.some((c) => c.t === "bud") && r.amts.some((a) => a.k === "cash" || a.k === "inc" || a.k === "minc")) { d.chips = d.chips.filter((c) => c.t !== "pmax"); d.chips.push({ t: "bud" }); }
  if (r.bud && !d.chips.some((c) => c.t === "bud")) { if (!r.chips.some((c) => c.t === "pmax")) d.chips = d.chips.filter((c) => c.t !== "pmax"); d.chips.push({ t: "bud" }); }
  const hadCm = d.chips.some((c) => c.t === "cm");
  putChips(d, r);
  d.pri = addPri(d.pri, r.pri);
  if (r.budQ) d.todo.push({ k: "bw" });
  if (r.amb) d.todo.push({ k: "region", ...r.amb });
  if (r.sido) {
    d.chips = d.chips.filter((c) => c.t !== "region" || r.chips.includes(c));
    if (r.chips.some((c) => c.t === "place" || (c.t === "cm" && c.n))) { if (r.chips.some((c) => c.t === "cm")) d.info.push(`${r.sido} 안으로만 좁히지는 못했어요. 구·시를 말하면 좁혀요`); } else d.todo.push({ k: "sido", sd: r.sido });
  }
  if (r.work2) d.info.push(`직장은 한 곳만 넣을 수 있어요. ${r.work2}은 뺐어요`);
  if (r.workMiss) d.todo.push({ k: "work", n: r.workMiss });
  if (r.cheaper) d.todo.push({ k: "price" });
  const miss = r.chips.filter((c) => c.t === "miss").map((c) => (c as { v: string }).v);
  if (miss.length) d.info.push(`${miss.join("·")} 조건은 앱 자료로 못 찾아요`);
  if (no.length && !r.chips.length) d.info.push(`${no.join("·")} 조건은 지금 없어요`);
  if (!r.cmV && !hadCm && r.chips.some((c) => c.t === "cm" && c.n)) d.info.push("출퇴근 시간은 60분으로 넣었어요");
  d.left = r.left;
  const did = cond || r.chips.some((c) => c.t !== "miss") || r.amts.length > 0 || r.bud || r.budQ || r.cheaper || r.sido || r.amb || r.workMiss || r.cmD || r.first != null;
  if (!did && !r.left) {
    d.goal = last; d.info = [];
    if (miss.length) return { d, out: { k: "txt", t: `${miss.join("·")} 조건은 앱 자료로 못 찾아요. 지역·가격·출퇴근·역·학교·연식으로 말해 주세요.` } };
    if (/다른\s*(지역|동네|곳|데|구)/.test(s) && d.chips.length) return { d, out: { k: "txt", t: "어느 구·시로 바꿀까요?" } };
    if (wants && (d.chips.length || d.inc != null || d.cash != null)) return go({ ...d, goal: { k: "find" } }, e);
    return { d, out: { k: "txt", t: `${HOME}.`, btns: EX.slice(0, 2).map((x) => ({ t: x, say: x })) } };
  }
  return go(d, e);
}

/** AI 답을 받은 뒤. raw가 없으면 실패(why) */
export function afterAi(d0: Dlg, res: { ok: boolean; out?: unknown; why?: string }, q: string, e: Env): Step {
  const d: Dlg = { ...d0, chips: [...d0.chips], info: [...d0.info] }, left = d.left;
  d.left = "";
  const has = d.chips.length > 0;
  if (!res.ok) {
    const why = res.why === "limit" ? "오늘 AI 사용량이 다 찼어요" : res.why === "busy" ? "지금 AI 요청이 많아요" : res.why === "off" ? "지금은 AI를 쓸 수 없어요" : "AI 답을 받지 못했어요";
    if (!has) { d.goal = null; return { d, out: { k: "txt", t: `${why}. 지역·가격처럼 짧게 말하거나 조건을 직접 골라 주세요.`, btns: [{ t: "조건 직접 고르기", nav: "pick" }] } }; }
    const x = leftTxt(left); d.info.push(x ? `${why}. 못 읽은 말: ${x}` : why);
    return go(d, e);
  }
  const a = addAi([], res.out, q, e.P);
  const add = a ? a.chips.filter((c) => c.t === "miss" || c.t === "region" || !d.chips.some((x) => x.t === c.t)).filter((c) => !(c.t === "region" && d.chips.some((x) => x.t === "region" && x.li.some((l) => c.li.includes(l))))) : [];
  const real = add.filter((c) => c.t !== "miss"), miss = add.filter((c) => c.t === "miss").map((c) => (c as { v: string }).v), pk = a ? Object.keys(a.pri).length : 0;
  if (a) d.pri = addPri(d.pri, a.pri);
  if (!real.length && !pk && !has) { d.goal = null; return { d, out: { k: "txt", t: miss.length ? `${miss.join("·")} 조건은 앱 자료로 못 찾아요. ${HOME}.` : `잘 못 알아들었어요. ${HOME}.`, btns: EX.slice(0, 2).map((x) => ({ t: x, say: x })) } }; }
  if (miss.length) d.info.push(`${miss.join("·")} 조건은 앱 자료로 못 찾아요`);
  else if (!real.length && !pk) noRead(d, left);
  d.chips = mergeChips(d.chips, real);
  return go(d, e);
}

/** 칩을 눌러 고치거나 뺐을 때(화면) */
export function setChips(d0: Dlg, chips: Chip[], e: Env): Step {
  const had = d0.chips.some((c) => c.t === "bud"), d: Dlg = { ...d0, chips, info: [], ask: null, todo: [], left: "", goal: { k: "find" } };
  if (had && !chips.some((c) => c.t === "bud")) d.noBud = true;
  return go(d, e);
}
/** 돈 칩을 고쳤을 때 */
export function setMoney(d0: Dlg, m: { inc?: number; cash?: number }, e: Env): Step {
  return go({ ...d0, ...m, chips: [...d0.chips], info: [], ask: null, todo: [], left: "" }, e);
}

// ── 결과가 없거나 적을 때 대안 ──
export interface Alt { t: string; n: number; chips: Chip[]; /** 모은 돈 더함(억) */ cash?: number }
/** 이미 받은 단지 자료로 센 대안. count: 그 조건으로 맞는 곳 수(부르는 쪽이 넣음). 늘어나지 않는 것은 뺌 */
export function altsOf(chips: Chip[], now: number, cash: number | null, count: (chips: Chip[], addCash: number) => number): Alt[] {
  const o: Alt[] = [], push = (t: string, cs: Chip[], c = 0) => { const n = count(cs, c); if (n > now) o.push({ t, n, chips: cs, ...(c ? { cash: c } : {}) }); };
  if (chips.some((c) => c.t === "bud") && cash != null) push("모은 돈 5천만 원 더", chips, 0.5);
  const up = (t: "pmax" | "cm", v: number, s: string) => { if (chips.some((c) => c.t === t)) push(s, chips.map((c) => (c.t === t ? { ...c, v: Math.round((c.v + v) * 100) / 100 } : c) as Chip)); };
  up("pmax", 0.5, "가격 5천만 원 더");
  const cm = chips.find((c) => c.t === "cm") as { v: number } | undefined;
  if (cm && cm.v <= 140) up("cm", 10, "출퇴근 10분 더");
  const rm: Alt[] = [];
  // 지역은 빼지 않음: 받지 않은 곳까지 세야 해서
  for (const c of chips) { if (c.t === "region" || c.t === "miss" || c.t === "size") continue; const cs = chips.filter((x) => x !== c), n = count(cs, 0); if (n > now) rm.push({ t: `'${chipTxt(c)}' 빼기`, n, chips: cs }); }
  // 하나만 바꿔서는 안 늘면 두 조건을 함께 뺀 것 중 가장 많은 것 하나
  if (!o.length && !rm.length) {
    const xs = chips.filter((c) => c.t !== "region" && c.t !== "miss" && c.t !== "size");
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { const cs = chips.filter((x) => x !== xs[i] && x !== xs[j]), n = count(cs, 0); if (n > now && n > (rm[0]?.n ?? 0)) rm[0] = { t: `'${chipTxt(xs[i])}'·'${chipTxt(xs[j])}' 빼기`, n, chips: cs }; }
  }
  return [...o, ...rm.sort((a, b) => b.n - a.n).slice(0, 3)];
}
