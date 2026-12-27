// AI 대화의 단지 말 읽기(순수 함수): '철산한신 어때'·'1번이랑 3번 비교'·'거기에 C도 넣어줘'·'59㎡로 보면?' → 다음 기억 + 할 일
// - 단지 이름을 먼저 찾아 빼고, 나머지에서 내 돈·말한 집값·면적·직장·앱에 없는 것을 읽는다. 이름을 알아들었으면 끝까지 그 단지 이야기(외부 AI 없음)
// - 이름은 aptName.ts, 표와 차이는 aptAns.ts. 단지 말이 아니면 null(집 찾기·돈 계산은 dlg.ts가 이어서)
// - 비교 목록은 대화 기억에만 있고 저장한 관심단지·직장·내 예산은 읽기만 한다
import { ASKBAN, BUYW, FILLER, MISS, OKAY, PRI_W, leftTxt, readSay, spot, type Read } from "./say";
import { findPlace, findRegion } from "./ai";
import { BRAND, SYM, findName, inDong, josa, keyOf, likeName, mayName, optLabels, shortName, sideNames, typoName, type AptRef, type Hit, type Ix } from "./aptName";
import type { Foc } from "./aptAns";
import type { BandK } from "./aptVal";
import { blank, homeWord, type Amt } from "./money";
import { todayKST } from "./policy";
import { leafsOf } from "./aplAns";
import { askTo, regAll, type AskTo } from "./jeoDlg";
import { areaAns, areaK, type AreaK } from "./areaAns";
import type { DevOut } from "./devDlg";
import type { Btn, Dlg, Env, Out, Step } from "./dlg";

export interface Wk { n: string; lat: number; lng: number }
/** 단지 이야기 기억 */
export interface ApSt {
  /** 직전에 말한 단지 */ cur: AptRef | null; /** 비교 중인 단지(4곳까지) */ set: AptRef[]; /** 마지막 찾기 결과(번호 순) */ list: AptRef[];
  /** 비교·요약에서 고른 면적 */ size: BandK | null; /** 대화에서 말한 직장 */ work: Wk | null; /** 앞서 말할 때 보고 있던 단지 번호 */ seen: number | null;
  /** 마지막 답이 비교라서 'n번'은 비교한 순서(찾으면 다시 목록 번호) */ nset?: boolean;
}
export const AP0: ApSt = { cur: null, set: [], list: [], size: null, work: null, seen: null };
/** '조용한 집 어때'·'공원 가까운 단지 괜찮아': 꾸미는 말 + 집·곳·단지는 집 찾기 말. 이름 조각이나 못 찾은 이름으로 읽지 않음 */
const DESC = /[가-힣](?:은|는|한|운|던|된|인|린|난|른|큰|싼|될|갈|살|할|만한)\s+(?:집|곳|데|단지|아파트|매물|동네|지역|쪽)(?:은|는|이|가|도|을|를|들|으로)*(?=\s|$|[?!.,])/;
const noLive = (s: string) => s.replace(/사는\s*데(는|에|도)?/g, (m) => " ".repeat(m.length)), desc = (s: string) => DESC.test(noLive(s)); // '그라시움 사는 데 괜찮아'는 그 단지 이야기
/** 집을 말하는 보통 낱말. 이름 조각이나 줄임말로 맞아도 단지가 아님(이름이 똑같을 때만 단지) */
const ORDW = /^([가-힣]{0,3}공원|펜트하우스|신도시|[구원]도심|나홀로?|바닷가?|강가|한강변|실거주|투자|[가-힣]{2,5}용|[가-힣]{1,3}집|택지지구?|전원주택|테라스하우스|타운하우스|전월세?|미니|추진|사이|주기|라인|KTX|SRT|GTX|IC|\d+년차|로[얄열][층동]|[가-힣]{1,2}세권|[가-힣]{1,2}뷰|스타필드|이마트|코스트코|스타벅스|다이소|메이저|브랜드|원룸|투룸|쓰리룸)$/i;
/** near 그 단지 근처 찾기 · go 전세 위험 신호·규제지역 */
type Op = "sum" | "cmp" | "add" | "ban" | "near" | "go";
/** 단지 하나를 가리키는 말: 정해진 것 또는 후보 */
interface Part { a?: AptRef; n: string; hs?: AptRef[]; /** 같은 이름 · 비슷한 이름 · 동 */ y?: "same" | "like" | "dong" }
/** 함께 말한 것(단지를 고르는 동안에도 남음) */
interface Ex { /** 구·시에 대해 물은 것 */ ak?: AreaK | null; /** 내 돈 넣기 */ m?: boolean; size?: BandK; foc?: Foc; /** 말한 집값(만 원) */ p?: number; /** 답에 한 번 붙일 줄 */ note?: string[]; /** near: 단지 이름을 뺀 나머지 말 */ rest?: string; /** near: 그 단지보다 싼 곳 */ than?: boolean; /** go: 전세 위험 신호 · 규제지역 · 근처 개발계획(devDlg.ts, w1 철도·택지) */ to?: AskTo | "dev"; w1?: DevOut["w"]; /** go: 말한 보증금(만 원) */ dep?: number | null; /** 직장 넣기 */ w?: boolean; /** 어디가 낫다고는 답하지 않음 */ ban?: boolean }
export type AptAsk = { k: "apt"; /** fav·fdel 관심단지에 담기·빼기(favDlg.ts) */ op: Op | "fav" | "fdel"; ps: Part[]; at: number; x?: Ex } | { k: "with" } | { k: "cw" };
export type AptGoal = { k: "apt" | "cmp"; foc?: Foc; /** 내 돈·직장을 넣겠다고 함 */ m?: boolean; w?: boolean; ban?: boolean; /** 답에 한 번만 쓰고 지움 */ p?: number; note?: string[];
  /** 전세 위험 신호(dep 말한 보증금) */ jeo?: boolean; dep?: number | null };
/** 집 찾기로 넘김: rest를 새 말로 읽음. near가 있으면 그 단지의 구·시에서, than이면 그 단지보다 싼 곳만 */
export interface Near { near: AptRef | null; rest: string; than?: boolean }
/** 전세보증보험 물음(askDlg.ts가 답함). 말한 단지가 하나로 정해졌으면 ask(수도권인지 알 수 있음) */
export interface AskApt { ask: AptRef | null }
/** dlg.ts가 넣어 주는 것(서로 부르는 고리를 피하려고) */
export interface Help { go: (d: Dlg, e: Env) => Step; take: (d: Dlg, as: Amt[], s: string, e: Env, r: Read) => unknown; other: (s: string, r: Read, d: Dlg) => boolean; /** 대출금(만 원)의 월 상환 글 */ loan: (v: number, e: Env) => string }

const MAXN = 4;
const FAV: Btn = { t: "관심단지 열기", nav: "fav" }, SRCH: Btn = { t: "단지 검색", nav: "srch" };
const DTL = (a: AptRef, many = false): Btn => ({ t: many ? `${a.n} 상세` : "단지 상세 보기", apt: a });
const FOCS: [Foc, string, RegExp][] = [
  ["jr", "전세가율", /전세가율|전세(?!\s*(사기|위험|를?\s*끼))/], ["park", "주차", /주차/], ["cm", "출퇴근", /출퇴근|통근|출근|직장|회사/], ["money", "필요한 돈", /필요한?\s*(돈|현금)|내\s*돈|월\s*상환|예산/], ["price", "가격", /가격|집값|대표가|시세|싸|싼|저렴|비싸|비싼/], ["sch", "학교", /학교|초등|학군/], ["stn", "역", /지하철|역세권|(^|\s)역(까지|이랑|하고|에서|(?![가-힣]{2}))/],
  ["hh", "세대수", /세대|대단지|규모/], ["age", "연차", /신축|연식|연차|년차|새\s*(아파트|집|거(?!래))|오래|오래된|(언제|몇\s*년)[^,.]{0,6}(지|준공|완공|입주|됐|된)|준공|완공/],
];
const focOf = (s: string) => FOCS.find(([, , re]) => re.test(s))?.[0] as Foc | undefined;
/** 대출·월 상환을 묻는 말('한 달에 얼마씩 내야 돼') */
const PAYQ = /대출|상환|갚|이자|월\s*(얼마|납입|부담)|(한\s*달|매달|매월|다달이)(?![^.?!]*거래)[^,.?!]{0,8}(얼마|내(?=야|면|나|지|\s|\?|$)|나가|부담)/;
/** 단지 이야기 중에 항목 하나를 묻는 말. '얼마야?'는 값만(돈을 되묻지 않음). '가능해?'는 살 수 있는지 */
const itemOf = (s: string): Foc | undefined => (/주차/.test(s) ? "park" : /전세/.test(s) ? "jr" : /(무슨|어느|몇)\s*(역|호선)/.test(s) ? "stn" : /(최근|마지막|직전)\s*(에\s*)?(실?거래|팔린)[가는은]?\s*([가-힣]*\s*(언제|얼마)|[?!.]|$)|언제\s*(거래|팔)/.test(s) ? "price" : /걸려|걸리|몇\s*분/.test(s) ? focOf(s) ?? "cm" : PAYQ.test(s) || /필요|살\s*수|있어야|들어가|드나|들까/.test(s) ? "money" : focOf(s) ?? (/얼마/.test(s) ? "price" : /^((그럼|그러면|나도|내가|우리도?)\s*)*가능/.test(s) ? "money" : undefined));
const CRIT: Btn[] = (["price", "cm", "sch", "stn"] as Foc[]).map((k) => { const t = FOCS.find((f) => f[0] === k)![1]; return { t, say: `${t} 차이` }; });

// ── 말의 종류 ──
/** 비교하는 말(두 곳 이상). C_BEST는 '어디가 좋아'처럼 단지 말이 아닐 수도 있음 */
const C_VS = /비교(?!적)|(^|\s|[가-힣])vs(\s|[가-힣]|$)|차이(?!편한|화)|중에?서?\s*(더\s*)?(어디|어느|뭐|뭘|누가)/i, C_BEST = /(어디|어느|뭐|누)\S*\s*(더\s*)?(나아|나은|낫|나을|좋아|좋을|좋은)/;
const C_CMP = { test: (s: string) => C_VS.test(s) || C_BEST.test(s) };
const C_ADD = /넣어|넣고|넣자|넣으|추가|포함|더해/, C_DEL = /빼|제외|지워|(^|[^단])지우|삭제/; // '1차이편한세상'·'1단지우성'은 이름
const C_SUM = /어때|어떤가|어떤지|어떨까|어떄|괜찮(아|나|은가|을까)|요약|설명해|(단지|아파트)\s*정보|에\s*대해/;
const C_WEAK = /얼마|시세|가격|실거래|정보|알려|보여|출퇴근|걸려|걸리|학교|초등|배정|전세가율|세대|몇\s*년|연식|살\s*수|사려면|사면|필요/;
/** 집 찾기 말: 확실한 단지 이름이 있을 때만 단지 이야기로 */
const FIND = /찾|추천|근처|주변|인근|비슷한|같은\s*(곳|단지|데)|말고|동네|이하(?!늘)|이내|미만/;
/** 집·곳을 두루 가리키는 말, 직장을 말하는 말(이때도 확실한 이름만) */
const HOUSE = /(^|\s)(집|곳|데|동네|지역|마을)(은|는|이|가|을|를|으로|에|에서|도|의)?(?=\s|$|[?!.,])|다니|다녀|근무|일하|일해|출근해/;
/** 다른 화면에서 답하는 말 */
const OUT = /청약|분양|특공|가점|보증\s*보험|전세\s*(사기|위험|계약|가\s*위험|.{0,4}안전)|깡통|계약\s*(할|하기|전|서|때)|규제\s*지역|디딤돌|보금자리|GTX/i;
const RISK = /보증\s*보험|전세\s*(사기|위험|계약|가\s*위험|.{0,4}안전)|깡통|계약\s*(할|하기|전|서|때)/, REG = /규제\s*지역/;
/** 전세 위험을 보던 중 새 보증금만 말함('그럼 5억이면?') · 다른 단지만 말함('잠실엘스는?') */
const DEP2 = /^(그럼|그러면|만약|혹시)?\s*(전세\s*(가|금|보증금)?\s*|보증금\s*(이|은)?\s*)?[\d.,억천백만원\s]+(이?면|이라면|은|는|일\s*때|에)?(\s*(괜찮|어때|위험)\S*)?\s*[?!.~]*$/, ALSO = /^(그럼|그러면|혹시)?\s*(은|는|도)?(요)?\s*[?!.~]*$/;
/** 단지 이름 바로 뒤: 근처 · 말고 · 살고 있는데 */
const NEAR = /^\s*(의|에|에서)?\s*(바로\s*)?(근처|주변|인근|부근|옆|가까(이|운)|비슷|같은|처럼|만큼|급(으로|의)?(?=\s|$))/, NOTIT = /^\s*(은|는|을|를)?\s*(말고|제외하고|제외한|빼고|아닌|대신)/, OFF = /^\s*(은|는|을|를)?\s*(말고|대신|빼|제외|지우|지워|삭제|아니고|아니라)/, LIVE = /^\s*(에|에서)?\s*(살고|사는데|사는\s*중|사시|살아|살다가|거주)/;
const LIVE1 = /(^|\s)(에|에서)?\s*(살고|사는데|사는\s*중|사시|살아|살다가|거주)[가-힣]*(\s*(있|중)[가-힣]*)?/, CHEAP = /(^|[^가-힣])(?:(?:좀|조금|훨씬|더)\s*)*(?:싼|저렴한|싸고|싸면서|저렴하고|저렴하면서)(?=\s|$)/;
/** 꾸미는 말 + 단지('주차 잘 되는 단지')는 새로 찾는 말 */
const HUNTN = /([는은운한싼큰된]\s+(단지|아파트|데|동네|매물)|[은운한싼큰]\s+(거|것))(?=[은이을도로으\s?!.]|$)/;
/** '햇살 좋은 곳'처럼 찾는 곳을 꾸민 말 */
const HUNTP = /[은는운한싼큰된]\s+(곳|데|동네|지역|단지|아파트|매물)(?=[은이을도로으\s?!.]|$)/;
/** 이름 없이 '근처 신축' */
const BARE = /^(이|그|바로)?\s*(근처|주변|인근|부근)(에|에서|의|로)?(?=\s|$)/;
/** 근처의 시설을 묻는 말(집 찾기가 아님) */
const FAC = /역(?!세권)|지하철|학교|초등|유치원|어린이집|학원|공원|마트|병원|약국|편의점|카페|상가|시장|백화점|맛집|은행|도서관|정류장|뭐\s*(가\s*)?있/, HUNT = /찾|추천|신축|구축|이하|이내|미만|단지|아파트|매물|(^|\s)(집|곳|데)(?=\s|$|[은이을도으?!.])/;
/** 역 이름과 같은 단지 이름은 이 말 앞에서 역('명덕 근처') */
const BY = /^\s*(의|에|에서)?\s*(바로\s*)?(근처|주변|인근|부근|옆|가까)/;
/** 집 종류(이름이 '임대'·'주상복합'인 단지가 있어도 이름으로 보지 않음) */
const KIND = /^((공공|국민|영구|민간|행복)?임대|주상복합|오피스텔|빌라|연립|다세대|원룸|투룸|단독주택)(주택|아파트)?(은|는|이|가|을|를|도|만)?$/;
/** '첫 집 사려고'·'두번째 집 장만'·'지금 집 팔면'은 목록 번호나 보던 단지가 아니라 내 집 이야기 */
const BUY1 = /^\s*(을|를|은|는)?\s*(\S+\s+)?사려/, SELLW = /^\s*(을|를|은|는|이|도)?\s*(\S+\s+)?(팔|처분|정리|내놓)/, LIVEW = /^\s*(을|를|은|는|이|도|에|에서)?\s*(살고\s*있|사는\s*(데|중)|살아|거주|전세|월세|만기|빼)/, SOLD = /^\s*(은|는|이|도)?\s*(\S+\s+)?팔[렸린리릴]/, SOLDQ = /^\s*(을|를)?\s*(팔고|팔아서|처분하고|정리하고)/;
const MYHOME = /(^|\s)(우리|내|저희|제)\s*(집|아파트)(은|는|이)?\s*(어때|어떤|얼마|시세|괜찮|요약)/;
/** 결과·비교 가운데 하나('제일 싼 거'·'세대수 제일 많은 거') */
const SUPER = /(제일|가장|젤|최고로)\s*(싼|싸|저렴[가-힣]*|비싼|가까운|새|최신|신축인?|오래된|큰|작은|넓은|많은|적은|높은|낮은|짧은|빠른)\s*(거|것|건|게|데|곳|단지|아파트|집)(?=[은는이가도을를\s?!.,]|$)/;
/** '이 중에 뭐가 좋아?' */
const WHICHQ = /(어디|어느|뭐|뭘|누)\S*\s*((제일|가장|젤|더)\s*)*(좋|나아|나은|낫|나을|괜찮|싸|싼|저렴|비싸|비싼|가까|짧|빠르|크|커|많|새|최신)/;
const ALLCMP = /(^|\s)(다|전부|모두|싹|전체)(\s*다)?\s*(좀\s*)?비교/;
const NOLIST = "번호가 붙은 단지가 아직 없어요. 단지 이름을 말해 주세요.", WHICH = "어느 단지예요? 이름을 말해 주세요.";

