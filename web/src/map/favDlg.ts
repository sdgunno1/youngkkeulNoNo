// AI 대화의 관심단지 이어 보기(순수 함수): '관심단지 새 거래 있어?'·'제일 싼 거'·'은마 빼줘' → 할 일(FavQ) → 앱이 준 값(FavF) → 답 한 장(View). 빼는 말·조건 읽기는 favCut.ts
// - 관심단지 말은 여기서 끝낸다. 못 알아들어도 외부 AI로 보내지 않고 물어보는 법을 보여 준다(다른 이야기로 넘길 말은 rest로 돌려줌)
// - 값은 지도·단지 화면과 같은 것만 쓴다(대표가 rep · 새 거래 news.ts diff · 최대 집값 budMax · 출퇴근 commute). 순서와 차이만 보여 주고 낫다는 말·전망은 하지 않는다
// - 본 기록(ynNews)은 읽기만 한다. 담기·빼기·되돌리기는 app.ts(favPut·favDel·favBack → toggleFav), 담은 날 값은 이 기기의 ynFavP에만 있다
import { ASKBAN, FILLER, cutW, leftTxt, readSay, spot, type Read } from "./say";
import { blank } from "./money";
import { budMax, type Bud } from "./budget";
import { flip } from "./neg";
import { KW, KWG, R_NONEW, R_OVER, cutX, dongOf, inRn, kwLim, limOk, limT, limsOf, minDir, negish, plain, topicOf, type Area, type Cut, type Lim, type Rn } from "./favCut";
import { dist, eok, eokM } from "./util";
import { josa, makeIx, sideNames, type AptRef, type Ix } from "./aptName";
import { NODEST, OUT, PUA, alts, curOf, favOf, focOf, known, mark, moneyIn, newV, notFound, parts, setWork, settle, type Help, type Wk } from "./aptDlg";
import { asmOf, kTxt, moneyOf, type Fact, type Facts, type Foc } from "./aptAns";
import { dpTxt, type News } from "./news";
import { md, type ABtn, type Card, type View } from "./aplAns";
import { STOP, STOP_T, askOff } from "./askDlg";
import { todayKST } from "./policy";
import { askTo } from "./jeoDlg";
import type { BandK } from "./aptVal";
import type { Ask, Btn, Dlg, Env, Out, Step } from "./dlg";

/** 관심단지 하나. key 저장한 열쇠(구 코드|동|이름) · 단지 자료를 받기 전이면 i는 음수 */
export interface FavRef extends AptRef { key: string }
type RepK = "59" | "84" | "L" | "etc" | "all";
/** 면적대마다 [대표가(만 원), 전용면적] */
type Reps = Partial<Record<RepK, [number, number]>>;
/** 담은 날 값(이 기기 localStorage "ynFavP"). t 적은 날 · o 담은 날이 아니라 이 기능이 처음 본 날 */
export interface FavAt { t: string; o?: 1; p: Reps }
export interface FavFact extends FavRef { reg: boolean; jb: boolean; rep: Reps; /** 마지막 거래일(YYYY.MM.DD) */ last: string | null; /** 그 거래 */ lt?: { p: number; a: number; fl: number; r: boolean } | null; news: News | null; /** 본 기록이 없어 이번에 처음 적음 */ first: boolean; at: FavAt | null; /** 출퇴근(분), 못 구하면 why */ cm: number | null; why: string }
/** gone 지금 자료에 없는 단지 이름 · fail 자료를 못 받은 곳 수 · work 출퇴근을 잰 곳 */
export interface FavF { fs: FavFact[]; gone: string[]; fail: number; work: string | null }
/** 되돌릴 것. on 담은 것(되돌리면 뺌) · at 목록 자리 · nw·fp 빼기 전 본 기록·담은 날 값 */
export interface Un { on: boolean; xs: { key: string; i: number; li: number; n: string; at: number; nw?: unknown; fp?: unknown }[] }

export type FavQ =
  | { k: "news"; /** 새 거래가 없는 곳 */ no?: boolean } | { k: "last" } | { k: "list" } | { k: "price"; up: boolean } | { k: "cmp"; foc?: Foc; /** 항목 순서(작은 것부터) */ up?: boolean }
  | { k: "bud"; /** 말한 집값(만 원) 이하·이상(px·lx면 그 값은 뺌). 둘 다 없으면 내 예산 */ p?: number; lo?: number; px?: boolean; lx?: boolean; /** 내 예산을 넘는 곳 */ own?: -1 }
  | ({ k: "cm" } & Cm) | { k: "lim"; /** 큰 것부터('구축'은 오래된 순) */ dn?: boolean } | { k: "since" } | { k: "put"; as: AptRef[] } | { k: "del"; keys: string[] } | { k: "undo" };
/** 출퇴근. w 말한 곳(없으면 내 직장) · max·min 분 · ex 그 시간은 뺌 */
export interface Cm { w: Wk | null; max?: number; min?: number; ex?: boolean }
/** 다른 물음과 함께 말한 가격(만 원) 범위. own 내 예산 1 안 · -1 넘는 곳 */
export interface Pr { p?: number; lo?: number; px?: boolean; lx?: boolean; own?: 1 | -1 }
/** only 이 단지만(열쇠) · ex 뺀 단지(열쇠) · rn 지역 · lim 연차·세대수 같은 조건(단지 상세 값) · pr 가격 · cm 출퇴근 시간 · size 말한 면적 */
export interface FavGoal { q: FavQ; only?: string[]; ex?: string[]; rn?: Rn | null; lim?: Lim[]; pr?: Pr; cm?: Cm; size?: BandK | null }
/** 관심단지 말을 뺀 나머지를 새 말로 읽음 */
export interface FavRest { d: Dlg; rest: string }
/** 앞 답이 물어본 것. un 되돌릴 것 · now 바로 앞이 담기·빼기 · rec 담았는지 이야기 · want 담을 이름을 기다림 · yn '응'이면 할 말(no '아니'면) · nr 답을 {} 자리에 넣어 다시 읽을 말(n 숫자, t 이름·지역) · stop '됐어'면 그만둠 */
export interface FavPend { un?: Un; now?: boolean; want?: boolean; rec?: boolean; stop?: boolean; yn?: string; no?: string; nr?: [string, "n" | "t"] }

