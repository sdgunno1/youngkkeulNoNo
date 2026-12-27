// AI 대화의 청약·전세·규제지역·용어 문답: 한 문장 → 답 한 장이나 되묻기 하나(순수 함수, 화면·저장·통신 없음)
// - 이 파일에는 외부로 글을 보내는 길이 없다. 못 알아들으면 다시 묻거나 null(집 찾기·돈·단지 대화가 봄)
// - 들은 값만 me에 둔다. 안 들은 값은 '아니오'가 아니라 모름: 답에 꼭 필요하면 하나씩 묻고, 모른다고 하면 '확인 필요'로 보인다
// - 이미 아는 값을 '○○이면?'으로 바꿔 물으면 이번 답에만 쓴다(Ov). 저장한 내 청약 정보·내 예산은 읽기만 한다
// 말 읽기 aplDlg.ts·jeoDlg.ts, 답 모양 aplAns.ts·jeoDlg.ts, 계산 apl.ts·jeonse.ts
import { INC, ME0, SP_IDX, match, rank1, specials, type AplMe, type Notice, type SpKey, type St } from "./apl";
import type { Places } from "./ai";
import { findName, josa, type AptRef, type Ix } from "./aptName";
import { val } from "./policy";
import { ASKBAN, J_SAFE, SHY } from "./say";
import { CAPITAL } from "./sido";
import { readMoney } from "./money";
import { CARDS, FULL, atAns, budOne, depAns, depFamAns, focAns, fullAns, homeYrAns, incAns, laterAns, laterAsk, laterMe, laterNo, laterTwo, listAns, matchAns, nmOf, noHomeAns, stOf, noticeAns, ntOf, pick, rank1Ans, rankAns, scoreAns, spAns, supOne, tyAns, useTxt, whenAns, type ABtn, type AplData, type AskLeaf, type Filt, type NFoc, type SpR, type UseK, type View } from "./aplAns";
import { areaIn, findNotice, focN, gotMe, labels, laterKid, laterOf, mergeF, nthOf, onlyAmt, onlyFoc, onlyReg, otherOf, pickOne, readFilt, readHome, readMe, readReg, resOf, spOf, spread, supOf, type Later, type MeQ, type MeRead } from "./aplDlg";
import { HUG0, REG_RE, hugAns, hugAsk, hugNeed, hugRead, isHug, isJLoan, isStamp, isSteps, jLoanAns, noTerm, noTermAns, regAll, stampAns, stepOne, stepsAns, termAns, type Hug, type HugQ } from "./jeoDlg";
import { areaAns, areaK, type AreaK } from "./areaAns";

/** 대화 바깥에서 넘겨받는 것 */
export interface AskEnv {
  P: Places; /** 구·시(번호 = 자리) */ L: AskLeaf[]; /** 오늘 YYYY-MM-DD(한국 시간) */ d: string; /** 청약 공고(받기 전이면 null) */ A: AplData | null;
  /** 저장한 내 청약 정보에서 적힌 칸(적은 적이 없으면 null) */ me: Partial<AplMe> | null;
  /** 저장한 내 예산이나 대화에서 말한 소득(만 원)·가구원 수·맞벌이 */ bud: { inc: number | null; hm: number | null; dual: boolean | null };
  /** 내 예산의 최대 집값(억), 수도권·그 밖. 모르면 null */ max: { cap: number; loc: number } | null;
  /** 단지 이름 자료 */ ix?: Ix | null; /** 이 말이 가리키는 단지(이름을 말했거나 보고 있는 단지) */ apt?: AptRef | null; /** 그 단지에 말한 전세 보증금(만 원) */ dep?: number | null; /** 지금 열어 둔 공고 번호 */ apl?: number | null;
  /** 이 말을 집 찾기·돈·단지 대화가 알아듣는지 */ other?: (s: string) => boolean; /** 그쪽 대화가 되묻고 답을 기다리는 중 */ busy?: boolean;
  /** 가점을 볼 때(앞날). askStep이 넣음 */ at?: Later;
}
/** 되물은 것 */
export type Q = { k: "me"; f: MeQ } | { k: "apl"; ids: number[] } | { k: "hug"; f: HugQ } | /** 전세 위험을 볼 단지 이름(대화 머리 dlg.ts가 이름을 읽음). dep 말한 보증금 */ { k: "jeo"; dep: number | null };
/** 하려던 일. t 특공 유형, i 공고 번호(null이면 공고와 상관없이) */
export type Goal =
  | { k: "find" } | { k: "one"; foc: NFoc | null } | { k: "score"; /** 앞날의 가점(없으면 지금) */ at?: Later } | { k: "sp"; t: SpKey | null; i: number | null } | { k: "inc"; t: SpKey | null; i: number | null } | { k: "rank"; i: number | null }
  | { k: "match"; bud: boolean; area: boolean } | { k: "dep"; res: string | null; area: number | null } | { k: "hug" } | /** 곁들여 물은 것. bk 그전에 보던 공고·목록·계산 */ { k: "reg"; bk?: Goal; /** 물은 것(없으면 규제지역) */ w?: AreaK } | { k: "etc"; bk?: Goal };
export interface AskSt {
  /** 들은 내 이야기(있는 칸만) */ me: Partial<AplMe>; /** 지금 무주택이라고만 들음 */ nh: boolean; /** 집이 있거나 있었다고만 들음 */ own2: boolean; /** 부모님과 산다고만 들음 */ parQ: boolean; /** 예전 집을 가졌던 사람이 배우자라고 들음 */ spPast?: boolean; /** 통장이 1년이 안 됐다고만 들음(몇 개월인지 모름) */ aLow?: boolean; /** 65세 이상 부모님을 모신다고만 들음(몇 분인지 모름) */ par1?: boolean; /** 모른다고 한 것 */ unk: MeQ[];
  /** 세전 연봉(만 원) */ inc: number | null; hm: number | null; dual: boolean | null;
  /** 공고를 찾던 조건 */ f: Filt | null; /** 마지막 목록 */ list: number[]; /** 마지막으로 본 공고 */ cur: number | null; hug: Hug; goal: Goal | null; q: Q | null;
  /** 앞서 말할 때 열려 있던 공고 화면 번호 */ seen?: number | null;
}
export const ASK0: AskSt = { me: {}, nh: false, own2: false, parQ: false, unk: [], inc: null, hm: null, dual: null, f: null, list: [], cur: null, hug: HUG0, goal: null, q: null };
export interface AskStep { st: AskSt; v: View; /** 뜻이나 세는 법만 알려 준 답(다른 대화가 묻던 것이 있으면 이어서 물음) */ tell?: boolean }
/** 이번 답에만 쓰는 값 */
interface Ov { me: Partial<AplMe>; inc?: number; hm?: number; dual?: boolean; /** 바로 앞 답에서 보여 준 공고 */ seen?: number | null }

const APL = /청약(?!\s*(통장|저축))|분양(?!권)|당첨자\s*발표|발표\s*(를\s*)?(기다|대기)|특별\s*공급|특공|가점|예치금|모집\s*공고|입주자\s*모집|무순위|줍줍|(^|\s)공고(를|는|가|도)?\s*(보여|목록|있|뭐|알려|전체|좀|나온|나왔|나와|나올|언제\s*(떠|나)|떴)|(접수|신청|마감|진행)\S*\s*공고|^((새|새로운|이번\s*(주|달)|다음\s*(주|달)|오늘|내일)\s*)?공고[\s?!.]*$/;
/** 공고 이름과 함께면 청약 이야기 */
const APL2 = /발표|접수|당첨|모집|입주자|공고/;
/** 공고 이름이 맞을 때만 청약 이야기 */
const APL3 = /언제\s*까지|마감/;
const HERE = /여기|이\s*(공고|청약|거|곳|아파트|단지)(?![가-힣]*\s*중)|이거|그\s*(공고|청약|거|곳)|그거|거기/;
const CAN = /돼|되나|되니|되는지|되는\s*(거|건|지)|될까|되려면|되요|가능|자격|해당|대상|넣을\s*수|신청\s*할?\s*수|받을\s*수|조건|못\s*(해|하나|하는|넣)/;
/** 공고를 찾는 말 */
const HUNT = /(청약|공고|곳|단지|분양|특공|특별\s*공급|물량|아파트|데)\s*(이|은|을|를|도|가)?\s*(뭐가?\s*|좀\s*|어디\s*)*(있|찾|보여|목록|나온|나와|나오)|있는(\s*(청약|공고|곳|단지|분양)|\s+데)/;
const MINE = /(나|내|저|제|우리)(한테|에게|게|가|는|도|랑|의)?\s*(조건\S*\s*)?(딱\s*)?(맞는|맞을|맞춤|해당|어울|넣을\s*수|넣을\s*만|신청할\s*(수|만)|가능한|될\s*만|되는)|맞는\s*(청약|공고|거|곳|것)|맞춤\s*청약|(어디|어느|뭐|뭘|무슨)\S*\s*(청약\S*\s*)?(에\s*)?(넣을까|넣지|넣는\s*게|넣으면|넣어야)|청약\S*\s*추천|추천\S*\s*청약|(나|내가|저|제가)\s*(어디|어떤|무슨)\S*\s*(청약|넣)/;
/** 되나 안 되나를 대신 정해 달라는 말 */
const NOANS = /당첨\s*(될|되나|되니|돼|확률|가능|컷)|붙을|넣어도\s*(될|돼|되|괜찮)|넣을까\s*말까|넣는\s*게\s*(좋|나|낫)|유리|좋을까|괜찮을까|해도\s*(될|돼|괜찮)/, RIVAL = /경쟁률|커트라인|커트\s*라인|당첨\s*(가점|컷|선)|컷트?(?![가-힣])/;
const NOKIND = /미분양|무순위|줍줍|취소\s*후|오피스텔|임대|행복\s*주택|사전\s*청약/;
/** 임대주택 이야기('도무스서초청년주택'처럼 이름에 붙은 말은 아님) */
const RENT = /(^|[^가-힣\d])(행복\s*주택|(국민|영구|공공|매입|통합\s*공공|전세|민간)\s*임대|장기\s*전세|청년\s*안심\s*주택|역세권\s*청년|청년\s*주택|임대\s*(주택|아파트))/;
/** 앱에 자료가 없는 청약 규칙 */
const LIM: [RegExp, string][] = [[/재\s*당첨/, "재당첨 제한"], [/(청약|당첨|접수|신청)\S*\s*(취소(?!분|된\s*(물량|거|집))|포기|철회)|부적격/, "청약 취소·포기"], [/전매|당첨[^?]{0,16}(못|안|바로|언제)\s*(팔|되팔)|당첨[^?]{0,16}팔\s*(수|아도)/, "전매 제한"], [/거주\s*의무|의무\s*거주/, "거주 의무"], [/외국인(?!사택)/, "외국인 청약"]];
/** 앱에 자료가 없는 임대차 이야기 */
const LIMJ: [RegExp, string][] = [[/계약\s*갱신|갱신\s*(청구|요구)|재계약|묵시적|(전세|계약)\s*만기/, "계약 갱신"], [/임대차\s*(3|삼)\s*법|전월세\s*(상한|신고)/, "임대차 3법"], [/특약/, "특약"], [/임차권\s*등기|보증금[^\d,.]{0,6}(못|안)\s*(돌려|받|줘|주|내|빼)/, "보증금을 못 돌려받을 때의"]];
/** 청약을 어떻게 하는지 묻는 말 */
const HOW = /청약\S*\s*((신청|접수)\S*\s*)?(어떻게|어디서|어디에서)\s*(해|하|넣|신청|접수)|청약\S*\s*((신청|접수)\s*)?((넣|하|신청하)는\s*)?(법|방법)|(모집\s*공고|공고문)\S*\s*(어디|어떻게)|청약\S*\s*처음/;
/** 유형을 바꿔 묻는 말('생애최초는?'·'다자녀는요') */
const TYPEQ = /(신혼(\s*부부)?|생애\s*최초|생초|신생아|다자녀|노부모(\s*부양)?|청년)\s*(특공|특별\s*공급)?\s*(은|는|도)(요)?\s*([?？!.,]|$)/;
const NHY = /무\s*주택\s*기간[^\d]*(뭐|언제|어떻게|계산|부터|기준|뜻|세는|세나|세요|[?？]\s*$)|^무\s*주택\s*기간[\s?!.]*$/;
/** 무주택인지·부양가족에 드는지 묻는 말('나 무주택이야' 같은 내 이야기는 아님) */
const NHQ = /무\s*주택(자|세대[가-힣]*)?\s*(이?야|인가|인지|이?에요|예요|이?냐|맞|아니|으로|인정|되|돼)[가-힣\s]*[?？]\s*$|무\s*주택[가-힣]*\s*(기준|인정|뭐|뜻|무슨)/, DEPQ = /^부양\s*가족[\s!.]*$|부양\s*가족[^\d]*([?？]\s*$|기준|누구|어디까지|인정|들어가|포함|되|돼|뭐)/;
/** 묻기를 그만두는 말. '안 했어요'·'안 됐어요'는 답이라 아님 */
export const STOP = /^((아|어|음|에이|아이|에)[,\s]+)?(아니(요|야)?[,\s]*)?((이제|그냥|그만)\s*)?((나중|다음|이따(가)?)(에)?\s*(할|하|볼|다시|알아)|취소|그만|됐(어|습|네|다|음|거든)|안\s*할(래|게|거|꺼|란)|관둬|관둘|중단|멈춰|하기\s*싫|필요\s*없)[가-힣\s]{0,8}[.!~]*$/;
export const STOP_T = "네, 그만할게요. 또 궁금하면 말해 주세요.";
/** 집 찾기·대출 말 */
const HOMEQ = /매매|매물|역세권|출퇴근|통근|학군|초품아|찾아|근처|대출|디딤돌|보금자리|버팀목|취득세|복비|상환|이자|시세|얼마까지|월\s*(에\s*)?얼마|얼마\s*(씩\s*)?(내|갚)/;
/** 모은 돈·빚 이야기(집 찾기·돈 계산이 봄) */
const CASHQ = /현금|모은|모았|모아\s*(둔|놓)|예금|적금|종잣|시드|수중|자금|퇴직금|신용|빚|갚|남았|빼면/;
/** 집 찾기 조건이나 다른 물음(공고 목록 이야기 중에 나오면 청약이 아님) */
const HOMEC = /(^|\s)역(\s|$)|역세|가까|초등|학교|학군|학원|신축|구축|년\s*(이내|이하|차|된)|출퇴근|통근|회사|직장|\d\s*분|몇\s*분|걸려|주차|\d\s*평|㎡|사려|사고\s*싶|살\s*만한|살\s*수|비교|까지는|(^|\s)집|아파트|단지/;
/** 살 집을 찾는 말 */
/** 내게 맞는 청약을 보다가 집 찾기·돈 계산으로 넘어간 말 */
const MOVE = /전세|월세|매매|매물|대출|얼마|근처|주변|인근|역세|(^|\s)집(?!\s*없)|살\s*수(?![가-힣\s]*(거|것)\s*만)/;
const WISH = /싶|구하|구해|알아보|이사|매매|사려|사면|살까|살\s*수|신축|구축|역세|출퇴근|가까/;
/** 보증보험 물음의 답이 아닌 말 */
const NOHUG = /이자|상환|월\s*(에\s*)?얼마|취득세|복비|얼마\s*까지|연봉|월급|소득|벌어|버는|통장|저축|지원|매달|한\s*달|실수령|세후|세전|이하|이내|미만|찾|근처|[가-힣]역|학교|학군|신축|평(?![가-힣])|㎡|회사|직장|살\s*수|사려|살까|어때|곳|현금|모은|모았|모아\s*(둔|놓)|예금|적금|종잣|수중|자금|퇴직금|신용|갚|남았|빼면|대출[^,.]{0,8}받/;
/** 하던 계산에 쓰는 값을 말했나 */
const SC_K = ["age", "married", "myr", "own", "homes", "sold", "minors", "adults", "acct", "spAcct", "par", "par65", "head"], RK_K = ["acct", "pays", "dep", "own", "homes", "head", "win5"];
function rel(k: string, r: MeRead, res: boolean): boolean {
  const ks = [...Object.keys(r.me), ...(r.add ?? []).map((a) => a.k as string)], me = !!(r.nh || r.own2 || r.parQ || r.kid);
  if (k === "inc") return r.inc != null || r.hm != null || r.dual != null || !!r.net || r.me.minors != null || r.me.married != null;
  if (k === "score") return me || ks.some((x) => SC_K.includes(x));
  if (k === "rank") return res || !!r.nh || ks.some((x) => RK_K.includes(x));
  return res || me || ks.length > 0;
}
const IFQ = /(이?면|라면|다면)(은|요)?(?=[\s?,.!]|$)/;
const NAMEY = /\d|블록|블럭|지구|단지|bl$|래미안|자이|힐스테이트|푸르지오|더샵|캐슬|아이파크|편한세상|에피트|해모로|롯데|현대|한신|주공|더휴|센트럴|파크|시티|포레|리버|엘리움|엘리온|스위첸|호반|우미|중흥|반도|데시앙|하늘채|꿈에그린|위브|아테라|아너|팰리스/i;
const OKUNK: MeQ[] = ["tax5", "baby", "par", "head"];
const b = (...x: string[]): ABtn[] => x.map((t) => ({ t, say: t }));