/** 이름이 아닌 낱말 */
const STOP = /^(어때|어때요|어떄|어떤가|어떤가요|어떤지|어떨까|어떨까요|어떤|괜찮아|괜찮아요|괜찮나|괜찮나요|괜찮은가|괜찮을까|괜찮을까요|비교|비교에|비교에도|비교해|비교해줘|비교해줘요|비교해주세요|비교해봐|비교하면|비교하고|비교좀|비교를|비교할래|비교해서|비교표|해|해줘|해주세요|해봐|줘|주세요|봐|봐줘|좀|한번|한|번|차이|차이는|차이가|차이점|차이도|차이를|차이만|차이점은|차이점이|차이점도|차이점을|차이점만|알려줘|알려|알려주세요|보여줘|보여|설명해줘|설명해|대해|대한|단지|아파트|중|중에|중에서|중에선|둘|둘이|셋|넷|두|세|네|곳|개|이|그|저|어디|어디가|어디야|어느|어느게|어느쪽|어느쪽이|쪽|쪽이|게|뭐가|뭐|뭘|누가|더|나아|나아요|나은|나은가|나을까|나을까요|낫나|낫지|낫니|낫다|좋아|좋아요|좋을까|좋을까요|좋은|좋나|넣어|넣어줘|넣어주세요|넣고|넣자|넣으면|추가|추가해|추가해줘|포함|포함해줘|더해줘|빼|빼줘|빼고|빼주세요|제외|제외해줘|삭제|삭제해줘|지워줘|지우고|남기고|그럼|그러면|그리고|그냥|아니|음|혹시|같이|함께|요약|요약해줘|정보|시세|시세는|가격|가격은|집값|집값은|실거래|실거래가|얼마|얼마야|얼마에요|얼마예요|얼마나|얼마임|요즘|지금|최근|살|사|살까|살까요|사도|사면|사려면|수|있어|있나|있을까|돼|돼요|되나|될까|될까요|오를까|오를까요|오르나|오를|내|돈|돈으로|필요해|필요한|현금|출퇴근|출퇴근은|시간|걸려|걸리나|걸려요|걸리지|까지|직장|직장까지|회사|회사까지|배정|초등학교|초등학교는|학교|학교는|학교가|전세가율|전세가율은|세대수|세대수는|세대|몇|년|년차|몇세대|몇년|몇년차|연식|에|에서|서로|각각|신도시|전체|목록|목록에|에다|다시|모두|전부|다|랑|이랑|하고|와|과|vs|대)$/i;
/** 단지 이야기에서 뜻을 아는 말(요약에 그 답이 있거나 덧붙이는 말) */
const KN = /^(무슨|\d*호선[가-힣]*|역이(야|에요|죠|지)|최근에?|마지막에?|(이|그|저|요)?(거|것|걸|건)[은는만도을를]?|방금|아까|처음에?|전에|말한|말했던|얘기한|원래|이전|직전|아무거?나?|다음에?|나중에?|이따가?|오늘|내일|어제|예전에?|말고[는도]|대신(에|에는|해서)|요즘|요새|자세|자세히|자세하게|자세한|상세|상세히|살만해?|살만한가|살기|비싸|비싸냐|비싸요|비싼|비싼가|비싼거|비쌈|싸|싸요|싼|싼가|싼거|쌈|저렴[가-힣]*|언제|대신|지어[가-힣]*|지었[가-힣]*|지은|준공[가-힣]*|완공[가-힣]*|입주[가-힣]*|심해|심해요|심한가|심한|심하나|궁금[가-힣]*|위치[가-힣]?|주소[가-힣]?|지도[가-힣]?|거야|거예요|거에요|건가|건가요|건지|거지|거면|전세|전세[가는금]|전세가[는격]?|전셋값[은이]?|나왔[가-힣]*|나온|나와|팔렸[가-힣]*|거래[가-힣]*|주고|대표가[는]?|가능(?!동)[가-힣]*|되는지|될지|된[대다]|생애최초[가-힣]*|시?부모님[가-힣]*|(우리|내|저희)집[가-힣]{0,2}|초품아[가-힣]*|역세권[가-힣]*|보여|열어[가-힣]*|제일|가장|젤|멀[어까]요?|먼가요?|가까[가-힣]*|가깝[가-힣]*|만큼[은의]?|급(으로|의|이)?|대출[가-힣]*|상환[가-힣]*|얼마[가-힣]*|보면|넣기|계산(?!동)[가-힣]*|주차[가-힣]*|장점[가-힣]?|단점[가-힣]?|장단점[가-힣]?|특징[가-힣]?|뭐야|뭔가요?|뭐예요|뭐에요|뭐지|뭐니|한달에?|달에|매달|매월|다달이|갚[가-힣]*|내야|내면|내나요?|낼까|이자[는가]?|넘어요?|넘나요?|넘는[가지]|넘지|맞아요?|맞나요?|맞니|맞지|맞는[가지]|이?라던데|이?라는데|이?라며|나머지[가-힣]*|제외하고|제외한|역까지|중에선)$/;
const known = (w: string) => STOP.test(w) || KN.test(w);
/** 이름 끝에 붙는 말(그대로도 먼저 맞춰 봄) */
const TAIL = /(이랑은|이랑|랑|하고|이고|에서|까지|보다|이나|이라는|라는|으로|로|에|와|과|은|는|이|가|을|를|도|의|만|요|이요|이야|야|쪽|이면|면|이라|이?라서|이?라고|이?라는데|이?라던데|입니다|이?에요|예요|인데|이?거든|이니|이?니까|이?지만|이며|이?네요?|이?니깐|이?구요|이?었는데|였는데|이?던데|인가|인지|부터|한테)$/;
const SELF = /(인데|이?네|이라|이?라서|이?거든|이?니까|이?니깐|이?구|이?었는데|였는데|이?던데|이?지만|입니다|이?에요|예요|이고|이며)요?$/;
/** ij: '자이랑'·'자이라서'처럼 이름 끝 글자 '이'가 끝말에 섞였을 때의 이름('자이') */
const peel = (w: string) => { const o = [w]; let ij = "", rang = false; for (let x = w, i = 0; i < 2; i++) { const y = x.replace(TAIL, ""), t = x.slice(y.length); if (t.length > 1 && t[0] === "이") { ij = y + "이"; rang = t === "이랑"; } if (y === x || y.length < 2) break; o.push(y); x = y; } return { o, ij, rang }; };
/** 낱말 → [그대로, 끝말 뗀 것, 두 번 뗀 것(, '이'를 살린 것)] · root 끝말을 다 뗀 꼴 */
const alts = (w: string) => { const { o, ij } = peel(w); return ij ? [...o, ij] : o; }, root = (w: string) => { const { o, ij, rang } = peel(w); return ij && (rang || o.length < 2) ? ij : o[o.length - 1]; };

// ── 흔한 낱말과 같은 단지 이름(이름 자료에 실제로 있음) ──
const set0 = (s: string) => new Set(s.split(" "));
/** '○○아파트'라고 해야 이름으로 봄 */
const W0 = set0("하나 정도 우리 제일 누가 이건 이사 평일 종일 한창 한채 한도 한이 한주 조성 현지 현실 대상 대한 시대 선호 선정 정한 통보 인수 인성 상무 재원 고정 고려 거부 금일 상기 신형 유일 유명 유한 이지 위드 그대 국산 은행 모아 대화 아주 경상 도시형생활주택");
/** '어때'·비교이거나 이름만 말할 때 */
const VIEW = new Set(["오션뷰", "리버뷰", "시티뷰", "레이크뷰", "마운틴뷰", "스카이뷰", "라인"].map(keyOf)), W1 = set0("강변 강국 건국 경보 골든 공간 공원 공작 교수 국경 국민 국제 궁전 그린 남도 남향 누리 늘봄 단풍 대교 도시 동북 둥지 드림 랜드 로얄 리버 리츠 마마 명가 명산 명성 모란 미래 미소 방산 백세 별장 보람 보배 보훈 복권 부국 사랑 사원 새봄 샤인 선두 성경 성공 성인 성지 세심 세일 센스 소망 수명 수양 스파 승리 시민 시티 신구 신선 신전 심미 알뜰 엔젤 여명 연안 연합 영남 영생 영원 온정 왕자 우정 우주 월드 웰빙 위성 유신 이산 이성 자연 자유 전원 점보 정문 정석 정원 조선 조형 중앙 진로 창조 천지 초록 타워 태극 태양 트윈 파인 평원 푸른 풍경 하늘 한강 한국 한산 한중 햇님 햇살 행복 행운 희망 협동 형제 호반 호수 화창 황실 휴가 휴먼 공감대 공무원 교직원 굿모닝 근로자 글로벌 뉴타운 로타리 마이홈 메이저 메트로 밝은문 부자촌 산업인 새동네 새로움 새서울 서서울 선파크 센트럴 스마트 스위트 예술인 올림픽 월드컵 전망대 정다운 정다움 코리아 태평양 퍼스트 프라임 프라자 플러스 하나로 해맑은 행복한 희망가 드림홈");
/** 집 찾기 말이 아닐 때 */
const W2 = set0("무지개 개나리 진달래 무궁화 민들레 은하수 라일락 들국화 해맞이 한마음 한마을 한우리 한아름 한사랑 한미래 한가람 큰마을 새마을 신세계 신세대 신세기 새천년 늘푸른 푸른숲 꿈나무 하늘빛 하늘숲 하늘가 꽃동네 샘마을 비둘기 사랑채 파랑새 상록수 온누리 어울림 스카이 라이프 그랜드 엘리트 에이스 아리랑 산과들 남서울 뉴서울 뉴월드 로데오 엑스포 조은집 위드유 코오롱");
const SOFT = /^(우리|행복|좋은|사랑|푸른|숲속|공원|자연|하늘|꿈꾸는|아름다운|살기좋은|햇살|희망|새로운|조용한)/;