// ── 말의 종류 ──
const W1 = String.raw`(?:(?:관심\s*(?:단쥐|단찌|딘지|댠지|단디)|(?:과|괸|간)심\s*단지)|관심\s*(?:단지|아파트|목록|리스트|매물|(?:있는|가는|등록한|표시한)\s*(?:단지|아파트|집))|(?:즐겨\s*찾기|북마크)(?:한|해\s*(?:둔|놓은))?(?:\s*(?:단지|아파트|집)(?![가-힣]{3}))?)`, W2 = String.raw`(?:찜(?!질|닭|통|갈비|기)(?:한|해\s*(?:둔|놓은))?(?:\s*(?:단지|아파트|거|것|데|곳)(?![가-힣]{3}))?|(?:담은|(?:담아|찍어|골라)\s*(?:둔|놓은)|저장(?:한|해\s*(?:둔|놓은))|(?:별표|하트)\s*(?:한|친|누른|찍은|해\s*둔))\s*(?:단지|아파트|거|것|데|곳|집))`;
/** 끝말과 '중에' */
const WJ = String.raw`(?:들)?(?:에서는|에서|에다가|에다|에도|에는|에|은|는|이|가|을|를|의|으로|로|끼리|도|만|랑|이랑)?(?:\s*(?:중에서는|중에서|중에선|중에는|중엔|중에|중)(?=[\s?!.,~]|$))?`;
const R_W = new RegExp(`${W1}|(?:^|[^가-힣])${W2}`), R_W1 = new RegExp(W1 + WJ, "g"), R_W2 = new RegExp(`(^|[^가-힣])${W2}${WJ}`, "g");
/** 관심단지를 가리키는 말이 있나 */
export const isFav = (s: string) => R_W.test(s);
const sp = (n: number) => " ".repeat(n), noW = (s: string) => s.replace(R_W1, (m) => sp(m.length)).replace(R_W2, (m, p) => p + sp(m.length - p.length));
/** 관심단지 말고 */
const NOTW = new RegExp(`(?:${W1}|${W2})\\s*(?:은|는|이|을|를)?\\s*(?:말고|빼고|제외하고|아니고|아닌|대신)`);
/** 담아 달라는 말. PUT1은 관심단지라고 하지 않아도 */
const PUT1 = /담아\s*(줘|주|줄|놔|놓아|둬|두[자고지]|둘|봐|라)|(^|[^가-힣])담[기자](?![가-힣])|(^|[^가-힣])찜\s*(해(?!제|\s*(둔|놓은))|하[기자고]|등록|추가)|즐겨\s*찾기\s*(해(?!제|\s*(둔|놓은))|하[기자고]|(에\s*)?(추가|등록|넣))/;
const PUT2 = /(^|\s)(담아(?!\s*(둔|놓은))|추가(?!된|한|로)|넣어(?!\s*(둔|놓은))|넣[자고기]|등록(?!된|한)|저장(?!된|한|[돼되됐]|해\s*(둔|놓은)))/;
/** 빼 달라는 말. DEL2는 관심단지라고 하지 않아도. '취소된 거래'·'해제된 거 있어?'는 아님 */
const DEL2 = /빼\s*(줘|주|줄|자(?![가-힣])|라|놔|버려|기(?![가-힣]))|빼고\s*싶|빼(?=[\s.!?]*$)|(지워|없애|치워)\s*(줘|주|줄|라|버려|놔)|(지워|없애)(?=[\s.!?]*$)|((^|[^단])지우|없애)(자|기|고\s*싶)|(삭제|제거)(\s*(좀\s*)?(해|하자|하기|할래|할게|부탁)[가-힣\s]{0,8})?(?=[\s.!?~]*$)/;
const DEL = new RegExp(DEL2.source + String.raw`|(제외|해제|취소)(\s*(좀\s*)?(해|하자|하기|할래|할게|부탁)[가-힣\s]{0,8})?(?=[\s.!?~]*$)`);
/** 담기·빼기를 시키지 않은 말('빼지 마'·'담아두면 뭐가 좋아?'·'하나만 남기고') · ASKDO 물어본 말('뺄까?'·'담아도 돼?') · 담기와 빼기를 한꺼번에 */
const DOW = "(삭제|제외|추가|등록|저장|취소|해제)", NODO = new RegExp(String.raw`(빼|담|넣|지우|없애|${DOW}하)지\s*(마|말|않|못)|남기|남겨|(빼|담으|넣으|지우|없애|${DOW}하|(담아|넣어)\s*(두|놓으))면`);
const ASKDO = new RegExp(String.raw`(뺄|담을|넣을|지울|없앨|${DOW}할)까(\s*(말까|말지))?|(빼|담아|넣어|지워|없애|${DOW}해)도\s*(돼|되|될|괜찮)`), DO1 = /담아(?!\s*(둔|놓은|두))|담고|넣어(?!\s*(둔|놓은|두))|넣고|추가(?!한|된)/, DO2 = /빼|뺄|지우|지워|지울|삭제|제거|제외|없애|없앨|치워/;
/** 하지 말라는 말. 앞쪽이 빼기 */
const NODEL = /(빼|지우|없애|(삭제|제외|해제|취소)하)지\s*(는\s*|도\s*)?(마|말)/, NOPUT = /(담|넣|(추가|등록|저장)하)지\s*(는\s*|도\s*)?(마|말)/;
/** 앱이 거르지 못하는 숫자 */
const NOF = /평당|갭|관리비|보증금|월세|용적률|건폐율|취득세|재산세|종부세/;
/** 빼는 말이 든 글 */
const XW = /빼|뺀|제외|말고|아닌|아니고|없이|싫|걸러|안\s*돼/;
/** 빼고 남는 것을 물음('은마 빼면 뭐가 남아?') */
const LEFTQ = /(빼|제외하|거르)면\s*(뭐|뭘|어디|어느|몇|나머지|얼마|제일|가장|남)/;
/** 이름 없이 시킨 말에 덧붙는 말뿐인가(그때만 보고 있는 단지로) */
const LONE = /^(그럼|그러면|그래|이제|그냥|좀|이거|이것|이건|이걸|그거|그것|그건|그걸|이|그|저|단지|아파트|여기|얘|거|것|도|를|을|는|은|빨리|다시|제발|응|네|어|아니|아니다|아니야|아냐|역시|근데|그런데|일단|잠깐만?|걍|방금|지금|보는|보고|보던|있는|열어둔|화면|내|내가|나|제가|우리|에|에서|한번|한|번)$/;
/** 관심단지에서 지우라는 말이 분명한가('관심단지에서 빼줘'·'찜 취소'·'삭제') · CMPF 비교에서만 빼 달라는 말 */
const SURE = new RegExp(`(?:${W1}|${W2})(?:들)?\\s*(?:목록|리스트)?\\s*(?:에서는|에서|에선|서)(?=\\s|$)|찜\\s*(?:을|은|한\\s*거)?\\s*(?:빼|해제|취소|풀|삭제|제외)|해제|취소|삭제|제거|지워|지우|없애`), CMPF = /비교(표|하기|\s*화면)?\s*(에서는|에서|에선|할\s*때|하는\s*데)/;
/** '응'·'아니'(앞에서 '뺄까요?'라고 물었을 때) */
const YES = /^(?=.)((응|네|넵|넹|예|어|그래요?|좋아요?|맞아요?|오케이|[ㅇ\u110B]{1,2})[\s,.!~]*)*((빼|담아|넣어|지워|그렇게|해|삭제|추가)[가-힣]*(\s*(해\s*)?(줘요?|주세요))?)?[\s.!~]*$/, NO = /^(아니[요오]?|아뇨|아냐|아니야|아니에요|됐[가-힣]*|싫[가-힣]*|취소[가-힣]*|그냥|그대로|둬|둬요|두자|놔|놔둬|냅둬|괜찮[가-힣]*|안|돼|뺄래|담을래|할래|말아|말자|나중에|할게|할게요)$/, KEPT = "네, 그대로 둘게요.";
/** 물어본 숫자·이름에 답한 말인가 */
const NRN = /^[^\d]{0,6}(\d+(?:\.\d+)?)\s*(?:억|년)?(?:\s*(?:차|이상|이하|초과|미만|정도|넘)[가-힣]*)?(?:\s*(?:거|것|곳|데)[은는을]?)?(?:\s*(?:빼|제외)[가-힣\s]*)?(?:이?요)?[\s.!~]*$/, NRX = /찾|보여|얼마|어때|비교|추천|청약|전세|새\s*거래|순(으로|서)|제일|가장|\?/, NRE = /\s*((빼|제외|말고|지워|삭제)[가-힣]*(\s*(줘요?|주세요))?)?[\s.!~]*$/;
/** 담았는지 묻는 말: '관심단지에 은마 있어?' */
const INW = new RegExp(`(?:${W1}|${W2})(?:들)?\\s*(?:목록|리스트)?\\s*(?:에는|에도|에)(?=\\s)`), HAVE = /있(어|나|니|지|는지|는가|을까|던가)|들었|담겼/, HAVEW = /^(들어|들었[가-힣]*|담겼[가-힣]*|있[가-힣]*|도|은|는|이|가|에|이미|벌써|혹시|지금|내|나|제|우리|단지|아파트)$/;
/** 보던 단지에서 짧게 '찜' */
const JJIM = /^((이거|이것|이|요거|여기)\s*)?찜\s*(콩|할래|할게|하자|해|이요|요)?[\s.!~]*$/;
/** 순서를 묻는 '제일 신축'·'신축 순'(조건으로 거르지 않음) */
const KWO = new RegExp(`(제일|가장|젤|최고로)\\s*(${KW.source})|(${KW.source})[가-힣]{0,2}\\s*순`), DIRW = /(이상|이하|미만|초과|이내|이전|이후)(인데|이면서|인|의|은|는|만|짜리)?(?=\s|$)/g;
/** 담거나 빼는 말의 자리(단지 이름을 찾기 전에 비움) */
const R_VERB = /(담아|빼)\s*(줘요?|주세요|주라|줄래|줄\s*수\s*있어|놔|놓아|둬|두자|봐|라|버려)|(^|\s)(담아|담기|담을|담자|추가|넣어|넣기|넣자|넣고|등록|저장|빼|삭제|지워|지우|해제|제외|없애|취소)[가-힣]*(\s*(줘요?|주세요|주라|줄래|놔|둬|봐|싶[가-힣]*))?/g;
const UNDO = /되돌리|되돌려|되돌릴|원래대로|실행\s*취소/, UNDO1 = /^((방금|아까|이거|그거|그건)\s*)*((거|것|걸|건)\s*)?(다시\s*)?(되돌리|되돌려|되돌릴|실행\s*취소)[가-힣\s]*[.!?~]*$/, STOP1 = /^취소(해\s*줘|할게|하자)?요?[.!~]*$/;
/** 방금 보여 준 곳들 안에서 */
const AMW = /(^|\s)((그|이|요)\s*중(에서는|에서|에선|에는|에|엔)?|(여기|거기)(서|에서)?(는|도)?|(얘네|이것들?|그것들?)\s*중(에서|에)?)(?=\s|$)/;
/** 지역만 남김('광명에 있는 것만') */
const NARROW = /(것|거|곳|데|단지|아파트)(들)?\s*만(?=[\s?!.]|$)|만\s*(보여|알려|봐|볼래|추려|남겨)/;
/** 담았는지 묻는 말 */
const INQ = /담았(어|나|니|지|는지|던가)|담겨\s*있/, INQW = /(관심\s*(단지|아파트|목록)|찜\s*목록|즐겨\s*찾기)\s*(에|에도)?\s*(들어\s*)?(있(어|나|니|는지|지|는가)|담겨|이야|야(?=[\s?]|$)|인가|인지|맞아|맞지|아니(야|지|니))/;
const HOW = /어떻게|어떡해|방법|하는\s*법/;
const SINCE1 = /언제\s*(부터\s*)?(담|찜|저장|넣)|(^|[^가-힣])(담|찜|저장|등록)(았을|했을|은|한|아\s*둔|해\s*둔)?\s*(때|날|뒤|후|당시|이후)/, SINCE2 = /올랐|오른(?!다)|올라(?!온|와|오|갈)|내렸|내린|떨어[졌진]|변했|변화|변동|변한|바뀌었|바뀐|달라졌/;
const NEWS1 = /새\s*(실\s*)?거래|새로\s*(실?거래|신고|올라온|나온\s*거래)/, NEWS2 = /소식|거래\s*(가|는|도)?\s*(좀\s*)?(됐|된|되었|있|났|나왔)|팔린|팔렸|신고|달라진|새로|뉴스|업데이트/;
const BAN2 = /추천|(사는|사두는|투자하는)\s*(게|것이|거)\s*(좋|낫|나을)|(어디|어느|뭐|뭘|무엇|누)\S*\s*((제일|가장|젤|더)\s*)*(좋|나아|나은|낫|나을|괜찮|사야|살까|골라|유리)|사야|살까|살\s*만|사도\s*(돼|될)|골라|나아\s*\?|낫[나지니냐]/;
/** 마지막 거래를 물음('최근 실거래가'·'이번 달 거래') */
const LASTQ = /(최근|마지막|직전|최신)\s*(에\s*)?(매매\s*)?(실?거래|거래가)(?!\s*(됐|된|있|되었))|실거래\s*(가|가격)(?![까운])|(오늘|어제|그제|이번\s*(주|달)|지난\s*(주|달)|요즘|요새)[가-힣\s]{0,4}(실?거래)(?!\s*(가|는|도)?\s*(좀\s*)?(있|됐|된|되었|났|나왔))|얼마에\s*(팔|거래)|언제\s*(팔|거래)/;
/** 값의 범위: '10억에서 12억'·'10억대' */
const RANGE = /(\d+(?:\.\d+)?)\s*억?\s*(?:에서|부터|~|-)\s*(\d+(?:\.\d+)?)\s*억/, TENS = /(\d+)\s*억\s*대(?=[\s?!.,은는이가의에인]|$)/;
const NEEDM = /얼마[가-힣]*\s*(필요|있어야|들어|드나|들까)|필요한?\s*(돈|현금)|상환|대출|이자/, BUDW = /예산|살\s*수|(내|모은|제|우리)\s*돈/;
const CMW = /가까|걸려|걸리|몇\s*분|\d+\s*분|출퇴근|출근|통근|직장|회사|멀(어|까|지|리)|거리|까지/, CMW0 = /출퇴근|출근|통근|직장|회사|걸려|걸리|몇\s*분/;
const PRC = /싼|싸(?!움)|저렴|비싼|비싸|비쌈|(가격|대표가|집값|금액|시세)[가-힣]*\s*(순|낮|높|비교|차이|적|큰|작)/, DEAR = /비싼|비싸|비쌈|높|큰/;
const CMPW = /비교|차이|(^|\s)vs(\s|$)/i, AROUND = /근처|주변|인근|부근|옆|비슷/;
const LISTW = /보여|알려|어때|어떤|어떻|뭐\s*(가\s*)?있|뭐였|뭐야|무엇|목록|리스트|시세|얼마|가격|몇\s*(개|곳|군데)|요약|정보|현황|상태|확인|전체|전부|모두|다시|돌아[가와갈]|열어|봐|보자|보고|볼래|최근\s*거래|설명|있어|있나|있지/;
/** 관심단지를 이야기할 때 뜻을 아는 말(못 읽은 말로 보지 않음) */
/** 전세 위험·규제지역을 묻는 말 */
const GOW = /위험|안전|괜찮|사기|깡통|걱정|불안|믿을|문제|적당|적정|비싸|비싼|높|들어가도|계약해도|보증금|전세|전셋|규제|투기|과열|조정|대상/;
const words = (t: string) => t.split(/[\s?!.,~]+/).filter(Boolean);
/** 알림을 부탁함('새 거래 뜨면 알려줘') */
const ALERT = /알림|알람|푸시|(뜨|나오|올라오|생기|들어오|거래\s*되)면\s*((바로|꼭|좀)\s*)*(알려|말해|연락|문자|톡)/;
/** 방금 보여 준 것을 더 자세히 */
const MORE = /^(자세히|자세하게|상세|상세히|상세하게|더|정보|설명|(보여|알려|설명해)[가-힣]*|줘|주세요)$/;
/** 내 돈을 계산한 뒤의 '관심단지 중에 되는 거 있어?' */
const FITW = /^(되는|되나|되니|될까|가능한?|맞는|드는|들어오는|있어|있나|있니|있을까|있나요|있어요|있는|데|곳)$/;
const FF = /^(있(지|네|던|을|었|는지)|아니(다|야|요|에요)?$|아냐|역시|근데|그런데|일단|잠깐|왜$|이유|구축|수도권|지방|다니|돌아[가와갈]|상황|언제|떴|뜬|뜨|나온|나왔|오래|신축|새|새로|소식|뉴스|업데이트|달라|바뀌|바뀐|변[했화동한]|올랐|오른|올라|내렸|내린|떨어|신고|팔[린렸]|순[서으]?|가격순|짧은|많은|적은|높은|낮은|넓은|큰|작은|이름|뭐였|필요|개야|몇|담[았은아긴]|찜|때|날|뒤|후|이후|보다|얼마나|드는|맞는|들어|안에|끼리|목록|리스트|현황|상태|확인|실거래|최신|최근|하나|방금|거래|단지|해|상세|이제|시간|중|데(는|가|도|만|로|를|요|야|서|에서)?$|남[아는을은지]|[가-힣]{1,3}(줄래|줄까))/;

// ── 이름 ──
/** 관심단지만 든 이름 자료(지금 지도 자료에 구·시가 없는 것은 뺌) */
const favIx = (e: Env): Ix => makeIx((e.fav ?? []).filter((f) => f.li >= 0).map((f) => [f.i, f.n, f.li, f.u, 1]), e.P.lv);
/** 앱이 못 읽은 낱말(단지 이름일 수 있음) */
const odd = (w: string) => /[가-힣A-Za-z]{2}/.test(w) && !FF.test(w) && !alts(w).some((y) => known(y) || FILLER.test(y) || FF.test(y));
const unkOf = (t: string, e: Env): string[] => readSay(t, e.P).left.split(" ").filter(odd);

const FAVB: Btn = { t: "관심단지 열기", nav: "fav" }, SRCH: Btn = { t: "단지 검색", nav: "srch" };
const say = (t: string, x = t): Btn => ({ t, say: x });
const B = { news: say("새 거래 보기", "관심단지 새 거래 있어?"), low: say("낮은 가격순", "관심단지 중에 제일 싼 거"), cmp: say("비교하기", "관심단지 비교해줘"), bud: say("내 예산에 맞는 곳", "관심단지 중에 내 예산에 맞는 거"), cm: say("출퇴근 짧은 순", "관심단지 출퇴근 짧은 순"), list: say("전체 보기", "관심단지 보여줘") };