// ── 지금 아는 값 ──
interface Know { m: Partial<AplMe>; /** 지금 집이 없다고만 앎 */ nh: boolean; /** 통장이 1년이 안 됐다고만 앎 */ aLow: boolean; /** 예전 집이 배우자 것이었음 */ spPast: boolean; /** 부모님이 몇 분인지는 모름 */ par1: boolean; inc: number | null; hm: number | null; dual: boolean | null }
/** 저장한 값 < 들은 값 < 이번에만 바꾼 값. 들은 말과 어긋나는 저장값(혼인·집·부모에 딸린 칸)은 버림 */
function knowOf(st: AskSt, e: AskEnv, ov: Ov): Know {
  const sv: Partial<AplMe> = { ...(e.me ?? {}) }, h: Partial<AplMe> = { ...st.me, ...ov.me };
  if (h.married != null && h.married !== sv.married) { delete sv.myr; delete sv.spAcct; }
  if (st.nh && !h.own && sv.own === "now") delete sv.own;
  if ((h.own && h.own !== sv.own) || !sv.own) { delete sv.sold; delete sv.homes; }
  if (h.par != null && h.par !== sv.par) delete sv.par65;
  const m = { ...sv, ...h };
  return { m, nh: st.nh && !m.own, aLow: !!st.aLow && ov.me.acct == null, spPast: !!st.spPast && m.own === "past", par1: !!st.par1 && ov.me.par == null, inc: ov.inc ?? st.inc ?? e.bud.inc, hm: ov.hm ?? st.hm, dual: ov.dual ?? st.dual };
}
const full = (m: Partial<AplMe>): AplMe => ({ ...ME0, ...m });
/** 저장한 것과 다른 값을 들었나(저장 버튼을 보일지) */
const unsaved = (st: AskSt, e: AskEnv) => (Object.keys(saveOf(st)) as (keyof AplMe)[]).some((k) => !e.me || e.me[k] !== st.me[k]);
/** 내 청약 정보에 저장할 값: 들은 칸만(다른 칸은 그대로 둠) */
export function saveOf(st: AskSt): Partial<AplMe> { const o = { ...st.me }; if (st.aLow) delete o.acct; if (st.par1) { delete o.par; delete o.par65; } return o; } // '1년 안 됐어요'만 들은 통장, 몇 분인지 모르는 부모님은 저장하지 않음

/** 읽은 내 이야기를 기억에 넣음. 이미 아는 값을 '○○이면?'으로 물으면 이번 답에만 */
function keep(st: AskSt, r: MeRead, e: AskEnv, s: string, q: MeQ | null): Ov {
  const ov: Ov = { me: {} }, was = knowOf(st, e, ov), iff = IFQ.test(s) && !q, me = { ...r.me };
  if (q === "par") { // 65세 이상인지까지 물은 것: 몇 분인지는 앞에서 들은 값을 둠
    if (me.par === 0 && was.m.par) { delete me.par; me.par65 = false; } else if (me.par === 1 && (was.m.par ?? 0) > 1) delete me.par;
  }
  const mm = me as Record<string, unknown>, wm = was.m as Record<string, unknown>;
  for (const k of Object.keys(mm)) {
    if (iff && (wm[k] != null || (r.parIf && k === "par" && st.goal && CTX.has(st.goal.k)))) { if (wm[k] !== mm[k]) (ov.me as Record<string, unknown>)[k] = mm[k]; } else (st.me as Record<string, unknown>)[k] = mm[k];
  }
  // '통장 3년 더 있으면'·'하나 더 낳으면': 아는 값에 더해 이번 답에만
  for (const a of r.add ?? []) { const v = ov.me[a.k] ?? st.me[a.k] ?? was.m[a.k]; if (v != null && (a.k !== "acct" || !st.aLow)) ov.me[a.k] = Math.round((v + a.n) * 100) / 100; }
  if (r.parIf && ov.me.par && was.m.head == null) ov.me.head = true;
  if (st.me.married === false) { delete st.me.myr; delete st.me.spAcct; }
  if (st.me.own && st.me.own !== "past") delete st.me.sold;
  if (r.nh && !me.own) { if (st.me.own === "now") delete st.me.own; if (!st.me.own) st.nh = true; }
  if (me.own) { st.nh = false; st.own2 = false; }
  if (r.own2) st.own2 = true;
  if (me.own) st.spPast = !!r.spPast; else if (r.spPast) st.spPast = true;
  if (st.me.acct != null && me.acct != null && ov.me.acct == null) st.aLow = !!r.aLow;
  if (r.parQ && was.m.par == null) st.parQ = true;
  if (st.me.par != null) st.parQ = false;
  if (me.par != null || me.par65 === false) st.par1 = q === "par" && !!me.par && !r.parN && ov.me.par == null;
  const put = (k: "inc" | "hm" | "dual", v: number | boolean | undefined) => { if (v == null) return; const w = was[k]; if (iff && w != null) { if (w !== v) (ov as unknown as Record<string, unknown>)[k] = v; } else (st as unknown as Record<string, unknown>)[k] = v; };
  put("inc", r.inc); put("hm", r.hm); put("dual", r.dual);
  if (r.idk && q && OKUNK.includes(q)) st.unk = [...new Set([...st.unk, q])];
  st.unk = st.unk.filter((k) => !(k in st.me));
  return ov;
}

// ── 되묻기 ──
const ASK: Record<MeQ, [string, string[]]> = {
  age: ["만 나이가 어떻게 돼요?", ["30살", "35살", "40살", "45살"]], married: ["결혼했으면 혼인신고한 지 몇 년 됐어요?", ["미혼이에요", "3년", "7년", "15년"]], myr: ["혼인신고한 지 몇 년 됐어요?", ["1년", "3년", "7년", "15년"]],
  own: ["집을 가진 적이 있어요? 같은 등본 가족까지요.", ["가진 적 없어요", "예전에 있었어요", "지금 있어요"]], own2: ["지금도 집이 있어요?", ["지금 있어요", "팔았어요"]], sold: ["집을 판 지 몇 년 됐어요?", ["1년", "3년", "5년", "10년"]],
  minors: ["미성년 아이는 몇 명이에요?", ["없어요", "1명", "2명", "3명"]], acct: ["내 청약통장은 만든 지 몇 년 됐어요?", ["없어요", "2년", "5년", "10년"]], spAcct: ["배우자 청약통장은 만든 지 몇 년 됐어요?", ["없어요", "2년", "5년", "10년"]],
  tax5: ["소득세를 5년 이상 냈어요? 직장이나 사업 소득이요.", ["네", "아니요", "잘 몰라요"]], baby: ["2세 미만 아이가 있거나 임신 중이에요?", ["네", "아니요"]],
  par: ["65세 이상 부모님과 3년 이상 같은 등본에 살아요?", ["네", "아니요"]], parN: ["3년 이상 같은 등본에서 함께 산 부모님은 몇 분이에요?", ["1명", "2명", "3년 안 됐어요"]], head: ["세대주예요?", ["네", "아니요", "잘 몰라요"]],
  sido: ["어디에 살아요?", ["서울", "경기", "인천", "부산"]], inc: ["가구 전체 세전 연봉은 얼마예요?", ["5천만 원", "7천만 원", "1억 원", "1억 5천만 원"]], hm: ["가족은 모두 몇 명이에요?", ["2명", "3명", "4명", "5명"]], dual: ["맞벌이예요?", ["맞벌이예요", "외벌이예요"]],
};
/** 되묻는 글. pre: '잘 못 알아들었어요.' 같은 앞말 */
export function qView(q: Q, st: AskSt, e: AskEnv, info: string[] = [], pre = ""): View {
  const at = pre ? pre + " " : "";
  if (q.k === "hug") { const v = hugAsk(q.f, st.hug); return { ...v, t: at + v.t, info }; }
  if (q.k === "jeo") return { t: `${at}어느 단지예요? 이름을 말하면 전세가율을 보여 드려요.`, info, btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }, { t: "보증보험 금액 조건", say: "전세보증보험 돼?" }] };
  if (q.k === "apl") { const l = labels(e.A!, q.ids), blk = l.every((x) => /블록|블럭|BL$|^\S*\d\S*$/i.test(x)); return { t: `${at}${blk ? "어느 블록이에요?" : "어느 공고예요?"}`, info, btns: b(...l) }; }
  let [t, x] = ASK[q.f];
  if (q.f === "acct" && st.aLow) { t = "통장은 만든 지 몇 개월 됐어요?"; x = ["3개월", "6개월", "9개월", "11개월"]; }
  if (q.f === "own" && st.nh) { t = "전에 집을 가진 적이 있어요?"; x = ["가진 적 없어요", "예전에 있었어요"]; }
  return { t: at + t, info, btns: b(...x) };
}