// ── 가리키는 말 ──
const NTH: Record<string, number> = { 첫: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
/** 가리키는 말 자리에 넣는 표시 글자: C0 이 단지 · C0+n n번 · C0+LAST 마지막 */
const C0 = 0xe000, LAST = 0xfe, PUA = /[\uE000-\uE0FE]/, PUAS = /[\uE000-\uE0FE]/g;
/** 같은 길이로 바꿔서 글 속 자리가 그대로 남게 함(표시 글자는 끝에: '이 단지랑' → '   ◆랑'). p: 함께 잡은 앞 글자(아이폰 iOS 16.4 전에는 뒤돌아보기 정규식이 없어 앞 글자를 잡아 그대로 돌려줌) */
const mk = (m: string, n: number, p = "") => p + " ".repeat(m.length - p.length - 1) + String.fromCharCode(C0 + n);
const END = String.raw`(?=[은는이가도을를랑의,\s?!.]|이랑|하고|까지|부터|보다|$)`, FROM = "(?:에서는|에서|에선|서)?";
const R_THIS = new RegExp(String.raw`(^|[^가-힣])(이|그|저|해당|방금|지금)\s*(보는\s*|본\s*)?(단지|아파트|집|거|곳)(?:에서는|에서|에선)?${END}`, "g"), R_HERE = new RegExp(String.raw`(^|\s)(?:여기|요기|얘|이건)${FROM}${END}`, "g"), R_THERE = new RegExp(String.raw`(^|\s)(?:거기|그곳)${FROM}${END}`, "g");
const R_LAST = new RegExp(String.raw`(^|\s)(?:마지막|맨\s*끝|맨\s*아래|맨\s*마지막)\s*(?:번째\s*)?(?:거|것|단지|아파트|집|곳|번)${END}`, "g"), R_TOP = new RegExp(String.raw`(^|\s)(?:맨\s*위|첫)\s*(?:거|것|단지|아파트|집|곳)${END}`, "g");
/** 번호 사이('1, 2, 3번'·'1~3번'·'1이랑 3번'). 띄어쓰기뿐이면 한 자리 번호만 */
const NSEP = String.raw`(?:\s*(?:[,~\-–·/&+]|이랑|랑|하고|와|과)\s*|\s+)`, R_NUMS = new RegExp(String.raw`(^|[\s,~\-–·/&+]|이랑|랑|하고|와|과)(\d{1,2})(?=(?:${NSEP}\d{1,2})*${NSEP}\d{1,2}\s*(?:번|위)(?!지|길|\s*출구|\s*버스|\s*국도))`, "g");
/** o: 금액을 비우기 전의 글(같은 길이). 뒤에 이어진 말('지금 집 전세 빼면 3억')은 여기서 봄 */
const mark = (s: string, d: Dlg, o = s) => {
  let t = s
    .replace(R_THIS, (m, p, a, b, c, at) => { const f = o.slice(at + m.length), mine = !b && /집|아파트/.test(c) && (a === "지금" ? SELLW.test(f) || LIVEW.test(f) : a === "이" && SELLW.test(f) && !SOLD.test(f)); return mine || (/곳|거/.test(c) && a !== "이") ? m : mk(m, 0, p); })
    .replace(R_HERE, (m, p) => mk(m, 0, p));
  if (d.goal?.k === "apt" && d.ap.cur) t = t.replace(R_THERE, (m, p) => mk(m, 0, p)); // '거기에 C도 넣어줘'는 아님
  return t
    .replace(R_LAST, (m, p) => mk(m, LAST, p)).replace(R_TOP, (m, p, at) => { const f = o.slice(at + m.length); return /첫\s*(집|아파트)/.test(m) && (BUYW.test(f) || BUY1.test(f) || /(생애|우리|내|저희|제)\s*$/.test(o.slice(0, at + p.length))) ? m : mk(m, 1, p); })
    .replace(/(^|[^가-힣])(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*번째(\s*(거|것|단지|집|곳|아파트))?/g, (m, p, a, _b, c, at) => (/집|아파트/.test(c ?? "") && BUYW.test(o.slice(at + m.length)) ? m : mk(m, NTH[a], p)))
    .replace(R_NUMS, (m, p, a, at, z) => (a.length > 1 && /^\s+\d/.test(z.slice(at + m.length)) ? m : mk(m, Math.min(+a, 99), p)))
    .replace(/(\d{1,2})\s*(번째|번|위)(?!지|길|\s*출구|\s*버스|\s*국도)(\s*(단지|아파트|집|거|것)(?=[은는이가도을를랑의,\s?!.]|이랑|하고|$))?/g, (m, a, b, _c, c, at, z) => ((!at || /[\s,~\-–·/&+번\uE000-\uE0FE]/.test(z[at - 1])) && !(b === "번째" && /집|아파트/.test(c ?? "") && BUYW.test(o.slice(at + m.length))) ? mk(m, Math.min(+a, 99)) : m));
};
/** '1번부터 3번까지'·'1~3번' → 사이 번호를 모두(비교할 수 있는 4곳까지, n: 있는 번호 수). say: 빠진 번호를 알리는 줄 */
const spanNo = (t: string, n: number): { t: string; say: string } => {
  let say = "";
  return { t: t.replace(/([\uE001-\uE063])\s*(?:부터|에서|~|-|–)\s*([\uE001-\uE063])(?:\s*까지)?/g, (m, a, b) => {
    const [lo, hi] = [a, b].map((c: string) => c.charCodeAt(0) - C0).sort((x, y) => x - y), z = Math.min(hi, n), to = Math.min(z, lo + MAXN - 1);
    if (lo > n || to === lo) return m;
    say = to < z ? `${lo}~${to}번만 비교했어요` : hi > n ? `번호는 ${n}번까지 있어요` : "";
    const o = Array.from({ length: to - lo + 1 }, (_, k) => String.fromCharCode(C0 + lo + k)).join("");
    return " ".repeat(m.length - o.length) + o;
  }), say };
};
/** 'n번'이 가리키는 단지들: 비교한 뒤에는 비교한 순서, 찾은 뒤에는 목록 순서 */
const nums = (d: Dlg): AptRef[] => (d.ap.nset && d.ap.set.length > 1 ? [...d.ap.set, ...d.ap.list.slice(d.ap.set.length)] : d.ap.list);
/** 말한 번호(마지막이면 n). 없으면 0 */
const ordinal = (s: string, d: Dlg, n = 0): number => { const c = [...mark(s, d)].map((x) => x.charCodeAt(0) - C0).find((x) => x > 0 && x <= LAST); return c === LAST ? n : c ?? +(s.match(/^\s*(\d)\s*$/)?.[1] ?? 0); };

const same = (a: AptRef, b: AptRef) => a.i === b.i;
const uniq = (xs: AptRef[]) => xs.filter((x, k) => xs.findIndex((y) => same(x, y)) === k);

/** 후보가 여러 곳일 때 이미 이야기한 단지나 찾던 지역의 단지가 하나뿐이면 그곳 */
function narrow(hs: AptRef[], d: Dlg, ids = true): AptRef | null {
  if (hs.length === 1) return hs[0];
  if (ids) for (const g of [d.ap.set, d.ap.cur ? [d.ap.cur] : [], d.ap.list]) { const m = hs.filter((h) => g.some((x) => same(x, h))); if (m.length === 1) return m[0]; }
  const li = d.chips.flatMap((c) => (c.t === "region" ? c.li : [])), m = li.length ? hs.filter((h) => li.includes(h.li)) : [];
  return m.length === 1 ? m[0] : null;
}
/** 앞서 말한 뒤 새로 연 단지 */
const newV = (d: Dlg, e: Env): AptRef | null => (e.view && e.view.i !== d.ap.seen ? e.view : null);
const curOf = (d: Dlg, e: Env): AptRef | null => (e.view && e.view.i !== d.ap.seen ? e.view : d.ap.cur ?? e.view ?? null);

// ── 이름 찾기 ──
/** 글에서 찾은 단지. v 이름으로 볼 힘(power), c 맞은 정도, i~j 글 속 자리, w 말한 그대로, x 이름만 */
interface Said extends Part { v: number; c: number; i: number; j: number; w: string; x: string; /** 앞의 지역 낱말을 뺀 자리 */ k: number }
interface Got { ps: Said[]; /** 못 찾은 이름 */ bad: string[]; /** 말한 순서: 찾은 것과, 통째로 못 찾은 묶음 */ seq: (Said | string)[]; /** 가리키는 곳이 없음 */ none?: "c" | "n" }
/** 나누는 자리. 빈칸은 '○○이랑' 뒤에서만(splits) */
const SEP = /\s*(?:[,/&+]|\bvs\b\.?|\s대\s|그리고|\s및\s)\s*|\s+/gi, splits = (m: RegExpMatchArray, t: string) => /\S/.test(m[0]) || /\S(?:이랑|랑|하고|와|과)$/.test(t.slice(0, m.index));
/** 이름에 바로 붙여 쓴 말: '철산한신근처'·'은마얼마야'는 이름과 나눠 읽음(앞이 진짜 단지 이름일 때만) */
const GLUE = /어때|어떤|어떨|괜찮|얼마|시세|가격|실거래|매매|전세|정보|요약|비교|근처|주변|인근|부근|옆|처럼|같은|비슷|말고|빼고|제외|살만|살기|사려|사면|사도|살까|비싸|비싼|싸|싼|몇|언제|평수|학교|초등|주차|대출|출퇴근|사는|살고|살아|거주|급으로|급의|급이|급$|만큼|한테|밖에|네$/g;
/** 기호(쉼표·&·점)가 든 정식 이름이 통째로 나온 자리('등촌1,2단지주공'). 앞 세 낱말까지 붙여 봄('레이크힐 반도유보라 아이비파크 10.2') */
function symAt(t: string, ix: Ix | null | undefined): { s: number; e: number }[] {
  const o: { s: number; e: number }[] = [], ws = ix && SYM.test(t) ? [...t.matchAll(/\S+/g)].map((m) => ({ i: m.index!, x: m[0].replace(/[?!.,~…]+$/, "") })) : [];
  ws.forEach((w, k) => {
    const at = [...w.x].flatMap((c, n) => (SYM.test(c) ? [w.i + n] : []));
    if (!at.length || at.length > 8) return;
    for (const a of [...ws.slice(Math.max(0, k - 3), k).map((v) => v.i), w.i, ...at.map((n) => n + 1)]) {
      if (o.some((p) => a < p.e)) continue;
      for (const b of [w.i + w.x.length, ...at.slice().reverse()]) {
        const c = t.slice(a, b), y = b > a && SYM.test(c) ? [...alts(c), ...[...c.matchAll(GLUE)].map((m) => c.slice(0, m.index))].find((x) => ix!.sy.has(keyOf(x))) : undefined;
        if (y) { o.push({ s: a, e: a + y.length }); break; }
      }
    }
  });
  return o;
}
/** 정식 이름(세 글자부터)을 빈칸으로: 이름 속 글자('광명푸르지오를'의 '오를' · '1차이편한세상'의 '차이' · '1단지우성'의 '지우')를 말의 종류로 읽지 않게 */
const noName = (t: string, ix: Ix | null | undefined): string => (ix ? blank(t, symAt(t, ix)).replace(/[^\s,/&+?!.~"'“”‘’…]+/g, (w) => { const y = known(w) ? undefined : alts(w).find((x) => keyOf(x).length > 2 && mayName(x, ix)); return y ? " ".repeat(y.length) + w.slice(y.length) : w; }) : t);
/** 금액을 읽을 글: 이름 속 '모아'(모아미래도)·'월봉'(월봉청솔)·'신부'(천안신부)가 모은 돈·월급·가족이 되지 않게 이름을 가림(자리는 그대로). z 정식 이름을 비운 글 */
const MW = /모아|월봉|아내|신부|현금|지원|자산|시드/, veil = (s: string, z: string, ix: Ix | null | undefined): string => {
  const t = s.split("").map((c, i) => (z[i] === c ? c : "○")).join("");
  return ix ? t.replace(/[가-힣A-Za-z0-9]{4,}/g, (w) => { const y = MW.test(w) ? alts(w).find((x) => keyOf(x).length > 3 && findName(x, ix).c > 1) : undefined; return y ? "○".repeat(y.length) + w.slice(y.length) : w; }) : t;
};
interface Tok { x: string; i: number; j: number }
const unglue = (w: Tok, ix: Ix | null | undefined): Tok[] => {
  if (!ix || PUA.test(w.x) || alts(w.x).some((y) => mayName(y, ix))) return [w];
  const k = [...w.x.matchAll(GLUE)].map((m) => m.index!).filter((n) => n > 1).reverse().find((n) => alts(w.x.slice(0, n)).some((y) => mayName(y, ix)));
  return k ? [{ x: w.x.slice(0, k), i: w.i, j: w.i + k }, { x: w.x.slice(k), i: w.i + k, j: w.j }] : [w];
};
/** 이름 가운데에 올 수 있는 흔한 말: '힐스테이트 더 운정' */
const MID = /^(더|신도시)$/;
const APT = /^\s*(아파트|단지)(은|는|이|가|을|를|도|의|에서|에|이랑|랑|하고)?(?=\s|$|[?!.,])/;
/** 한 번에 이름을 모두 견주는 횟수. 긴 말(열댓 낱말 넘게)은 그 뒤로 같은 이름만 봄(휴대폰 속도) */
const LOOKS = 160;
/** t(금액·안내할 말을 비우고 가리키는 말을 표시한 글)에서 단지들을 찾음. lv 3: 같은 이름·앞부분이 같은 이름만, 2: 들어 있는 이름까지. quick: 집 찾기 말이라 같은 이름만 빠르게 */
function parts(t: string, d: Dlg, e: Env, lv: 2 | 3, quick = false): Got {
  const g: Got = { ps: [], bad: [], seq: [] }, ix = e.ix, segs: [number, number][] = [];
  // 기호가 든 정식 이름은 나누지 않게 기호와 빈칸을 가려 둠(자리는 그대로)
  const tt = symAt(t, ix).reduce((x, a) => x.slice(0, a.s) + x.slice(a.s, a.e).replace(/[\s,/&+.~'"’]/g, "\uF8FF") + x.slice(a.e), t);
  let a0 = 0, looks = 0;
  for (const m of tt.matchAll(SEP)) if (splits(m, tt)) { segs.push([a0, m.index!]); a0 = m.index! + m[0].length; }
  segs.push([a0, t.length]);
  for (const [sa, sb] of segs) {
    const all = [...tt.slice(sa, sb).matchAll(/[^\s?!.~"'“”‘’…]+/g)].flatMap((m) => unglue({ x: t.slice(sa + m.index!, sa + m.index! + m[0].length), i: sa + m.index!, j: sa + m.index! + m[0].length }, ix)), ws = all.filter((w) => !known(w.x) && !KIND.test(w.x) && !(/만$/.test(w.x) && known(w.x.slice(0, -1))));
    let i = 0;
    const un: string[] = [], n0 = g.ps.length;
    while (i < ws.length) {
      const m = ws[i].x.match(PUAS);
      if (m) {
        for (const c of m) {
          const n = c.charCodeAt(0) - C0, l = nums(d), a = n === 0 ? curOf(d, e) : (n === LAST ? (d.ap.nset && d.ap.set.length > 1 ? d.ap.set : l).slice(-1)[0] : l[n - 1]) ?? null;
          if (a) g.ps.push({ a, n: a.n, v: 3, c: 4, i: ws[i].i, j: ws[i].j, k: ws[i].i, w: ws[i].x, x: a.n }); else g.none = n === 0 ? "c" : "n";
        }
        i++; continue;
      }
      // 긴 묶음부터: '광명 철산 한신'
      let hit = 0;
      if (ix) for (let n = Math.min(6, ws.length - i); n > 0 && !hit; n--) { // 다섯 낱말부터는 같은 이름만
        const w = ws.slice(i, i + n), L = w[n - 1];
        if (w.some((x) => PUA.test(x.x)) || w.some((x, k) => k > 0 && /\s{3}/.test(t.slice(w[k - 1].j, x.i))) || (n > 1 && w.some((x) => /^집(은|이|을|도|에|으로)?$/.test(x.x)))) continue;
        let best: { h: Hit; y: string } | null = null;
        const mid = all.filter((x) => x.i > w[0].i && x.i < L.i && !w.includes(x)), pre = w.slice(0, n - 1), pres = mid.length && mid.every((x) => MID.test(x.x)) ? [[...pre, ...mid].sort((p, q) => p.i - q.i), pre] : [pre];
        const { o: ys, ij } = peel(L.x);
        for (const y of ij ? [...ys, ij] : ys) for (const p of pres) {
          const s = [...p.map((x) => x.x), y].join(" ");
          if ((quick || n > 4 || looks >= LOOKS || (best && y === ij)) && !mayName(s, ix)) continue;
          looks++;
          const h = findName(s, ix); if (h.c >= lv && (!best || h.c > best.h.c)) best = { h, y: s };
        }
        // 줄임말('마래푸')
        if (!best && (n === 1 || (n === 2 && /^\d+(단지|차)/.test(L.x)))) for (const y of ys) { const s = [...pre.map((x) => x.x), y].join(" "), hs = shortName(s, ix); if (hs.length) { best = { h: { c: 2, hs, ab: true }, y: s }; break; } }
        if (!best) continue;
        // '은마 대치동'처럼 이름 뒤에 말한 동은 앞에 붙여 다시 맞춤('대치동 은마')
        const ap = t.slice(L.j).match(APT), j0 = L.j + (ap?.[0].length ?? 0), nx = ws[i + n], dy = best.h.hs.length > 1 && nx && looks < LOOKS && !PUA.test(nx.x) && /^\s+$/.test(t.slice(j0, nx.i)) ? alts(nx.x).find((x) => ix.loc.has(keyOf(x))) : undefined, h2 = dy ? findName(`${dy} ${best.y}`, ix) : null, dong = !!h2 && h2.c >= lv;
        const h = dong ? h2! : best.h, v = power([...(dong ? [dy!] : []), ...w.map((x) => x.x)], dong ? `${dy} ${best.y}` : best.y, h, e, !!ap || /아파트/.test(L.x));
        if (!v) continue;
        const a = h.ab ? null : narrow(h.hs, d), one = h.ab ? narrow(h.hs, d, false) : null, at = { v, c: h.c, i: w[0].i, j: dong ? nx.j : j0, k: (w.find((x) => !placeWord(x.x, e)) ?? L).i, w: t.slice(w[0].i, dong ? nx.j : L.j), x: dong ? `${best.y} ${dy}` : best.y };
        g.ps.push(a ? { a, n: a.n, ...at } : h.c === 4 && !h.mix ? { n: h.hs[0].n, hs: h.hs, y: "same", ...at } : { n: dong ? `${dy} ${best.y}` : best.y, hs: one ? [one] : h.hs, y: "like", ...at }); // 줄임말은 한 곳뿐이어도 되물음
        hit = dong ? n + 1 : n;
      }
      if (hit) i += hit; else un.push(ws[i++].x);
    }
    if (un.length) g.bad.push(un.join(" "));
    if (g.ps.length > n0) g.seq.push(...g.ps.slice(n0)); else if (un.length) g.seq.push(un.join(" "));
  }
  return g;
}
/** 지역·동·역 이름인 낱말 */
const placeWord = (w: string, e: Env) => alts(w).some((q) => { const k = keyOf(q); return e.ix!.loc.has(k) || e.ix!.loc.has(k + "동") || !!findRegion(q, e.P) || !!findPlace(q, e.P); });
/** 이름으로 볼 힘. 3 어떤 말에서든(확실한 이름) · 2 집 찾기 말이 아니면 · 1 '어때·비교'이거나 이름만 말했을 때 · 0 이름 아님. w 말한 낱말들, y 끝말을 뗀 말, apt '○○아파트'라고 말함 */
VIEW.forEach((x) => W1.add(x));
function power(w: string[], y: string, h: Hit, e: Env, apt: boolean): number {
  const x = h.x ?? keyOf(y);
  if (w.length === 1) {
    const z = root(w[0]);
    if (/\d/.test(w[0]) && !/[가-힣]{2,}/.test(w[0]) && !(h.c === 4 && /[A-Za-z]{3}/.test(w[0]))) return 0; // 'LOFT129'는 이름
    if (findRegion(z, e.P) || (findPlace(z, e.P) && (h.c < 4 || /역$/.test(z)))) return 0; // 지역·역 이름
    if (!apt && FILLER.test(z)) return 0;
    if (!apt && (h.c < 4 || x.length <= 3)) { // 집 조건으로 읽히는 말('신축'·'공원'·'남향')
      const r = readSay(w[0], e.P);
      if (!r.left && (r.chips.some((c) => (c.t === "miss" ? c.v !== "브랜드" : c.t !== "region" && c.t !== "place")) || !r.chips.length)) return 0;
    }
  }
  const hw = (z: string) => !/^\d+(단지|차)/.test(z) && (homeWord(z) || homeWord(root(z)) || ORDW.test(root(z))); // '목동 7단지'의 '7단지'는 이름
  if (h.c < 4 && (w.length > 1 ? w.every((z) => placeWord(z, e) || hw(z)) : hw(w[0]))) return 0; // '인천 송도'·'광명 철산'은 지역만 말한 것, '마트'·'도보'·'안양 편한'은 집 조건
  if (h.c === 4 && !apt && w.length > 1 && homeWord(x)) return 0; // '안양 공원 가까운 곳'의 공원은 단지(안양동 공원)가 아님. '안양 공원아파트'라고 하면 단지
  if (h.ab) return 2;
  if (W0.has(x)) return apt ? 2 : 0;
  if (h.c < 4 || W1.has(x)) return h.c === 4 && apt ? 2 : 1;
  if (BRAND.has(x)) return 1;
  if (w.length > 1 && BRAND.has(keyOf(root(w[w.length - 1]))) && w.slice(0, -1).every((z) => alts(z).some((q) => findRegion(q, e.P) || e.ix!.loc.has(keyOf(q))))) return 2; // '광명 푸르지오'는 지역 + 상표일 수도
  if (x.length < 3 || W2.has(x) || (x.length === 3 && h.hs.length > MAXN) || (x.length > 3 && SOFT.test(x)) || findPlace(x, e.P)) return apt && h.hs.length <= MAXN ? 3 : 2;
  return 3;
}

/** 그 단지가 관심단지에 있으면 그 칸 */
const favOf = (a: AptRef, e: Env) => (e.fav ?? []).find((f) => f.i === a.i);
/** 여러 후보를 물어보는 글 */
export function aptAskOut(q: AptAsk, d: Dlg, e: Env): Out {
  const info = d.info;
  if (q.k === "cw") return { k: "txt", t: "직장에서 가까운 역이 어디예요?", info, btns: ["강남역", "여의도역", "판교역"].map((t) => ({ t, say: t })) };
  if (q.k === "with") {
    const st = d.ap.set, ls = d.ap.list.filter((x) => !st.some((y) => same(x, y))).slice(0, 3);
    return { k: "txt", info, t: st.length ? `${sideNames(st).join("·")}${josa(st[st.length - 1].n, "을", "를")} 어느 단지와 비교할까요?` : "어느 단지를 비교할까요? 이름을 말해 주세요.", btns: [...ls.map((a) => ({ t: a.n, put: a })), ...(ls.length ? [] : [FAV, SRCH])] };
  }
  const p = q.ps[q.at], hs = p.hs!.slice(0, MAXN), lb = optLabels(hs, e.ix!, p.y === "same"), n = p.hs!.length, w = p.n;
  const t = p.y === "dong" ? `${w}의 어느 단지예요?` : p.y === "same" ? `${w}${josa(w, "은", "는")} ${n.toLocaleString()}곳이에요. 어디예요?` : n > 1 ? `'${w}'${josa(w, "은", "는")} 어느 단지예요?` : `'${w}'${josa(w, "은", "는")} 못 찾았어요. 이 단지예요?`;
  return { k: "txt", info, t: n > MAXN ? `${t} 아래에 없으면 동 이름을 붙여 말해 주세요.` : t, btns: [...hs.map((a, k) => ({ t: lb[k], say: lb[k] })), ...(n > 30 ? [FAV, SRCH] : [])] };
}

/** 모은 단지들로 할 일. 정하지 못한 것이 있으면 하나만 되물음 */
function settle(d: Dlg, op: Op | "fav" | "fdel", ps: Part[], e: Env, h: Help, x: Ex = {}): Step | Near {
  const at = ps.findIndex((p) => !p.a);
  if (at >= 0) { const q: AptAsk = { k: "apt", op, ps: ps.map(({ a, n, hs, y }) => ({ a, n, hs, y })), at, x }; d.ask = q; const out = aptAskOut(q, d, e); d.info = []; return { d, out }; }
  const as = uniq(ps.map((p) => p.a!)), foc = x.foc ?? (op === "add" && d.goal?.k === "cmp" ? d.goal.foc : undefined);
  if (op === "near") return { near: as[as.length - 1], rest: x.rest ?? "", ...(x.than ? { than: true } : {}) };
  if (op === "go") return goOut(d, as, x, e, h);
  if (op === "fav" || op === "fdel") { const info = d.info; d.info = []; return { d, out: { k: "fav", g: { q: op === "fav" ? { k: "put", as } : { k: "del", keys: as.flatMap((a) => favOf(a, e)?.key ?? []) } }, x: null, info } }; }
  // 새로 꺼낸 단지면 앞에서 고른 면적은 잊음(같은 단지를 다시 물으면 그대로)
  const cur0 = d.ap.cur, once = { ...(x.m ? { m: true } : {}), ...(x.note ? { note: x.note } : {}) };
  if (op !== "add") d.ap = { ...d.ap, size: x.size ?? (as.length === 1 && cur0 && same(cur0, as[0]) ? d.ap.size : null) };
  if (op === "sum" || (op === "ban" && as.length === 1)) {
    d.ap = { ...d.ap, cur: as[0] };
    if (op === "ban") { d.goal = { k: "apt" }; return ban(d); }
    d.goal = { k: "apt", ...once, ...(x.w ? { w: true } : {}), ...(x.p ? { p: x.p } : {}), ...(x.foc === "hh" || x.foc === "jr" || x.foc === "park" ? { foc: x.foc } : {}) };
    return h.go(d, e);
  }
  const base = op === "add" ? (d.ap.set.length ? d.ap.set : d.ap.cur ? [d.ap.cur] : []) : [], all = uniq([...base, ...as]);
  if (all.length > MAXN) d.info.push(`비교는 ${MAXN}곳까지예요. ${all.slice(MAXN).map((x) => x.n).join("·")}${josa(all[all.length - 1].n, "은", "는")} 뺐어요`);
  else if (op === "add" && base.length && all.length === base.length && base.length > 1) d.info.push("이미 비교에 있는 단지예요");
  d.ap = { ...d.ap, set: all.slice(0, MAXN), cur: null, ...(op === "add" && x.size ? { size: x.size } : {}) };
  if (all.length < 2) return needMore(d, e);
  d.goal = { k: "cmp", ...once, ...(op === "ban" || x.ban ? { ban: true } : {}), ...(foc ? { foc } : {}) };
  return h.go(d, e);
}
function needMore(d: Dlg, e: Env): Step { const q: AptAsk = { k: "with" }; d.ask = q; d.todo = []; d.plus = 0; const out = aptAskOut(q, d, e); d.info = []; return { d, out }; }
/** 단지의 전세 위험 신호(화면이 값을 받아 jeoAns로)·규제지역 */
function goOut(d: Dlg, as: AptRef[], x: Ex, e: Env, h: Help): Step {
  // 새로 꺼낸 단지면 앞에서 고른 면적은 잊음
  if (as.length === 1) { d.ap = { ...d.ap, size: x.size ?? (d.ap.cur && same(d.ap.cur, as[0]) ? d.ap.size : null), cur: as[0] }; d.goal = { k: "apt" }; }
  else { d.ap = { ...d.ap, size: x.size ?? d.ap.size, set: as.slice(0, MAXN), cur: null }; d.goal = { k: "cmp" }; }
  if (x.to === "dev") { const a = as[0], w = x.w1 ?? "all"; d.goal = { k: "apt" }; d.ap = { ...d.ap, cur: a }; d.dv = { c: { k: "apt", a, w }, f: "sum" }; return { d, out: { k: "dev", a, w } }; }
  if (x.to === "reg") { const L = leafsOf(e.P), li = [...new Set(as.map((a) => a.li))]; return { d, out: { k: "ask", v: areaAns(x.ak ?? "reg", "", li, li.map((i) => L[i].f).join("·"), L, e.ask?.d ?? todayKST()) } }; }
  if (as.length === 1) { d.goal = { k: "apt", jeo: true, dep: x.dep ?? null }; return h.go(d, e); }
  const info = d.info; d.info = [];
  return { d, out: { k: "jeo", as: d.ap.set, dep: x.dep ?? null, size: d.ap.size, info } };
}
/** 지금 이야기하는 단지: 앞서 말한 뒤 새로 연 단지, 없으면 직전 답의 단지나 보고 있는 단지(apl: 청약 공고를 이야기하던 중이면 보던 단지는 아님) */
export const curApt = (d: Dlg, e: Env, apl: boolean): AptRef | null => newV(d, e) ?? (d.goal?.k === "apt" ? d.ap.cur : null) ?? (apl || d.goal?.k === "cmp" ? null : e.view ?? null);
/** 버튼·카드에서 단지를 비교에 넣음 */
export function putCmp(d0: Dlg, a: AptRef, e: Env, h: Help): Step {
  const d: Dlg = { ...d0, info: [], ask: null, todo: [], left: "" };
  if (!d.ap.set.length) d.ap = { ...d.ap, cur: null };
  return settle(d, "add", [{ a, n: a.n }], e, h) as Step;
}
/** 살지 말지·어디가 나은지: 답하지 않고 무엇을 볼지 물음 */
function ban(d: Dlg): Step {
  const st = d.ap.set, one = d.goal?.k === "apt" && d.ap.cur;
  if (one) return { d, out: { k: "txt", t: "살지 말지나 집값 전망은 답하지 않아요. 단지 정보와 필요한 돈은 보여 드려요.", btns: [{ t: `${one.n} 요약`, say: "이 단지 어때?" }, { t: "비교에 넣기", put: one }] } };
  d.goal = { k: "cmp" };
  return { d, out: { k: "txt", t: `어디가 낫다거나 오를지는 답하지 않아요. ${st.length > 2 ? "단지들" : "두 단지"}의 무엇을 비교해 볼까요?`, btns: CRIT } };
}

// ── 단지와 함께 말한 것 ──
/** 단지 상세에서 열 수 있는 것과 앱에 자료가 없는 것 */
const N_FAR = /(학원가?|공원|마트|병원|시장|유치원|어린이집|도서관|백화점|편의점|카페|은행|한강|바다|호수)(?:이|가|은|는|도|이랑|랑|에서|까지)?\s*(?:가까(?:워|운가|운지|울까)|가깝[나니냐지]|멀(?:어|까|지))요?(?=\s*(?:[?!.~]|$))/g;
const N_OPEN = /매물|호가|급매/g, N_TAX = /취득세|복비|중개\s*(?:보수|수수료|비)|전세금|세금/g, N_GAP = /전세\s*(?:를\s*)?(?:끼[가-힣]*|안고)/g;
const N_NONE = /재건축|재개발|리모델링|층간\s*소음|소음|관리비|조망|전망|커뮤니티|월세|평당가?|(^|[^가-힣])(?:뷰|(?:정?남|남동|남서|서|북)?향)(?=이|은|는|도|가|\s|[?!.,]|$)/g;
interface Note { at: { s: number; e: number }[]; t: string[] }
function noteOf(s: string): Note {
  const at: Note["at"] = [], hit = (re: RegExp) => { const o: string[] = []; for (const m of s.matchAll(re)) { if (m[0] === "전세금") continue; const p = m[1]?.length ?? 0; at.push({ s: m.index! + p, e: m.index! + m[0].length }); o.push(m[0].slice(p).replace(/\s/g, "").replace(/^평당$/, "평당가")); } return [...new Set(o)]; };
  const op = hit(N_OPEN), tx = hit(N_TAX), gp = hit(N_GAP), no = hit(N_NONE), far = [...s.matchAll(N_FAR)].map((m) => { at.push({ s: m.index!, e: m.index! + m[0].length }); return m[1]; });
  return { at, t: [...(far.length ? [`${far.join("·")}까지 거리는 여기서 답하지 못해요`] : []), ...(op.length ? ["매물은 단지 상세 보기에서 열 수 있어요"] : []), ...(no.length ? [`${no.join("·")} 자료는 앱에 없어요`] : []), ...(tx.length ? ["세금·중개비는 단지 상세 보기에서 볼 수 있어요"] : []), ...(gp.length ? ["전세를 끼고 사는 계산은 아직 없어요"] : [])] };
}
/** 층·동을 묻는 말(이름을 뺀 말에서만 봄) · 주차를 묻는 말 */
const FLOOR = /(?:몇|어느|무슨|고|저|중|로[얄열]|탑|최고|최상|꼭대기|\d+)\s*층(?!간)[가-힣]{0,3}|층수[가-힣]?|층\s*별|동\s*별|몇\s*동(?!네)[가-힣]{0,2}|로[얄열]\s*동[가-힣]?/g, FLOOR_T = "층·동별 자료는 앱에 없어요";
const PARKQ = /(?:(?:세대|가구)\s*당\s*)?주차[가-힣]*(?:\s*(?:대수|공간|자리|면수)[가-힣]{0,2})?(?:\s*(?:잘|편|넉넉|널널|여유|부족|많|쉬|쉽|어렵|힘들|괜찮)[가-힣]*(?:\s*(?:되|돼)[가-힣]*)?)?(?:\s*(?:세대|가구)\s*당)?(?:\s*(?:몇|총)\s*(?:대|면)[가-힣]{0,3})?/g;
/** '주차 몇 대야'의 '대야'를 역 이름으로 읽지 않게 세는 말을 지움(빈칸은 readSay가 합쳐 자리가 밀리므로 마침표로) */
const dots = (s: string) => ".".repeat(s.length), parkN = (s: string) => s.replace(/(주차[^,.?!]{0,10}?)((?:몇|총)\s*(?:대|면)[가-힣]{0,3})/g, (_m, a, b) => a + dots(b));
/** 단지에서 가려는 곳('강남까지 몇 분'·'강남은 얼마나 걸려')과 그 낱말 자리. 역·학교·직장 같은 말은 곳 이름이 아님. to: '까지'가 붙은 말만 */
const NODEST = /^(역|지하철역?|전철역?|학교|초등학교|중학교|고등학교|유치원|어린이집|학원가?|회사|직장|마트|병원|공원|시내|도심|시장|정류장|버스|어디|언제|얼마|여기|거기|저기|지금|끝|집)$/;
function destOf(t: string, e: Env, to: boolean): (Wk & { s: number; e: number }) | null {
  const ask = !to && /걸려|걸리|몇\s*분|얼마나\s*멀|가까(워|운가|운지|울까)|가깝[나니냐지]|멀(어|까|지)/.test(t);
  for (const m of t.matchAll(/[가-힣A-Za-z0-9]+/g)) {
    const c = m[0].match(/^(.+?)까지(는|은|만|도|요|야)?$/), w = c ? c[1] : m[0];
    if ((!c && !ask) || /^\d/.test(w) || [w, ...alts(w)].some((x) => NODEST.test(x) || (!c && known(x)))) continue;
    const p = spot(w, e.P, !!c);
    if (p) return { n: p.n, lat: p.lat, lng: p.lng, s: m.index!, e: m.index! + m[0].length };
  }
  return null;
}
/** 말한 주소('대치동'·'송파구 거')에 있는 단지 */
const atU = (t: string, hs: AptRef[]): AptRef[] => { const ws = t.split(/[\s,?!.]+/).flatMap(alts).map(keyOf).filter((w) => w.length > 1); return hs.filter((x) => { const w = [x.s, ...x.f.split(" "), ...x.u.split(" ")].map(keyOf); return ws.some((y) => w.some((v) => v === y || v.replace(/(시|구|군|동|읍|면|리)$/, "") === y)); }); };
/** 값이 맞는지 묻는 말('10억이야?'·'10억 넘어?'·'10억이라던데 맞아?'): 금액 바로 뒤 */
const ISP = /^\s*(원\s*)?(정도|쯤)?\s*(이?야|이?에요|예요|인가|이?냐|이?래|이?라던데|이?라는데|이?라며|이?라고|맞[아나지는]|넘[어나는지을]|안\s*(되|돼|넘)|밖에)/;
const PRICEY = /^(이?면|인데|이라면|라면|이라는데|라는데|정도면|대면)?\s*(너무|좀|많이|진짜)?\s*(싼|싸|쌈|비싼|비싸|비쌈|저렴|적정|적당|합리|괜찮|어때|어떤|주고|나온|나왔|호가|급매|거래|팔|신고가)/;
/** 말한 금액을 내 돈·말한 집값·뜻 모름으로 나눔. 단지 이름과 함께일 때만 씀 */
function moneyIn(as: Amt[], s: string): { own: Amt[]; p?: number; unk?: Amt; loan?: number } {
  const o: ReturnType<typeof moneyIn> = { own: [] };
  for (const a of as) {
    const w = s.slice(a.s, a.e), f = s.slice(a.e);
    if (["inc", "minc", "cash", "mpay", "debt"].includes(a.k) || a.d) o.own.push(a);
    else if (a.k === "jeonse") { if (/^\s*[가-힣]{0,3}\s*(살|사는|빼|돌려|만기|묶)/.test(f) || /내\s*전세/.test(w)) o.own.push(a); }
    else if (a.k === "loan") o.loan = a.v;
    else if (a.m) o.unk = a;
    else if (a.k === "price" ? /이하|이내|미만|아래|밑|안쪽|짜리|이상|초과/.test(w) || !/(으로|로)$/.test(w) : (/에$/.test(w) && !/^서/.test(f)) || PRICEY.test(f) || ISP.test(f)) o.p = a.v;
    else o.unk = a;
  }
  return o;
}
/** 요약에 쓰지 않은 말(한 줄로 알림). 말한 순서대로 */
function unread(t: string, r: Read, work: boolean): string {
  const o: [number, string][] = [], put = (w: string) => { const x = w.trim(); if (x) o.push([t.indexOf(x), x]); }, re1 = (re: RegExp | undefined) => { const m = re && t.match(re); if (m) put(m[0]); };
  for (const c of r.chips) {
    if (c.t === "place" && !work) { const q = c.n.replace(/역$/, ""), w = t.split(/[\s,?!.]+/).find((x) => x.includes(q)); put(w ? (alts(w).find((x) => x === c.n || x === q) ?? w) : c.n); }
    if (c.t === "miss" && c.v !== "주차") re1(MISS.find((m) => m[0] === c.v)?.[1]);
    if (c.t === "aca") re1(/학원가?/);
  }
  for (const [k, re] of PRI_W) if (r.pri[k] && (k === "green" || k === "life" || k === "job")) re1(re);
  for (const w of r.left.split(" ")) if (w && !known(w) && !alts(w).some(known)) put(w);
  return leftTxt(o.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(" "));
}

/** 앞에 붙은 인사 */
const HELLO = /^((안녕(하세요|하십니까|하셔요|히\s*계세요)?|반가워요?|반갑습니다|(고마워|고맙|감사|땡큐|수고)[가-힣]*)(?=[\s,.!?~]|$)[\s,.!?~]*)+/;
/** 이 말을 읽으려면 단지 이름 자료(search.json)가 필요한가: 앱이 못 읽은 낱말이 있을 때만(집 찾기·돈 말에는 받지 않음) */
export function wantsIx(s0: string, e: Env, d: Dlg): boolean {
  if (d.ask && (d.ask.k === "apt" || d.ask.k === "with")) return true;
  const s = s0.replace(HELLO, ""); // '안녕하세요 철산한신 어때요?'
  if (!s || (OUT.test(s) && !RISK.test(s) && !REG.test(s)) || MYHOME.test(s) || OKAY.test(s)) return false;
  const s1 = s.replace(SUPER, dots), r = readSay(s1, e.P), t = mark(blank(s1, [...r.amts, ...noteOf(s1).at]), d, s1), ws = t.split(/[\s?!.,~]+/).filter((w) => w && !known(w) && !PUA.test(w));
  if (!ws.length) return false;
  if (C_CMP.test(s) || C_ADD.test(s) || (C_DEL.test(s) && d.ap.set.length) || C_SUM.test(s)) return true;
  if (ws.some((w) => { const y = keyOf(root(w)); return [...BRAND].some((b) => y.includes(b) && y.length > b.length + 1); })) return true; // '광명푸르지오'
  return /[가-힣A-Za-z]{2,}/.test([...r.left.split(" "), ...r.chips.flatMap((c) => (c.t === "miss" && / 빼기$/.test(c.v) ? [c.v.slice(0, -3)] : []))].filter((w) => !known(w) && !alts(w).some(known) && !/^(보증보험|가입|계약|확인|전세|위험|사기|깡통|안전)/.test(w)).join(" "));
}
/** 단지 이름으로 볼 낱말인가(외부로 보내지 않을 말이라 넉넉하게): 이름으로 시작하는 말('철산한신급') · 이름의 앞부분(네 글자부터) · 줄임말('마래푸'·'고그라') · 한두 글자 틀린 이름. 지역·역 이름과 집 조건 말은 아님 */
function nameLike(w: string, e: Env, ix: Ix, cut = true): boolean {
  if (cut && [...w.matchAll(GLUE)].some((m) => m.index! > 2 && nameLike(w.slice(0, m.index), e, ix, false))) return true;
  if (!/[가-힣A-Za-z]{2}/.test(w) || known(w) || KIND.test(w) || FILLER.test(w) || MISS.some(([k, re]) => k !== "브랜드" && re.test(w)) || PRI_W.some(([, re]) => re.test(w))) return false;
  const ys = alts(w), q = keyOf(w);
  const word = (x: string) => W0.has(x) || W1.has(x) || W2.has(x);
  if (ys.some((y) => FILLER.test(y) || !!findRegion(y, e.P) || !!findPlace(y, e.P) || ix.loc.has(keyOf(y)) || BRAND.has(keyOf(y)) || word(keyOf(y)))) return false;
  for (let n = q.length; n > 2; n--) if (ix.by.has(q.slice(0, n)) && !word(q.slice(0, n))) return true;
  return ys.some((y) => (keyOf(y).length > 3 && findName(y, ix).c > 2) || shortName(y, ix, true).length > 0 || typoName(y, ix));
}
/** 마지막 안전판(rankCore.ts askAi와 dlg.ts가 씀): 외부로 보낼 말에서 단지 이름을 뺌. 빼고 나서 뜻 있는 말이 안 남으면 빈 글 */
export function dropNames(t: string, ix: Ix | null | undefined, e: Env): { t: string; no: string[] } {
  const no: string[] = [];
  if (!ix) return { t, no };
  const g = parts(t, { ap: AP0, chips: [] } as unknown as Dlg, e, 3, true);
  const at = g.ps.filter((p) => p.v > 1).map((p) => ({ s: p.i, e: p.j }));
  for (const m of t.matchAll(/[^\s,/&+?!.~"'“”‘’…]+/g)) { const a = m.index!, b = a + m[0].length; if (!at.some((x) => a < x.e && b > x.s) && nameLike(m[0], e, ix)) at.push({ s: a, e: b }); }
  if (!at.length) return { t, no };
  at.sort((a, b) => a.s - b.s).forEach((a) => no.push(t.slice(a.s, a.e)));
  const r = blank(t, at).replace(/\s+/g, " ").trim();
  return { t: r.split(" ").some((w) => w.length > 1 && !known(w) && !FILLER.test(w) && !alts(w).some((y) => known(y) || FILLER.test(y)) && !/^(사는|살|옆|근처|주변|안녕|거주)/.test(w)) ? r : "", no };
}

/** 단지 말이면 다음 단계, 집 찾기로 넘기면 Near, 아니면 null. only: 되묻기에 답하는 중이라 단지를 새로 꺼낸 말만 봄 */
export function aptStep(d0: Dlg, s0: string, e: Env, h: Help, only = false): Step | Near | AskApt | null {
  const s = parkN(s0), d: Dlg = { ...d0, chips: [...d0.chips], todo: [...d0.todo], info: [] }, seen = e.view?.i ?? null, ix = e.ix;
  const r = readSay(s, e.P, d.chips), q = d.ask;
  const out = (x: Step | Near | AskApt | null): Step | Near | AskApt | null => (x && "out" in x ? { d: { ...x.d, ap: { ...x.d.ap, seen } }, out: x.out } : x);
  const fresh = () => { d.ask = null; d.todo = []; d.left = ""; d.plus = 0; };
  const T = (t: string, ...btns: Btn[]): Step => { fresh(); return { d, out: { k: "txt", t, btns } }; };
  /** 정식 이름을 비운 글: 말의 종류는 여기서 봄 */
  const z = noName(s, ix), banned = ASKBAN.test(z), zm = r.amts.length ? veil(s, z, ix) : s;
  if (zm !== s) r.amts = readSay(zm, e.P, d.chips).amts;

  // 1) 되물은 것의 답
  if (q?.k === "apt" && !banned) {
    // '2번 말고 1번'·'대치동 말고 구암동'이면 뒤의 말이 답
    const cut = s.match(/^(.*?)(?:말고|아니고|아니라|빼고|대신에?)(?=\s|$|[?!.,])\s*(.*)$/), sa = cut && /[가-힣A-Za-z0-9]/.test(cut[2]) ? cut[2] : s, za = noName(sa, ix);
    const p = q.ps[q.at], hs = p.hs!, hs4 = hs.slice(0, MAXN), lb = optLabels(hs4, ix!, p.y === "same"), n = ordinal(sa, d, hs4.length);
    // 함께 말한 돈(todo·plus)은 남겨 둠
    const pick = (y: Part) => { d.ask = null; d.left = ""; return out(settle(d, q.op, q.ps.map((x, k) => (k === q.at ? y : x)), e, h, q.x)); };
    if (cut && sa === s) { // '2번 말고'만: 그것을 뺀 나머지에서
      const n0 = ordinal(cut[1], d, hs4.length), m0 = n0 ? hs4.slice(n0 - 1, n0) : atU(cut[1], hs), l = hs.filter((x) => !m0.includes(x));
      if (m0.length && l.length) return pick(l.length === 1 ? { a: l[0], n: l[0].n } : { ...p, hs: l });
    }
    const no = keyOf(root(sa.replace(/[?!.\s]*$/, ""))); // '타워팰리스' → '2차'
    let a = hs[lb.indexOf(s)] ?? (n ? hs4[n - 1] : undefined) ?? (/^\d+$/.test(no) ? hs.find((x) => keyOf(x.n) === keyOf(p.n) + no) : undefined);
    if (!a) {
      // 주소로, 아니면 이름을 더 말한 것
      const m = atU(sa, hs);
      if (m.length && !C_CMP.test(za) && !FIND.test(za)) { if (m.length === 1) a = m[0]; else if (m.length < hs.length) return pick({ ...p, hs: m }); }
    }
    if (a) return pick({ a, n: a.n });
    if (!C_CMP.test(za) && !C_SUM.test(za) && !FIND.test(za) && !r.amts.length) {
      const g = parts(mark(sa, d), d, e, 3);
      if (g.ps.length === 1 && !g.bad.length) return pick(g.ps[0]);
      // 후보에 없는 동('현대' → '압구정동'): 이름과 붙여 다시
      const g2 = sa.length <= 12 ? parts(`${sa.replace(/(이요|요|이야|야)?[?!.\s]*$/, "")} ${p.n}`, d, e, 2) : null;
      if (g2 && g2.ps.length === 1 && !g2.bad.length) return pick(g2.ps[0]);
    }
  }
  if (q?.k === "cw" && !banned) {
    const w = workOf(r, s, e, true);
    if (w) { fresh(); setWork(d, w); return out(h.go(d, e)); }
  }
  const mine = q?.k === "apt" || q?.k === "with" || q?.k === "cw";
  const again = (): Step | null => { // 못 알아들은 답이면 같은 것을 한 번 더
    if (!mine || banned || r.chips.length || r.amts.length || r.bud || r.budQ || r.rm.length || h.other(s, r, d)) return null;
    const o = aptAskOut(q as AptAsk, d, e); return { d, out: o.k === "txt" ? { ...o, t: "잘 못 알아들었어요. " + o.t } : o };
  };

  // 2) 말의 종류와 단지 이름
  const set = d.ap.set, li = d.ap.list, vs = C_VS.test(z), cmpC = vs || C_BEST.test(z), addC = C_ADD.test(z), delC0 = C_DEL.test(z.replace(/(전세금?|보증금|대출금?|빚)[^,.?!]{0,14}?빼(면|고|서|니)/, "")), sumC = C_SUM.test(z), nt = noteOf(z);
  let delC = delC0;
  const strong = cmpC || addC || delC || sumC || banned;
  if (!only && MYHOME.test(s)) return out(T(WHICH, SRCH));
  const isF = (x: Read) => x.chips.some((c) => !["region", "miss", "size", "cm", "place"].includes(c.t)) || x.cheaper;
  /** 묻는 말('신축이야?')은 조건이 아님 */
  const asks = /(신축|대단지|역세권|초품아)\s*(이야|야|인가요?|이에요|예요|임|맞아|맞나|이니|이냐)|가까(워|워요|운가|운가요|운지|울까|울까요|우냐)\s*([?!.~]|$)|가깝(나|니|냐|습|지)/.test(s);
  // 말하는 단지: 비교 중이면 비교한 곳(inC), 아니면 이야기하던 단지나 보고 있는 단지(tgt)
  const nv = newV(d, e), inC = d.goal?.k === "cmp" && set.length > 1 && !(nv && !set.some((x) => same(x, nv))), tgt: AptRef | null = inC ? null : d.goal?.k === "apt" && d.ap.cur ? curOf(d, e) : e.view ?? null;
  // 넣기·번호끼리 비교는 찾은 목록의 번호로 읽음
  const dn: Dlg = li.length && !(delC && inC) && (addC || vs || /(번째?|거|것|단지)도요?(?=\s|[?!.]|$)/.test(s)) ? { ...d, ap: { ...d.ap, nset: false } } : d;
  const sb = blank(s, [...r.amts, ...nt.at]), sp = spanNo(mark(sb, d, s), nums(dn).length), to = destOf(sp.t, e, true), tx = to ? blank(sp.t, [to]) : sp.t, base = s.split("").map((c, i) => (tx[i] === sb[i] ? c : PUA.test(tx[i]) ? " " : tx[i])).join(""), find0 = FIND.test(z) || HOUSE.test(z) || (isF(r) && !asks);
  const g = parts(tx, dn, e, strong || q?.k === "with" ? 2 : 3, find0 && !strong && !OUT.test(s));
  if (sp.say && g.ps.length > 1) d.info.push(sp.say);
  const cut = (ps: Said[]) => blank(base, ps.map((p) => ({ s: p.i, e: p.j })));
  /** 이름을 뺀 나머지(같은 길이) */
  let rest = cut(g.ps), rr = g.ps.length || to ? readSay(rest, e.P, d.chips) : r;
  if (g.ps.length) {
    const u = unread(blank(rest, [...r.amts, ...nt.at]), readSay(blank(rest, [...r.amts, ...nt.at]), e.P), true), f = !vs && (FIND.test(rest) || HOUSE.test(sumC ? noLive(rest) : rest) || (isF(rr) && !asks)), cue = C_WEAK.test(s) || nt.t.length > 0 || r.amts.length > 0 || rr.chips.some((c) => c.t === "size") || /자세|상세|언제|비싸|싸|싼|저렴|전세/.test(rest);
    const whole = !g.bad.length && !nt.at.length && !isF(rr) && !rr.pri.edu && !r.amts.length && !FIND.test(rest) && !HOUSE.test(rest);
    /** 역 이름과 같은 단지 이름 + 근처·살고 있는데: '명덕 근처'는 역으로. '명덕아파트'라고 하거나 이야기하던 단지면 단지 */
    const stn = (p: Said) => p.c === 4 && !/\s|아파트|단지/.test(s.slice(p.i, p.j)) && (BY.test(s.slice(p.j)) || LIVE.test(s.slice(p.j))) && !!spot(p.x, e.P) && ![...set, ...li, d.ap.cur, e.view].some((x) => x && (p.a ? [p.a] : p.hs ?? []).some((y) => same(x, y)));
    /** '공무원인데'·'직장이 삼성인데'는 단지가 아니라 내 이야기 */
    const self = (p: Said) => p.v < 3 && ((SELF.test(p.w) && (W1.has(keyOf(p.x)) || !!spot(p.x, e.P))) || /(직장|회사|근무지|일터)(은|는|이|가)?\s*$/.test(s.slice(0, p.i)));
    /** '어때'뿐인 말에서 이름 조각은 다른 조건·꾸미는 말·못 읽은 말이 없을 때만. 한두 곳뿐인 네 글자부터의 조각('그라시움')은 그대로 */
    const bit = (p: Said) => cmpC || addC || delC || banned || (!desc(s) && ((!f && !u) || ((p.hs?.length ?? 1) < 3 && keyOf(p.x).length > 3)));
    /** 보통 낱말과 같은 이름은 말한 지역에 그 단지가 있을 때만('김포 리버뷰 아파트 어때'의 리버뷰는 단지가 아님) */
    const li0 = rr.chips.flatMap((c) => (c.t === "region" ? c.li : [])), far = (p: Said) => p.c === 4 && W1.has(keyOf(p.x)) && li0.length > 0 && !(p.a ? [p.a] : p.hs ?? []).some((x) => li0.includes(x.li));
    const line = (p: Said) => /(^|\s)라인(\s|$)/.test(p.x) && /선\s*$/.test(s.slice(0, p.i)); // '9호선 라인'은 노선
    const ok = (p: Said) => !stn(p) && !self(p) && !far(p) && !line(p) && (p.v === 3 || whole || (p.v === 2 && (!f || sumC || ((NEAR.test(s.slice(p.j)) || NOTIT.test(s.slice(p.j)) || LIVE.test(s.slice(p.j)) || /보다$/.test(p.w)) && (p.hs?.length ?? 1) <= MAXN)))
      || (p.v === 1 && (p.c === 4 && W1.has(keyOf(p.x)) ? strong && !f && !u : (strong && bit(p)) || q?.k === "with" || (p.c === 3 && cue && !f))));
    if (!g.ps.every(ok)) {
      // 이름으로 보지 않은 말은 못 찾은 말로 되돌림
      const no = g.ps.filter((p) => !ok(p)); g.seq = g.seq.map((x) => (typeof x !== "string" && no.includes(x) ? x.w : x)); g.bad.push(...no.map((p) => p.w)); g.ps = g.ps.filter(ok);
      rest = cut(g.ps); rr = g.ps.length || to ? readSay(rest, e.P, d.chips) : r;
    }
  }
  // 상표 + 역 이름뿐('힐스테이트 판교역')이거나 '힐스테이트 강남까지 몇 분'이면 그 상표 단지 가운데서
  if (!g.ps.length && ix && !strong && !find0 && !r.amts.length && r.chips.some((c) => c.t === "miss" && c.v === "브랜드") && !r.left && ((r.chips.length === 2 && r.chips.some((c) => c.t === "place")) || (to && /걸려|걸리|몇\s*분|멀/.test(s)))) {
    const g2 = parts(tx, dn, e, 2).ps.filter((p) => BRAND.has(keyOf(p.x)));
    if (g2.length === 1) { g.ps = g2; g.bad = []; rest = cut(g2); rr = readSay(rest, e.P, d.chips); }
  }
  // '강남까지 몇 분'·'강남 얼마나 걸려'의 강남은 지역이 아니라 가려는 곳
  const dst = to ?? (g.ps.length || inC || tgt ? destOf(blank(rest, r.amts), e, false) : null);
  if (dst && !to) { rest = blank(rest, [dst]); rr = readSay(rest, e.P, d.chips); }
  if (g.ps.length || inC || tgt) for (const m of rest.matchAll(FLOOR)) { nt.at.push({ s: m.index!, e: m.index! + m[0].length }); if (!nt.t.includes(FLOOR_T)) nt.t.push(FLOOR_T); }
  // '힐스테이트 광명'처럼 뒤에 말한 구·시로도 좁힘
  const rg = rr.chips.flatMap((c) => (c.t === "region" ? c.li : []));
  if (rg.length) for (const p of g.ps) if (p.hs) { const m = p.hs.filter((x) => rg.includes(x.li)); if (m.length) { p.hs = m; if (m.length === 1) { p.a = m[0]; p.n = m[0].n; } } }

  // 3) 단지의 전세 위험 신호·보증보험·규제지역. 청약·정책대출처럼 단지와 상관없는 말은 여기서 끝
  const jeo0 = d.goal?.k === "apt" && d.goal.jeo ? d.goal : null, one1 = r.amts.length === 1 && !r.amts[0].d && r.amts[0].v >= 1000 ? r.amts[0].v : null;
  const rk = askTo(s, r.amts) ?? (jeo0 && !banned && one1 && !g.ps.length && DEP2.test(s) ? { to: "jeo" as const, dep: one1 } : jeo0 && !banned && g.ps.length === 1 && !r.amts.length && ALSO.test(blank(rest, []).replace(/\s+/g, " ").trim()) ? { to: "jeo" as const, dep: jeo0.dep ?? null } : null);
  if (rk || OUT.test(s)) {
    if (!rk || (only && !g.ps.length)) return null;
    const sz = rr.chips.find((c) => c.t === "size") as { v: string } | undefined, x: Ex = { to: rk.to, dep: rk.dep, ak: areaK(s), ...(sz && sz.v !== "all" ? { size: sz.v as BandK } : {}) };
    const as = g.ps.length ? null : rg.length || (rk.to === "reg" && regAll(s)) ? [] : d.goal?.k === "cmp" && set.length > 1 && !nv ? set : [curApt(d, e, false)].filter((a): a is AptRef => !!a);
    if (as && !as.length) return null;
    fresh();
    if (rk.to === "hug") return { ask: as ? (as.length === 1 ? as[0] : null) : g.ps.length === 1 ? g.ps[0].a ?? null : null };
    return out(as ? goOut(d, as, x, e, h) : settle(d, "go", g.ps, e, h, x));
  }

  // '○○보다'·'○○하고'처럼 이름 하나에 붙은 끝말
  const p1 = g.ps.length === 1 ? g.ps[0] : null, tl = p1 ? tailOf(p1, s) : "", than = /^보다/.test(tl);
  // '○○보다 싼 곳': 같은 구·시에서 그 단지 대표가보다 싼 곳. 더 비싼 곳은 아직 못 찾음
  if (p1 && than && !vs && !addC && !delC && !banned && (FIND.test(rest) || HOUSE.test(rest) || isF(rr) || /(단지|아파트|매물|거|것)(?=[은이을도\s?!.]|$)/.test(rest))) {
    const m = rest.match(CHEAP);
    if (m) { fresh(); return out(settle(d, "near", [p1], e, h, { rest: blank(rest, [{ s: m.index! + m[1].length, e: m.index! + m[0].length }]), than: true })); }
    if (/비싼|비싸고/.test(rest)) { fresh(); return out(settle(d, "sum", [p1], e, h, { note: ["더 비싼 단지 찾기는 아직 없어요"] })); }
  }

  // 'A 대신 B'·'A 말고 B'·'A 빼고 B 넣어줘'·'A를 B로 바꿔줘': off 빼는 단지, on 새로 말한 단지
  const off: Said[] = [], inS = (p: Said) => !!p.a && set.some((x) => same(x, p.a!)), swapV = /바꿔|바꾸|교체/.test(z);
  if (g.ps.length > 1 && !banned) {
    const ps = [...g.ps].sort((a, b) => a.i - b.i);
    for (let k = ps.length - 1, y = false; k >= 0; k--) { y = OFF.test(s.slice(ps[k].j)) || (y && /^[\s,·/&+]*$/.test(tx.slice(ps[k].j, ps[k + 1].i))); if (y) off.push(ps[k]); }
    if (!off.length && inC && swapV) off.push(...ps.filter(inS));
  }
  const on = g.ps.filter((p) => !off.includes(p)), swap2 = inC && !only && off.length > 0 && on.some((p) => !inS(p)) && !isF(rr) && !r.amts.length && !/찾|추천|근처|주변|인근|비슷한|이내|미만/.test(rest);

  // 4) 그 단지 근처 찾기 · 그 단지를 빼고 찾기
  const huntQ = FIND.test(z) || /옆|처럼|가까|만큼\s|급(으로|의)?(\s|$)/.test(z), fac = FAC.test(rest) && !HUNT.test(rest) && !isF({ ...rr, chips: rr.chips.filter((c) => c.t !== "stn" && c.t !== "sch" && c.t !== "aca") }) && !r.amts.length;
  if (g.ps.length && !vs && !addC && !banned && huntQ) {
    const p = g.ps.find((x) => NEAR.test(s.slice(x.j)));
    if (p && !fac) { fresh(); const m = s.slice(p.j).match(NEAR)!; return out(settle(d, "near", [p], e, h, { rest: blank(cut(g.ps), [{ s: p.j, e: p.j + m[0].length + (/^(에서|에|의|한|운|은)(?=\s|$)/.exec(s.slice(p.j + m[0].length))?.[0].length ?? 0) }]) })); }
  }
  if (g.ps.length && !vs && !addC && !banned && !swap2) {
    const no = g.ps.filter((x) => ((NOTIT.test(s.slice(x.j)) || off.includes(x)) && !(delC && (PUA.test(x.w) || set.some((y) => x.a && same(x.a, y))))) || ((LIVE.test(s.slice(x.j)) || SOLDQ.test(s.slice(x.j))) && (FIND.test(rest) || HOUSE.test(rest) || isF(rr))) || (SELF.test(x.w) && (FIND.test(rest) || HUNTP.test(rest) || (isF(rr) && !asks))));
    // '○○에 살고 있는데 근처 신축': 그 단지의 구·시에서
    if (no.length === 1 && g.ps.length === 1 && ((LIVE.test(s.slice(no[0].j)) && /근처|주변|인근|부근/.test(rest)) || (SELF.test(no[0].w) && HUNTP.test(rest) && !isF(rr))) && !fac && !rg.length && !rr.sido && !rr.amb && !rr.chips.some((c) => c.t === "place")) { fresh(); return out(settle(d, "near", no, e, h, { rest: rest.replace(LIVE1, (m) => " ".repeat(m.length)) })); }
    if (no.length === g.ps.length) {
      const t = blank(base, no.map((p) => ({ s: p.k, e: p.j }))).replace(/말고|제외하고|제외한|빼고|아닌|대신(에|해서)?/, ""); // '대치 은마 말고'면 대치는 남김
      return /[가-힣A-Za-z0-9]/.test(t) ? { near: null, rest: t } : out(T("그럼 어느 단지를 볼까요? 이름이나 조건을 말해 주세요.", SRCH));
    }
    if (no.length) { g.ps = g.ps.filter((x) => !no.includes(x)); if (g.ps.every((x) => !OFF.test(s.slice(x.j)))) delC = false; }
  }
  if (!g.ps.length && !only && !cmpC && !addC && !delC && !banned && BARE.test(s)) {
    const a = tgt ?? (inC && set.every((x) => x.li === set[0].li) ? set[0] : e.view ?? null); // 비교한 단지가 모두 같은 구·시면 그곳
    if (a) {
      fresh();
      if (!fac) return { near: a, rest: s };
      return out(settle(d, "sum", [{ a, n: a.n }], e, h));
    }
  }

  const grp = /(둘|셋|넷|이|그|저|두\s*곳|세\s*곳|이것들|단지들|아파트들)\s*(다\s*)?중|둘\s*(다|이|을)?(\s|$)|셋\s*(다|이|을)?(\s|$)|(두|세|네)\s*(곳|단지|아파트)(\s|을|를|은|이|만|$)/.test(s);
  const mo = moneyIn(r.amts, s), mon = !r.amts.length || (mo.own.length === r.amts.length);
  const filt = isF(rr) || (r.amts.length > 0 && !mon);
  /** 단지와 함께 말한 것을 읽음: 돈·면적·직장·생애최초, 답에 붙일 줄 */
  const extra = (one: boolean, used = false): Ex => {
    const x: Ex = {}, sz = rr.chips.find((c) => c.t === "size") as { v: string } | undefined, w = (dst ? { ...dst, t: "cm" } : rr.chips.find((c) => (c.t === "cm" || c.t === "place") && c.n)) as (Wk & { t: string }) | undefined, wk = !!w && (w.t === "cm" || /걸려|걸리|출퇴근|출근|통근|직장|회사|까지|다니|다녀|멀/.test(rest));
    if (mo.own.length) { const c0 = d.chips, g0 = d.goal; d.chips = []; d.goal = null; h.take(d, mo.own, s, e, { ...r, chips: [] }); d.chips = c0; d.goal = g0; x.m = true; }
    if ((g.ps.length ? rr : r).bud || (one && !mo.loan && (/대출|상환/.test(rest) || (!nt.t.length && PAYQ.test(rest))))) x.m = true;
    if (mo.unk) d.todo.push({ k: "amt", v: mo.unk.v, ...(mo.unk.m ? { m: true } : {}) });
    if (mo.p && one) x.p = mo.p;
    const f1 = g.ps.length ? rr.first : r.first; if (f1 != null) d.first = f1; // '첫 집 어때'(목록 첫 번째)는 생애최초가 아님
    if (sz && sz.v !== "all") x.size = sz.v as BandK;
    if (wk) setWork(d, { n: w!.n, lat: w!.lat, lng: w!.lng });
    const f = focOf(blank(rest, [...r.amts, ...nt.at])); if (f) x.foc = f;
    const note = [...nt.t, ...(mo.loan ? [h.loan(mo.loan, e)] : [])];
    if (rr.workMiss) d.info.push(`'${rr.workMiss}'의 위치를 찾지 못했어요`);
    if (note.length) x.note = note; else { const t = blank(rest, [...r.amts, ...[...rest.matchAll(PARKQ)].map((m) => ({ s: m.index!, e: m.index! + m[0].length }))]), u = unread(t, readSay(t, e.P), wk || used); if (u) d.info.push(`못 읽은 말: ${u}`); }
    return x;
  };

  if (swap2) {
    const no = off.filter((p) => !inS(p));
    fresh();
    if (no.length) d.info.push(`${no.map((p) => p.n).join("·")}${josa(no[no.length - 1].n, "은", "는")} 비교에 없어요`);
    d.ap = { ...d.ap, set: set.filter((x) => !off.some((p) => p.a && same(p.a, x))) };
    return out(settle(d, "add", on, e, h, { ...extra(false), foc: undefined }));
  }
  if (!inC && vs && off.length && on.length && !delC) g.ps = on; // '철산한신 말고 은마랑 고덕그라시움 비교'
  // '다시 보여줘': 앞의 요약·비교를 한 번 더
  if (!only && !q && !g.ps.length && (d.goal?.k === "apt" ? d.ap.cur : d.goal?.k === "cmp" && set.length > 1) && /^(다시|한\s*번\s*더|또)\s*(한\s*번\s*)?(좀\s*)?(보여|알려|말해|설명|요약|비교)[가-힣]*(\s*(줘|주세요|봐))?[\s.!?~]*$/.test(s)) { fresh(); return out(h.go(d, e)); }

  // '2번 빼고 비교': 함께 말한 단지끼리, 없으면 찾은 목록의 나머지로
  if (vs && delC && !inC && !only && li.length > 1 && g.ps.length && !g.bad.length && !g.none) {
    const ps = [...g.ps].sort((a, b) => a.i - b.i), no: Said[] = [];
    for (let k = ps.length - 1, on = false; k >= 0; k--) { on = NOTIT.test(s.slice(ps[k].j)) || (on && /^[\s,·/&+]*$/.test(tx.slice(ps[k].j, ps[k + 1].i))); if (on) no.push(ps[k]); }
    if (no.length && no.every((p) => p.a && li.some((x) => same(x, p.a!)))) {
      const keep = ps.filter((p) => !no.includes(p)), ls = li.map((a, k) => ({ a, n: a.n, k: k + 1 })).filter((x) => !no.some((p) => same(p.a!, x.a))), use = ls.slice(0, MAXN), foc = focOf(rest);
      fresh();
      if (!keep.length && ls.length > MAXN) d.info.push(`${use.map((x) => x.k).join("·")}번만 비교했어요`);
      return out(settle(d, "cmp", keep.length ? keep : use, e, h, foc ? { foc } : {}));
    }
  }
  // 5) 비교에서 빼기
  const which = (as: AptRef[]) => { const nm = sideNames(set); return out(T("어느 단지를 뺄까요?", ...as.map((a) => { const k = set.indexOf(a); return { t: nm[k], say: `${/번\)$/.test(nm[k]) ? `${k + 1}번` : nm[k]} 빼줘` }; }))); };
  if (delC && set.length && !only) {
    const wd = keyOf(s.replace(/(를|을|은|는|이|가)?\s*(비교에서|목록에서)?\s*(빼|제외|지워|지우|삭제).*$/, "")), n = ordinal(s, d, set.length);
    const inSet = (a: AptRef) => wd.length > 1 && (keyOf(a.n) === wd || keyOf(a.n).includes(wd));
    // 남길 곳: '철산한신만 남기고 다 빼줘' · '1번 빼고 2번만 보여줘'
    const left = g.ps.length && g.ps.every(inS) && /만\s*(남기|남겨|놔\s*[두둬])/.test(s) ? g.ps : off.length && on.length && on.every(inS) ? on : null;
    const ex = left ? set.filter((x) => !left.some((p) => same(x, p.a!))) : g.ps.flatMap((p) => (p.a && set.some((x) => same(x, p.a!)) ? [p.a] : [])), nm0 = set.filter(inSet), m = ex.length ? ex : nm0.length || !inC || g.ps.length || r.chips.some((c) => c.t !== "miss") || r.amts.length || FIND.test(z) ? nm0 : atU(s.replace(/\s*(빼|제외|지워|지우|삭제).*$/, ""), set), hit = m.length ? m : n && (!li.length || d.ap.nset) && set[n - 1] ? [set[n - 1]] : [];
    if (hit.length > 1 && !ex.length) return which(hit);
    if (left && !ex.length) { fresh(); return out(h.go(d, e)); }
    if (left?.length === 1 && !vs) { fresh(); return out(settle(d, "sum", left, e, h, extra(true))); }
    if (hit.length) {
      fresh(); d.ap = { ...d.ap, set: set.filter((x) => !hit.some((y) => same(x, y))) };
      if (d.ap.set.length < 2) { d.goal = { k: "cmp" }; return out(needMore(d, e)); }
      d.goal = { k: "cmp", foc: d.goal?.k === "cmp" ? d.goal.foc : undefined };
      return out(h.go(d, e));
    }
  }
  if (delC && !set.length && !only && g.ps.some((p) => PUA.test(p.w))) return out(T("목록에서 한 곳만 빼지는 못해요. 조건을 바꿔 말해 주세요."));
  if (delC && g.ps.length && !r.rm.length) return out(T(`${g.ps[0].n}${josa(g.ps[0].n, "은", "는")} 비교에 없어요.`));
  if (delC && set.length && !only && d.goal?.k === "cmp" && /^(비교|다|전부|모두|싹|(둘|셋|넷)\s*다)(는|을|를)?\s*(다\s*)?(목록\s*)?(지워|지우|빼|삭제|없애)/.test(s)) { fresh(); d.ap = { ...d.ap, set: [] }; d.goal = null; return out(T("비교를 비웠어요.")); }
  if (delC && inC && !only && !g.ps.length && !r.rm.length && !r.amts.length && (!focOf(s) || /[은운한싼먼큰된]\s*(거|것|데|곳)/.test(s)) && s.split(/[\s,.?!~]+/).every((w) => !w || known(w) || C_DEL.test(w) || /^(하나|먼|큰|작은|오래된|데|넣은|추가한|비교한|좀)[만은는을를도]?$/.test(w))) return which(set); // '그거 빼줘'·'하나 빼줘'
  if (delC) return null;

  // 6) 권유·전망
  if (banned || (/(살|사)(까|는\s*게)|(어디|어느|뭐|뭘)\S*\s*(더\s*)?(나아|나은|낫|나을|좋아|좋을|좋은)/.test(z) && !FIND.test(z))) {
    const f = /나아|나은|낫|나을|좋/.test(s) ? focOf(rest) : undefined;
    if (f && !g.ps.length && set.length > 1 && !banned) { fresh(); d.goal = { k: "cmp", foc: f }; return out(h.go(d, e)); }
    if (g.ps.length) { fresh(); return out(settle(d, "ban", g.ps, e, h)); }
    if (!g.none && !(grp && set.length < 2)) {
      if (set.length > 1 && (d.goal?.k === "cmp" || cmpC)) { fresh(); return out(ban(d)); }
      if (d.ap.cur && d.goal?.k === "apt") { fresh(); return out(ban(d)); }
    }
    if (banned) return null;
  }

  // 7) 무엇을 가리키는지 없음(말한 직장은 기억해 둠)
  if (g.none && !g.ps.some((p) => p.hs) && (strong || g.none === "n" || (!FIND.test(s) && (C_WEAK.test(s) || focOf(rest) || nt.t.length)))) {
    if (g.none === "c" && set.length > 1) return out(T("어느 단지예요?", ...sideNames(set).map((n, k) => ({ t: n, say: `${/번\)$/.test(n) ? `${k + 1}번` : n} 어때?` }))));
    if (g.none === "n") { const n = nums(dn).length; return out(T(n ? `번호는 ${n}번까지 있어요.` : NOLIST, ...(n ? [] : [SRCH]))); }
    const w = dst ? { n: dst.n, lat: dst.lat, lng: dst.lng } : /걸려|걸리|까지|출퇴근|출근/.test(s) ? workOf(rr, rest, e) : null; if (w) setWork(d, w);
    return out(T(WHICH, SRCH));
  }

  // 8) 목록 전체 비교 · 그 가운데 '제일 싼 거'
  if (!only && !g.ps.length && !filt && !r.amts.length && !rg.length && !r.sido && !r.amb) {
    const sup = /찾|추천/.test(s) ? null : s.match(SUPER), all = ALLCMP.test(s), inCmp = d.goal?.k === "cmp" && set.length > 1;
    if (sup || all) {
      // 함께 말한 항목이 먼저('세대수 제일 많은 거'), 없으면 꾸미는 말로
      const foc: Foc | undefined = sup ? focOf(s.replace(sup[0], " ")) ?? (/싼|싸|저렴|높|낮|비싼/.test(sup[2]) ? "price" : /가까/.test(sup[2]) ? "stn" : /짧|빠/.test(sup[2]) ? "cm" : /새|신축|오래/.test(sup[2]) ? "age" : undefined) : undefined;
      if (inCmp && (sup || (d.goal as AptGoal).foc || /전체\s*비교/.test(s))) { fresh(); d.goal = { k: "cmp", ...(foc ? { foc } : {}) }; return out(h.go(d, e)); }
      if (li.length > 1) { fresh(); if (li.length > MAXN) d.info.push(`1~${MAXN}번만 비교했어요`); return out(settle(d, "cmp", li.slice(0, MAXN).map((a) => ({ a, n: a.n })), e, h, foc ? { foc } : {})); }
      if (set.length > 1) { fresh(); d.goal = { k: "cmp", ...(foc ? { foc } : {}) }; return out(h.go(d, e)); }
      if (all || /거|것|건|게|단지/.test(sup![3])) return out(T(NOLIST, SRCH));
      return null;
    }
    // '이 중에 뭐가 좋아?': 찾은 목록을 비교(낫다는 말은 하지 않음)
    if (!inC && !d.ap.nset && li.length > 1 && WHICHQ.test(s) && (grp || !unread(blank(rest, nt.at), rr, false)) && !g.bad.length && !HOUSE.test(s) && !/찾|추천|신도시|동네|지역/.test(s)) {
      const foc = focOf(rest);
      fresh(); if (li.length > MAXN) d.info.push(`1~${MAXN}번만 비교했어요`);
      return out(settle(d, "cmp", li.slice(0, MAXN).map((a) => ({ a, n: a.n })), e, h, foc ? { foc } : { ban: true }));
    }
  }

  // '○○보다 싸?'·'○○하고': 이야기하던 단지(들)와 비교. 같은 단지면 요약
  if (p1 && !only && !cmpC && !addC && !delC && !banned && !r.amts.length && !rg.length && !FIND.test(rest) && !HOUSE.test(rest) && (inC || (tgt && !(p1.a && same(p1.a, tgt)))) && (than || (/^(이랑|랑|하고|와|과)(은|는|도|요)?$/.test(tl) && !filt))) {
    fresh();
    const foc = focOf(rest), x: Ex = { ...extra(false), foc, ban: /나아|나은|낫|나을|좋/.test(rest) && !foc };
    if (inC && p1.a && set.some((y) => same(y, p1.a!))) { d.goal = { k: "cmp", ...(foc ? { foc } : {}), ...(x.ban ? { ban: true } : {}) }; return out(h.go(d, e)); }
    return out(settle(d, inC ? "add" : "cmp", inC ? [p1] : [{ a: tgt!, n: tgt!.n }, p1], e, h, x));
  }

  // 9) 비교·넣기
  const top = s.match(/(상위|위|위에서|앞)\s*(\d|두|세|네)\s*(곳|개|단지)|(\d|두|세|네)\s*(곳|개)\s*(다\s*)?비교/);
  if (!only || g.ps.length) {
    if (q?.k === "with" && g.ps.length && !filt) { fresh(); return out(settle(d, "add", g.ps, e, h, { ...extra(false), foc: undefined })); }
    const swap = !addC && g.ps.length > 0 && set.length > 1 && /바꿔|바꾸|교체/.test(s);
    // 비교 중 '고덕그라시움도'
    const lp = g.ps[g.ps.length - 1], also = d.goal?.k === "cmp" && set.length > 1 && !!lp && !g.bad.length && /도요?$/.test(lp.w) && (PUA.test(lp.w) || lp.w.replace(/요$/, "").endsWith(lp.x.split(" ").pop()! + "도"));
    if (addC && vs && !g.ps.length && !g.bad.length && tgt && !filt && !r.amts.length) { fresh(); return out(settle(d, "add", [{ a: tgt, n: tgt.n }], e, h)); } // '비교에 넣어줘'
    if ((addC || swap || also) && g.ps.length && !filt) { fresh(); if (swap) d.info.push("뺄 단지가 있으면 '○○ 빼줘'라고 말해 주세요"); if (!set.length && d.ap.cur && g.ps.length === 1 && g.ps[0].a && same(g.ps[0].a, d.ap.cur)) d.ap = { ...d.ap, cur: null }; return out(settle(d, "add", g.ps, e, h, { ...extra(false), foc: undefined })); }
    if (cmpC || (grp && set.length > 1 && focOf(rest))) {
      const foc = focOf(rest) ?? (dst ? "cm" as Foc : undefined);
      if (g.ps.length && g.seq.some((x) => typeof x === "string")) { // 하나는 찾고 하나는 못 찾음
        const o: Said[] = [];
        for (const x of g.seq) { if (typeof x !== "string") { if (g.ps.includes(x)) o.push(x); continue; } const m = notFound([x], e, d); if (m && "t" in m) return out(T(m.t, SRCH)); if (m) o.push(...(m.ps as Said[])); }
        g.ps = o;
      }
      if (g.ps.length >= 2) { fresh(); return out(settle(d, "cmp", g.ps, e, h, { ...extra(false), foc })); }
      if (g.ps.length === 1) { fresh(); const c = d.ap.set.length > 1 ? null : curOf(d, e); if (c) d.ap = { ...d.ap, cur: c }; return out(settle(d, d.ap.set.length > 1 || c ? "add" : "cmp", g.ps, e, h, { ...extra(false), foc: undefined })); }
      if (top && li.length > 1 && !(set.length > 1 && !/상위|위|앞/.test(s))) { const n = +(top[2] ?? top[4]) || NTH[top[2] ?? top[4]]; fresh(); return out(settle(d, "cmp", li.slice(0, n).map((a) => ({ a, n: a.n })), e, h)); }
      const miss = (foc && set.length > 1) || !vs ? null : notFound(g.bad, e, d);
      if (miss) { fresh(); return out("ps" in miss ? settle(d, set.length > 1 ? "add" : "cmp", miss.ps, e, h) : T(miss.t, SRCH)); }
      if (set.length > 1) { fresh(); d.goal = { k: "cmp", ...(foc ? { foc } : {}), ...(foc === "money" ? { m: true } : {}) }; return out(h.go(d, e)); }
      if (!vs) return grp && focOf(rest) && !filt ? out(T("어느 단지들인지 이름을 말해 주세요.", FAV)) : null; // '신도시 어디가 좋아'
      if (r.chips.some((c) => c.t === "region")) return out(T("비교는 단지끼리, 구·시끼리 돼요. 이름을 두 곳 이상 말해 주세요.", FAV));
      if (!filt && !FIND.test(s) && (ix || !g.bad.length)) { fresh(); const c = curOf(d, e); if (c) d.ap = { ...d.ap, set: [c] }; return out(needMore(d, e)); }
    }
    if (grp && set.length < 2 && focOf(rest) && !filt && !g.ps.length) return out(T("어느 단지들인지 이름을 말해 주세요.", FAV));
  }
  // 10) 비교 중이거나 이야기 중·보고 있는 단지에 대해 항목 하나('출퇴근 차이', '학교는?', '대출은?', '가격으로 보면')
  const plain = !g.ps.length && !r.cmV && !rg.length && !r.chips.some((c) => (c.t === "cm" || c.t === "place") && c.n) && !/바꾸|바꿔|넣기|얼마까지|어디까지|최대/.test(s) && !FIND.test(s) && s.length <= 20;
  const shut = (g0: AptGoal) => { fresh(); d.goal = g0; return out(h.go(d, e)); };
  /** 보고 있는 단지로도 요약(고른 면적은 그대로) */
  const sum = (x: Ex) => { fresh(); return out(settle(d, "sum", [{ a: tgt!, n: tgt!.n }], e, h, x)); };
  // '강남까지는?'
  if (!only && dst && !g.ps.length && (inC || tgt) && !r.cmV && !isF(r) && !r.amts.length && !FIND.test(s) && !HOUSE.test(s) && !unread(blank(rest, nt.at), readSay(blank(rest, nt.at), e.P), false)) {
    setWork(d, { n: dst.n, lat: dst.lat, lng: dst.lng });
    return inC ? shut({ k: "cmp", foc: "cm" }) : sum({});
  }
  // 보고만 있을 때는 짧은 질문일 때만: 모르는 말이 섞였거나 '내 예산으로'·'요즘 집값'처럼 집 찾기·시세 말이면 그대로
  const sz1 = r.chips.find((c) => c.t === "size") as { v: string } | undefined;
  const brief = d.goal?.k === "apt" || ((!sz1 || /얼마|시세|가격|실거래|전세|살\s*수/.test(s)) && !((r.bud || r.budQ) && !/살\s*수|가능|돼|되[나니는지]|필요|얼마/.test(s)) && !/(요즘|요새)(?!.*얼마)|분위기|흐름|신도시|우선|중요|위주/.test(s) && !unread(blank(s, nt.at), readSay(blank(s, nt.at), e.P), true));
  const other = r.cmD || /관심\s*단지|찜|새\s*거래/.test(s);
  if (!only && plain && !other && !r.amts.length && (!isF(r) || asks) && !/곳|집(?!값)/.test(s) && (inC ? !/단지로/.test(s) : tgt && brief && !HUNTN.test(s))) {
    if (/(^|\s)(평수|면적|평형|크기|몇\s*평)/.test(s) && !r.chips.some((c) => c.t === "size")) {
      if (!inC) { d.goal = { k: "apt" }; d.ap = { ...d.ap, cur: tgt }; }
      return out(T("어느 면적으로 볼까요?", { t: "59㎡형", say: "59㎡로 보면?" }, { t: "84㎡형", say: "84㎡로 보면?" }, { t: "대형", say: "대형으로 보면?" }));
    }
    const f = nt.t.length ? undefined : itemOf(s);
    // 집값 계산을 하던 중의 돈 말은 그 계산으로
    if (f && !(f === "money" && d.goal?.k === "money" && h.other(s, r, d))) { if (inC) { if (sz1) setSize(d, r); return shut({ k: "cmp", foc: f, ...(f === "money" ? { m: true } : {}) }); } return sum({ ...(f === "money" ? { m: true } : f === "cm" ? { w: true } : { foc: f }), ...(sz1 && sz1.v !== "all" ? { size: sz1.v as BandK } : {}) }); }
    if (tgt && /^(더\s*|좀\s*)?(자세|상세)/.test(s)) return out(T("자세한 내용은 단지 상세 보기에 있어요.", DTL(tgt)));
    if (tgt && sumC && !nt.t.length && !g.bad.length) return sum({});
  }
  // '10억 넘어?': 말한 집값을 대표가와 견줌
  if (!only && tgt && d.goal?.k !== "apt" && !g.ps.length && mo.p && r.amts.length === 1 && ISP.test(s.slice(r.amts[0].e)) && !rg.length && !r.sido && !FIND.test(s) && !HOUSE.test(s) && !HUNTN.test(s)) return sum(extra(true));
  // '매물 있어?'·'재건축은?': 이야기하던 단지에 대해 한 줄로
  if (!only && nt.t.length && plain && (inC || brief) && !r.amts.length && (!isF(r) || asks) && !/곳|집(?!값)/.test(s) && !unread(blank(s, nt.at), readSay(blank(s, nt.at), e.P), false)) {
    const as = inC ? set : tgt ? [tgt] : [];
    if (as.length) return out(T(nt.t.join(". ") + ".", ...as.map((a, k) => DTL({ ...a, n: sideNames(as)[k] }, as.length > 1))));
  }

  // 11) 요약
  if (g.ps.length && !(only && !sumC && !g.ps.some((p) => p.a || p.v === 3))) {
    fresh();
    if (g.ps.length > 1) return out(settle(d, "cmp", g.ps, e, h, { ...extra(false), foc: dst ? "cm" : undefined }));
    return out(settle(d, "sum", g.ps, e, h, extra(true)));
  }
  if (sumC && !g.ps.length && !only && !filt) {
    const dg = ix && g.bad.length === 1 && !r.chips.length && !desc(s) ? inDong(g.bad[0].split(" ").map((w) => w.replace(/(은|는|이|가)$/, "")).join(" "), ix) : [];
    if (dg.length) { fresh(); return out(settle(d, "sum", [{ n: g.bad[0].replace(/(은|는|이|가)$/, ""), hs: dg, y: "dong" }], e, h)); }
    const miss = desc(s) || HOUSE.test(noLive(rest)) || FIND.test(rest) ? null : notFound(g.bad, e, d);
    if (miss) { fresh(); return out("ps" in miss ? settle(d, "sum", miss.ps, e, h) : T(miss.t, SRCH)); }
  }

  // 12) 이어서 바꾸기: 면적·돈·직장·말한 집값. 답을 준 뒤 다른 단지를 새로 열었으면(nw) 그 단지로
  const nw = nv && tgt && same(nv, tgt) && !(d.goal?.k === "apt" && d.ap.cur && same(d.ap.cur, nv)) ? nv : null;
  if (!only && (d.goal?.k === "apt" || d.goal?.k === "cmp") && !g.ps.length && !FIND.test(z) && (nw || (d.goal.k === "cmp" ? set.length > 1 : d.ap.cur))) {
    const { note: _n, p: _p, ...was } = d.goal;
    if (/내\s*돈\s*(넣기|넣어|으로\s*계산)/.test(s)) return shut({ ...was, m: true, foc: undefined });
    if (/직장\s*(넣기|넣어)/.test(s)) return shut({ ...was, w: true, foc: undefined });
    const w = workOf(r, s, e), sz = r.chips.some((c) => c.t === "size"), more = r.chips.filter((c) => !["size", "cm", "place", "pmax"].includes(c.t));
    if (!more.length && !r.rm.length && !r.cmV && !r.left.split(" ").filter((x) => x && !known(x) && !/^(보면|보여|넣기|계산)/.test(x)).length && !r.cheaper && !r.workMiss && !mo.loan && !(mo.p && was.k === "cmp" && !nw) && !/집(?!값)|곳/.test(s) && (sz || w || r.amts.length || r.first != null)) {
      fresh();
      if (w) setWork(d, w);
      if (nw) return out(settle(d, "sum", [{ a: nw, n: nw.n }], e, h, extra(true, !!w)));
      if (sz) setSize(d, r);
      const x = extra(true, !!w);
      d.goal = { ...was, foc: undefined, ban: undefined, ...(x.m ? { m: true } : {}), ...(x.p ? { p: x.p } : {}), ...(x.note ? { note: x.note } : {}) };
      return out(h.go(d, e));
    }
    if (r.workMiss && !more.length && /바꾸|바꿔|이면/.test(s)) { fresh(); d.info.push(`'${r.workMiss}'의 위치를 찾지 못했어요`); d.goal = { ...was, w: true }; const k: AptAsk = { k: "cw" }; d.ask = k; const o = aptAskOut(k, d, e); d.info = []; return out({ d, out: o }); }
  }
  if (!only && !mine && !g.ps.length) { const m = s0.match(/^(.*?(?:^|\s))이(\s*(?:집|아파트))(.*)$/); if (m && SELLW.test(m[3]) && !SOLD.test(m[3])) return { near: null, rest: `${m[1]}우리${m[2]}${m[3]}` }; }
  return out(again());
}

/** 이름 바로 뒤에 붙은 말('광명푸르지오보다' → '보다'). '아파트보다'도 */
function tailOf(p: Said, s: string): string {
  const a = PUA.test(p.w) ? p.w.replace(PUAS, "") : p.w.split(" ").pop()!.slice(p.x.split(" ").pop()!.length);
  return a.replace(/^아파트/, "") || (s.slice(p.j).match(/^\s*(?:아파트|단지)(보다|이랑|랑|하고|와|과)(?=[\s?!.,]|$)/)?.[1] ?? "");
}
/** 못 찾은 이름: 비슷한 이름이 있으면 후보로, 이름처럼 보이면 못 찾았다고 말함 */
function notFound(bad: string[], e: Env, d: Dlg): { ps: Part[] } | { t: string } | null {
  if (!e.ix || !bad.length) return null;
  const ps: Part[] = [];
  let no = "";
  for (const b of bad) {
    const r = readSay(b, e.P);
    if (!r.left && !r.chips.some((c) => c.t === "miss" && c.v === "브랜드")) return null; // 집 조건·지역
    const n = b.split(/\s+/).map((w, k, a) => (k === a.length - 1 ? w.replace(TAIL, "") || w : w)).join(" ");
    if (keyOf(n.split(" ").filter((w, _k, a) => !(a.length > 1 && placeWord(w, e)) && !(homeWord(w) && !/\d/.test(w)) && !ORDW.test(w) && !/^[가-힣]{1,4}(은|는|한|운|된|던)$/.test(w)).join("")).length < 2) return null; // 지역·집 조건을 빼면 남는 이름이 없음('하남 밝은')
    const hs = likeName(n, e.ix);
    if (hs.length) { const a = narrow(hs, d, false); ps.push({ n, hs: a ? [a] : hs, y: "like" }); } else if (!n.includes(" ")) no = no || n; else return null;
  }
  if (no) return { t: `'${no.slice(0, 20)}'${josa(no, "을", "를")} 못 찾았어요. 동 이름을 붙이거나 정식 이름으로 말해 주세요.` };
  return ps.length ? { ps } : null;
}

/** 말 속 직장 위치('판교로 바꾸면', '강남역이면'). '다시'·'가능'·'시청'처럼 흔한 말과 같은 역은 '○○역'이라고 할 때만. any: 직장을 되물은 답('시청이요') */
function workOf(r: Read, s: string, e: Env, any = false): Wk | null {
  const c = r.chips.find((x) => (x.t === "cm" || x.t === "place") && x.n) as { n?: string; lat?: number; lng?: number } | undefined;
  if (c?.n) return { n: c.n, lat: c.lat!, lng: c.lng! };
  const no = (x: string) => known(x) || FILLER.test(x);
  for (const w of s.split(/[\s,?!.]+/)) if (!no(w)) for (const y of alts(w.replace(/(으로|로|이에요|예요)$/, ""))) { const p = y.length > 1 && !no(y) ? (any ? findPlace(y, e.P) ?? findPlace(y + "역", e.P) : spot(y, e.P)) : null; if (p) return p; }
  return null;
}
/** 직장은 한 곳: 찾기 조건의 출퇴근 장소도 같은 곳으로(조건을 새로 만들지는 않음) */
function setWork(d: Dlg, w: Wk) { d.ap = { ...d.ap, work: w }; d.chips = d.chips.map((c) => (c.t === "cm" ? { ...c, n: w.n, lat: w.lat, lng: w.lng } : c)); }
function setSize(d: Dlg, r: Read) { const c = r.chips.find((x) => x.t === "size") as { v: string } | undefined; if (c && c.v !== "all") d.ap = { ...d.ap, size: c.v as BandK }; }
// 관심단지 대화(favDlg.ts)가 같이 쓰는 말 읽기
export { NODEST, OUT, PUA, alts, curOf, favOf, focOf, known, mark, moneyIn, newV, notFound, parts, setWork, settle };