/** 관심단지 말이면 다음 단계. rest: 다른 이야기로 넘김 · ix: 단지 이름 자료가 있어야 읽을 수 있음 · null: 관심단지 말이 아님 */
export function favTurn(d0: Dlg, s0: string, e: Env, h: Help): Step | FavRest | { ix: true } | null {
  const fav = e.fav ?? [], q = d0.ask, pd = d0.fv, un = pd?.un ?? null, un1 = un ? { un } : undefined, now = !!un && !!pd?.now, rec = !!(pd?.now || pd?.rec);
  const p0 = plain(s0, e);
  let s = flip(p0, [], true);
  /** 빼는 말이 있었나 */
  const xw = s !== p0 || XW.test(s0);
  const W = isFav(s), gf = d0.goal?.k === "fav" ? d0.goal : null, G = !!gf && !q && !W, d1: Dlg = { ...d0, fv: un1 };
  // 앞에서 물어본 것에 답함: '뺄까요?' → '응' · '몇 년 넘은 곳을 뺄까요?' → '20년'
  if (pd?.yn && !W) {
    if (YES.test(s)) return favTurn(d1, pd.yn, e, h);
    if (words(s).length && words(s).every((w) => NO.test(w))) return pd.no ? favTurn(d1, pd.no, e, h) ?? { d: d1, rest: pd.no } : { d: d1, out: { k: "txt", t: KEPT } };
  }
  if ((pd?.nr || pd?.want || pd?.stop) && (STOP.test(s) || /^(몰라|모르겠)[가-힣]*[.!~]*$/.test(s))) return { d: pd.stop ? { ...d1, ask: null, goal: null } : d1, out: { k: "txt", t: STOP_T } };
  if (pd?.nr && !W) {
    const a = pd.nr[1] === "n" ? s.match(NRN)?.[1] : s.length <= 30 && !NRX.test(s) ? s.replace(NRE, "").trim() : "";
    if (a) return favTurn(d1, pd.nr[0].replace("{}", () => a), e, h);
  }
  const cue = W || G || now || !!pd?.want || UNDO.test(s) || PUT1.test(s) || DEL.test(s) || (rec && (ASKDO.test(s) || NODEL.test(s) || NOPUT.test(s))) || INQ.test(s) || SINCE1.test(s) || NEWS1.test(s) || JJIM.test(s);
  const jo = W && !NOTW.test(s) && !/전세\s*(가율|비율).*(높|낮|순|\d\s*(%|프로|퍼))/.test(s) ? askTo("이 중에 " + noW(s).replace(/\s+/g, " ").trim()) : null, go = jo?.to, gtx = /GTX/i.test(s) && !NOTW.test(s) && (W || (G && /가까|거리|까지|근처|역/.test(s)));
  if (!s || !cue || (OUT.test(s) && !gtx && go !== "jeo" && go !== "reg") || (q?.k === "apt" && !W)) return null;
  const d: Dlg = { ...d0, chips: [...d0.chips], ask: null, todo: [], left: "", plus: 0, info: [], as: askOff(d0.as), fv: un1, ap: { ...d0.ap, seen: e.view?.i ?? null } };
  const T = (t: string, ...btns: Btn[]): Step => { const info = d.info; d.info = []; return { d, out: { k: "txt", t, btns, ...(info.length ? { info } : {}) } }; };
  /** 답을 기다리는 물음 */
  const wait = (p: FavPend, t: string, ...btns: Btn[]): Step => { d.fv = { ...un1, ...p }; return T(t, ...btns); };
  /** 담기·빼기·되돌리기: 하던 이야기(goal)는 그대로 */
  const act = (x: FavQ): Step => { const info = d.info; d.info = []; return { d, out: { k: "fav", g: { q: x }, x: null, info } }; };
  const tail = (x: string) => x.replace(/\s+/g, " ").replace(/^[\s,.]+/, "").trim(), eul = (w: string) => w + josa(w, "을", "를"), eun = (w: string) => w + josa(w, "은", "는");

  if (gtx) { if (!G) d.goal = { k: "fav", q: { k: "list" } }; return T("GTX까지 거리는 아직 계산하지 않아요. 노선은 지도에서 볼 수 있어요.", { t: "개발계획 켜기", nav: "dev" }); }
  if (ALERT.test(s) && (W || G || (NEWS1.test(s) && words(s.replace(ALERT, " ").replace(NEWS1, " ")).every((w) => LONE.test(w) || /^(켜|해)?(줘요?|주세요|줄래)$/.test(w))))) return T("알림은 보내지 못해요. 새 거래가 생기면 관심단지 탭에 숫자로 보여 드려요.", B.news, FAVB);

  // 1) 관심단지 말고 다른 곳을 찾음
  if (NOTW.test(s)) { const r = tail(s.replace(NOTW, " ")); return r ? { d, rest: r } : T("그럼 어떤 집을 찾을까요? 지역이나 가격을 말해 주세요."); }

  // 2) 관심단지 이름과 번호·'이 단지'
  const am = G && AMW.test(s), tgt = d0.goal?.k === "apt" ? curOf(d0, e) : newV(d0, e) ?? (d0.goal?.k === "cmp" ? null : e.view ?? null), dm: Dlg = { ...d0, ap: { ...d0.ap, cur: tgt ?? d0.ap.cur } }, fx = fav.length ? favIx(e) : null;
  let z = noW(am ? s.replace(AMW, (m) => sp(m.length)) : s), t = z.replace(ASKDO, (m) => sp(m.length)).replace(R_VERB, (m) => sp(m.length)), mk = mark(t, dm);
  const g = parts(mk, dm, { ...e, ix: fx }, W || G ? 2 : 3);
  for (const p of g.ps) if (!PUA.test(p.w)) { if (p.a) p.a = fav.find((f) => f.i === p.a!.i); if (p.hs) p.hs = p.hs.map((a) => fav.find((f) => f.i === a.i)!); }
  /** 이름·번호를 뺀 나머지 · 그 안의 동 이름 · 못 읽은 낱말 */
  const read = () => {
    const x = blank(mk, g.ps.map((p) => ({ s: p.i, e: p.j }))).replace(/[\uE000-\uE0FE]/g, " ").replace(/\s+/g, " ").trim(), us = [...new Set(words(x).flatMap((w) => { const u = known(w) || KW.test(w) || (CMW.test(z) && /(까지|에서|으로|로)$/.test(w)) ? undefined : alts(w).map((y) => dongOf(y, e)).find(Boolean); return u ? [u] : []; }))];
    return { mine: g.ps.filter((p) => !PUA.test(p.w)), pua: g.ps.filter((p) => PUA.test(p.w)), nn: g.ps.length, rest: x, r: readSay(x, e.P), us, unk: unkOf(x.replace(DIRW, " "), e).filter((w) => !us.length || !alts(w).some((y) => dongOf(y, e))) };
  };
  let { mine, pua, nn, rest, r, us, unk } = read();

  // 담은 단지들의 전세 위험 신호·규제지역. 이름을 말했으면 그 단지 이야기로
  if (go) {
    const as = fav.filter((f) => f.li >= 0).map((a) => ({ a, n: a.n }));
    if (!fav.length) return T("아직 담은 단지가 없어요.", SRCH);
    if (go === "hug" || !as.length) return null;
    if (nn || unk.some((w) => !GOW.test(w))) return { d, rest: tail(noW(s)) };
    if (go === "jeo" && as.length > 4) { if (/위험|안전|사기|깡통|괜찮/.test(s)) d.info.push("위험한지는 답하지 않아요. 전세가율을 보여 드려요"); d.goal = { k: "fav", q: { k: "cmp", foc: "jr" } }; return h.go(d, e); }
    const x = settle(d, "go", as, e, h, { to: go, dep: jo!.dep }) as Step;
    return go === "reg" ? { d: { ...d, as: { ...d.as, goal: { k: "reg" } } }, out: x.out } : { ...x, d: { ...x.d, ap: { ...x.d.ap, nset: true } } };
  }

  // 3) 되돌리기
  const same = nn > 0 && un ? g.ps.every((p) => p.a && un.xs.some((x) => x.i === p.a!.i || x.key === favOf(p.a!, e)?.key)) : !unk.length;
  if (un && (UNDO.test(s) || (now && same && s.length <= 24 && (/취소|잘못\s*(담|뺐|눌)/.test(s) || (un.on ? /빼\s*(줘|주)|다시\s*빼/ : /담아|넣어|다시\s*담/).test(s))))) return act({ k: "undo" });
  if (UNDO.test(s)) return W || G || UNDO1.test(s) ? T("되돌릴 것이 없어요.", FAVB) : null;

  const mix = DO1.test(z) && DO2.test(z) && (DEL.test(z) || PUT2.test(z) || PUT1.test(z)), nodo = (NODO.test(z) && !LEFTQ.test(z)) || mix, askdo = ASKDO.test(z), inCmp = d0.goal?.k === "cmp" && d0.ap.set.length > 1;
  if ((W || G || rec) && (NODEL.test(z) || NOPUT.test(z))) return T(NODEL.test(z) ? KEPT : "네, 담지 않을게요.");
  if (mix && (W || G || rec)) return T("담기와 빼기는 하나씩 말해 주세요.", FAVB);
  if (/남기|남겨/.test(z) && DO2.test(z) && W) return T("뺄 단지 이름을 말해 주세요. 관심단지 화면에서 골라도 돼요.", FAVB);

  // 빼고 볼 것('강남 아닌 거'·'은마 빼고')을 먼저 읽고 그 자리를 비움
  let cx: Cut | null = null, toCmp = false;
  if (!nodo && !askdo && (W || G || PUT1.test(s))) {
    cx = cutX(z, g.ps, e);
    // 비교를 보던 중이거나 '비교에서'라고 하면 비교에서만 뺌
    if (CMPF.test(z) && DEL.test(z)) {
      if (inCmp) return { d, rest: tail(noW(s).replace(CMPF, " ")) };
      if (!nn) return unk.length ? T(`${eun(`'${cutW(unk.join(" "))}'`)} 관심단지에 없어요.`, FAVB) : wait({ nr: ["관심단지 {} 빼고 비교해줘", "t"] }, "비교에서 뺄 단지 이름을 말해 주세요.", FAVB);
      toCmp = true;
    } else if (cx.cmd && G && gf!.q.k === "cmp") toCmp = true;
    // 목록을 보던 중의 '은마는 제외해줘'는 빼고 보자는 말
    if (cx.cmd && (toCmp || (G && !DEL2.test(s)))) { cx.ex.push(...g.ps.flatMap((p) => p.a ?? p.hs ?? [])); cx.at = [{ s: 0, e: z.length }]; cx.cmd = false; }
    if (cx.at.length) { const at = cx.at; [s, z, t, mk] = [s, z, t, mk].map((x) => blank(x, at)); g.ps = g.ps.filter((p) => !at.some((a) => p.i < a.e && p.j > a.s)); ({ mine, pua, nn, rest, r, us, unk } = read()); }
  }
  /** 이름·다른 말 없이 시킨 말 */
  const lone = !mine.length && t.replace(/[\uE000-\uE0FE]/g, " ").split(/[\s?!.,~]+/).every((w) => !w || LONE.test(w)), one0 = nn === 1 ? g.ps[0].a ?? null : !nn && lone ? tgt : null;

  // 4) 담는 법 · 담기
  if (W && HOW.test(s)) return T("단지 화면의 별 버튼을 누르거나 '파크리오 담아줘'처럼 말하면 돼요.", SRCH);
  if (JJIM.test(s) && !G && tgt) return act({ k: "put", as: [tgt] });
  const put = !nodo && !askdo && !SINCE1.test(s) && !INQ.test(s) && !/비교(?!적)/.test(z) && (PUT1.test(s) || ((W || G) && PUT2.test(z)) || (JJIM.test(s) && inCmp));
  if (put || (pd?.want && !W && !nodo && s.length <= 30 && !NEWS1.test(s) && !SINCE1.test(s))) {
    const st = d0.goal?.k === "cmp" && d0.ap.set.length > 1 ? d0.ap.set : null, mt = mk.replace(/[\uE000-\uE0FE]/g, " "), ws = unkOf(mt, e), pw = mt.split(/[\s?!.,~]+/).some(odd), named = pw || ws.length > 0 || mine.length > 0; // '광명푸르지오'는 지역으로도 읽혀 낱말 그대로 봄
    if (named && !e.ix) return { ix: true };
    if (st && !named && !pua.length && /(둘|셋|넷)\s*다|모두|전부|(^|\s)다(?=\s|$)/.test(z)) return act({ k: "put", as: st });
    const n = named ? parts(mk, dm, e, 2) : g, no = n.bad.join(" ").split(" ").filter((w) => ws.includes(w));
    // 뺀 단지를 다시 담으면 되돌리기(본 기록까지 되살림)
    if (un && !un.on && n.ps.length === un.xs.length && n.ps.every((p) => p.a && un.xs.some((x) => x.i === p.a!.i))) return act({ k: "undo" });
    if (n.ps.length) { if (no.length) d.info.push(`못 찾은 이름: ${cutW(no.join(" "))}`); return settle(d, "fav", n.ps, e, h) as Step; }
    const ask = () => wait({ want: true }, "어느 단지를 담을까요? 이름을 말해 주세요.", SRCH);
    if (no.length) { const m = notFound(no, e, d); if (m && "ps" in m) return settle(d, "fav", m.ps, e, h) as Step; if (m && put) return T(m.t, SRCH); }
    if (put && n.none === "n") return T("그 번호의 단지가 없어요. 이름으로 말해 주세요.", SRCH);
    if (put && tgt && !pw && (lone || pua.length)) return act({ k: "put", as: [tgt] });
    if (put && st) { const nm = sideNames(st); return T("어느 단지를 담을까요?", ...st.slice(0, 4).map((_a, k) => say(nm[k], `${k + 1}번 담아줘`))); }
    if (put) return ask();
    // 담을 이름을 물었는데 못 알아들음: 다른 이야기가 아니면 다시 물음
    if (!r.chips.some((c) => c.t !== "miss") && !r.amts.length && !r.sido && !r.amb && !r.bud && !r.js && !/찾|보여|비교|얼마|어때|청약|전세|순위|대출|규제|고마|감사/.test(s)) return ask();
  }

  // 5) 담았는지 물음
  const has1 = W && (INW.test(s) || nn === 1) && HAVE.test(z) && nn + unk.length === 1 && words(rest).every((w) => HAVEW.test(w) || unk.includes(w));
  if ((INQ.test(s) || INQW.test(s) || has1) && !SINCE1.test(s) && !NEWS1.test(s)) {
    let a = nn === 1 ? g.ps[0].a : !nn && !unk.length && !r.chips.length && !r.amts.length && !/뭐|몇|얼마|어떤|어디|누구/.test(z) && (d0.goal?.k === "apt" || !d0.goal) ? tgt ?? undefined : undefined;
    if (!nn && unk.length) { if (!e.ix) return { ix: true }; const n = parts(mark(noW(s).replace(INQ, (m) => sp(m.length)), dm), dm, e, 3); if (n.ps.length === 1) a = n.ps[0].a ?? undefined; if (has1 && !a && n.ps.length === 1 && !n.ps[0].hs?.some((x) => favOf(x, e))) return T(`${eun(n.ps[0].n)} 관심단지에 없어요.`, say("관심단지에 담기", `${n.ps[0].n} 관심단지에 담아줘`)); }
    if (a) { d.goal = { k: "apt" }; d.ap = { ...d.ap, cur: a, size: null }; return favOf(a, e) ? wait({ rec: true }, `네, ${eun(a.n)} 관심단지에 있어요.`, say(`${a.n} 요약`, "이 단지 어때?"), say("새 거래 보기", `${a.n} 새 거래 있어?`)) : wait({ rec: true }, `${eun(a.n)} 관심단지에 없어요.`, say("관심단지에 담기", `${a.n} 관심단지에 담아줘`)); }
    if (!W) return null;
  }

  const none = () => T("아직 담은 단지가 없어요.", SRCH);
  /** '관심단지에서 뺄까요?'·'담을까요?' 하고 물음. a를 보고 있는 단지로 */
  const askDel = (a: AptRef, ...bs: Btn[]) => { d.ap = { ...d.ap, cur: a }; const x = "이 단지 관심단지에서 빼줘"; return wait({ yn: x }, `${eul(a.n)} 관심단지에서 뺄까요?`, say("관심단지에서 빼기", x), ...bs); };
  // 6) 빼기
  const bare = !W && !G && !rec && !nn && lone && !inCmp && (d0.goal?.k === "apt" || (!d0.goal && !d0.chips.length));
  // '뺄까?'·'담아도 돼?': 버튼으로만
  if (askdo && (W || G || rec)) {
    let a = one0;
    if (!a && !nn && unk.length) { if (!e.ix) return { ix: true }; const n = parts(mark(rest, dm), dm, e, 3); a = n.ps.length === 1 ? n.ps[0].a ?? null : null; }
    if (a) {
      const has = favOf(a, e), del = DO2.test(z), x = "이 단지 관심단지에 담아줘"; d.goal = { k: "apt" }; d.ap = { ...d.ap, cur: a, size: null };
      return del !== !!has ? T(`${eun(a.n)} ${has ? "이미 관심단지에 있어요" : "관심단지에 없어요"}.`, FAVB) : has ? askDel(a) : wait({ yn: x }, `${eul(a.n)} 관심단지에 담을까요?`, say("관심단지에 담기", x));
    }
  }
  if ((W ? DEL.test(z) : DEL2.test(s)) && !nodo && !askdo && !toCmp && (W || G || rec || (!inCmp && mine.some((p) => p.v > 1)) || (bare && tgt))) {
    // 단지를 보던 중의 '빼줘': 관심단지 이야기가 아니었으면 물어봄
    if (bare && tgt) return favOf(tgt, e) ? askDel(tgt) : T(`${eun(tgt.n)} 관심단지에 없어요.`, say("관심단지에 담기", "이 단지 관심단지에 담아줘"));
    if (!fav.length) return W ? none() : null;
    const ps = g.ps.map((p) => (p.a && PUA.test(p.w) ? { ...p, a: favOf(p.a, e) } : p)), out = g.ps.find((p, k) => PUA.test(p.w) && !ps[k].a);
    if (out) return T(`${eun(out.a!.n)} 관심단지에 없어요.`, FAVB);
    // 관심단지에서 지우라는 말이 분명하지 않으면 물어봄
    if (ps.length && !(rec && !inCmp) && !(W && SURE.test(s))) {
      const as = ps.flatMap((p) => p.a ?? []), w = as.map((a) => a.n), x = `관심단지에서 ${w.join(", ")} 빼줘`, see = W || G ? [say(as.length > 1 ? "빼고 보기" : `${w[0]} 빼고 보기`, `${W ? "관심단지 " : ""}${w.join(", ")} 빼고 보여줘`)] : [];
      if (as.length === ps.length) return wait({ yn: x }, `${eul(w.join("·"))} 관심단지에서 뺄까요?`, say("관심단지에서 빼기", x), ...see);
    }
    if (ps.length) return settle(d, "fdel", ps, { ...e, ix: fx }, h) as Step;
    if (unk.length) { const w = cutW(unk.join(" ")); return T(`'${w}'${josa(w, "은", "는")} 관심단지에 없어요.`, FAVB); }
    if (!lone && !W) return null;
    const v = !lone || !tgt || /다\s*(빼|지|삭)|전부|모두|싹/.test(z) ? null : favOf(tgt, e);
    if (v) return act({ k: "del", keys: [v.key] });
    const nm = sideNames(fav);
    return fav.length > 4 ? T("뺄 단지 이름을 말해 주세요. 관심단지 화면에서 골라도 돼요.", FAVB) : T("어느 단지를 뺄까요?", ...fav.map((_f, k) => say(nm[k], `관심단지에서 ${nm[k]} 빼줘`)));
  }

  // 7) 무엇을 볼지
  // 숫자 조건('10년 넘은'·'1500세대 이하')을 먼저 읽고 비움
  const z0 = z, unk0 = unk;
  const L = limsOf(rest, +(e.ask?.d ?? todayKST()).slice(0, 4), e.P), lims = L.lim, isO = KWO.test(z), kw = isO ? null : L.t.match(KWG);
  // '10년 이내 신축'은 말한 숫자로, '10년 넘은 거 말고 신축'은 둘 다
  for (const w of kw ?? []) { const l = kwLim(w, e.P); if (l && (xw || !lims.some((x) => x.f === l.f))) lims.push(l); }
  if (lims.length) { rest = (isO ? L.t : L.t.replace(KWG, " ")).replace(/\s+/g, " ").trim(); r = readSay(rest, e.P); unk = unk.length ? unkOf(rest.replace(DIRW, " "), e).filter((w) => unk.includes(w)) : unk; z = limsOf(isO ? z : z.replace(KWG, (m) => sp(m.length)), 2000, e.P).t; }
  const keys = g.ps.flatMap((p) => (p.a ? [favOf(p.a, e)?.key ?? ""] : [])).filter(Boolean), sz = r.chips.find((c) => c.t === "size") as { v: string } | undefined;
  const rg = r.chips.filter((c) => c.t === "region") as { v: string; li: number[] }[], cap = /수도권/.test(z) ? "수도권" : /지방/.test(z) ? "지방" : "", sdN = r.sido ?? cap, sd = r.sido ? e.P.lv.filter((l) => l[1] === r.sido).map((l) => l[0]) : cap ? e.P.lv.filter((l) => /^(서울|경기|인천)$/.test(l[1]) === (cap === "수도권")).map((l) => l[0]) : [];
  const size = sz && sz.v !== "all" ? (sz.v as BandK) : G ? gf!.size : undefined;
  const nwq = G && gf!.q.k === "news" && nn > 0 && !SINCE1.test(s) && SINCE2.test(z), since = !nwq && (SINCE1.test(s) || ((W || G) && SINCE2.test(z))), nno = cx?.nw === -1 || R_NONEW.test(z), last = (W || G) && !since && !NEWS1.test(s) && LASTQ.test(z), news = nwq || !!cx?.nw || NEWS1.test(s) || last || ((W || G) && NEWS2.test(z) && !(since && !/달라진/.test(z)));
  // 관심단지라고 하지 않은 말은 뜻이 뚜렷할 때만
  if (!W && !G && !((since || news) && !unk.length && !rg.length && !r.sido && !r.amb && !r.amts.length && !lims.length && !/찾|추천|동네|지역/.test(s) && keys.length === nn)) return null;
  /** 방금 보여 준 곳들 */
  const shown = G ? d0.ap.list.flatMap((a) => favOf(a, e) ?? []) : [];
  if (G && !nn && /자세히|자세하게|상세/.test(z) && words(rest).every((w) => LONE.test(w) || MORE.test(w))) {
    const a = gf!.only?.length === 1 ? fav.find((f) => f.key === gf!.only![0]) : shown.length === 1 ? shown[0] : null;
    return a ? (settle(d, "sum", [{ a, n: a.n }], e, h) as Step) : T("어느 단지를 볼까요? 카드를 누르거나 번호로 말해 주세요.");
  }
  // '강남은 노답'·'20억 이하는 힘들지': 보자는 말인지 빼자는 말인지 모르면 물어봄
  const tq = since || news || !fav.length ? null : topicOf(z0, g.ps, e);
  if (tq && (negish(tq.tail) || words(tq.tail).some((w) => unk0.some((u) => w.startsWith(u) || u.startsWith(w)))) && (W || tq.nm || !rg.length || fav.some((f) => rg.some((c) => c.li.includes(f.li))))) {
    const p = W ? "관심단지 " : "", yn = `${p}${tq.t} 빼고 보여줘`, no = tq.nm ? `${tq.t} 요약` : `${p}${tq.t}만 보여줘`;
    d.goal = gf ?? { k: "fav", q: { k: "list" } };
    return wait({ yn, no }, `${eun(tq.t)} 빼고 볼까요?`, say("빼고 보기", yn), say(tq.nm ? `${tq.t} 보기` : `${tq.t}만 보기`, no));
  }
  const nar = G && NARROW.test(z) && !r.amts.length && (rg.length > 0 || sd.length > 0 || us.length > 0);
  if (G && (/찾|추천\s*받|구해|얼마\s*까지|얼마짜리|최대/.test(s) || (!nar && (rg.length || r.sido)) || r.amb || unk.length)) return null;
  if (!fav.length) return none();
  // 관심단지에 없는 이름일 수 있는 말
  if (W && unk.length && !nn) {
    if (!e.ix) return { ix: true };
    const n = parts(mark(rest, dm), dm, e, 3);
    if (n.ps.length) {
      if (!since && !news) return { d, rest: tail(noW(s)) };
      const a = n.ps[0]; return T(`${eun(a.n)} 관심단지에 없어요.`, say("관심단지에 담기", `${a.n} 관심단지에 담아줘`));
    }
  }
  /** 보여 준 곳이 담은 곳의 일부인가. sub 그 안에서만 */
  const part = shown.length > 0 && shown.length < fav.length, fil = part && shown.length > 1 && (gf!.q.k === "bud" || (gf!.q.k === "cm" && (!!gf!.q.max || !!gf!.q.min)));
  const sub = part && am ? { only: shown.map((f) => f.key) } : null, subF = sub ?? (fil && !nn ? { only: shown.map((f) => f.key) } : {});
  // 앞에서 거른 것은 이어서 말하는 동안 남김('전체 보여줘'면 지움)
  const uq = <X,>(xs: X[], f: (x: X) => unknown = (x) => x) => xs.filter((x, k) => xs.findIndex((y) => f(y) === f(x)) === k), ex = uq([...(G ? gf!.ex ?? [] : []), ...(cx?.ex ?? []).flatMap((a) => favOf(a, e)?.key ?? [])]);
  /** 구·시와 동. '광명 철산동'은 그 구·시의 동, '광명이랑 대치동'은 둘 다 */
  const onOf = (gs: typeof rg, ds: string[]): Rn | null => {
    const own = ds.map((u) => gs.find((c) => fav.some((f) => f.u === u && c.li.includes(f.li)))), one = gs.length === 1 && ds.length === 1 && !!own[0], on: Area[] = [...gs.filter((c) => !own.includes(c)).map((c) => ({ li: c.li })), ...ds.map((u, k) => ({ u, ...(own[k] ? { li: own[k]!.li } : {}) }))];
    return on.length ? { n: [...gs.map((c) => c.v), ...ds].join(one ? " " : "·"), on } : sd.length ? { n: sdN, on: [{ li: sd }] } : null;
  }, on = onOf(rg, us);
  const mkRn = (inc: Rn | null): Rn | null => { const p = G ? gf!.rn : null, o = inc ?? (p?.n ? { n: p.n, on: p.on } : null), no = [...(inc || !p?.no ? [] : p.no), ...(cx?.no ?? []).map((x) => x.a)], x = uq([...(inc || !p?.x ? [] : p.x.split("·")), ...(cx?.no ?? []).map((y) => y.n)]).join("·"); return o || no.length ? { ...o, ...(no.length ? { x, no } : {}) } : null; };
  const ln = uq([...(cx?.lim ?? []), ...lims], (l) => JSON.stringify(l)), lim = [...(G ? gf!.lim ?? [] : []).filter((p) => ln.every((l) => l.f !== p.f || (!l.up !== !p.up && (l.up ? l.v < p.v : l.v > p.v)))), ...ln];
  const base: Partial<FavGoal> = { ...(sub ?? {}), ...(size ? { size } : {}), ...(ex.length ? { ex } : {}), ...(lim.length ? { lim } : {}), ...(G && gf!.pr ? { pr: gf!.pr } : {}), ...(G && gf!.cm ? { cm: gf!.cm } : {}) };
  { const x = mkRn(on); if (x) base.rn = x; }
  const run = (x: FavQ, o: Partial<FavGoal> = {}): Step => {
    if (unk.length) { const w = leftTxt(unk.join(" ")); if (w) d.info.push(`못 읽은 말: ${w}`); }
    d.goal = { k: "fav", q: x, ...base, ...o }; return h.go(d, e);
  };
  // 무엇을 뺄지 모르면 답하지 않고 물어봄(앞에서 거른 것은 남김)
  if (cx?.ask) {
    const { k, w, cmd } = cx.ask, num = (t: string, vs: number[], u: string, x: string) => wait({ nr: [`{}${u} ${x} 빼고 보여줘`, "n"] }, t, ...vs.map((v) => say(`${v}${u}`, `${v}${u} ${x} 빼고 보여줘`)));
    if (k === "what" && w && odd(w)) { // 담지 않은 단지 이름이면 뺄 것이 없다고 알리고 이어 감
      if (!e.ix) return { ix: true };
      const a = parts(mark(w, dm), dm, e, 3).ps[0]; if (a) { d.info.push(`${eun(a.n)} 관심단지에 없어요`); cx.ask = null; }
    }
    if (cx.ask) {
      d.goal = { k: "fav", q: { k: "list" }, ...base };
      if (k === "age") return num("몇 년 넘은 곳을 뺄까요?", [10, 20, 30], "년", "넘은 거");
      if (k === "dear") return num("얼마 넘는 곳을 뺄까요?", [10, 15, 20], "억", "넘는 거");
      if (k === "cheap") return num("얼마보다 싼 곳을 뺄까요?", [5, 10, 15], "억", "미만");
      if (k === "size") return wait({ nr: ["{} 보여줘", "t"] }, "어느 면적으로 볼까요?", ...[["59㎡"], ["84㎡"], ["대형"]].map(([x]) => say(x, `${x}로 보여줘`)));
      if (k === "miss") return T(`${w} 조건은 앱 자료로 못 찾아요.`, B.list);
      return wait({ nr: [cmd ? "{} 빼줘" : "{} 빼고 보여줘", "t"] }, k === "name" ? "뺄 단지 이름을 말해 주세요." : "무엇을 뺄지 모르겠어요. 단지 이름이나 지역, 가격으로 말해 주세요.", B.list);
    }
  }
  const only = keys.length ? { only: keys } : sub ? sub : !W && !G && d0.goal?.k === "apt" && tgt && favOf(tgt, e) ? { only: [favOf(tgt, e)!.key] } : G && gf!.only ? { only: gf!.only } : {};

  // 돈: 말한 가격 범위 · 내 예산 안이나 넘는 곳. 다른 것을 함께 물으면 그 안에서만 봄(pr)
  const mo = moneyIn(r.amts, rest), m2 = z.match(RANGE), m1 = z.match(TENS), top = (xs: Read["amts"], g: number) => xs.reduce<Read["amts"][number] | undefined>((a, b) => (!a || (b.v - a.v) * g > 0 ? b : a), undefined), lo = top(r.amts.filter((a) => a.lo), 1), hi = top(r.amts.filter((a) => a.k === "price" && !a.lo), -1), exP = (a: { s: number; e: number } | undefined, re: RegExp) => !!a && re.test(rest.slice(a.s, a.e + 4));
  const px: Omit<Pr, "own"> | null = m2 ? { lo: +m2[1] * 1e4, p: +m2[2] * 1e4 } : m1 ? { lo: +m1[1] * 1e4, p: +m1[1] * 1e4 + 9999 } : lo ? { lo: lo.v, ...(exP(lo, /초과/) ? { lx: true } : {}), ...(hi ? { p: hi.v, ...(exP(hi, /미만/) ? { px: true } : {}) } : {}) } : mo.p ? { p: Math.min(mo.p, hi?.v ?? mo.p), ...(exP(hi, /미만/) ? { px: true } : {}) } : null;
  const over = cx?.own ? cx.own < 0 : R_OVER.test(z), inB = cx?.own ? cx.own > 0 : BUDW.test(z), prO: Pr | null = px ?? (over ? { own: -1 } : inB && !NEEDM.test(z) ? { own: 1 } : null);
  // 출퇴근: 말한 곳까지, 없으면 직장까지. 새 거래·싼 순·비교와 함께 말한 시간은 거르는 값으로(cmF)
  const pc = r.chips.find((c) => (c.t === "cm" || c.t === "place") && c.n) as { n: string; lat: number; lng: number } | undefined, cv = r.cmV ? (r.chips.find((c) => c.t === "cm") as { v: number } | undefined)?.v : undefined, cd = cv ? minDir(z) : null, cr = cv ? { ...(cd?.up ? { min: cv } : { max: cv }), ...(cd?.ex ? { ex: true } : {}) } : {};
  const wk: Wk | null = pc ? { n: pc.n, lat: pc.lat, lng: pc.lng } : CMW.test(z) || gf?.q.k === "cm" ? placeIn(rest, e) : null, toW = !!wk && (CMW.test(z) || (G && gf!.q.k === "cm")), toCm = toW || CMW0.test(z) || !!cv, go1 = G && (xw || !!cx?.at.length) && !unk.length && /^(news|last|since|price|cm|cmp)$/.test(gf!.q.k), cmF: Cm | null = cv && (since || news || PRC.test(z) || CMPW.test(z) || toCmp || (go1 && gf!.q.k !== "cm")) ? { w: toW ? wk : null, ...cr } : null;
  // '강남 가까운'의 강남은 좁힐 지역이 아니라 가려는 곳
  if (toW) { // '강남역 40분 안 광명'의 광명은 볼 곳
    const b = wk!.n.replace(/역$/, ""), i0 = rest.indexOf(b + "역"), i = i0 < 0 ? rest.indexOf(b) : i0, y = i < 0 ? "" : rest.slice(0, i) + " " + rest.slice(i + b.length), c2 = readSay(y, e.P).chips;
    setWork(d, wk); if (!r.sido || G) base.rn = mkRn(onOf(rg.filter((c) => c2.some((x) => x.t === "region" && x.v === c.v)), us.filter((u) => y.includes(u.replace(/(동|읍|면|리)$/, "")))));
  }
  if (cmF) base.cm = cmF;
  // '1억 이상 오른'의 1억은 집값이 아님
  if ((since || news) && prO) { if (since) d.info.push("오르내린 금액으로는 거르지 못해요"); else base.pr = prO; }
  if ((since || news) && /왜|이유/.test(z)) d.info.push("이유는 앱 자료로 알 수 없어요");
  if (since || news) { if (nn && !keys.length) { const a = g.ps[0]; return a.a ? T(`${eun(a.n)} 관심단지에 없어요.`, say("관심단지에 담기", `${a.n} 관심단지에 담아줘`)) : (settle(d, "sum", g.ps, { ...e, ix: fx }, h) as Step); } if (/신고가/.test(z)) d.info.push("최고가와의 차이는 단지 상세에서 볼 수 있어요"); return run(last ? { k: "last" } : news ? { k: "news", ...(nno ? { no: true } : {}) } : { k: "since" }, only); }
  if (toCmp && !nn) return run({ k: "cmp" });
  // 관심단지 가운데 말한 단지 이야기는 단지 대화로
  if (nn) return W || cx?.at.length ? { d, rest: tail(noW(s)) } : null;
  /** 안내 뒤의 이어진 말도 관심단지 이야기로 둠(외부로 보내지 않게) */
  const stay = (x: Step): Step => { if (!G) x.d.goal = { k: "fav", q: { k: "list" }, ...base }; return x; };
  const bans = () => stay(T("어디가 낫다거나 오를지는 답하지 않아요. 무엇을 볼까요?", B.news, B.low, B.cmp, B.cm)), help = () => stay(T("관심단지는 이렇게 물어보세요.", B.news, B.low, B.cmp, B.bud));
  if (ASKBAN.test(z) || BAN2.test(/예산|돈/.test(z) ? z.replace(/살\s*만/, " ") : z)) return bans();
  // 집값이 아닌 돈·숫자('평당 5천'·'갭 3억'·'관리비 싼')를 집값으로 읽지 않음
  const nof = z.match(NOF); if (nof && W) { d.info.push(`${nof[0].replace(/\s+/g, "")} 조건은 앱 자료로 못 찾아요`); return help(); }
  if (AROUND.test(z)) { // '관심단지 근처 신축 찾아줘': 어느 단지 근처인지
    if (!W) return null;
    const x = tail(noW(s)), nm = sideNames(fav); if (!/찾|추천|신축|구축|이하|있(어|나)|단지|아파트|집/.test(x)) return help();
    if (fav.length === 1) return { d, rest: `${fav[0].n} ${x}` };
    return wait({ nr: [`관심단지 {} ${x}`, "t"] }, `어느 단지 근처를 찾을까요?${fav.length > 4 ? " 이름으로 말해도 돼요." : ""}`, ...fav.slice(0, 4).map((_f, k) => say(nm[k], `관심단지 ${nm[k]} ${x}`)));
  }

  // 사려면 얼마 필요해 · 내 예산에 맞는 거 · 10억 이하
  const own = (x: FavQ): Step => {
    if (mo.own.length) { const c0 = d.chips, g0 = d.goal; d.chips = []; d.goal = null; h.take(d, mo.own, s, e, { ...r, chips: [] } as Read); d.chips = c0; d.goal = g0; }
    if (mo.unk) d.todo.push({ k: "amt", v: mo.unk.v, ...(mo.unk.m ? { m: true } : {}) });
    if (r.first != null) d.first = r.first;
    return run(x);
  };
  if (NEEDM.test(z) && !mo.p && !mo.unk && !mo.loan) return own({ k: "cmp", foc: "money" });
  const cf = r.chips.find((c) => /^(sch|age|hh|stn|jr)$/.test(c.t)), foc = focOf(z) ?? (cf ? (cf.t as Foc) : /구축/.test(z) ? "age" : undefined);
  const toFoc = !!foc && foc !== "price" && foc !== "money" && foc !== "cm" && (W || !r.chips.some((c) => c.t === "miss")), oth0 = (toCm && !cmF) || toFoc || PRC.test(z) || CMPW.test(z) || toCmp, other = oth0 || lim.length > (G ? gf!.lim?.length ?? 0 : 0);
  // 새 거래·순서·비교를 보던 중의 '20억 넘는 거 빼고': 그 물음 그대로 거르기만 함
  const keep = go1 && !oth0;
  if (prO && (other || keep)) base.pr = prO;
  if (keep && (prO || lims.length || cx!.lim.length || cmF) && !prO?.own) return run(gf!.q, only);
  if (px && !other) return m1 || m2 || lo ? run({ k: "bud", ...px }) : own({ k: "bud", ...px });
  const ws0 = words(rest), fitq = W && d0.goal?.k === "money" && ws0.every((w) => LONE.test(w) || FITW.test(w)) && (/중(에|엔)/.test(s) || ws0.some((w) => FITW.test(w)));
  if (over && !other) return own({ k: "bud", own: -1 });
  if (!px && !(other && prO) && (fitq || inB || ((mo.own.length || mo.unk) && (W || gf?.q.k === "bud")))) return own({ k: "bud" });
  if (r.amts.length && !px && !(other && prO)) return W ? help() : null;
  if (mo.own.length && prO?.own) h.take(d, mo.own, s, e, { ...r, chips: [] } as Read);
  if (toCm && !cmF) return run({ k: "cm", w: toW ? wk : null, ...cr }, { cm: undefined });
  // 가격 순 · 항목으로 비교 · 비교
  if (CMPW.test(z) && part && shown.length > 1 && shown.length <= 4 && !cx?.at.length && !lims.length && !prO && !cmF) return settle(d, "cmp", shown.map((a) => ({ a, n: a.n })), e, h, foc ? { foc } : {}) as Step;
  if (toFoc && !(foc === "age" && !CMPW.test(z) && [...lims, ...(cx?.lim ?? [])].some((l) => l.f === "age"))) return run({ k: "cmp", foc, ...(/높|많|큰|오래|구축|넓|먼|멀/.test(z) || (foc === "jr" && /이상|넘/.test(z)) ? { up: false } : /낮|적[은게]|작[은아]|새\s*(아파트|거|집|단지)|신축|최신|가까/.test(z) ? { up: true } : {}) }, subF);
  if (PRC.test(z)) return run({ k: "price", up: !DEAR.test(z) }, subF);
  if (CMPW.test(z) || toCmp) return run({ k: "cmp" });
  const miss = r.chips.flatMap((c) => (c.t === "miss" && !/^[\d.]+억 이상$/.test(c.v) ? [c.v] : [])), more = Object.keys(r.pri).length > 0;
  if (lims.length || cx?.lim.length) { if (miss.length) d.info.push(`${miss.join("·")} 조건은 앱 자료로 못 찾아요`); return run({ k: "lim", ...(/구축|오래/.test(z) && lim[0].f === "age" ? { dn: true } : {}) }, subF); }
  if (G) {
    if (miss.length || more) return null;
    if (sz && !r.left.split(" ").some((w) => w && !known(w) && !FF.test(w))) return run(gf!.q, only);
    if (nar) return run(gf!.q.k === "cmp" ? { k: "list" } : gf!.q);
    if (/^(전체|전부|모두|목록)(를|로|만)?\s*(다\s*)?(다시\s*)?(좀\s*)?(보여|알려)[가-힣\s]*[.!?~]*$/.test(s)) return run({ k: "list" }, { only: undefined, ex: undefined, rn: null, lim: undefined, pr: undefined, cm: undefined });
    if (cx?.at.length && (cx.ex.length || cx.no.length || !words(rest).length)) return run(gf!.q, only);
    return /^(다시|한\s*번\s*더|전체|전부|모두|목록)?\s*(다\s*)?(좀\s*)?(보여|알려)[가-힣\s]*[.!?~]*$/.test(s) ? run(/전체|전부|모두|목록/.test(s) ? { k: "list" } : gf!.q, only) : null;
  }
  if (miss.length) { d.info.push(`${miss.join("·")} 조건은 앱 자료로 못 찾아요`); return help(); }
  return !more && (LISTW.test(z) || lone || rg.length || sd.length || us.length || sz || cx?.at.length) ? run({ k: "list" }) : help();
}
/** 말 속의 곳('강남 가까운'·'판교까지'). 역·학교·직장 같은 말은 곳 이름이 아님 */
function placeIn(t: string, e: Env): Wk | null {
  for (const m of t.matchAll(/[가-힣A-Za-z0-9]+/g)) {
    const w = m[0].replace(/까지(는|은|만|도|요|야)?$/, "");
    if (/^\d/.test(w) || [w, ...alts(w)].some((x) => NODEST.test(x) || known(x) || FILLER.test(x))) continue;
    const p = spot(w, e.P, w !== m[0]);
    if (p) return p;
  }
  return null;
}
/** 더 물을 것이 없으면 화면에 넘김(dlg.ts go). x 내 돈(모르면 null) */
export function favGo(d: Dlg, g: FavGoal, e: Env, m: { cash: number | null; inc: number | null; x: Bud | null }, ask: (q: Ask) => Step): Step {
  let q = g.q;
  d.left = "";
  if ((q.k === "bud" && q.p == null && q.lo == null) || g.pr?.own || (q.k === "cmp" && q.foc === "money")) { if (m.cash == null) return ask({ k: "cash" }); if (m.inc == null) return ask({ k: "inc" }); }
  const c = q.k === "cm" ? q : g.cm, w = c?.w ?? d.ap.work;
  if (c && !w && !e.work) return ask({ k: "cw" });
  if (q.k === "cm") q = { ...q, w };
  const info = d.info; d.info = [];
  return { d, out: { k: "fav", g: { q, only: g.only, ex: g.ex, rn: g.rn, lim: g.lim, pr: g.pr, ...(g.cm ? { cm: { ...g.cm, w } } : {}), size: g.size }, x: m.x, info } };
}