// ── 가점 ──
/** at 앞날의 가점이면 그사이 만 30세가 되는지까지 봄 */
const scoreNeed = (m: Partial<AplMe>, st: AskSt, at?: Later): MeQ | null => {
  if (!m.age) return "age";
  if (m.married == null) return "married";
  if (m.married && m.myr == null) return "myr";
  if ((m.married || (at?.k === "pt" ? true : at?.k === "at" ? laterMe(full(m), Math.max(...at.mo)).age >= 30 : Math.max(m.age, at?.k === "age" ? at.n : 0) >= 30)) && !m.own) return st.own2 ? "own2" : "own"; // 30세 미만 미혼은 집을 가진 적이 있어도 무주택기간이 0점
  if (m.own === "past" && m.sold == null) return "sold";
  if (m.married && m.minors == null) return "minors";
  if (m.acct == null || st.aLow) return "acct";
  if (m.married && m.spAcct == null) return "spAcct";
  if ((st.parQ && m.par == null) || st.par1) return "parN";
  return st.me.par && m.head == null && !st.unk.includes("head") ? "head" : null;
};

// ── 특별공급 ──
const SPS: SpKey[] = ["nw", "lf", "bb", "mc", "op", "yg"], ORD: MeQ[] = ["age", "married", "myr", "own", "minors", "acct", "tax5", "baby", "par", "head"];
/** 유형마다 꼭 알아야 하는 것(하나만 물었을 때 묻는 순서) */
const NEED: Record<SpKey, MeQ[]> = { nw: ["married", "myr", "own", "minors", "acct"], lf: ["own", "tax5", "acct", "married", "minors"], bb: ["baby", "own", "acct"], mc: ["minors", "own", "acct"], op: ["par", "own", "acct", "head"], yg: ["age", "married", "own", "acct"] };
const UNK_T: Partial<Record<MeQ, string>> = { tax5: "소득세를 5년 이상 냈는지 확인해 주세요", baby: "2세 미만 아이(임신 포함)가 있을 때만 돼요", par: "65세 이상 부모님을 3년 이상 같은 등본으로 모실 때만 돼요", head: "세대주인지 확인해 주세요" };
function hasFor(k: SpKey, f: MeQ, K: Know, d: string): boolean {
  const m = K.m;
  if (f === "age") return !!m.age;
  if (f === "myr") return m.married === false || m.myr != null;
  if (f === "own") return !!m.own || (K.nh && k !== "lf" && k !== "yg"); // 생애최초·청년은 가진 적이 있는지까지
  if (f === "minors") return m.minors != null || (k === "nw" && !(m.married && (m.myr ?? 0) > val("spRule", d).nwYrs)) || (k === "lf" && (m.married === true || !!m.baby));
  if (f === "acct") return m.acct != null && !K.aLow;
  if (f === "par") return m.par === 0 || (m.par != null && m.par65 != null);
  return m[f as "acct"] != null;
}
/** 특공 글 다듬기: 되풀이되는 소득 안내와 입력칸 안내를 빼고, 확인할 것부터 */
const whyOf = (w: string, st: St): { why: string[]; ck: number } => {
  const x = w.split(" · ").map((y) => y.trim().replace(/무주택세대구성원만\(세대원 모두 집 없어야\)/, "세대원 모두 집이 없어야 해요").replace(/\s*[—-]\s*공고문 확인$/, "")).filter((y) => y && y !== INC && y !== "배점" && !/고르면|적으면|소득·자산/.test(y));
  const ck = (y: string) => /확인|이상인지|1순위[:\s]|^예치금|^납입|^저축액/.test(y), a = st === "chk" ? x.filter(ck) : [];
  return { why: [...a, ...x.filter((y) => !a.includes(y))], ck: a.length };
};
/** 이 공고의 '확인 필요'를 풀 수 있는, 아직 안 들은 것 */
const more = (m: Partial<AplMe>, n: Notice | null): string[] => (!n ? [] : n.pub ? [...(m.pays == null ? ["납입 횟수"] : []), ...(m.dep == null ? ["통장에 넣은 돈"] : [])] : [...(m.sido ? [] : ["사는 곳"]), ...(m.dep == null ? ["통장에 넣은 돈"] : [])]);
/** 유형 하나: 정해졌으면 r, 더 물어야 하면 need. 모르는 값을 가장 좋게 넣어도 안 되면 묻지 않고 '해당 없음' */
function judge(k: SpKey, K: Know, unk: MeQ[], n: Notice | null, d: string): { r: SpR | null; need: MeQ[] } {
  const miss = NEED[k].filter((f) => !hasFor(k, f, K, d)), SR = val("spRule", d), m = full(K.m);
  if (K.nh) m.own = "past"; // 지금 집이 없는 것까지만 앎
  const sp0 = k === "lf" && K.spPast; if (sp0) m.own = "none"; // 배우자가 예전에 가졌던 집을 세는지는 앱에 자료가 없음: '확인 필요'까지만
  for (const f of miss) {
    if (f === "age") m.age = SR.yg[0]; else if (f === "married") m.married = k !== "yg"; else if (f === "myr") m.myr = 0; else if (f === "own") m.own = "none";
    else if (f === "minors") m.minors = k === "mc" ? SR.mcKids : 1; else if (f === "acct") m.acct = K.aLow ? 0.99 : 50; else if (f === "tax5") m.tax5 = true; else if (f === "baby") m.baby = true; else if (f === "par") { m.par = Math.max(1, m.par); m.par65 = true; }
  }
  if (K.m.head == null) m.head = null;
  const x = specials(m, n, n ? undefined : d).find((y) => y.k === k)!;
  if (x.st === "no") return { r: { k, st: "no", ...whyOf(x.why, "no") }, need: [] };
  const hd = k === "op" && K.m.head == null, ask = miss.filter((f) => f !== "head" && !unk.includes(f));
  if (ask.length) return { r: null, need: ask };
  if (hd && !unk.includes("head")) return { r: null, need: ["head"] };
  const no = [...miss.filter((f) => f !== "head"), ...(hd ? ["head" as MeQ] : [])];
  const y = whyOf(x.why, x.st);
  if (sp0) return { r: { k, st: "chk", why: ["배우자가 예전에 가졌던 집이 있으면 공고문에서 확인해 주세요", ...no.map((f) => UNK_T[f] ?? "확인이 필요해요"), ...y.why], ck: 1 + no.length + y.ck }, need: [] };
  if (no.length) return { r: { k, st: "chk", why: [...no.map((f) => UNK_T[f] ?? "확인이 필요해요"), ...y.why], ck: no.length + y.ck }, need: [] };
  return { r: { k, st: x.st, ...y }, need: [] };
}
/** 1순위에서 못 채웠거나 확인할 조건 이름 */
const badT = (r: ReturnType<typeof rank1>) => r.conds.filter((c) => c.st !== "ok").map((c) => c.t).slice(0, 3).join(" · ");

/** 판단에 쓰는 칸(유형마다). any 공고 여러 곳 */
function useK(t: SpKey | null, K: Know, n: Notice | null, any = false): UseK[] {
  const T: Record<SpKey, UseK[]> = { nw: ["mar", "kid", ...(K.m.baby ? ["baby" as UseK] : []), "own", "acct"], lf: ["mar", "kid", ...(K.m.baby ? ["baby" as UseK] : []), "own", "tax", "acct"], bb: ["baby", "own", "acct"], mc: ["kid", "own", "acct"], op: ["par", "head", "own", "acct"], yg: ["age", "mar", "own", "acct"] };
  const hot = !!n && (n.zone === "hot" || !n.zone) && t !== "nw" && t !== "mc" && t !== "yg";
  return [...(t ? T[t] : ["age", "mar", "kid", "baby", "par", ...(K.m.par ? ["head"] : []), "own", "tax", "acct"] as UseK[]), ...(hot && t !== "op" && !(K.m.par && !t) ? ["head" as UseK] : []), ...(any ? ["pay", "dep", "sido"] as UseK[] : !n ? [] : n.pub ? ["pay", ...(!t || t === "lf" ? ["dep"] : [])] as UseK[] : ["dep", "sido"] as UseK[])];
}