// ── 답 모양 ──
export interface FavO { /** 지금 지도의 면적 */ size: string; x: Bud | null; /** YYYY-MM-DD */ today: string }
export type FavR = { v: View; list: AptRef[] } | { cmp: AptRef[]; foc?: Foc; info: string[] } | { /** 비교할 곳이 하나뿐이라 다른 단지를 물어봄. cut 거르고 남은 곳 */ one: AptRef; cut: boolean; info: string[] } | { /** 5곳 이상을 항목 하나로(favItem) */ item: AptRef[]; foc: Foc; up?: boolean; info: string[] };
/** 연차·세대수 같은 조건에 드는 곳(limBy). on 단지 번호 → 순서·보일 값 · no 자료가 없는 곳 · far 조건에 가장 가까운 곳 */
export interface LimR { on: Map<number, { n: number; v: string; s: string }>; no: { i: number; t: string }[]; far: { i: number; v: string } | null }
const LMAX = 10, MIN = 0.005;
/** 담은 뒤 차이: +2,100만 · −1.2억 */
const dT = (v: number) => dpTxt(v).replace("직전 거래보다 ", "");
/** 이름들: 세 곳까지는 이름으로 */
const names = (fs: FavFact[], a: string, b: string, t: string) => { if (!fs.length) return []; const w = fs.length > 3 ? `${fs.length}곳` : fs.map((f) => f.n).join("·"); return [`${w}${josa(w, a, b)} ${t}`]; };
const ref = ({ i, li, n, s, f, u }: AptRef): AptRef => ({ i, li, n, s, f, u });
/** 그 지역 종류의 최대 집값 이름 */
const kind = (f: { reg: boolean; jb: boolean }) => (f.reg ? "규제지역" : f.jb ? "지방" : "수도권 비규제");
const yk = (v: number) => `${+(v / 1e4).toFixed(2)}억`;
/** 말한 가격 범위: 단지 앞에 쓰는 글('20억 이하인') */
const prT = (q: Pr): string => (q.own ? (q.own > 0 ? "예산 안에 드는" : "예산을 넘는") : q.lo != null ? (q.p == null ? `${yk(q.lo)} ${q.lx ? "초과인" : "이상인"}` : q.p === q.lo + 9999 ? `${yk(q.lo)}대인` : `${yk(q.lo)}~${yk(q.p)}인`) : `${yk(q.p!)} ${q.px ? "미만인" : "이하인"}`);
/** 출퇴근 시간의 조건과 글 [이어 쓸 때, 단지 앞에서] */
const cmL = (c: Cm): Lim | null => (c.max || c.min ? { f: "age", v: (c.max ?? c.min)!, ...(c.min ? { up: true } : {}), ...(c.ex ? { ex: true } : {}) } : null);
const cmT = (c: Cm, w: string): string[] => { const b = `${w} ${c.max ?? c.min}분`; return c.min ? (c.ex ? [`${b} 넘는`, `${b} 넘는`] : [`${b} 이상`, `${b} 이상 걸리는`]) : c.ex ? [`${b} 미만`, `${b} 미만인`] : [`${b} 안`, `${b} 안에 드는`]; };
/** 대표가 p(만 원)가 그 범위에 드나 */
const prOk = (q: Pr, p: number, f: { reg: boolean; jb: boolean }, x: Bud | null): boolean => { if (q.own) { const over = p / 1e4 - budMax(f.reg, f.jb, x!) >= MIN; return q.own > 0 ? !over : over; } return (q.p == null || (q.px ? p < q.p : p / 1e4 - q.p / 1e4 < MIN)) && (q.lo == null || (q.lx ? p > q.lo : p / 1e4 >= q.lo / 1e4 - MIN)); };

/** 관심단지 답 한 장. 비교할 곳이 2~4곳이면 비교로 넘김 */
export function favAns(g: FavGoal, F: FavF, o: FavO, L?: LimR): FavR {
  const q = g.q, yr = o.today.slice(0, 4), want = g.size ?? (o.size as BandK | "all");
  /** 본 날(2026-12-10 → 12.10) · 계약일(2026.11.20 → 11.20). 해가 다르면 연도도 */
  const dT1 = (t: string) => (t.slice(0, 4) === yr ? md(t) : `${t.slice(2, 4)}.${md(t)}`), dD = (t: string) => (t.slice(0, 4) === yr ? t.slice(5) : t.slice(2));
  /** 고른 면적대의 대표가. 그 면적 거래가 없으면 거래가 가장 많은 면적(hit false) */
  const pa = (f: FavFact, k: string = want) => { const r = k !== "all" ? f.rep[k as RepK] : undefined, r2 = r ?? f.rep.all; return r2 ? { p: r2[0], a: r2[1], hit: !!r || k === "all" } : null; };
  // 이름·지역 → 가격 → 연차 같은 조건 순으로 거름
  const own0 = F.fs.filter((f) => !g.only || g.only.includes(f.key)), left = own0.filter((f) => !g.ex?.includes(f.key) && inRn(g.rn, f)), prd = g.pr ? left.filter((f) => { const x = pa(f); return !!x?.hit && prOk(g.pr!, x.p, f, o.x); }) : left, cl = g.cm && q.k !== "cm" ? cmL(g.cm) : null, cmd = cl ? prd.filter((f) => f.cm != null && limOk(cl, f.cm)) : prd, all = L ? cmd.filter((f) => L.on.has(f.i)) : cmd;
  const nmA = sideNames(F.fs), nm0 = new Map(F.fs.map((f, k) => [f.key, nmA[k]])), nm = sideNames(all), nmOf = new Map(all.map((f, k) => [f.key, nm[k]]));
  /** 뺀 것과 거른 것을 한 줄씩 알림. 조건을 물은 답(lim)은 제목에 씀 */
  const exN = (g.ex ?? []).flatMap((k) => nm0.get(k) ?? []), outN = [...(g.rn?.x ? [g.rn.x] : []), ...(exN.length > 3 ? [`${exN.length}곳`] : exN)].join("·"), lts = [...(g.pr ? [[prT(g.pr).replace(/인$/, ""), prT(g.pr)]] : []), ...(cl ? [cmT(g.cm!, F.work ?? "직장")] : []), ...(L ? g.lim ?? [] : []).map(limT)], cond = lts.map((x, k) => x[k < lts.length - 1 ? 0 : 1]).join(" · ");
  const noL = [...(cl ? names(prd.filter((f) => f.cm == null), "은", "는", "지하철 시간을 몰라 뺐어요") : []), ...(L ? [...new Set(L.no.map((x) => x.t))].flatMap((t) => names(cmd.filter((f) => L.no.some((x) => x.i === f.i && x.t === t)), "은", "는", `${t} 자료가 없어 뺐어요`)) : [])];
  const info = [...(g.only ? [] : [...(F.fail ? [`${F.fail}곳은 자료를 불러오지 못했어요`] : []), ...(F.gone.length ? [`${F.gone.slice(0, 3).join("·")}${josa(F.gone[Math.min(2, F.gone.length - 1)], "은", "는")} 지금 자료에 없어요`] : [])]), ...(outN ? [`${outN}${josa(outN, "은", "는")} 빼고 봤어요`] : []), ...(cond && q.k !== "lim" && all.length ? [`${cond} 곳만 봤어요`, ...noL] : [])];
  const card = (f: FavFact, p: string, s: string, why?: string): Card => ({ i: f.i, n: nmOf.get(f.key)!, p, s, ...(why ? { why } : {}), a: ref(f) });
  const done = (t: string, fs: FavFact[], cs: Card[], v: Partial<View>): FavR => ({ v: { t, ...(info.length ? { info } : {}), ...(cs.length ? { cards: cs.map((c, k) => ({ ...c, r: k + 1 })) } : {}), btns: [], ...v, ...(cs.length && fs.length > cs.length && q.k !== "list" ? { note: [`${fs.length}곳 중 ${cs.length}곳만 보여 드려요`, v.note].filter(Boolean).join(". ") } : {}) }, list: fs.slice(0, cs.length).map(ref) });
  const at = g.rn?.n ? `${g.rn.n} ` : "";
  /** 비교하기: 담은 곳의 일부(2~4곳)를 보여 줬으면 그 곳들 */
  const cmpB = (k: number): ABtn[] => (k < 2 ? [] : [k <= 4 && k < F.fs.length ? say("비교하기", "비교해줘") : B.cmp]);
  if (!F.fs.length && info.length) return { v: { t: info[0], btns: [FAVB] }, list: [] };
  if (!all.length) {
    if (left.length) { const f = !g.pr && !cl && L?.far ? left.find((x) => x.i === L.far!.i) : undefined, w = f ? `${nm0.get(f.key)}(${L!.far!.v})` : ""; return done(`${at}${cond} 관심단지가 없어요`, [], [], { ...(f ? { p: [`가장 가까운 곳은 ${w}${/차\)$/.test(w) ? "예요" : "이에요"}`] } : {}), ...(noL.length ? { note: noL.join(". ") } : {}), btns: [B.list, FAVB] }); }
    return done(own0.length && outN ? "빼고 나면 남는 관심단지가 없어요" : g.rn?.n ? `${g.rn.n}에는 담은 단지가 없어요` : "그 단지는 지금 자료에 없어요", [], [], { btns: [B.list, FAVB] });
  }
  const lowB = all.length > 1 ? [B.low] : [];

  if (q.k === "cmp") {
    const as = all;
    if (q.foc && (as.length === 1 || as.length > 4)) return { item: as.map(ref), foc: q.foc, ...(q.up != null ? { up: q.up } : {}), info };
    if (as.length < 2) return { one: ref(as[0]), cut: F.fs.length > 1, info };
    if (as.length <= 4) return { cmp: as.map(ref), ...(q.foc ? { foc: q.foc } : {}), info };
    return { ...(done("비교할 단지를 골라 주세요", [], [], { pick: as.map((f) => ({ ...ref(f), n: nmOf.get(f.key)! })), note: "2~4곳까지 비교해요" }) as { v: View }), list: as.map(ref) };
  }
  if (q.k === "lim" && L) {
    const ls = all.slice().sort((a, b) => ((g.lim![0].f === "hh" || q.dn ? -1 : 1) * (L.on.get(a.i)!.n - L.on.get(b.i)!.n)));
    return done(`${at}${cond} 관심단지 ${ls.length}곳`, ls, ls.slice(0, LMAX).map((f) => card(f, L.on.get(f.i)!.v, L.on.get(f.i)!.s)), { ...(noL.length ? { note: noL.join(". ") } : {}), btns: [...lowB, ...cmpB(ls.length), B.list] });
  }
  if (q.k === "news" && q.no) {
    const ls = all.filter((f) => !f.first && f.news && !f.news.n), no = names(all.filter((f) => f.first || !f.news), "은", "는", "지금부터 기록해요").join(""), ds = [...new Set(ls.map((f) => f.news!.since))], from = ds.length === 1 ? `${dT1(ds[0])} 뒤로` : "지난번 본 뒤로";
    return done(ls.length ? `${from} 새 거래가 없는 ${at}관심단지 ${ls.length}곳` : "새 거래가 없는 관심단지가 없어요", ls, ls.slice(0, LMAX).map((f) => { const x = pa(f); return card(f, x ? eokM(x.p) : "거래 없음", [x ? `${x.a}㎡` : "", f.last ? `최근 거래 ${dD(f.last)}` : ""].filter(Boolean).join(" · ")); }), { ...(no ? { note: no } : {}), btns: [B.news, B.list] });
  }
  if (q.k === "news") {
    const on = all.filter((f) => f.news && f.news.n > 0).sort((a, b) => (a.news!.items[0].day < b.news!.items[0].day ? 1 : a.news!.items[0].day > b.news!.items[0].day ? -1 : 0)), old = all.filter((f) => !f.first && f.news), off = old.filter((f) => !f.news!.n), first = all.filter((f) => f.first || !f.news);
    const ds = [...new Set((on.length ? on : old).map((f) => f.news!.since))], from = ds.length === 1 ? `${dT1(ds[0])} 뒤로` : "지난번 본 뒤로", one = g.only?.length === 1 ? all[0] : null;
    if (one && !on.length) return done(first.length ? `${one.n}${josa(one.n, "은", "는")} 처음 본 단지라 지금부터 기록해요` : `${one.n}${josa(one.n, "은", "는")} ${from} 새 거래가 없어요`, [], [], { ...(one.news?.cx ? { note: `본 거래 ${one.news.cx}건이 해제됐어요` } : {}), btns: [say(`${one.n} 요약`, `${one.n} 어때?`), B.news] });
    if (one) { // 한 곳이면 새 거래를 하나씩
      const ns = one.news!.items;
      return done(`${one.n} 새 거래 ${ns.length}건`, [], [], { rows: ns.slice(0, 5).map((x) => ({ t: dD(x.day), c: [{ v: eokM(x.p), s: [`${x.a}㎡`, `${x.fl}층`, dpTxt(x.dp)].filter(Boolean).join(" · ") }] })), note: [`${from} 새로 신고된 거래예요`, ...(ns.length > 5 ? ["최근 5건만 보여 드려요"] : []), ...(one.news!.cx ? [`본 거래 ${one.news!.cx}건은 해제됐어요`] : [])].join(". "), btns: [say(`${one.n} 요약`, `${one.n} 어때?`), B.news] });
    }
    const cx = off.filter((f) => f.news!.cx), calm = off.filter((f) => !f.news!.cx), note = [...(on.length ? names(calm, "은", "는", "새 거래가 없어요") : []), ...cx.map((f) => `${f.n}${josa(f.n, "은", "는")} 본 거래 ${f.news!.cx}건이 해제됐어요`), ...(on.length || old.length ? names(first, "은", "는", "지금부터 기록해요") : [])].join(". ");
    const cs = on.slice(0, LMAX).map((f) => { const x = f.news!.items[0], dp = dpTxt(x.dp); return card(f, `새 거래 ${f.news!.n}건`, `최근 ${eokM(x.p)}${dp ? `(${dp})` : ""} · ${x.a}㎡ · ${dD(x.day)}`, [...(ds.length > 1 ? [`${dT1(f.news!.since)} 뒤`] : []), ...(f.news!.cx ? [`해제 ${f.news!.cx}건`] : [])].join(" · ") || undefined); });
    return done(on.length ? `${ds.length === 1 ? from + " " : ""}새 거래가 있는 ${at}관심단지 ${on.length}곳` : old.length ? `${from} 새 거래가 없어요` : "처음 본 단지라 지금부터 기록해요", on, cs, { ...(note ? { note } : {}), btns: on.length ? [B.list, FAVB] : [B.list, ...lowB, ...cmpB(all.length)] });
  }
  if (q.k === "last") {
    const ls = all.filter((f) => f.last && f.lt).sort((a, b) => (a.last! < b.last! ? 1 : a.last! > b.last! ? -1 : 0)), no = names(all.filter((f) => !f.lt), "은", "는", "거래가 없어요").join("");
    return done(ls.length ? (all.length > 1 ? "마지막 거래가 최근인 순이에요" : "마지막 거래예요") : "거래가 있는 관심단지가 없어요", ls, ls.slice(0, LMAX).map((f) => card(f, eokM(f.lt!.p), `${f.lt!.a}㎡ · ${f.lt!.fl}층 · ${dD(f.last!)}${f.lt!.r ? " · 직거래" : ""}`)), { ...(no ? { note: no } : {}), btns: [B.news, B.list] });
  }
  if (q.k === "since") {
    const v = all.map((f) => { const k = [want, "all"].find((x) => f.at?.p[x as RepK] && f.rep[x as RepK]) as RepK | undefined; return { f, a: k ? f.at!.p[k]! : null, b: k ? f.rep[k]! : null, d: k ? f.rep[k]![0] - f.at!.p[k]![0] : null }; });
    const ch = v.filter((y) => y.d).sort((a, b) => Math.abs(b.d!) - Math.abs(a.d!)), keep = v.filter((y) => y.d === 0), no = v.filter((y) => y.d == null).map((y) => y.f), tdy = keep.filter((y) => y.f.at!.t === o.today), was = keep.filter((y) => y.f.at!.t !== o.today);
    if (!ch.length && tdy.length === all.length) return done(tdy.every((y) => y.f.at!.o) ? `${dT1(o.today)}부터 기록했어요` : "오늘 담아서 아직 견줄 값이 없어요", [], [], { p: ["대표가가 바뀌면 얼마나 달라졌는지 여기서 보여 드려요"], btns: [B.news, B.list] });
    const cs = ch.slice(0, LMAX).map(({ f, a, b, d }) => { const eq = a![1] === b![1]; return card(f, dT(d!), `${dT1(f.at!.t)} ${eokM(a![0])}${eq ? "" : `(${a![1]}㎡)`} → 지금 ${eokM(b![0])}${eq ? ` · ${b![1]}㎡` : `(${b![1]}㎡)`}`, f.at!.o ? `${dT1(f.at!.t)}부터 기록했어요` : undefined); });
    const byD = [...new Set(tdy.filter((y) => y.f.at!.o).map((y) => y.f.at!.t))].flatMap((t) => names(tdy.filter((y) => y.f.at!.o && y.f.at!.t === t).map((y) => y.f), "은", "는", `${dT1(t)}부터 기록했어요`));
    const note = [...names(was.map((y) => y.f), "은", "는", "그대로예요"), ...byD, ...names(tdy.filter((y) => !y.f.at!.o).map((y) => y.f), "은", "는", "오늘 담았어요"), ...names(no, "은", "는", "담은 날 값이 없어요")].join(". ");
    return done(ch.length ? `담은 뒤로 대표가가 바뀐 ${at}관심단지 ${ch.length}곳` : "담은 뒤로 대표가가 바뀐 곳이 없어요", ch.map((y) => y.f), cs, { ...(note ? { note } : {}), btns: [B.news, B.list] });
  }
  /** 면적과 그 면적의 대표가 */
  const got = all.flatMap((f) => { const x = pa(f); return x ? [{ f, ...x }] : []; }), lack = all.filter((f) => !pa(f));
  const wT = want === "all" ? "" : `${kTxt(want)} `;
  /** 다른 면적으로 볼 수 있으면 */
  const other = want === "59" ? "84" : "59", oth: ABtn[] = all.some((f) => f.rep[other]) ? [say(`${kTxt(other)}으로 보기`, `${other}㎡로 보면?`)] : [];
  if (q.k === "list") {
    const cs = all.slice(0, LMAX).map((f) => { const x = pa(f); return card(f, x ? eokM(x.p) : "거래 없음", [x ? `${x.a}㎡` : "", f.last ? `최근 거래 ${dD(f.last)}` : "", f.news?.n ? `새 거래 ${f.news.n}건` : ""].filter(Boolean).join(" · ")); });
    const tot = g.only || g.rn || g.ex?.length || g.pr ? all.length : all.length + F.fail + F.gone.length;
    return done(`${at}관심단지 ${tot}곳`, all, cs, { btns: [...(all.some((f) => f.news?.n) ? [B.news] : []), ...lowB, ...cmpB(all.length), { ...FAVB, t: all.length > LMAX ? `전체 ${tot}곳 보기` : FAVB.t }] });
  }
  if (q.k === "price") {
    const ls = got.filter((x) => x.hit).sort((a, b) => (q.up ? a.p - b.p : b.p - a.p)), no = got.filter((x) => !x.hit);
    const note = [...(want === "all" && ls.length > 1 ? ["단지마다 면적이 달라요"] : []), ...(no.length ? [`${wT}거래가 없는 곳: ${no.slice(0, 3).map((x) => `${nmOf.get(x.f.key)} ${eokM(x.p)}(${x.a}㎡)`).join(" · ")}${no.length > 3 ? ` 외 ${no.length - 3}곳` : ""}`] : []), ...names(lack, "은", "는", "거래가 없어요")].join(". ");
    return done(ls.length ? (all.length > 1 ? `${wT}대표가가 ${q.up ? "낮은" : "높은"} 순이에요` : `${wT}대표가예요`) : `${wT}거래가 있는 관심단지가 없어요`, ls.map((x) => x.f), ls.slice(0, LMAX).map((x) => card(x.f, eokM(x.p), `${x.a}㎡ · ${x.f.f} ${x.f.u}`)), { ...(note ? { note } : {}), btns: [...oth, g.only ? B.list : B.bud, ...cmpB(ls.length)] });
  }
  if (q.k === "bud") {
    const own = q.p == null && q.lo == null, up = own && q.own === -1, mx = (f: FavFact) => (own ? budMax(f.reg, f.jb, o.x!) : q.p != null ? q.p / 1e4 : Infinity), fit = (k: string) => all.flatMap((f) => { const x = pa(f, k); return x?.hit ? [{ f, ...x, gap: x.p / 1e4 - mx(f) }] : []; }), pq: Pr = own ? { own: up ? -1 : 1 } : { p: q.p, lo: q.lo, px: q.px, lx: q.lx }, isOk = (x: { f: FavFact; p: number }) => prOk(pq, x.p, x.f, o.x);
    const vs = fit(want), ok = vs.filter(isOk).sort((a, b) => a.p - b.p), no = up ? [] : vs.filter((x) => x.gap >= MIN).sort((a, b) => a.gap - b.gap), out = all.length - vs.length;
    const ks = (["규제지역", "수도권 비규제", "지방"] as const).flatMap((k) => { const f = all.find((y) => kind(y) === k); return f ? [`${k} ${eok(mx(f))}`] : []; }), lim = own ? `최대 집값${ks.length > 1 ? `(${ks.join(" · ")})` : ` ${eok(mx(all[0]))}(${kind(all[0])})`}${up ? "을 넘는" : " 안에 드는"}` : prT(pq);
    const n2 = want === "all" ? 0 : fit(other).filter(isOk).length, b2: ABtn[] = n2 > ok.length ? [say(`${kTxt(other)}으로는 ${n2}곳`, `${other}㎡로 보면?`)] : [];
    const miss = out ? [`${wT}거래가 없는 ${out}곳은 뺐어요`] : [], near = q.lo == null ? no[0] : undefined;
    const p = ok.length ? undefined : near ? [`가장 가까운 곳은 ${nmOf.get(near.f.key)}(${eokM(near.p)} · ${near.a}㎡)이고 ${eok(near.gap)} 넘어요`] : undefined;
    const note = [...(ok.length && no.length ? [`나머지 ${no.length}곳은 ${own ? "예산" : yk(q.p!)}을 넘어요`] : []), ...miss, ...(ok.length && own && !up && !(o.x!.mpay > 0) ? ["세금·중개비는 따로 들어요"] : [])].join(". ");
    return done(`${lim} ${at}관심단지${ok.length ? ` ${ok.length}곳` : "가 없어요"}`, ok.map((x) => x.f), ok.slice(0, LMAX).map((x) => card(x.f, eokM(x.p), up ? `${x.a}㎡ · ${eok(x.gap)} 넘어요` : own ? `${x.a}㎡${-x.gap >= MIN ? ` · ${eok(-x.gap)} 여유` : ""}` : `${x.a}㎡ · ${x.f.f} ${x.f.u}`)), { ...(p ? { p } : {}), ...(note ? { note } : {}), ...(own ? { mon: true } : {}), btns: [...b2, ...cmpB(ok.length), ...(lowB.length ? lowB : [B.list])] });
  }
  if (q.k === "cm") {
    const w = F.work ?? "직장", ls = all.filter((f) => f.cm != null).sort((a, b) => a.cm! - b.cm!), lm = cmL(q), on = lm ? ls.filter((f) => limOk(lm, f.cm!)) : ls, far = q.min ? ls[ls.length - 1] : ls[0], bad = all.filter((f) => f.cm == null);
    if (!ls.length) return done(bad.every((f) => /^직장/.test(f.why)) ? `${w} 근처에 역이 없어 계산하지 못했어요` : `${w}까지 지하철로 갈 수 있는 관심단지가 없어요`, [], [], { btns: [B.list, ...lowB] });
    const note = [...names(bad.filter((f) => /^근처/.test(f.why)), "은", "는", "근처에 역이 없어 뺐어요"), ...names(bad.filter((f) => !/^근처/.test(f.why)), "은", "는", "지하철로 이어지지 않아 뺐어요"), "지하철 추정이에요"].join(". ");
    return done(!lm ? (all.length > 1 ? `${w} 출퇴근이 짧은 순이에요` : `${w}까지 출퇴근 시간이에요`) : `${cmT(q, w)[1]} ${at}관심단지${on.length ? ` ${on.length}곳` : "가 없어요"}`, on, on.slice(0, LMAX).map((f) => { const x = pa(f); return card(f, `약 ${f.cm}분`, x ? `${eokM(x.p)} · ${x.a}㎡` : "거래 없음"); }), { ...(on.length ? {} : { p: [`가장 ${q.min ? "먼" : "가까운"} 곳은 ${nmOf.get(far.key)}, 약 ${far.cm}분이에요`] }), note, btns: [...cmpB(on.length), ...(lowB.length ? lowB : [B.list])] });
  }
  return done("관심단지", [], [], {});
}