// ── 하기 ──
const CLOSED = "접수가 끝난 공고예요";
function go(st: AskSt, e: AskEnv, ov: Ov, info: string[]): AskStep {
  const g = st.goal!, K = knowOf(st, e, ov), A = e.A, d = e.d, un = unsaved(st, e);
  st.q = null;
  const r0 = "i" in g && g.i != null && A ? A.rows[g.i] : null, cl = r0 && /^(ann|end)$/.test(stOf(r0, d)) && !info.includes(CLOSED) ? [...info, CLOSED] : info;
  const ask = (q: Q): AskStep => { st.q = q; return { st, v: qView(q, st, e, info) }; }, me = (f: MeQ) => ask({ k: "me", f }), out = (v: View): AskStep => ({ st, v });
  const need = g.k === "find" || g.k === "one" || g.k === "match" || ((g.k === "sp" || g.k === "inc" || g.k === "rank") && g.i != null);
  if (need && !A) { st.goal = null; return out({ t: "청약 자료를 받지 못했어요. 잠시 뒤에 다시 말해 주세요.", btns: [{ t: "청약 화면 보기", nav: "apl" }] }); }
  switch (g.k) {
    case "find": { st.f = st.f ?? {}; st.list = pick(A!, st.f, d, e.L); return out(listAns(A!, st.f, d, e.L, info)); }
    case "one": return out(noticeAns(A!, st.cur!, d, e.L, g.foc, info, ov.seen === st.cur));
    case "score": {
      if (e.at) g.at = e.at;
      const at = g.at, f = at?.k === "ask" ? null : scoreNeed(K.m, st, at), m = full(K.m), o = { unsaved: un, info };
      if (f) return me(f);
      if (!at || (at.k === "ask" && !e.at)) return out(scoreAns(m, K, d, o));
      if (at.k === "ask") return out(laterAsk());
      if (at.k === "pt") return out(whenAns(m, K, d, at.pt, at.it, o));
      if (at.k === "at") return out(laterAns(m, K, d, at.mo, at.pt ?? null, o));
      return out(at.n > m.age ? laterAns(m, K, d, [(at.n - m.age) * 12], null, o) : { ...laterAsk(), t: `지금 만 ${m.age}세로 계산하고 있어요. 몇 년 뒤 가점을 볼까요?` });
    }
    case "sp": {
      const r = g.i != null ? A!.rows[g.i] : null, n = r ? ntOf(r, e.L) : null, c = (k: SpKey) => (r ? (r[16]?.sp[SP_IDX[k]] ?? 0) : undefined), nm = r ? nmOf(r) : undefined;
      if (g.t && c(g.t) === 0) return out(spAns({ L: [{ k: g.t, st: "no", why: [], c: 0 }], one: g.t, unsaved: un, par: false, info: cl, nm }));
      const ks = g.t ? [g.t] : SPS.filter((k) => !r || (c(k)! > 0 && (k !== "yg" || n!.pub))), J = ks.map((k) => judge(k, K, st.unk, n, d)), f = (g.t ? NEED[g.t] : ORD).find((x) => J.some((j) => j.need.includes(x)));
      if (f) return me(f === "own" && st.own2 ? "own2" : f);
      const R = J.map((j) => ({ ...j.r!, ...(r ? { c: c(j.r!.k) } : {}) })), full1 = full(K.m), q1 = n && !g.t && K.m.acct != null && (K.m.own || K.nh || !n.pub) && r![16] && r![16]!.sp[0] > 0 ? rank1(full1, n) : null;
      return out(spAns({ L: R, one: g.t, unsaved: un, par: !g.t && K.m.par == null && !ks.includes("op"), info: cl, nm, ask: more(K.m, n), use: useTxt(K, useK(g.t, K, n)), ...(q1 ? { r1: { st: q1.st, why: q1.st === "ok" ? `${r![16]!.sp[0]}세대` : badT(q1) } } : {}) }));
    }
    case "inc": {
      const r = g.i != null ? A!.rows[g.i] : null, m = K.m, said = st.me.married != null && st.me.minors != null ? 1 + (m.married ? 1 : 0) + (m.minors ?? 0) + (m.adults ?? 0) + (m.par ?? 0) : null, dual = K.dual ?? (m.married === false ? false : e.bud.dual), hm = K.hm ?? said ?? e.bud.hm;
      if (K.inc == null) return me("inc");
      if (dual == null) return me("dual");
      if (hm == null) return me("hm");
      return out(incAns({ inc: K.inc, dual, hm, one: g.t === "yg" ? null : g.t, d, info: cl, ...(r ? { pub: r[7] === "국민", nm: nmOf(r), name: r[1], sp: r[16]?.sp ?? null } : {}) }));
    }
    case "rank": {
      if (g.i == null) return out(rankAns(d, K.m.acct ?? null, K.aLow));
      const r = A!.rows[g.i], n = ntOf(r, e.L), m = full(K.m);
      const no0 = n.pub && K.m.own === "now" && K.m.acct == null; // 공공은 집이 있으면 통장과 상관없이 못 채움: 통장은 묻지 않고 '확인 필요'로
      if (K.m.acct == null && !no0) return me("acct");
      if (K.aLow && rank1({ ...m, acct: 0.08 }, n).st !== rank1({ ...m, acct: 0.99 }, n).st) return me("acct"); // 6개월을 넘겼는지에 따라 달라짐
      if (n.pub && !K.m.own && !K.nh) return me(st.own2 ? "own2" : "own");
      if (K.nh) m.own = "past";
      const x = rank1(m, n);
      return out(rank1Ans(nmOf(r), x.st, x.conds.map((c) => (no0 && /^통장 가입/.test(c.t) ? { ...c, st: "chk" as St, d: undefined } : c)).map((c) => ({ ...c, d: c.d?.split(" · ").filter((y) => !/고르면|적으면/.test(y)).join(" · ").replace(/내 통장 [^·]+/, (y) => (K.aLow ? "내 통장 1년 안 됨" : y)) || undefined })), x.note, n, m.sido, cl, n.pub ? more(K.m, n).slice(0, K.m.pays == null ? 1 : 0) : more(K.m, n), useTxt(K, [...(n.pub || n.zone === "hot" || !n.zone ? ["own" as UseK] : []), ...(n.pub ? [] : ["dep", "sido"] as UseK[])])));
    }
    case "match": {
      const m = K.m, no = m.own === "now";
      const f: MeQ | null = !m.age ? "age" : m.married == null ? "married" : m.married && m.myr == null ? "myr" : !m.own ? (st.own2 ? "own2" : "own") : m.minors == null && !no ? "minors" : m.acct == null || st.aLow ? "acct"
        : m.tax5 == null && m.own === "none" && !st.unk.includes("tax5") ? "tax5" : m.baby == null && !no && !st.unk.includes("baby") ? "baby" : g.area && !m.sido ? "sido" : null;
      if (f) return me(f);
      if (g.bud && !e.max) { g.bud = false; return out({ t: "예산으로 거르려면 연봉과 모은 돈을 알아야 해요", info, btns: [{ t: "내 예산 적기", nav: "bud" }, { t: "예산 없이 보기", say: "내게 맞는 청약 있어?" }] }); }
      const lo = full(m), hi = full({ ...m, ...(m.tax5 == null ? { tax5: true } : {}), ...(m.baby == null ? { baby: true } : {}) }), F = { ...(st.f ?? {}), bud: undefined }, L: { i: number; why: string[] }[] = [];
      for (const i of pick(A!, { ...F, st: undefined }, d, e.L)) {
        const r = A!.rows[i], n = ntOf(r, e.L), x = { pub: n.pub, sp: r[16]?.sp ?? null, amt: r[16]?.amt ?? [], sido: n.sido, end: false, n }, o = { bud: g.bud ? e.max : null, area: g.area }, y = match(hi, x, o);
        if (!y.ok) continue;
        const sure = match(lo, x, o).why; // 모른다고 한 칸(소득세·2세 미만 아이) 덕분에 맞은 것은 '확인 필요'
        L.push({ i, why: y.why.map((w) => (sure.includes(w) || /확인 필요/.test(w) ? w : `${w}(확인 필요)`)) });
      }
      st.list = L.map((x) => x.i);
      return out(matchAns(A!, L, d, e.L, { f: F, bud: g.bud, area: g.area, unsaved: un, par: m.par == null, acct: m.acct ?? 0, ask: [...(m.dep == null ? ["통장에 넣은 돈"] : []), ...(m.pays == null ? ["납입 횟수"] : []), ...(m.sido ? [] : ["사는 곳"])], use: useTxt(K, useK(null, K, null, true)), info }));
    }
    case "dep": return out({ ...depAns(g.res, g.area, d), info });
    case "hug": { const f = hugNeed(st.hug); return f ? ask({ k: "hug", f }) : out({ ...hugAns(st.hug, d), info }); }
    default: return out({ t: "무엇을 볼까요?", info, btns: b("이번 달 청약 뭐 있어?", "내 청약 가점 몇 점이야?") });
  }
}

// ── 공고 찾아보기 ──
/** 단지 이름이기도 한 흔한 말과 건설사 이름 */
const COMMON = /^(.|우리|행복|미래|하늘|한강|공원|시티|사랑|바다|희망|현대|한신|주공|삼성|대우|우성|한양|신동아|극동|벽산)$/;
interface Who { /** 청약에서 거르지 않는 말(신축) */ soft: string[]; /** 맞는 공고 */ ids: number[]; /** 이미 지은 단지 */ built: AptRef[]; /** 공고에 없는 이름 */ no: string[]; cond: string[]; nm: string[]; w: string[] }
function who(t: string, reg: Filt, e: AskEnv): Who {
  const o: Who = { soft: [], ids: [], built: [], no: [], cond: [], nm: [], w: [] };
  if (!e.A) return o;
  const h = findNotice(t, e.A, e.d, e.P), inR = reg.li || reg.sd ? new Set(pick(e.A, { li: reg.li, sd: reg.sd, past: true }, e.d, e.L)) : null, a = inR ? h.ids.filter((i) => inR.has(i)) : h.ids;
  a.sort((x, y) => (e.A!.rows[x][1] < e.A!.rows[y][1] ? -1 : 1));
  Object.assign(o, { ids: a.length || !h.no.length ? (a.length ? a : inR ? [] : h.ids) : [], no: h.no, cond: h.cond, nm: h.nm, w: h.w, soft: h.soft });
  // 공고에 없는 낱말이 섞였으면 이미 지은 단지 이름인지 봄('철산한신')
  if (e.ix && h.nm.length && (h.no.length || !o.ids.length)) {
    const rn = reg.rn && reg.li ? reg.rn.replace(/\(.*?\)/g, "") : "";
    for (const x of [h.nm.join(" "), ...(rn ? [`${rn} ${h.nm.join(" ")}`] : []), ...h.no]) { if (/신도시|지구|뉴타운|역$/.test(x) || COMMON.test(x)) continue; const f = findName(x, e.ix); if (!f.loc && (f.c === 4 || (f.c === 3 && f.hs.length <= 4))) { const li = reg.li ? f.hs.filter((y) => reg.li!.includes(y.li)) : []; o.built = li.length ? li : f.hs; o.ids = []; break; } }
  }
  return o;
}
/** 이 말을 읽으려면 단지 이름 자료가 필요한가(청약 말에 공고에 없는 이름이 있음) */
export function askWantsIx(s: string, e: AskEnv): boolean {
  if (e.ix || !APL.test(s) || !e.A) return false;
  const h = findNotice(readFilt(readHome(s, e.P, e.L, e.d).rest, e.d, e.P, e.L, null).rest, e.A, e.d, e.P);
  return h.no.length > 0;
}
/** 청약 공고 자료가 필요한 말인가 */
export const askWantsApl = (s: string, st: AskSt): boolean => APL.test(s) || ((APL2.test(s) || APL3.test(s)) && /[가-힣]{2,}/.test(s)) || st.goal?.k === "find" || st.goal?.k === "one" || st.goal?.k === "match" || st.q?.k === "apl";
const builtAns = (h: AptRef[]): View => { const n = h[0].n; return { t: `${n}${josa(n, "은", "는")} 이미 지은 단지${new Set(h.map((x) => x.i)).size > 1 ? " 이름이에요" : "예요"}`, btns: [{ t: `${n} 요약`, say: `${n} 어때?` }, { t: "청약 전체 보기", say: "청약 뭐 있어?" }] }; };