const man = (v: number) => `${Math.round(v).toLocaleString()}만`;
/** 이름 · 작은 쪽·큰 쪽 말 · 값(순서, 보이는 글, 아래 줄) */
type V = [number, string, string] | null;
type It = [string, string, string, (f: Fact) => V];
const itemOf = (foc: Foc, o: FavO): It => {
  const far = (f: Fact, d: number) => `${f.ap ? "≈" : ""}${dist(d)}`, pT = (f: Fact) => (f.p != null ? `${eokM(f.p)}${f.area != null ? ` · ${f.area}㎡` : ""}` : "거래 없음");
  const I: Partial<Record<Foc, It>> = {
    hh: ["세대수", "적은", "많은", (f) => (f.hh != null ? [f.hh, `${f.hh.toLocaleString()}세대`, pT(f)] : null)],
    age: ["연차", "적은", "많은", (f) => (f.age ? [f.age, `${f.age}년차`, pT(f)] : null)],
    jr: ["전세가율", "낮은", "높은", (f) => (f.jr != null ? [f.jr, `${f.jr}%`, `${f.jt || pT(f)}${f.jt && f.area != null ? ` · ${f.area}㎡` : ""}`] : null)],
    stn: ["역", "가까운", "먼", (f) => (f.stn ? [f.stn.d, far(f, f.stn.d), `${f.stn.n} · ${pT(f)}`] : null)],
    sch: ["배정 초등학교", "가까운", "먼", (f) => (f.sch != null ? [f.sch, far(f, f.sch), `${f.es.join("·")} · ${pT(f)}`] : null)],
    park: ["세대당 주차", "적은", "많은", (f) => (f.park && f.hh ? [f.park / f.hh, `${(f.park / f.hh).toFixed(2)}대`, pT(f)] : null)],
    money: ["필요 현금", "적은", "많은", (f) => { const m = o.x && moneyOf(f, o.x); return m ? [m.cash, eok(m.cash), `월 상환 ${man(m.pay)} · ${pT(f)}`] : null; }],
  };
  return I[foc] ?? I.hh!;
};
/** 연차·세대수 같은 조건에 드는 곳. 하나라도 자료가 없으면 no(다른 조건에서 이미 빠진 곳은 말하지 않음) */
export function limBy(ls: Lim[], G: Facts, o: FavO): LimR {
  const I = ls.map((l) => itemOf(l.f, o)), r: LimR = { on: new Map(), no: [], far: null };
  let gap = Infinity;
  for (const f of G.fs) {
    const vs = I.map((x) => x[3](f)), k = vs.findIndex((v) => !v);
    if (vs.some((v, j) => v && !limOk(ls[j], v[0]))) { const g = Math.abs((vs[0]?.[0] ?? Infinity) - ls[0].v); if (ls.length === 1 && g < gap) { gap = g; r.far = { i: f.i, v: vs[0]![1] }; } } else if (k >= 0) r.no.push({ i: f.i, t: I[k][0] });
    else r.on.set(f.i, { n: vs[0]![0], v: vs[0]![1], s: [vs[0]![2], ...vs.slice(1).map((v, j) => (ls[j + 1].f === "age" || ls[j + 1].f === "hh" ? v![1] : `${I[j + 1][0]} ${v![1]}`))].join(" · ") });
  }
  return r;
}
/** 항목 하나의 순서('세대수 많은 순'). 비교표는 4곳까지라 5곳부터 이렇게 보여 줌. F는 단지 상세와 같은 값(app.ts aptFacts) */
export function favItem(foc: Foc, up: boolean | undefined, F: Facts, o: FavO): { v: View; list: AptRef[] } {
  const nm = sideNames(F.fs), asc = up ?? !(foc === "hh" || foc === "park");
  const [t, a, b, g] = itemOf(foc, o), vs = F.fs.map((f, k) => ({ f, n: nm[k], v: g(f) })), ls = vs.filter((x) => x.v).sort((x, y) => (asc ? 1 : -1) * (x.v![0] - y.v![0])), no = vs.filter((x) => !x.v), sh = ls.slice(0, LMAX);
  if (!ls.length) return { v: { t: `${t} 자료가 없어요`, btns: [B.low, B.list] }, list: [] };
  const nT = no.length > 3 ? `${no.length}곳` : no.map((x) => x.n).join("·"), note = [...(ls.length > sh.length ? [`${ls.length}곳 중 ${sh.length}곳만 보여 드려요`] : []), ...(no.length ? [`${nT}${josa(nT, "은", "는")} ${foc === "jr" ? "거래가 적어 뺐어요" : foc === "money" ? "거래가 없어 뺐어요" : "자료가 없어요"}`] : []), ...(foc === "money" ? [asmOf(o.x)] : [])].join(". ");
  return { v: { t: ls.length > 1 ? `${t}${josa(t, "이", "가")} ${asc ? a : b} 순이에요` : `관심단지 ${t}`, ...(sh.length ? { cards: sh.map((x, k) => ({ i: x.f.i, r: k + 1, n: x.n, p: x.v![1], s: x.v![2], a: ref(x.f) })) } : {}), ...(note ? { note } : {}), ...(foc === "money" ? { mon: true } : {}), btns: [B.low, ...(F.fs.length > 1 ? [B.cmp] : []), B.list] }, list: sh.map((x) => ref(x.f)) };
}