// ── 공고를 보던 중의 짧은 말 ──
const sh = (x: string) => new RegExp(`^(그럼\\s*|그러면\\s*)?((거기|여기|이\\s*공고)(는|은)?\\s*)?${x}[\\s?!.~]*$`), QW = "(있\\S*|없\\S*|얼마\\S*|몇\\S*|뭐\\S*|어때\\S*|어디\\S*|언제\\S*|누구\\S*|알려\\S*)?";
const SH = {
  sup: sh("((신혼|신혼부부|생애\\s*최초|신생아|다자녀|노부모|노부모부양|청년)\\s*)?(특공|특별\\s*공급|일반\\s*공급)\\s*(물량)?\\s*(은|는|도)?\\s*((몇|얼마)\\S*(\\s*세대\\S*)?|있(어|나)\\S*)?"),
  rank: sh("(1|일)\\s*순위\\s*(조건)?\\s*(은|는|도)?"), inc: sh(`소득\\s*(기준|조건|제한)?\\s*(은|는|도)?\\s*${QW}`),
  me: sh("((나|저|우리|내가|제가)(도|는|두)?\\s*)?((자격|신청|접수)\\s*(이|은|도)?\\s*)?(돼|되나|되니|되려나|될까|가능해|가능할까|가능한가|넣을\\s*수\\s*있|할\\s*수\\s*있|해당\\s*(돼|되나))[가-힣]*"),
  doc: /(모집\s*)?공고문|모집\s*공고|링크|홈페이지|사이트|준비물|서류|(신청|접수)\s*(방법|어떻게|어디|하려면|은\s*어)|(어떻게|어디서|어디에서)\s*(신청|접수|넣)/, see: /(어떻게|어디서|어디에서)\s*(확인|봐|보면|볼)/,
  mon: sh("(?!.*얼마)((내|우리|제|나|저|내가|제가)\\s*)?((예산|돈)\\s*(으로|에|이면|안에|안이야)?\\s*(살\\s*수\\s*있|돼|되나|될까|가능|맞아|맞나|충분)?\\S*|살\\s*수\\s*있\\S*)"),
  no: sh(`(근처\\s*|주변\\s*|가까운\\s*)?((중도금\\s*|집단\\s*)?대출|학교|초등학교|학군|학원|역|지하철|전철|주차|시세|시공사|건설사|계약금|중도금|잔금|옵션|발코니|관리비|[가-힣]{2,6}까지)\\s*(은|는|이|가|도)?\\s*${QW}`),
  at: sh("(위치|주소|어디)\\s*(는|은|가)?\\s*(야|예요|에요|이야|지|인가요?|에\\s*있\\S*|있는\\S*|어디\\S*|알려\\S*|좀)?"),
  ty: sh(`(\\d{2,3}\\s*(㎡|형|타입|제곱|m2)?\\s*(은|는|도|이|가)?\\s*(${QW.slice(1, -2)}|나와\\S*|분양가\\S*|있는\\s*(곳|데|거|공고)\\S*(\\s*(찾아|보여|알려)\\S*)?)?|(전용\\s*)?(면적|평수|평형|타입|주택형|크기)\\s*(은|는|이|가)?\\s*${QW}|몇\\s*(평|㎡|제곱)\\S*)`),
  oth: sh("(다른|딴)\\s*(공고|청약|곳|데|거|것|지역|동네)\\s*(은|는|도|를)?\\s*(없\\S*|있\\S*|뭐\\S*(\\s*있\\S*)?|보여\\S*|알려\\S*)?"),
  all: sh("(다음(\\s*(거|것|페이지))?|(더|나머지|전체|전부|모두|다)\\s*(는|은|도)?\\s*(보여\\S*|보기|볼래\\S*|알려\\S*|있\\S*)?|(총\\s*)?몇\\s*(곳|개|군데)\\S*)"),
  det: sh("(좀\\s*)?(더\\s*)?자세(히|하게|한\\s*(거|내용))\\s*(좀|보여\\S*|알려\\S*|볼래\\S*)?"),
  rec: sh("((하나만\\s*)?(추천|골라)\\S*(\\s*좀)?|(어디|뭐|어느\\s*(게|곳이|데가)|어떤\\s*(게|곳이))(가|이)?\\s*(제일\\s*|가장\\s*|더\\s*)?(좋|나아|나은|나을|낫|괜찮)\\S*|어때\\S*|괜찮\\S*|좋(아|을까|은가|나)\\S*|넣(을까|어도)\\S*(\\s*(말까|돼|될까)\\S*)?)"),
};
/** 이런 사람도 되는지 묻는 말('1주택자도 돼?'·'무주택이어야 해?') */
const OWNQ = /^(그럼\s*|그러면\s*)?(나|저|나는|저는)?\s*((\d|[일이삼다유무])\s*주택(자|이|세대)?|집\s*(이\s*)?(있|없)\S*|세대원|세대주|미혼|기혼|독신)\S*\s*(신청\s*|청약\s*|넣을\s*수\s*|할\s*수\s*)?((돼|되|가능|못|안|해|하|있)\S*(\s*(돼|되|해)\S*)?)?\s*[?？]\s*$/;
const NOPICK: View = { t: "넣을지 말지나 당첨 여부는 답하지 않아요", p: ["내 가점과 조건에 맞는 공고는 보여 드려요."], btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "내게 맞는 청약", say: "내게 맞는 청약 있어?" }] };
/** 공고 하나나 목록을 보던 중, 또는 내 청약 조건을 묻던 중의 짧은 말('나도 돼?'·'84는?'·'신청 어떻게 해?'). 아니면 null */
const opened = (st: AskSt, e: AskEnv) => e.apl != null && e.apl !== st.seen;
function quick(st: AskSt, s: string, e: AskEnv, ov: Ov): AskStep | null {
  const g = st.goal, k = g?.k ?? null, A = e.A;
  if (!A || s.length > 24 || (!g && (e.apl == null || e.apt))) return null;
  const all = (k === "find" || k === "match") && st.list.length > 0, open1 = all && opened(st, e) && !SH.all.test(s) && !SH.oth.test(s) && !/비교/.test(s); // 목록을 본 뒤 공고 화면을 열었으면 그 공고 이야기
  const i = k === "one" || (g && "i" in g && g.i != null) ? st.cur : !g || open1 ? e.apl ?? null : null, list = all && !open1;
  if (i == null && !list && !(k && CTX.has(k))) return null;
  const say = (v: View): AskStep => ({ st: { ...st, q: null, ...(i != null ? { cur: i, goal: { k: "one", foc: null } } : {}) }, v }), end = (x: Goal): AskStep => { st.goal = x; if (i != null) st.cur = i; return go(st, e, ov, []); };
  const open: ABtn[] = i != null ? [{ t: "공고 화면 보기", apl: i }] : list ? st.list.slice(0, 3).map((_x, j) => ({ t: `${j + 1}번 자세히`, say: `${j + 1}번 자세히` })) : [{ t: "이번 달 청약 보기", say: "이번 달 청약 뭐 있어?" }];
  if (SH.me.test(s)) {
    if (i != null) return end({ k: "sp", t: null, i });
    if (k === "rank" && knowOf(st, e, ov).m.acct == null) { st.q = { k: "me", f: "acct" }; return { st, v: qView(st.q, st, e) }; }
    return end(k === "rank" ? { k: "rank", i: null } : k === "sp" || k === "inc" ? { k: "sp", t: g && "t" in g ? g.t : null, i: null } : k === "match" ? g! : { k: "match", bud: false, area: false });
  }
  if (OWNQ.test(s) && !/이하|억/.test(s)) return end({ k: "rank", i });
  if (SH.inc.test(s) && k !== "score") return end({ k: "inc", t: g && "t" in g ? g.t : null, i });
  if (SH.doc.test(s) || ((i != null || list) && SH.see.test(s))) return say({ t: "신청 방법과 서류는 모집공고에 있어요", p: [`${i != null ? "공고 화면의" : "공고를 하나 고르면 나오는"} '청약홈에서 모집공고 보기'로 열 수 있어요.`], btns: open });
  if (i == null && !list) return null;
  if (i != null) {
    if (SH.sup.test(s)) return end({ k: "one", foc: "hh" });
    if (SH.rank.test(s)) return end({ k: "rank", i });
    if (SH.at.test(s)) return say(atAns(A, i, e.L));
    if (SH.ty.test(s)) return say(tyAns(A, i, areaIn(s)));
    if (SH.mon.test(s)) return say(e.max ? budOne(A, i, e.max) : { t: "내 예산과 견주려면 연봉과 모은 돈을 알아야 해요", btns: [{ t: "내 예산 적기", nav: "bud" }, ...open] });
    if (SH.det.test(s)) return say({ t: "더 자세한 내용은 공고 화면에 있어요", btns: open });
  } else {
    const n = st.list.length;
    if (SH.ty.test(s)) return say(focAns(A, st.list, e.d, e.L, "ty"));
    if (SH.det.test(s) || SH.at.test(s)) return say({ t: "몇 번 공고를 볼까요?", btns: open });
    if (SH.all.test(s)) return say({ t: `모두 ${n}곳이에요`, p: [n > CARDS ? "아래 버튼을 누르면 다 볼 수 있어요." : "위 목록이 전부예요."], btns: n > CARDS ? [{ t: `전체 ${n}곳 보기`, ids: st.list, h: k === "match" ? "내게 맞는 청약" : "청약" }] : open });
    if (/^\S{0,8}\s*비교\S*[\s?!.]*$/.test(s)) return say({ t: "청약 공고끼리 비교는 아직 없어요", p: ["번호를 말하면 하나씩 보여 드려요."], btns: open });
  }
  if (SH.rec.test(s)) return say(NOPICK);
  if (SH.no.test(s)) return say({ t: "그 내용은 앱의 공고 자료에 없어요", p: [`${i != null ? "공고 화면에서" : "공고를 하나 고르면"} 위치와 모집공고를 볼 수 있어요.`], btns: open });
  if (SH.oth.test(s)) { const { rn, li, sd, ...f } = st.f ?? {}; void rn; void li; void sd; st.f = i != null ? {} : f; return end(k === "match" ? { ...(g as Extract<Goal, { k: "match" }>), area: false } : { k: "find" }); }
  return null;
}

/** 말의 주제를 찾아 답함. 청약·전세·규제지역·용어가 아니면 null */
function topic(st: AskSt, s: string, e: AskEnv, r: MeRead, ov: Ov): AskStep | null {
  // 규제지역·뜻·'자료 없음'은 곁들인 물음이라, 다음 말('84는?'·'2번 자세히')은 그전에 보던 것으로 읽음. 보던 것이 없으면 새로 연 공고 화면
  const g0 = st.goal, sd = (g: Goal | null): g is Extract<Goal, { bk?: Goal }> => g?.k === "reg" || g?.k === "etc", back = sd(g0) ? g0.bk ?? null : g0;
  if (sd(g0) && back) { st.goal = back; if (opened(st, e) && (back.k === "one" || "i" in back)) st.cur = e.apl!; }
  const ctx = st.goal, k0 = ctx?.k ?? null, side = (k: "reg" | "etc"): Goal => { const op = opened(st, e) && !e.apt; if (back && !op) return { k, bk: back }; if (!op) return { k }; st.cur = e.apl!; return { k, bk: { k: "one", foc: null } }; };
  const say = (v: View): AskStep => { st.goal = side("etc"); st.q = null; return { st, v }; }, end = (g: Goal, info: string[] = []): AskStep => { st.goal = g; return go(st, e, ov, [...r.info, ...info]); };
  /** 뜻이나 세는 법만 알려 주는 답. 묻던 것이 있으면 그 아래에서 이어 물음 */
  const tell = (v: View): AskStep => { if (!st.q || !ctx) return { ...say(v), tell: true }; const w = qView(st.q, st, e); return { st, v: { ...v, p: [...(v.p ?? []), w.t], btns: w.btns } }; };
  const { P, L, d } = e;
  const qk = quick(st, s, e, ov); if (qk) return qk;
  // 1) 용어
  if (isStamp(s)) return tell(stampAns());
  const so = /찾|구하|이하|이내|근처|깨끗|아파트|단지|매물|추천/.test(s) ? null : stepOne(s); if (so) return tell(so);
  const ak = areaK(s), tm = ak === "gr" && /[2-5]\s*급지/.test(s) ? null : termAns(s, d); if (tm) return tell(tm);
  if (noTerm(s)) return tell(noTermAns());
  // 2) 규제지역·토지거래허가구역·급지
  if (ak) {
    const at0 = k0 === "one" ? st.cur : e.apl, g = readReg(s, P, L), li = g?.li ?? (g?.sd ? L.map((l, i) => (g.sd!.includes(l.s) ? i : -1)).filter((i) => i >= 0) : null), one = !g && !regAll(s) && (e.apt ? [e.apt.li] : at0 != null && e.A && (HERE.test(s) || !k0 || k0 === "one" || opened(st, e)) ? [L.findIndex((l) => l.f === ntOf(e.A!.rows[at0], L).sgg)] : null);
    st.goal = { ...side("reg"), w: ak } as Goal; st.q = null;
    return { st, v: one && one[0] >= 0 ? areaAns(ak, s, one, L[one[0]].f, L, d) : areaAns(ak, s, li, g?.rn ?? "", L, d) };
  }
  if (g0?.k === "reg" && onlyReg(s, P)) { const g = readReg(s, P, L); if (g) return { st: { ...st, goal: g0, q: null }, v: areaAns(g0.w ?? "reg", "", g.li ?? (g.sd ? L.map((l, i) => (g.sd!.includes(l.s) ? i : -1)).filter((i) => i >= 0) : null), g.rn ?? "", L, d) }; }
  // 3) 전세보증보험 · 4) 계약 때 확인할 것 · 5) 단지 없이 전세 위험
  if (isHug(s) && !(e.apt && /얼마\s*(야|예요|에요)/.test(s))) {
    const w = s.replace(/전세\s*보증\s*보험|보증\s*보험|반환\s*보증|전세\s*보증(?!금)/g, (x) => " ".repeat(x.length)); st.hug = hugRead(w, k0 === "hug" && !/\d/.test(w) ? st.hug : HUG0, null).h; setMetro(st, w, e);
    if (st.hug.dep == null && e.dep) st.hug.dep = e.dep;
    return end({ k: "hug" });
  }
  if (isSteps(s) && !(e.apt && /사기|깡통/.test(s)) && !J_SAFE.test(s)) return say(stepsAns());
  if (!e.apt && !J_SAFE.test(s) && /전세|보증금/.test(s) && (/위험|안전|깡통|사기/.test(s) || (/((^|\s)[이그저]\s*(단지|아파트|집)|여기|거기)/.test(s) && /괜찮|어때|어떤/.test(s))) && !(/(이하|이내|미만|안쪽)(?!이?면)/.test(s) && /찾|곳|단지|아파트|집|매물|추천/.test(s))) { st.goal = { k: "etc" }; st.q = { k: "jeo", dep: readMoney(s).find((a) => !a.d && a.v >= 1000)?.v ?? null }; return { st, v: qView(st.q, st, e) }; }
  if (isJLoan(s)) return say(jLoanAns());

  // 6) 청약
  const w0 = s.replace(/청약\s*(말고|빼고|제외|아니)/g, ""), pass = /청약\s*통장/.test(s), apl = APL.test(w0), home = readHome(s, P, L, d), in0 = k0 === "find" || k0 === "match";
  if (home.res && !st.me.sido) st.me.sido = home.res; else if (home.res && !IFQ.test(s)) st.me.sido = home.res;
  const t = spOf(s), sw = /특공|특별\s*공급/.test(s);
  if (/가점/.test(s) && /만점|최고점|최대\s*(점수|몇)|총점/.test(s)) return say(fullAns(d));
  const x = readFilt(home.rest, d, P, L, in0 ? st.f : null), W = who(x.rest, x.f, e);
  const near = (k0 === "one" || ((k0 === "sp" || k0 === "rank" || k0 === "inc") && (ctx as { i: number | null }).i != null)) && st.cur != null ? st.cur : null;
  /** 이 말이 가리키는 공고 */
  const nth = (in0 || k0 === "one") && st.list.length ? nthOf(s) : 0, at = nth === -1 ? st.list[st.list.length - 1] : nth ? st.list[nth - 1] : undefined;
  const which: number | null = W.ids.length === 1 ? W.ids[0] : at ?? (HERE.test(s) ? e.apl ?? st.cur : near ?? e.apl ?? null), many = W.ids.length > 1 && W.ids.length <= 4;
  /** 공고가 여럿이면 되묻고, 정해졌으면 그 공고로 */
  const on = (g: Goal): AskStep => {
    if (many) { st.goal = g; st.q = { k: "apl", ids: W.ids }; return { st, v: qView(st.q, st, e, r.info) }; }
    if ("i" in g && g.i != null) st.cur = g.i;
    // 유형이나 공고를 바꿔 물었는데 먼저 되물어야 하면, 무엇을 보는지 알림
    const o = end(g), at1 = g.k === "rank" && at !== undefined && g.i === at ? `${nmOf(e.A!.rows[at])} 1순위를 볼게요` : g.k === "sp" && g.t && k0 === "sp" && (ctx as { t: SpKey | null }).t !== g.t ? `${FULL[g.t]} 특공으로 볼게요` : "";
    const add = o.st.q ? [...(at1 ? [at1] : []), ...("i" in g && g.i != null && e.A && /^(ann|end)$/.test(stOf(e.A.rows[g.i], d)) ? [CLOSED] : [])] : [];
    return add.length ? { ...o, v: { ...o.v, info: [...add, ...(o.v.info ?? [])] } } : o;
  };
  const lim = LIM.find(([re]) => re.test(s)); if (lim && !HOMEQ.test(s) && x.f.pmax == null && x.f.pmin == null) return say({ t: `${lim[1]} 자료는 앱에 없어요`, p: ["공고문에서 확인해 주세요."], btns: [which != null ? { t: "공고 화면 보기", apl: which } : { t: "이번 달 청약 보기", say: "이번 달 청약 뭐 있어?" }] });
  if (RENT.test(s) && !/빼|말고|제외|아닌|없는|없이|비율|어때|시세|전세가율/.test(s) && !W.ids.length) return say({ t: "임대주택 공고는 앱에 없어요", p: ["아파트 분양 공고만 있어요."], btns: [{ t: "분양 공고 보기", say: "청약 뭐 있어?" }] });
  const lj = LIMJ.find(([re]) => re.test(s)); if (lj && !HOMEQ.test(s) && !/\d\s*억|(집|아파트)\S*\s*(사|살|구|옮)|사려|사고\s*싶|구하|구할|이사|매수/.test(s) && !e.busy) return say({ t: `${lj[1]} 자료는 앱에 없어요`, p: ["전세 계약 전에 확인할 것과 보증보험 금액 조건은 보여 드려요."], btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }, { t: "보증보험 금액 조건", say: "전세보증보험 돼?" }] });
  if (HOW.test(s) && !x.any && !W.ids.length) return say({ t: "신청 방법과 서류는 모집공고에 있어요", p: ["공고를 하나 고르면 나오는 '청약홈에서 모집공고 보기'로 열 수 있어요."], btns: [{ t: "이번 달 청약 보기", say: "이번 달 청약 뭐 있어?" }, { t: "1순위 조건", say: "청약 1순위 조건 뭐야?" }] });
  if (NHY.test(s)) return tell(homeYrAns(d));
  if (NHQ.test(s) && !apl) return tell(noHomeAns());
  if (DEPQ.test(s) && !/점/.test(s)) return tell(depFamAns(d));
  if (in0 && nth && /비교/.test(s)) return say({ t: "청약 공고끼리 비교는 아직 없어요", p: ["번호를 말하면 하나씩 보여 드려요."], btns: st.list.slice(0, 3).map((_i, k) => ({ t: `${k + 1}번 자세히`, say: `${k + 1}번 자세히` })) });
  if (nth && at === undefined && (/자세|보여|거|공고|청약|번/.test(s) && s.length <= 20)) return { st, v: { t: `목록은 ${st.list.length}번까지 있어요`, btns: [] } };

  if (/(가점|청약\s*점수|(^|\s)(내|제)\s*점수)/.test(s) && !RIVAL.test(s)) return end({ k: "score" });
  const named = W.ids.length > 0 && !e.apt;
  if ((apl || in0 || near != null || named || /경쟁률|커트\s*라인/.test(s)) && RIVAL.test(s)) return say({ t: "경쟁률과 당첨 가점 자료는 앱에 없어요", btns: [{ t: "내 가점 계산", say: "내 청약 가점 몇 점이야?" }, { t: "내게 맞는 청약", say: "내게 맞는 청약 있어?" }] });
  if (apl && NOKIND.test(s) && !(W.ids.length && W.w.some((y) => !NOKIND.test(y)))) return say({ t: "임대·무순위·미분양·오피스텔 공고는 앱에 없어요", p: ["아파트 분양 공고만 있어요."], btns: [{ t: "청약 전체 보기", say: "청약 뭐 있어?" }] });
  if ((apl || in0 || near != null || (/당첨|넣/.test(s) && (named || /당첨/.test(s)))) && NOANS.test(s) && !MINE.test(s)) return say(NOPICK);
  // 예치금
  if (/예치금/.test(s) || (/통장/.test(s) && /얼마/.test(s) && /있어야|필요|넣어야|채워/.test(s)) || (k0 === "dep" && onlyReg(s, P, true))) {
    const c = k0 === "dep" ? (ctx as Extract<Goal, { k: "dep" }>) : null, g = readReg(s, P, L), res = home.res ?? resOf(g, s, L, d) ?? c?.res ?? knowOf(st, e, ov).m.sido ?? null, area = /전체|면적별|모든/.test(s) ? null : areaIn(s) ?? c?.area ?? null;
    return end({ k: "dep", res: res || null, area });
  }
  const can = CAN.test(s), hunt = HUNT.test(s);
  // 1순위
  if (/(1|일)\s*순위/.test(s) && (apl || pass || near != null || /조건|자격|기간|통장|되|돼|뭐|기준|가능|몇|알려/.test(s)) && !(hunt && !can)) return on({ k: "rank", i: many ? null : HERE.test(s) || W.ids.length || near != null || at !== undefined || (e.apl != null && !/조건|기준|뭐/.test(s)) ? which : null });
  // 특공 소득 · 특공 자격
  const pay = /소득(?!세|\s*(은\s*)?(말고|빼고))|연봉|벌이|월급/.test(s) || r.inc != null;
  if ((k0 === "sp" || k0 === "inc") && !HOMEQ.test(s) && !CASHQ.test(s) && /소득(?!세)\s*(은|는|도|이|기준|조건)/.test(s) && (r.inc != null || /소득(?!세)\s*(은|는|도)(요)?\s*[?？]?\s*$/.test(s))) return on({ k: "inc", t: t ?? (ctx as { t: SpKey | null }).t, i: which });
  if (((sw || t) && pay && !HOMEQ.test(s)) || (/소득\s*기준/.test(s) && (apl || k0 === "sp" || k0 === "one" || k0 === "inc"))) return on({ k: "inc", t: t ?? (k0 === "inc" && !sw ? (ctx as { t: SpKey | null }).t : null), i: which });
  const inA = k0 != null && (CTX.has(k0) || k0 === "one");
  if (k0 === "sp" && t && !HOMEQ.test(s) && !hunt && !pay && !/\d\s*억|뭐(?!\s*돼)|찾|보여/.test(s) && TYPEQ.test(s)) return on({ k: "sp", t, i: which });
  if ((sw || (t && (inA || Object.keys(r.me).length > 0 || s.replace(/\s/g, "").length <= 14) && !HOMEQ.test(s) && !/\d\s*억/.test(s))) && can && !hunt && (!MINE.test(s.replace(/되는/g, "")) || (sw && !/청약|공고|분양|단지|아파트|곳/.test(s)))) return on({ k: "sp", t, i: which });
  if (sw && !hunt && /뭐|어떤|무슨/.test(s) && /나|내|저|제|우리|여기|이\s*공고/.test(s)) return on({ k: "sp", t, i: which });
  // 청약통장 이야기
  if (/^(주택\s*)?청약\s*(종합\s*)?저축\s*(은|는|이)?[\s?!.]*$/.test(s)) return end({ k: "rank", i: null });
  if (/(청약\s*)?통장[^\d]*(어디서|어디에서|만드는|만들|개설|해지)/.test(s) && !HOMEQ.test(s)) return say({ t: /해지/.test(s) ? "청약통장 해지 자료는 앱에 없어요" : "청약통장을 만드는 방법은 앱에 없어요", p: ["통장 기간과 예치금 조건은 보여 드려요."], btns: [{ t: "1순위 조건", say: "청약 1순위 조건 뭐야?" }, { t: "예치금", say: "청약 예치금 얼마 있어야 해?" }] });
  if (pass && !apl && /^청약\s*통장\s*(은|는|이)?[\s?!.]*$|조건|언제|몇\s*(년|개월)|기간|되|돼|가능/.test(s) && !HOMEQ.test(s) && !/\d\s*억/.test(s)) return end({ k: "rank", i: null });
  // 내게 맞는 청약
  if (MINE.test(s) && (apl || in0 || k0 === "score" || k0 === "sp" || k0 === "rank" || k0 === "inc") && !W.ids.length && !HOMEQ.test(apl ? s.replace(/찾아/g, " ") : s)) { st.f = { ...x.f, st: undefined, bud: undefined }; return end({ k: "match", bud: /예산/.test(s), area: /사는\s*(지역|곳)|우리\s*(지역|동네)/.test(s) }); }
  if (k0 === "match" && !apl && s.length <= 20 && !MOVE.test(s) && !x.reg && x.f.pmax == null) {
    const g = ctx as Extract<Goal, { k: "match" }>, off = /빼|상관|없이|말고/.test(s);
    if (/예산/.test(s)) return end({ ...g, bud: !off });
    if (/사는\s*(지역|곳|데)|우리\s*(지역|동네)|지역\s*빼/.test(s)) return end({ ...g, area: !off });
  }
  if ((apl || (k0 && CTX.has(k0) && s.length <= 16)) && /저장/.test(s)) return say(unsaved(st, e) ? { t: "아래 버튼을 누르면 이 기기에만 저장해요", note: useTxt({ m: saveOf(st) }), btns: [{ t: "내 청약 정보에 저장", save: true }] } : { t: "저장할 새 정보가 없어요", btns: [{ t: "청약 화면 보기", nav: "apl" }] });

  // 공고 하나. 청약 말 없이 이름만 말하면 이름과 묻는 말만 있을 때
  const foc = focN(s), nameOnly = W.ids.length > 0 && !W.no.length && !W.cond.length && !W.soft.length && (!/\S/.test(W.w.reduce((a, y) => a.replace(y, " "), s).replace(/어때\S*|[\s?!.]/g, "")) || onlyFoc(W.w.reduce((a, y) => a.replace(y, " "), s).replace(/어때\S*/, "")));
  if (apl || APL2.test(s) || in0 || k0 === "one" || (APL3.test(s) && nameOnly)) {
    if (W.built.length && !HOMEQ.test(s) && (apl || W.nm.length > 0) && (apl || !e.other?.(s))) return apl ? say(builtAns(W.built)) : null;
    if (W.ids.length && (apl || (APL2.test(s) && !HOMEQ.test(s) && !W.cond.length) || nameOnly)) {
      if (many) { st.goal = { k: "one", foc }; st.q = { k: "apl", ids: W.ids }; return { st, v: qView(st.q, st, e, r.info) }; }
      if (W.ids.length > 4) { st.f = {}; st.goal = { k: "find" }; st.q = null; st.list = W.ids; return { st, v: manyAns(W, e) }; }
      st.cur = W.ids[0]; return end({ k: "one", foc });
    }
    if (at !== undefined) { st.cur = at; return end({ k: "one", foc }); }
  }
  // 목록에서 하나 고르기: '제일 싼 거'·'세대수 제일 많은 거'
  const sup = supOf(s), was = in0 || (k0 === "one" && st.list.length > 1);
  if (sup && e.A && (apl || was) && !HOMEQ.test(s) && !W.ids.length && !W.no.length && !W.cond.length) {
    const more = was && !x.reg, F = more ? mergeF(st.f ?? {}, x) : x.f, ids = more && !x.any ? st.list : pick(e.A, F, d, L), o = supOne(e.A, ids, sup);
    if (!ids.length) { st.f = F; return end({ k: "find" }); }
    if (o) { if (!more || x.any) { st.f = F; st.list = ids; } st.cur = o.i; st.goal = { k: "one", foc: o.foc }; st.q = null; return { st, v: noticeAns(e.A, o.i, d, L, o.foc, [...r.info, ...(o.info ? [o.info] : [])]) }; }
  }
  const plain = !x.any || (foc === "ann" && x.f.st === "ann" && Object.keys(x.f).length === 1 && !x.rm.length); // '여기 발표 언제야?'
  if ((HERE.test(s) || near != null || e.apl != null) && (e.apl != null || st.cur != null) && foc && plain && onlyFoc(s) && !e.apt) { st.cur = HERE.test(s) || near == null ? e.apl ?? st.cur : near; return end({ k: "one", foc }); }
  // 목록을 보다가 '발표는 언제야?': 한 곳이면 그 공고, 여러 곳이면 그 값만
  if (in0 && foc && plain && onlyFoc(s) && st.list.length && e.A) { if (st.list.length === 1) { st.cur = st.list[0]; return end({ k: "one", foc }); } return { st: { ...st, q: null }, v: focAns(e.A, st.list, d, L, foc, r.info) }; }
  if (HERE.test(s) && apl && e.apt && e.apl == null) return say(builtAns([e.apt]));
  if (HERE.test(s) && apl && (e.apl ?? st.cur) != null && !x.any) { st.cur = e.apl ?? st.cur; return end({ k: "one", foc }); }

  // 공고 찾기
  if (!apl && foc && plain && !e.apt && APL2.test(s) && onlyFoc(s)) { st.f = foc === "ann" ? { st: "ann" } : {}; return end({ k: "find" }, ["공고 이름을 함께 말하면 그 공고만 보여 드려요"]); } // 어느 공고인지 모르는 '발표는 언제야?'
  const names = W.no.filter((y) => NAMEY.test(y)), info = [...(W.cond.length ? [`${W.cond.join("·")} 조건으로는 아직 못 걸러요`] : [])], stray = W.no.filter((y) => !NAMEY.test(y));
  if (apl && !pass) {
    if (names.length) return say({ t: `지금 공고에 '${names.join(" ").slice(0, 20)}'${josa(names[names.length - 1], "은", "는")} 없어요`, btns: [{ t: "청약 전체 보기", say: "청약 뭐 있어?" }] });
    if (can && !hunt && !x.any && !/예정|언제/.test(s)) return end({ k: "rank", i: null }); // '집 있어도 청약 돼?'
    const more = in0 && /만(\s|$|요|보|\?)|빼고|말고|중에|거기서|그\s*중|(은|는)(요)?\s*\??$/.test(s), f = more && st.f ? mergeF(st.f, x) : { ...x.f };
    if (!x.reg && home.reg?.rn) Object.assign(f, home.reg);
    if (/(내|우리|제|저희)?\s*예산(?!군)/.test(s) && !f.pmax) { if (!e.max) return say({ t: "예산으로 거르려면 연봉과 모은 돈을 알아야 해요", btns: [{ t: "내 예산 적기", nav: "bud" }, { t: "청약 전체 보기", say: "청약 뭐 있어?" }] }); f.bud = e.max; }
    st.f = f;
    if (stray.length) info.push(`못 읽은 말: ${stray.join(" ").slice(0, 20)}`);
    return end(k0 === "match" && more ? ctx! : { k: "find" }, info);
  }
  // 이어 말하기: '공공만'·'인천은?'·'6억 이하만'. '찾아줘'가 붙으면 공고에만 있는 조건이나 '예산 안에서'·'인천도'일 때만
  const still = x.f.pub != null || !!x.f.st || !!x.f.sp || !!x.f.pn || (/예산/.test(s) && !x.reg) || (x.reg && /도\s*찾아/.test(s));
  if (in0 && !HOMEQ.test(still ? s.replace(/찾아/g, " ") : s) && !CASHQ.test(s) && !HOMEC.test(s) && !(/예산/.test(s) && x.reg) && (x.f.pmax != null || x.f.pmin != null || !readMoney(s).some((a) => a.v >= 1000)) && s.length <= 24 && !W.no.length && !W.cond.length && !W.soft.length) {
    const f = mergeF(st.f ?? {}, x);
    if (/예산\s*(안|내|으로|에\s*맞|범위|이내|까지|만(?![가-힣])|빼|없이|상관)/.test(s) && !x.f.pmax && !x.reg) { if (/빼|없이|상관/.test(s)) delete f.bud; else if (e.max) f.bud = e.max; else return say({ t: "예산으로 거르려면 연봉과 모은 돈을 알아야 해요", btns: [{ t: "내 예산 적기", nav: "bud" }] }); } else if (!x.any) return null;
    st.f = f; return end(ctx!);
  }
  return null;
}
/** 같은 이름의 공고가 많음: 카드로 */
function manyAns(W: Who, e: AskEnv): View {
  const v = listAns({ asOf: e.A!.asOf, rows: e.A!.rows }, {}, e.d, e.L), n = W.w.join(" ");
  return { ...v, t: `'${n}' 공고 ${W.ids.length}곳이에요`, cards: cardsOf(W.ids, e), btns: [{ t: `전체 ${W.ids.length}곳 보기`, ids: W.ids, h: `${n} 공고` }] };
}
const cardsOf = (ids: number[], e: AskEnv) => ids.slice(0, 5).map((i) => ({ i, n: nmOf(e.A!.rows[i]), p: e.A!.rows[i][10].slice(5).replace("-", "."), s: "" }));