// ── 화면이 부르는 길 ──
export const LOADF = "단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요", LOADN = "단지 이름 자료를 불러오지 못했어요. 잠시 뒤 다시 보내 주세요.";
const NOKEEP = "이 기기에 저장하지 못했어요. 새로 고치면 사라져요";
/** 앱 함수(app.ts favFacts·favPut·favDel·favBack)를 불러 답까지. cmp: 정해진 단지들의 비교(dlg.ts cmpApts) */
export async function favRun(o: Extract<Out, { k: "fav" }>, d0: Dlg, e: Env, size: string, call: (n: string, ...a: any[]) => unknown, cmp: (d: Dlg, as: AptRef[], e: Env, foc?: Foc, size?: BandK | null) => Step): Promise<Step> {
  const d: Dlg = { ...d0, info: [] }, un0 = d0.fv?.un, q = o.g.q;
  const T = (t: string, btns: Btn[] = [], ok = true): Step => { const info = [...o.info, ...(ok ? [] : [NOKEEP])]; return { d, out: { k: "txt", t, btns, ...(info.length ? { info } : {}) } }; };
  const ask = async <R,>(n: string, ...a: unknown[]): Promise<R | null> => { try { return ((await call(n, ...a)) as R) ?? null; } catch { return null; } };
  const back: Btn = say("되돌리기"), eun = (w: string) => w + josa(w, "은", "는"), eul = (ns: string[]) => ns.join("·") + josa(ns[ns.length - 1], "을", "를");
  if (q.k === "put") {
    const r = await ask<{ was: string[]; un: Un | null; saved: boolean; err?: string }>("favPut", q.as);
    if (!r || r.err) return T(r?.err ?? LOADF);
    const was = r.was.length ? eun(r.was.join("·")) : "", a = q.as[q.as.length - 1];
    d.ap = { ...d.ap, cur: a }; d.goal = d.goal ?? { k: "apt" };
    if (!r.un) { d.fv = { ...(un0 ? { un: un0 } : {}), rec: true }; return T(`${was} 이미 관심단지에 있어요.`, [FAVB]); }
    d.fv = { un: r.un, now: true };
    return T(`${eul(r.un.xs.map((x) => x.n))} 관심단지에 담았어요.${was ? ` ${was} 이미 있어요.` : ""}`, [back, FAVB], r.saved);
  }
  if (q.k === "del") {
    const r = await ask<{ un: Un | null; saved: boolean; err?: string }>("favDel", q.keys);
    if (!r || r.err) return T(r?.err ?? LOADF);
    if (!r.un) return T("그 단지는 관심단지에 없어요.", [FAVB]);
    d.fv = { un: r.un, now: true };
    return T(`${eul(r.un.xs.map((x) => x.n))} 관심단지에서 뺐어요.`, [back], r.saved);
  }
  if (q.k === "undo") {
    if (!un0) return T("되돌릴 것이 없어요.", [FAVB]);
    const r = await ask<{ n: number; saved: boolean }>("favBack", un0);
    if (!r) return T(LOADF);
    d.fv = undefined;
    return T(r.n ? `${eul(un0.xs.map((x) => x.n))} 다시 ${un0.on ? "뺐어요" : "담았어요"}.` : "이미 되돌려져 있어요.", [FAVB], r.saved);
  }
  const c = q.k === "cm" ? q : o.g.cm, F = await ask<FavF>("favFacts", { cm: !!c, w: c?.w ?? null });
  if (!F || (!F.fs.length && F.fail)) return T(LOADF);
  const fo: FavO = { size, x: o.x, today: e.ask?.d ?? todayKST() };
  /** 단지 상세와 같은 값(연차·세대수·전세가율…) */
  const facts = async (as: AptRef[]): Promise<Facts | null> => { const G = await ask<Facts | { err: string }>("aptFacts", as, { size: o.g.size ?? size, hard: !!o.g.size, work: null, cmp: false }); return !G || "err" in G ? null : G; };
  let L: LimR | undefined;
  if (o.g.lim?.length) {
    const as = F.fs.filter((f) => (!o.g.only || o.g.only.includes(f.key)) && !o.g.ex?.includes(f.key) && inRn(o.g.rn, f)), G = as.length ? await facts(as.map(ref)) : null;
    if (as.length && !G) return T(LOADF);
    if (G) L = limBy(o.g.lim, G, fo);
  }
  let a = favAns(o.g, F, fo, L);
  if ("item" in a) { const G = await facts(a.item); if (!G) return T(LOADF); const y = favItem(a.foc, a.up, G, fo); a = a.info.length ? { ...y, v: { ...y.v, info: a.info } } : y; }
  if ("cmp" in a) return cmp({ ...d, info: [...o.info, ...a.info] }, a.cmp, e, a.foc, o.g.size);
  if ("one" in a) { // 한 곳뿐이면 비교할 다른 단지를 물어봄. 이름을 말하면 그 단지와 비교(aptDlg 'with')
    d.ap = { ...d.ap, set: [a.one], cur: null }; d.goal = { k: "cmp" }; d.ask = { k: "with" }; d.fv = { ...(un0 ? { un: un0 } : {}), stop: true };
    return { d, out: { k: "txt", t: `${a.cut ? "남는 곳이" : "관심단지가"} ${a.one.n} 1곳이에요. 어느 단지와 비교할까요?`, btns: [SRCH], ...(o.info.length + a.info.length ? { info: [...o.info, ...a.info] } : {}) } };
  }
  if (a.list.length) d.ap = { ...d.ap, list: a.list, nset: false };
  return { d, out: { k: "ask", v: o.info.length ? { ...a.v, info: [...o.info, ...(a.v.info ?? [])] } : a.v } };
}

/** 저장해 둔 담은 날 값을 읽음(모양이 틀린 칸은 버림) */
export function readFavP(raw: string | null): Record<string, FavAt> {
  const out: Record<string, FavAt> = {};
  try {
    const o = JSON.parse(raw || "{}");
    if (!o || typeof o !== "object" || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o as Record<string, any>)) {
      if (!v || typeof v.t !== "string" || !v.p || typeof v.p !== "object") continue;
      const p: Reps = {};
      for (const b of ["59", "84", "L", "etc", "all"] as RepK[]) { const x = v.p[b]; if (Array.isArray(x) && x.length === 2 && x.every((y: unknown) => typeof y === "number" && isFinite(y))) p[b] = [x[0], x[1]]; }
      out[k] = { t: v.t, ...(v.o ? { o: 1 as const } : {}), p };
    }
  } catch { return {}; }
  return out;
}