/** 어디인지만 말함('천안입니다'·'서울 강서구 화곡동') */
function onlyAddr(s: string, P: Places): boolean {
  const w = s.replace(/(입니다|이에요|예요|이요|요|이야|야|임)(?=[\s.!,]|$)/g, " ").split(/[\s,.!]+/).filter(Boolean);
  return w.length > 0 && w.length <= 5 && w.some((x) => onlyReg(x, P)) && w.every((x) => onlyReg(x, P) || /^[가-힣\d]{1,6}(동|읍|면|리|가|로|길)$|^(네|넵|예|응|어|아니|집은|집이|위치는|지역은|에|있어)$/.test(x));
}
/** 보증금이 있는 집이 수도권인지: 단지 → 말한 지역 */
function setMetro(st: AskSt, s: string, e: AskEnv) {
  if (st.hug.metro != null) return;
  const cap = (x: string) => CAPITAL.has(x), g = readReg(s, e.P, e.L), sd = g?.li ? g.li.map((i) => e.L[i].s) : g?.sd ?? [];
  if (sd.length && (sd.every(cap) || !sd.some(cap))) st.hug.metro = cap(sd[0]); else if (!sd.length && e.apt) st.hug.metro = cap(e.L[e.apt.li].s);
}

const CTX = new Set(["score", "sp", "inc", "rank", "match"]);
const NOWQ = "내 청약 가점 몇 점이야?";
/** 새 말 하나. 앞날의 가점을 물으면 때와 점수를 뺀 말을 지금 가점의 길로 읽고, 답만 그때의 것으로 냄. 이 대화가 답할 말이 아니면 null(부르는 쪽이 하던 일과 되묻기를 지움: askOff) */
export function askStep(st0: AskSt, s0: string, e: AskEnv): AskStep | null {
  const g = st0.goal, s = spread(s0), L = e.busy && !/가점/.test(s) ? null : laterOf(s, e.d, { on: g?.k === "score", at: g?.k === "score" ? g.at ?? null : null, q: !!st0.q });
  if (!L) return turn0(st0, s0, e);
  if (L.k === "now") return turn0(st0, NOWQ, e);
  const say = (v: View): AskStep => ({ st: { ...st0, q: null, goal: { k: "score", at: g?.k === "score" ? g.at : undefined } }, v });
  if (L.k === "two") return say(laterTwo(L.pts));
  if (L.k !== "go") return say(laterNo(L.k, L.mo));
  const r = readMe(L.rest, null, e.d);
  if (laterKid(L.rest) && !r.add?.length && r.me.minors == null) return say(laterNo("if", L.at.k === "at" ? L.at.mo[0] : null));
  return turn0(st0, `${L.rest.replace(/[\s?!.,]+$/, "")}${L.rest ? ". " : ""}${NOWQ}`, { ...e, at: L.at });
}
function turn0(st0: AskSt, s0: string, e: AskEnv): AskStep | null {
  const s = spread(st0.q ? s0.replace(SHY, "패스") : s0); // 묻던 중의 '말하기 싫어'는 '몰라요'처럼 그 물음을 건너뜀
  if (ASKBAN.test(s.replace(/(집|주택|아파트|빌라)[^,.()!?]{0,14}매도(?!\s*(할|해야|하면|타이밍|시점|시기|추천|하는\s*게))/g, " "))) return null; // '주택 2019년 매도'는 내 이야기
  const st: AskSt = { ...st0, me: { ...st0.me }, unk: [...st0.unk], hug: { ...st0.hug }, goal: st0.goal ? { ...st0.goal } : null }, q = st.q, idk = /몰라|모르|모름|글쎄|패스|스킵|넘어가|건너/.test(s), shy = !!q && SHY.test(s0), EASY = shy ? "대략이어도 괜찮아요. 그만하려면 '그만'이라고 해 주세요." : "대략이어도 괜찮아요.";
  if (q && STOP.test(s)) return { st: { ...st, q: null, goal: null }, v: { t: STOP_T, btns: [] } };
  const again = (pre: string): AskStep => ({ st, v: qView(q!, st, e, [], pre) });
  /** 답이 아니라 새로 묻는 말 */
  const asks = /[?？]\s*$|뭐|알려|보여|얼마|몇|언제|찾아|어디|추천|계산/.test(s);

  // 어느 공고인지·보증보험 값을 물었을 때
  if (q?.k === "apl") {
    const i = e.A ? pickOne(s, e.A, q.ids) : null;
    if (i != null) { st.cur = i; const g = st.goal!; if ("i" in g) g.i = i; return go(st, e, { me: {} }, []); }
    if (e.A && /^(둘|셋|넷|다섯)?\s*(전부|모두|다)(?![른음시])[가-힣\s]*[.!?]*$/.test(s) && !/모르|몰라/.test(s)) { // '둘 다'
      const g = st.goal!; if (g.k !== "one") return again("한 곳씩 볼 수 있어요.");
      st.list = q.ids; st.f = {}; st.goal = { k: "find" }; st.q = null; return { st, v: focAns(e.A, q.ids, e.d, e.L, g.foc ?? "date") };
    }
  }
  if (q?.k === "hug" && !(APL.test(s) || (REG_RE.test(s) || !!areaK(s)) || termAns(s, e.d) || (NOHUG.test(s) && !isHug(s)))) {
    // 이름표 없는 금액은 그 금액을 물었을 때만, 다른 말이 섞였으면 다른 대화의 말이 아닐 때만 답으로 봄
    const x = hugRead(s, st.hug, q.f), was = st.hug.metro, amt = /공시|시세|KB|매매가|실\s*거래가|감정가|집값|근저당|선순위|융자|빚|보증금|전세|월세/i.test(s) || (q.f === "sen" && /빌렸|빌린|잡혀|잡힌|은행|집주인|임대인|등기/.test(s)), ok = x.got && (q.f === "metro" ? amt || x.h.metro !== was : onlyAmt(s) || amt || !e.other?.(s));
    if (ok) st.hug = x.h;
    if (q.f === "metro" && !/수도권|지방/.test(s) && (onlyReg(s, e.P) || onlyAddr(s, e.P) || (!asks && !e.other?.(s)))) { const m0 = st.hug.metro; st.hug.metro = null; setMetro(st, s, e); if (st.hug.metro == null) st.hug.metro = m0; } // '아니요 서울이에요'는 말한 지역으로
    if (ok || st.hug.metro !== was) return go(st, e, { me: {} }, []);
    if (/^\s*(아니\S*\s*)?(그게|그건|이게|이건|무슨)?\s*(뭐|무슨\s*(말|뜻))(예요|에요|야|죠|지|인가요|임)?\s*[?？]?\s*$/.test(s)) { const w = termAns(q.f === "sen" ? "근저당이 뭐야" : "", e.d), v = w ? qView(q, st, e) : null; return w && v ? { st, v: { ...w, p: [...(w.p ?? []), v.t], btns: v.btns } } : q.f === "price" ? { st, v: hugAsk("price", st.hug, true) } : again(""); }
    if (x.idk || (q.f === "price" && /어디|어떻게|못\s*찾/.test(s))) {
      if (q.f === "sen") { st.hug.sen = -1; return go(st, e, { me: {} }, []); }
      if (q.f === "price") return { st, v: hugAsk("price", st.hug, true) };
      return again(EASY);
    }
  }
  const mq = q?.k === "me" ? q.f : null;
  // 부모님·형제·친구 이야기는 내 값과 섞지 않음(기억도 하지 않음)
  const oth = mq === "par" || mq === "parN" ? null : otherOf(s, { par: (st.me.par ?? 0) > 0 || st.parQ, on: !!q || (!!st.goal && CTX.has(st.goal.k)) });
  if (oth && (q?.k === "me" || APL.test(s) || /순위|통장/.test(s) || (st.goal && CTX.has(st.goal.k))) && !HOMEQ.test(s) && !e.busy) return othAns(st0, e, oth);
  // '아니 광명 7억 이하 보여줘'의 '아니'는 답이 아님
  const rest = s.replace(YESNO, ""), askT = asks && (APL.test(s) || isHug(s) || (REG_RE.test(s) || !!areaK(s)) || !!e.other?.(rest)), turn = !!mq && (askT || (rest !== s && (/^\s*[?？]|뭐(?!가)|왜|무슨|뜻/.test(rest) || (rest.length > 3 && !gotMe(readMe(rest, mq, e.d, true)) && !!e.other?.(rest)))));
  const t1 = spOf(s), other1 = !!t1 && st.goal?.k === "sp" && st.goal.t !== t1 && (TYPEQ.test(s) || (CAN.test(s) && asks));
  const r = readMe(s, mq ?? (st.goal?.k === "inc" && /^\s*(가족\S*\s*)?(\d|[한두세네]|다섯|여섯)\s*(명|인|식구)\S*\s*[?!.]*$/.test(s) ? "hm" : st.goal?.k === "rank" && /^\s*\d+\s*(년|개월|달)(\s*\d+\s*개월)?\s*(더\s*)?[가-힣]{0,6}\s*[?!.]*$/.test(s) ? "acct" : null), e.d, turn), got = gotMe(r) || !!readHome(s, e.P, e.L, e.d).res; // '부산 살아요'까지
  if (mq === "acct" && st.aLow && r.me.acct != null && r.me.acct >= 1 && r.me.acct <= 11 && !/년|살/.test(s)) r.me.acct = Math.round((r.me.acct / 12) * 100) / 100; // 몇 개월인지 물었으니 '5'는 다섯 달
  if (mq === "hm" && r.hm == null && r.me.minors != null && !r.kid) { const K = knowOf(st, e, { me: {} }); if (K.dual || K.m.married) { r.hm = 2 + r.me.minors; r.info.push(`부부와 아이 ${r.me.minors}명으로 계산했어요`); } }
  const ov = keep(st, r, e, s, mq); ov.seen = st0.goal?.k === "one" && !q ? st0.cur : null;
  if (mq === "sido") { const g = readReg(s, e.P, e.L), v = resOf(g, s, e.L, e.d); if (v) { st.me.sido = v; return go(st, e, ov, r.info); } if (g?.rn === "전남광주" || (g?.sd ?? []).includes("전남광주")) return { st, v: { t: "광주예요, 전남이에요?", btns: b("광주", "전남") } }; }
  // 물어본 것의 답(다른 것을 새로 묻는 말이면 주제부터)
  const did = mq != null && (answered(mq, r, st) || (idk && OKUNK.includes(mq)));
  if (did && !other1 && !(asks && (APL.test(s) || isHug(s) || (REG_RE.test(s) || !!areaK(s)) || (HOMEQ.test(s) && !!e.other?.(s))))) return go(st, e, ov, r.info);

  const v = topic(st, s, e, r, ov);
  if (v) return v;
  if (did) return go(st, e, ov, r.info);
  // 하던 계산에 값을 더하거나 바꿈: '아이 둘이면?'
  const ho = HOMEQ.test(s) || CASHQ.test(s) || /찾|곳|이하|아파트|단지/.test(s), hr = readHome(s, e.P, e.L, e.d);
  if (got && !q && st.goal && CTX.has(st.goal.k) && !ho && rel(st.goal.k, r, !!hr.res) && !readReg(hr.rest, e.P, e.L)) {
    if (r.net && r.inc == null && st.goal.k === "inc") { st.inc = null; st.q = { k: "me", f: "inc" }; return { st, v: qView(st.q, st, e, [NETT]) }; }
    return go(st, e, ov, r.info);
  }
  if (st.goal?.k === "hug" && !q && !NOHUG.test(s) && s.length <= 26 && /\d|근저당|공시|시세|수도권|지방/.test(s)) { const x = hugRead(s, st.hug, null); if (x.got) { st.hug = x.h; return go(st, e, { me: {} }, []); } }
  if (mq === "inc" && r.net) return { st, v: qView(q!, st, e, [NETT]) };
  // 되묻는 중의 내 이야기('서울 살아요'·'결혼 10년 됐는데 아직 전세예요')는 집 찾기·돈 이야기로 보지 않음: 읽은 것만 넣고 이어서 물음
  const tale = !!mq && !SEEK.test(s) && TALE.test(s);
  if (tale && got) return go(st, e, ov, r.info);
  if (q && (tale || !e.other?.(s))) {
    if (mq === "parN" && r.yrs != null) return again("3년은 넘었네요.");
    if (mq && got) return go(st, e, ov, r.info);
    return again(idk ? EASY : "잘 못 알아들었어요.");
  }
  // 청약에 쓰는 내 이야기만 함(세 가지 넘게 말하면 '부산 살고 통장에 600만원'이 섞여도 내 이야기)
  if (got && !q && !ho && !e.busy && (!e.other?.(s) || (Object.keys(r.me).length > 2 && !WISH.test(s))) && (Object.keys(r.me).length > 0 || (r.nh && !WISH.test(s)))) { st.goal = { k: "etc" }; return { st, v: { t: "이 정보로 무엇을 볼까요?", note: useTxt({ m: st.me, nh: st.nh, aLow: st.aLow, par1: st.par1, spPast: st.spPast && st.me.own === "past" }), btns: [{ t: "내 청약 가점", say: "내 청약 가점 몇 점이야?" }, { t: "특공 뭐 돼?", say: "특공 뭐 돼?" }, { t: "내게 맞는 청약", say: "내게 맞는 청약 있어?" }] } }; }
  // 못 알아들은 짧은 말: 하던 이야기는 두고 안내만(다음 말 '2번'·'맞벌이면?'이 이어지게)
  if (st0.goal && !q && !e.busy && !ho && s.replace(/\s/g, "").length <= 16 && e.other && !e.other(s)) return { st: st0, v: { t: "잘 못 알아들었어요. 청약·전세는 이렇게 물어보세요.", btns: b("이번 달 청약 뭐 있어?", "내 청약 가점 몇 점이야?", "전세 계약할 때 뭐 확인해야 해?") } };
  return null;
}
/** 새로 찾거나 묻는 말 */
const SEEK = /[?？]\s*$|뭐|알려|보여|얼마|몇|언제|찾|어디|추천|계산|이하|이내|미만|매물|시세|실거래|비교|어때|가까운|근처|역세권|곳(?=\s|$)|\d\s*억\s*(?:대|짜리|까지|안|정도)/;
/** 내 이야기를 하는 말 */
const TALE = /살아|살고|살았|살다|(?:^|\s)산(?=\s)|사는|삽니다|거주|이사|다녀|다니|들어\s?있|있어|있습|있음|있고|있는데|이에요|예요|이여?요|입니다|이고|인데|이야|벌어|벌고|받아|명의|저는|나는|제가|내가|저희|우리|고향|직장|외벌이|맞벌이|연봉|월급|소득|됐|했|무주택|유주택|세대[주원]|통장|저축|납입|부었|부어|팔았|팔고|샀|(?:^|\s)애[는가들]|애기|아이|아기|자녀|아들|딸|첫째|둘째|막내|키우|키워|낳|결혼|혼인|미혼|부모|어머니|아버지|엄마|아빠/;
const NETT = "세후 금액은 연봉으로 바꾸지 않아요. 세전으로 말해 주세요", YESNO = /^\s*(아니(요|야|오)?|아뇨|네|넵|예|응|어)(?=[\s,.?？!]|$)[\s,.!]*/;
/** 다른 사람의 가점·자격을 물음: 기억은 그대로 두고, 묻던 것이 있으면 이어서 물음 */
function othAns(st: AskSt, e: AskEnv, who: string): AskStep {
  const w = st.q ? qView(st.q, st, e) : null, n = /^(내|제|우리)?\s*(.+)$/.exec(who)![2];
  return { st: st.q ? st : { ...st, goal: st.goal ?? { k: "etc" } }, v: { t: `${n} 가점이나 자격은 따로 계산하지 않아요`, p: ["내 것만 계산해요. 지금 말한 값은 기억하지 않았어요.", ...(w ? [w.t] : [])], btns: w ? w.btns : [{ t: "내 청약 가점", say: "내 청약 가점 몇 점이야?" }, { t: "1순위 조건", say: "청약 1순위 조건 뭐야?" }] } };
}
/** 물어본 칸을 들었나 */
function answered(q: MeQ, r: MeRead, st: AskSt): boolean {
  const m = r.me;
  if (q === "own" || q === "own2") return m.own != null || !!r.own2 || (q === "own" && !!r.nh);
  if (q === "parN" || q === "par") return m.par != null || m.par65 != null || (q === "par" && !!r.parQ);
  if (q === "inc") return r.inc != null; if (q === "hm") return r.hm != null; if (q === "dual") return r.dual != null;
  if (q === "sold") return m.sold != null || m.own != null; if (q === "married") return m.married != null; if (q === "sido") return !!st.me.sido && !!m.sido;
  return m[q as "acct"] != null;
}
/** 다른 대화가 답했을 때: 하던 일과 되묻기만 지우고 들은 값은 둠 */
export const askOff = (st: AskSt): AskSt => (st.goal || st.q ? { ...st, goal: null, q: null } : st);
