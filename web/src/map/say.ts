// 말 읽기(순수 함수): 한 줄에서 집 조건·지역·직장·빼 달라는 말·내 돈을 앱이 직접 읽고, 못 읽은 나머지(left)만 돌려준다.
// AI 대화(dlg.ts)와 '내 조건으로 찾기'의 말로 쓰기(RankSheet)가 같이 쓴다. 외부로 나가는 글은 money.ts safeOut
import { findPlace, findRegion, parseChips, priGiven, type Places } from "./ai";
import { blank, norm, readMoney, type Amt, type MoneyOpt } from "./money";
import { flip } from "./neg";
import { SIDO_OF } from "./sido";
import { band, eok } from "./util";
import { JALL, PRI0, PRI_KEYS, isJ, mergePri, type Chip, type ChipT, type Pri, type PriKey } from "./rank";

/** 집값 예측·매수 권유를 묻는 말(답하지 않음). '회사야'·'전망 좋은 집'은 아님 */
const BAN_RE = /오를|오르는|오른다|오르나|올라갈|상승|떡상|하락|폭락|폭등|떨어질|투자|유망|거품|저점|고점|시세\s*차익|사야\s*(할|하|돼|되|하나|해|됨|$|\?)|사도\s*(돼|되|될|괜|좋)|(지금|언제)\s*사(면|는|야)|살까\s*(요)?\s*(말까|\?|$|\.)|매수\s*(추천|타이밍|시점|시기|해도|할까|적기)|매도|팔까|팔아야/;
export const ASKBAN = {
  test(t: string): boolean {
    const s = t.replace(/회사/g, "직장").replace(/푸르지오를/g, "푸르지오").replace(/전망\s*(이\s*)?(좋|트|탁|뷰|있|나오|잘|끝내|예쁜|최고|되는)/g, "뷰$2");
    return BAN_RE.test(s) || /전망/.test(s);
  },
};

/** '집' 바로 뒤에 붙어 살 집을 구한다는 말('첫 집 사려고'·'두번째 집 장만') */
export const BUYW = /^\s*(을|를|은|는|이|도|으로|이?라|이?라서)?\s*((?!어때|어떤|얼마|자세)\S+\s+)?(사려고|사려는|사려니|사고\s*싶|살려고|살\s*(거|건|예정|계획|생각|때)|구입|구매|장만|마련|매수|구하|알아보|찾)/;

/** 빼 달라는 조건. region이면 li(구·시 번호, 없으면 지역 전부) */
export interface Rm { t: ChipT | "all" | "money"; li?: number[]; n?: string }
export interface Read {
  /** 정리한 글 */ s: string; chips: Chip[]; pri: Partial<Pri>; rm: Rm[]; amts: Amt[];
  /** 지역을 더하기('수원도') — 아니면 바꾸기 */ addR: boolean;
  /** 시·도가 여러 곳인 이름 */ amb: { n: string; sd: string[] } | null;
  /** 시·도 전체(구·시를 물어봄) */ sido: string | null;
  /** 앱 목록에 없는 직장 이름 */ workMiss: string | null; /** 두 번째 직장(한 곳만 넣을 수 있음) */ work2: string | null; /** 출퇴근 시간을 말했나 */ cmV: boolean;
  /** 출퇴근 시간 더하기(분) */ cmD: number;
  first: boolean | null;
  /** 내 예산으로 찾기 */ bud: boolean; /** '예산'이 내 예산인지 예산군인지 모름 */ budQ: boolean;
  /** 더 싼 곳 */ cheaper: boolean; /** 예산보다 많이 싼 곳도 */ low: boolean;
  /** 전세로 찾자는 말 */ js: boolean; /** 월세로 찾자는 말(아직 없음) */ wol: boolean; /** 매매라고 말함 */ ms: boolean;
  /** 앱이 못 읽은 말 */ left: string;
}

/** 지금 전세·월세로 사는 이야기나 그 보증금을 빼는 이야기(찾는 조건이 아님) */
const J_LIVE = /(전세|전셋집|월세|보증금)[^,.]{0,14}?(살고(?!\s*싶)|살다|사는|살아(?!보)|살았|거주\s*중|거주하고|만기|끝나|남았|남은|빼서|빼면|돌려)[가-힣]*/g;
/** 전세로 찾자는 말. 전세가율·전세 끼고·전세대출·전세금 빼기·전세 사기나 계약은 다른 뜻이라 뺌 */
const J_ASK = /전세(?!\s*(가율|[를을]?\s*(끼|안고|낀|승계)|(자금\s*)?대출|보증|사기|가?\s*(위험|안전)|계약|금|놓|주려|줄\s|권|갱신|연장|특약|잔금|복비|중개|세입자|집주인|임대인|등기|확정|전입|경매))|전셋(집|값)|(전세|임차)\s*보증금(?![^,.]{0,14}(빼|돌려|받|있|묶|반환))|(전세금|보증금)[^,.]{0,14}(이하|이내|미만|안쪽|아래|밑|까지|넘지)/;
/** '○○ 말고' */
/** '전세 안전한 곳'·'깡통전세 아닌 단지'·'안전한 전세 찾아줘': 전세로 찾자는 말(안전한지는 답하지 않음) */
export const J_SAFE = /(전세(?!\s*가율)|전셋집)[^,?!]{0,14}?(안전|안심|위험\s*(없|적|낮|안))[가-힣]*\s*([가-힣\d]{2,8}\s+){0,2}?(곳|데|단지|아파트|집|매물|동네)(?!\s*(이?야|이?에요|예요|이?냐|인가|인지|일까|맞))|(안전|안심)[가-힣]*\s*전세\s*(집|매물|단지|아파트)?\s*[가-힣]{0,2}\s*(찾|추천|알려|보여|구해|구하|있|어디)|(깡통|사기)[가-힣]*\s*(전세\s*)?(위험\s*)?(없|아닌|안\s*당)[가-힣]*\s*([가-힣\d]{2,8}\s+){0,2}?(곳|데|단지|아파트|집|매물|동네)/;
const J_NOT = "\\s*(는|은|를|로)?\\s*(말고|빼고|아니고|아니라|대신|제외하고)";

/** 시·도 이름(빼는 말 뒤에 오면 그 안에서 찾자는 말) */
const SIDO_W = /^\s*(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충[남북청]|전[남북라]|경[남북상]|제주)/;
const NUMH: Record<string, number> = { 한: 1, 두: 2, 세: 3 };
/** 흔한 낱말과 같은 짧은 지역 이름: '○○구·시·군'이라고 쓰거나 앞에 시·도·시 이름이 있을 때만 지역으로 */
const WORD_R = new Set(["예산", "수정", "동안", "상당", "동작", "달성", "고령", "영양", "음성", "연수", "수영", "장수", "보은", "인제", "사상", "진도", "중원", "청원", "성산", "의성", "영동", "무주"]);
/** 흔한 낱말과 같은 역 이름: '○○역'이라고 써야 역으로 */
const WORD_S = new Set(["가능", "국수", "가야", "가정", "고모", "구성", "구암", "다시", "대화", "대사", "냉정", "모라", "모란", "방학", "안심", "사리", "사상", "사우", "상도", "상인", "수정", "시우", "심천", "이대", "이원", "이수", "이양", "일신", "임기", "일원", "작전", "장사", "장기", "장지", "전의", "조성", "중앙", "지내", "지축", "지평", "지족", "직산", "학동", "합정", "도심", "효자", "산성", "소사", "반성", "반석", "만종", "매화", "시청", "교대", "원시", "원동", "원인재", "신평", "남산", "동천", "대구역", "공원", "정자", "녹지", "의성", "내방", "고한", "박물관", "선착장", "신성", "대공원", "자양", "수영", "동작", "수안", "온수", "대구", "대전", "서울", "부산", "인천", "광주", "안전"]);
/** 구 이름이 아니지만 흔히 쓰는 신도시 이름(같은 이름 역이 멀리 있는 것만) */
const ALIAS: Record<string, string[]> = { 송도: ["연수구"], 송도신도시: ["연수구"], 송도국제도시: ["연수구"], 일산: ["일산동구", "일산서구"] };
const STRIP = /(에서|으로|이나|이고|이랑|하고|까지|부터|처럼|보다|말고|인데|은|는|이|가|에|로|쪽|근처|인근|부근|주변|이야|야|도|랑|의|만|요|나|을|를|역세권)$/;
/** 낱말 → [그대로, 끝말 뗀 것, 두 번 뗀 것] */
const forms = (w: string) => { const o = [w]; for (let i = 0, x = w; i < 2; i++) { const y = x.replace(STRIP, ""); if (y === x || y.length < 2) break; o.push(y); x = y; } return o; };
const place = (n: string, P: Places) => findPlace(n, P) ?? findPlace(n + "역", P);
/** 낱말이 가리키는 곳('강남 40분'·'강남까지 몇 분'이 같은 규칙). 흔한 낱말·시·도·신도시와 같은 이름은 '○○역'이라고 써야 곳으로(any면 그냥) */
export const spot = (raw: string, P: Places, any = false) => { for (const y of forms(raw)) if (y.length > 1 && (any || /역$/.test(y) || !(WORD_S.has(y) || WORD_R.has(y) || y in ALIAS || y in SIDO_OF))) { const p = place(y, P); if (p) return p; } return null; };
/** 낱말 가운데를 자르지 않고 n글자까지 */
export const cutW = (t: string, n = 20): string => { let o = ""; for (const w of t.split(" ").filter(Boolean)) { const x = o ? `${o} ${w}` : w; if (x.length > n) { if (!o) o = `${w.slice(0, n - 1)}…`; break; } o = x; } return o; };
/** '못 읽은 말'에 보일 글. 조사를 떼면 한 글자만 남는 조각뿐이면('층이'·'달에 내야') 보이지 않음 */
export const leftTxt = (t: string): string => (t.split(" ").some((w) => w.replace(STRIP, "").length > 1) ? cutW(t) : "");
/** 짧은 대답('오케이'). 새로 할 일이 없음. 'ㅇㅋ'는 norm(NFKC)을 거치면 첫가끝 자모로 바뀜 */
export const OKAY = /^(오케이|오케|오키|ok|okay|[ㅇ\u110B][ㅋㅇㅎ\u110F\u110B\u1112]|알겠어|알겠습니다|알았어|그래|좋아|네|넵|넹|응|어|웅|굿|확인)(요|여)?[\s.!~]*$/i;
/** 돈을 말하지 않겠다는 말('말하기 싫어'·'그냥 단지 정보만') */
export const NOSAY = /싫|안\s*(할|말|알려|밝|적)|비밀|패스|스킵|넘어가|건너|나중에|됐어|필요\s*없|그냥|정보만/;
/** 내 것을 말하지 않겠다는 말마디('연봉은 말하기 싫어'·'그건 비밀이야'). 집 조건을 빼 달라는 말이 아님 */
export const SHY = /(?:(?:나이|연봉|소득|월급|수입|재산|돈|예산|현금|통장|결혼|혼인|가족|부모님|자녀|아이|애|보증금|금액|공시가격|시세|근저당|주소|지역|집값|그것?|그거|이거|이건|그런\s?거|그런\s?건|나머지|개인\s?정보|거기까지)(?:은|는|을|를|도|까지|까진|까지는|이야기는|얘기는)?\s*)?(?:(?:말씀?|대답|답변?|얘기|이야기|공개|입력)\s?(?:해\s?주|드리|하)?기|(?:알려|가르쳐)\s?(?:주|드리)?기|밝히기|적기|쓰기|까기)(?:는|가|도|까지는|까진)?\s*(?:(?:좀|정말|진짜|너무|조금|약간|별로)\s*)*(?:싫|곤란|그렇|그래|그런|부담|꺼려|불편|귀찮|뭐\s?하|뭐\s?해|애매|거시기)[가-힣]*|(?:안|못)\s?(?:말할|말해\s?줄|알려\s?줄|알려\s?드릴|가르쳐\s?줄|밝힐|대답할|답할)(?:래|거|게|꺼|건데|거야|것)[가-힣]*|(?:말|대답|답변?|얘기|공개)\s?(?:은|는)?\s?안\s?할(?:래|거|게|꺼)[가-힣]*|(?:그건|그거는?|이건|나이는|연봉은|소득은|돈은)?\s*비밀(?!번호|의|스|정원)(?:이야|이에요|예요|입니다|임|인데|이요|이지|로\s?할게)?[가-힣]*/;
const WALK = (m: number) => Math.round((m / 60) * 4.5 / 1.3 * 10) / 10; // commute.ts와 같은 걷기(직선 × 1.3, 시속 4.5km)
const kmOf = (v: string, u: string) => (/^(km|킬로|키로)/i.test(u) ? +v : +v / 1000);
const cl = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TIME = String.raw`(?:약\s*)?(?:(\d+(?:\.\d+)?|한|두|세)\s*시간\s*(?:(반)|(\d{1,2})\s*분)?|(\d{2,3})\s*분)`;
const minOf = (h?: string, half?: string, m2?: string, m?: string) => (h ? (NUMH[h] ?? +h) * 60 + (half ? 30 : 0) + (m2 ? +m2 : 0) : +m!);

/** 빼 달라는 말에서 조건 종류 */
const RM_T: [Rm["t"], RegExp][] = [
  ["all", /조건\s*(을|은)?\s*(다|전부|모두|싹)|(모든|전체)\s*조건|전부|모두/], ["jr", /전세가율/], ["jmax", /전세(?!\s*(가율|금|보증금))/], ["cm", /출퇴근|통근|출근|직장|회사/], ["stn", /역세권|(^|\s)역(\s|이|은|을|까지|$)|지하철|역\s*조건/], ["sch", /학교|초등|초품아/],
  ["aca", /학원/], ["age", /연식|연차|신축|준신축|년차|\d\s*년/], ["size", /면적|평수|크기|국평|평형|\d\s*(평|타입|㎡)|(^|\s)(59|74|84|114)(형|은|는)?(?=\s|$)|(대|소|중)형(?!차)|(큰|작은)\s*평/], ["hh", /세대(?!주|원|분리)|대단지/], ["money", /예산|(내|모은)\s*돈/], ["pmax", /가격|집값|금액|보증금|\d\s*억/], ["region", /지역|동네/],
];
const RM_V = /(빼\s*(?=줘|주|고|구|달|도|봐|자|놓|버|$|[.!?])|뺄(?=게|래|거|\s|$)|뺀(?=\s*(나머지|거|것|곳|데))|제외|거르|걸러|치워|포기|제껴|제쳐|제거|쳐내|관두|관둘|버려|버리|버릴|접고|접을|아웃|대신|없애|지워|지우|삭제|취소|풀어|상관\s*없|신경\s*안|안\s*(봐도|해도|따져|따질|중요|가려)|(필요|관심|생각)\s*없|말고|말구|무시|아니[어여라]도|없어도|싫(?=어|고|은|다)|별로|패스|스킵|사양|됐(?=고|구|어)|아니고|아니구|아닌(?=\s|$|데|[.,!?]))[가-힣]*(\s*(줘|주세요|돼|돼요|되|요|찾아줘|나머지|괜찮아|괜찮아요|좋아|부탁해|부탁해요))?/g;
/** 빼 달라는 말과 그 조건 사이에 올 수 있는 말('7억 이하 조건 빼줘'). 다른 말이 끼면('7억 이하 1층은 빼고') 앞의 조건은 그대로 둠 */
const RM_N = /^(조건|거|건|것|곳|데|집|단지|아파트|매물|동네|지역|쪽|근처|좀|그냥|이제|다|전부|모두|싹)(은|는|이|가|을|를|도|만|들)?$/;
const RM_L = /^(시간|이하|이내|이상|미만|안|안쪽|밑|밑으로|아래|아래로|원|만원|까지|정도|넘는|넘은|가까운|많은|좋은|있는|맞는|낮은|높은|\d+(\.\d+)?(분|시간|km|m|미터|킬로|키로|%|프로|퍼센트))(은|는|이|가|을|를|도|만|인|의)?$/i;
/** 사람 이야기('세대주 아닌데'·'신혼 아니고'): 집 조건이 아님 */
const WHO = /세대[주원]|무주택|유주택|주택자|생애|신혼|신생아|청년|미혼|기혼|부부|부모|자녀|당첨|순위|직장인|회사원|학생/;
/** 앱에 아파트만 있어 말하지 않아도 되는 것('빌라 말고 아파트') */
const NOAPT = /^(빌라|오피스텔|단독|단독주택|주택|다세대|다가구|원룸|도시형생활주택)(은|는|이|가|을|를|이나|나|도|랑|이랑)?$/;

/** 앱 자료로 못 거르는 조건(찾지 못함으로 보여 줌) */
export const MISS: [string, RegExp][] = [
  ["한강뷰", /한강\s*뷰|한강\s*(이\s*)?(보이|조망)\S*/], ["전망", /((오션|리버|시티|레이크|마운틴|바다|호수|공원|강|산|숲)\s*(?=뷰))?(전망|조망|뷰)[가-힣]{0,2}(\s*(좋|트|탁|있|나오|잘|예쁜|되는)[가-힣]*)?/], ["방향", /남향|남서향|남동향|동향|서향|북향|정남향/], ["주차", /주차[가-힣]*(\s*(잘|편|넉넉|많|쉬)[가-힣]*(\s*되[가-힣]*)?)?/],
  ["층", /(고층|저층|중층|로열층|탑층|1층)[가-힣]*/], ["조용함", /조용[가-힣]*/], ["브랜드", /브랜드[가-힣]*|메이저\s*건설사|래미안|자이(?=\s|$|요|아파트|(만|로|는|가|를|도|랑|이랑)(\s|$))|힐스테이트|푸르지오|더샵|롯데캐슬|아이파크|이편한세상|e편한세상|센트레빌|위브|(호반)?베르디움|우미린|하늘채|데시앙|꿈에그린/i], ["엘리베이터", /엘리베이터[가-힣]*|엘베/], ["반려동물", /반려[가-힣]*|강아지|고양이/], ["수영장·커뮤니티", /수영장|커뮤니티|헬스장/],
  ["구축", /구축(?!도)[가-힣]{0,2}/], ["방 개수", /방\s*(한|두|세|네|\d)\s*(개|칸)[가-힣]*|쓰리룸|투룸/], ["재건축", /재건축|재개발|리모델링/], ["빌라·오피스텔", /빌라|오피스텔|단독주택|다세대|원룸/],
];
/** 우선순위로 읽는 말 */
export const PRI_W: [PriKey, RegExp][] = [
  ["edu", /학군[가-힣]*(\s*(좋|중요|우선|괜찮)[가-힣]*)?|(교육\s*환경|아이\s*교육)[가-힣]*(\s*좋[가-힣]*)?/], ["tr", /교통[가-힣]*(\s*(좋|편|중요|우선)[가-힣]*)?/], ["green", /(공원|녹지|숲|산책로?)[가-힣]*(\s*(많|가까|좋|근처|옆|중요)[가-힣]*)?/],
  ["life", /(편의\s*시설|생활\s*시설|생활\s*인프라|인프라|상권)[가-힣]*(\s*(많|좋|가까|편)[가-힣]*)?/], ["job", /(일자리|업무\s*지구)[가-힣]*(\s*(많|가까|좋)[가-힣]*)?/],
];
/** 뜻을 바꾸지 않는 말(이것만 남으면 AI를 부르지 않음) */
export const FILLER = /^(찾아?|찾는|찾고|찾기|찾아줘|찾아봐|찾아주세요|보여|보여줘|알려|알려줘|추천|추천해|추천해줘|추천좀|추천해주세요|추천받고|해줘|해주세요|해|줘|주세요|줄래|부탁해|부탁드려요|부탁|좀|곳|곳은|곳이|곳으로|데|집|집은|집이|집을|집으로|내집|아파트|아파트는|아파트로|아파트가|단지|단지는|단지로|동네|동네는|매물|매매|매매로|주택|어디|어디야|어디가|어디에|어디까지|어딜|어떤|뭐|있어|있어요|있나|있나요|있는|있을까|있을까요|있음|있으면|있고|있는데|있니|살|사는|살고|살기|살만한|살면|사고|사려고|사려는데|살려고|살려는데|사려면|사면|사자|구해|구해요|구하고|구하는|구함|구매|구입|원해|원해요|원하는|싶어|싶어요|싶은데|싶은|싶다|좋은|좋아|좋겠어|좋겠다|좋을까|괜찮은|괜찮아|적당한|가까운|가까이|가까우면|가까웠으면|근처|주변|쪽|안|안에|안에서|안으로|이내|이하|이하로|이상|정도|쯤|수|것|거|걸|때|나|나는|난|내|내가|제|저|저는|우리|우리는|이|그|그럼|그러면|그리고|그런데|근데|또|다시|다른|다시찾아줘|바꿔|바꿔줘|바꾸면|바꾸고|바꿀래|변경|변경해줘|하면|하면은|하고|해서|이면|이고|이고요|인|이요|요|네|응|예|넵|아니|음|혹시|지금|현재|약|한|대략|최대|최대한|될까|될까요|되는|되나|되나요|돼|돼요|가능한|가능해|가능|가능할까|가능할까요|조건|조건은|조건으로|조건에|가격|가격은|가격이|집값|집값은|맞는|맞춰|맞춰서|으로|로|에서|에|은|는|을|를|의|도|만|까지|부터|와|과|랑|이랑|하지만|직장|직장은|직장이|회사|회사는|회사가|회사야|출퇴근|출근|통근|출퇴근은|거리|시간|지하철|지하철로|지하철역|대중교통|대중교통으로|역|역은|역이|역에서|걸려도|걸리는|걸려|걸리면|신혼부부|신혼|부부|아이|아기|애|같은|같이|제일|가장|중요|중요해|중요하고|우선|모두|전부|전체|말고|빼고|어때|어때요|어떨까|어떻게|얼마|얼마나|얼마야|얼마까지|안녕|안녕하세요|있을|수도권|구축도|상관없어|괜찮고|생각|생각해|생각하고|생각중|정했어|잡고|예산|예산은|예산이|예산으로|예산에|예산도|예산을|둘이|합쳐|합쳐서|합하면|서울\/경기|있으니까|있거든|있거든요|안쪽|넓은|돈|돈은|돈이|돈으로|사람|중|중에|중에서|함께|둘|셋|맞벌이|맞벌이고|맞벌이야|맞벌이인데|남편|아내|와이프|합산|월|연|세전|세후|에서도|다녀|다녀요|다니고|다니는|다녀서|이사|이사가고|가고|갈|가는|가려고|갈만한|초|초등|초등학교|세대수|연식|면적|평수|지역|학교|신혼집|첫집|자가|내집마련|사회초년생|직장인|1인|혼자|둘이서|가족|식구|거주|실거주|살집|살곳|알아보는|알아보고|보고|보는|볼|만한|정도로|전후|언저리|예요|이니|아직|드디어|계획|예정|중이야|중이에요|중인데|여유|부모님|모은|할|일|비싸도|싼|저렴한|더|덜|조금|많이|너무|꼭|정말|진짜|역시|그냥|이제|오케이|ok|ㅇㅇ|ㄱㄱ|네요|구요|인데|인데요|이에요|예요|입니다|이야|야|합니다|해요|추가|추가해줘|넣어줘|넣고|포함|포함해서|포함해줘|바람|바래|희망|희망해요|이런|저런|시|군|구|여기|거기|여기서|거기서|여기에서|거기에서)$/;

/** 뜻 없는 말의 앞부분(활용이 많은 것) */
const FILL2 = /^(옆에|거주(중|하|해|$)|팔고|팔면|팔아서|처분하|사는데|사시|살다|비슷|이거|그거|저거|생각|살고|살아|살만|넘|않|안되|안돼|사이|이번|보유|에요|조금|약간|하는|했|됐|구해|구하|찾|원하|알아보|부탁|갖고|가지고|정하|정해|모르|몰라|뚫|받)/;

/** 한 줄 읽기. cur: 지금 조건('40분으로'처럼 앞 조건을 고치는 말을 읽을 때 씀). mo.j: 전세 보증금을 찾기 조건(jmax)으로 읽음 — 단지 요약·비교(aptDlg)는 켜지 않음 */
export function readSay(t: string, P: Places, cur: Chip[] = [], mo: MoneyOpt = {}): Read {
  const s = flip(norm(t), cur).replace(SHY, (x) => " ".repeat(x.length));
  const r: Read = { s, chips: [], pri: {}, rm: [], amts: [], addR: false, amb: null, sido: null, workMiss: null, work2: null, cmV: false, cmD: 0, first: null, bud: false, budQ: false, cheaper: false, low: false, js: false, wol: false, ms: false, left: "" };
  let w = s;
  const gap = (t: string) => " ".repeat(t.length);
  /** 맞는 말을 읽고 그 자리를 비움. f가 false를 주면 읽지 않은 것으로 */
  const take = (re: RegExp, f: (m: RegExpMatchArray) => unknown) => {
    const m = w.match(re);
    if (!m || f(m) === false) return false;
    w = w.slice(0, m.index!) + " ".repeat(m[0].length) + w.slice(m.index! + m[0].length);
    return true;
  };
  const put = (c: Chip) => { const k = r.chips.findIndex((x) => x.t === c.t && c.t !== "miss"); if (k >= 0) r.chips[k] = c; else r.chips.push(c); };
  /** 뺄 수 있는 조건이 아닌 말('임대 빼고')의 자리 */
  const noRm: { a: number; b: number; x: string }[] = [];
  const curCm = cur.find((c) => c.t === "cm");
  const housey = /집|아파트|단지|역세권|신축|구축|동네|매물|가까운|근처/.test(s) || s.split(/[\s,]+/).some((x) => forms(x).some((y) => y.length >= 2 && !WORD_R.has(y) && !/\d/.test(y) && (findRegion(y, P) || y in SIDO_OF)));

  // 0) 전세·월세·매매 가운데 무엇을 찾나
  if (mo.j) w = w.replace(new RegExp(`(매매|월세|반전세)${J_NOT}`, "g"), gap);
  // 1) 빼 달라는 말
  for (const m of [...w.matchAll(RM_V)]) {
    const head = w.slice(0, m.index!), cutAt = Math.max(head.lastIndexOf(","), head.lastIndexOf("."), 0), seg = head.slice(Math.max(cutAt, m.index! - 24));
    const ts: Rm[] = [];
    let from = seg.length;
    // 바로 앞 말만 봄: 사이에 '조건·이하·곳' 같은 말만 있으면 더 앞으로('광명 7억 이하 역 조건 빼줘'에서 역만)
    const ws = [...seg.matchAll(/[^\s,.]+/g)].slice(-5);
    const tail = (n: number) => ws.slice(-n).map((x) => x[0]).join(" ");
    const reg = (x: string) => { for (const y of forms(x.replace(/(와|과|엔|에는|에선|에서는)$/, ""))) { const g = y.length >= 2 && !WORD_R.has(y) && findRegion(y, P); if (g) return g; } return null; };
    for (let n = 1, nn = true; n <= ws.length && !ts.length; n++) {
      const x = tail(n), w1 = ws[ws.length - n][0];
      const hit = /^됐/.test(m[0]) && /\d/.test(x) ? [] : RM_T.filter(([k, re]) => (k === "all" ? (/^(전부|모두)$/.test(x) ? ws.length === 1 || /조건|지금|이제|그냥/.test(ws[ws.length - 2][0]) : /조건\s*(을|은|도)?\s*(다|전부|모두|싹)|(모든|전체)\s*조건/.test(x) && !/[가-힣]{2,}\s*조건/.test(x.replace(/모든|전체/g, ""))) : re.test(x)));
      if (hit.length) { hit.forEach(([k]) => ts.push({ t: k })); from = ws[ws.length - n].index!; break; }
      const g = nn ? reg(w1) : null, sd = nn && !g ? forms(w1.replace(/(와|과|엔|에는|에선|에서는)$/, "")).find((y) => y in SIDO_OF) : undefined;
      // '서울 빼고': 시·도를 빼는 조건은 없음
      if (sd) { const a = head.length - seg.length + ws[ws.length - n].index!, z = m.index! + m[0].length; w = w.slice(0, a) + " ".repeat(z - a) + w.slice(z); if (!SIDO_W.test(w.slice(z)) && !SIDO_W.test(w.slice(0, a).replace(/^.*?(?=(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충[남북청]|전[남북라]|경[남북상]|제주))/, ""))) r.chips.push({ t: "miss", v: `${sd} 빼기` }); from = -1; break; }
      if (g) { ts.push({ t: "region", li: g.li, n: g.v }); from = ws[ws.length - n].index!; break; }
      if (!RM_N.test(w1)) { nn = false; if (!RM_L.test(w1)) break; }
    }
    if (from < 0) continue;
    // '학교랑 역 조건 빼줘'·'강남이랑 서초 빼고': 이어진 앞말도 함께
    if (ts.length && ts[0].t !== "all") {
      const lk = seg.slice(0, from).match(/([^\s,.]+?)(랑|이랑|하고|와|과)\s*$/);
      if (lk) { const h = RM_T.find(([k, re]) => k !== "all" && re.test(lk[1])); if (h) { ts.push({ t: h[0] }); from = lk.index!; } }
      if (ts[0].t === "region") {
        const more = head.length - seg.length, near = SIDO_W.test(w.slice(m.index! + m[0].length)) || ws.length > 0 && !!reg(w.slice(m.index! + m[0].length).trim().split(/[\s,.]+/)[0] ?? "");
        for (let at = more + from; ;) {
          const q = head.slice(0, at).match(/([^\s,.]+)(\s*,\s*|\s+)$/), g = q && reg(q[1]);
          if (!q || !g) break;
          const up = ts.some((x) => x.li && x.li.length < g.li.length && x.li.every((l) => g.li.includes(l)));  // '성남 분당 빼고'의 성남
          if (!up && !/(랑|하고|와|과)$/.test(q[1]) && !/,/.test(q[2]) && !near) break;
          if (!up) ts.push({ t: "region", li: g.li, n: g.v });
          at = q.index!; from = at - more;
        }
      }
    }
    if (!ts.length && ws.length && /^(빼|뺀|뺄|제외|거르|걸러|치워|포기|제껴|제쳐|제거|쳐내|관두|관둘|버려|버리|버릴|접고|접을|아웃|말고|말구|없애|지우|지워|삭제|싫|별로|패스|스킵|사양|아닌|아니고|아니구|됐|관심)/.test(m[0])) {
      const x = [...ws].reverse().find((y) => !RM_N.test(y[0]) && !RM_L.test(y[0])) ?? ws[ws.length - 1], a = head.length - seg.length + x.index!, e = m.index! + m[0].length;
      if (NOAPT.test(x[0])) { w = w.slice(0, a) + " ".repeat(e - a) + w.slice(e); continue; }
      if ((!/^(아닌|아니고)/.test(m[0]) || x === ws[ws.length - 1]) && !WHO.test(x[0])) noRm.push({ a, b: e, x: x[0] });
    }
    if (!ts.length || (/말고|아니|아닌/.test(m[0]) && ts.some((x) => x.t === "money")) || (/^아닌/.test(m[0]) && /깡통|사기|위험/.test(seg))) continue;
    r.rm.push(...ts);
    const a = Math.max(0, head.length - seg.length + from);
    w = w.slice(0, a) + " ".repeat(m.index! + m[0].length - a) + w.slice(m.index! + m[0].length);
  }

  // '10억에서 20억 사이 빼고': 가운데를 빼는 조건은 없음
  take(/\d+(?:\.\d+)?\s*억?\s*(?:에서|부터|~|-)\s*\d+(?:\.\d+)?\s*억\s*(?:사이|대|까지)?\s*(?:인|의)?\s*(?:거|것|건|곳|데|집|단지|아파트|매물)?(?:은|는|을|를)?\s*(?:빼고|빼\s*줘|말고|제외[가-힣]*|아닌\s*[가-힣]*)/, (m) => { r.chips.push({ t: "miss", v: m[0].replace(/\s*(빼고|빼\s*줘|말고|제외[가-힣]*|아닌\s*[가-힣]*)$/, "") + " 빼기" }); });
  // 2) 세대수(2천 세대를 돈으로 읽지 않게 먼저)
  take(/(\d+)\s*(천|백)?\s*세대\s*(이하|미만|이내|안쪽|아래|밑|(안|못)\s*(되|된|넘))[가-힣]*/, (m) => { r.chips.push({ t: "miss", v: `${m[1]}${m[2] ?? ""}세대 이하` }); });
  take(/(\d+)\s*(천|백)?\s*세대(?!주|원|분리)(\s*(이상|넘는|넘게|급|정도))?[의인]?/, (m) => { const v = +m[1] * (m[2] === "천" ? 1000 : m[2] === "백" ? 100 : 1); return v >= 50 && v <= 1e4 ? put({ t: "hh", v }) : false; });
  // '3년 뒤'처럼 기간은 돈 계산(dlg)이 봄
  // 3) 돈
  const jt = w.replace(new RegExp(`(매매|월세|반전세|전세)${J_NOT}`, "g"), gap).replace(/(^|\s)(매매|월세|반전세|전세)\s*(가|이|는)?\s*아닌(?=\s|$)/g, gap).replace(J_LIVE, gap);
  r.wol = /월세|반전세/.test(jt); r.ms = /매매|매수|집값|구매|구입/.test(jt); r.js = !r.wol && (J_ASK.test(jt) || J_SAFE.test(jt));
  const jc = !!mo.j && (r.js || (isJ(cur) && !r.ms));
  r.amts = readMoney(w, { ...mo, j: jc, home: housey });
  // 전세로 찾는 말이면 말한 금액은 보증금. 살고 있는 집의 보증금과 '매매 6억'은 아님
  if (mo.j) for (const a of r.amts) {
    const x = w.slice(a.s, a.e), n = x.search(/\d|[일이삼사오육칠팔구십백천](?=[억천만백십])/);
    if (!jc || a.d || !jt.slice(a.s, a.e).trim() || !(a.k === "jeonse" || (a.k === "price" && (r.amts.length < 2 || !/매매|집값/.test(x))) || (r.js && a.k === "unk" && !a.m) || (a.k === "cash" && /전세금|보증금/.test(x) && /이하|이내|미만|안쪽|아래|밑|까지/.test(x)))) {
      // '매매로 광명 6억': 앞말과 금액 사이의 다른 낱말(광명)은 지우지 않게 금액부터
      if (a.k === "price" && n > 0 && x.slice(0, n).trim().split(/\s+/).slice(1).some((y) => y.length > 1 && !FILLER.test(y))) a.s += n;
      continue;
    }
    a.j = true; if (n > 0) a.s += n;
    if (a.lo) r.chips.push({ t: "miss", v: `전세 ${+(a.v / 1e4).toFixed(2)}억 이상` }); else if (a.v >= 1e3 && a.v < JALL * 1e4) put({ t: "jmax", v: Math.round(a.v / 100) / 100 });
  }
  w = blank(w, r.amts);
  if (jc) w = w.replace(J_LIVE, gap).replace(/(올려|높여|늘려|낮춰|내려|줄여)(\s*(줘|주세요|봐))?(?=[\s,.?!]|$)/g, gap).replace(/(전세|전셋)\s*(보증금|집|값|가|금)?(으로|로|를|을|는|은|이|가|도|만|의|에|든|이든|나)?(?=[\s,.?!]|$)|매매(든|나|이든)(?=[\s,.?!]|$)|보증금(은|이|을|도|으로)?(?=[\s,.?!]|$)/g, gap);
  // 집값(더·덜 아닌 것)은 최대 가격 조건. 최저 가격 조건은 앱에 없음
  for (const a of r.amts) if (a.k === "price" && !a.d && !a.j && !(jc && isJ(r.chips))) { if (a.lo) r.chips.push({ t: "miss", v: `${eok(a.v / 1e4)} 이상` }); else if (a.v >= 5e3 && a.v <= 1e6) put({ t: "pmax", v: Math.round(a.v / 100) / 100 }); }
  if (cur.some((c) => c.t === "bud")) take(/(?:(?:더|좀|훨씬|많이|아주)\s*)*(?:싼|저렴한|낮은\s*가격)\s*(?:곳|데|거|것|집|단지|아파트|매물)(?:들)?도(?=\s|$|[,.?!])/, () => { r.low = true; });
  if (/(더|좀)\s*(싼|저렴|싸게|낮은\s*가격)/.test(w)) { take(/(더|좀)\s*(싼|저렴|싸게|낮은\s*가격)[가-힣]*/, () => { r.cheaper = true; }); }

  // 4) 내 예산 / 예산군
  if (take(/예산군[가-힣]{0,2}|(충남|충청남도)\s*예산[가-힣]{0,2}|예산읍[가-힣]{0,2}/, () => { const g = findRegion("예산군", P); return g ? put({ t: "region", ...g }) : false; })) { /* 충남 예산군 */ }
  if (take(/(?:(?:내|제|우리|저희|이|그|저장한|정한)\s*)?예산\s*(?:안(?=[\s에으의인]|$)|내(?:에서|로)?(?=\s|$)|으로|이내|범위|한도|대로|에\s*맞[가-힣]*|에\s*맞춰[가-힣]*|맞춰[가-힣]*|맞는)[가-힣]*|(?:내|제|우리|저희|이|그|저장한)\s*(?:예산|돈|형편|연봉|월급|소득|자금)(?:에서|으로|로|에)?(?:\s*맞[가-힣]*)?/, () => { r.bud = true; })) { /* 내 예산 */ }
  else if (!r.amts.length && take(/(^|\s)예산(에서|에\s|\s*(아파트|집|단지|근처|쪽|매물))/, () => { r.budQ = true; })) { /* 되묻기 */ }

  // 5) 생애최초
  if (take(/생애\s*최초[가-힣]*\s*(아니|아닌|아님|빼)[가-힣]*/, () => { r.first = false; })) { /* 아님 */ }
  else if (take(/(첫|두|세|네|[1-4])\s*번째\s*(집|주택|아파트)/, (m) => (BUYW.test(w.slice(m.index! + m[0].length)) ? !!(r.first = /첫|1/.test(m[1])) || true : false))) { /* 두 번째 집 사려고 */ }
  else take(/생애\s*(첫|최초)[가-힣]*(\s*(구입|구매|주택|집|내집)[가-힣]*)?|(집|주택)\s*(을|이)?\s*(처음|첫)\s*(사|구입|구매)[가-힣]*|첫\s*(집|주택)[가-힣]*/, () => { r.first = true; });

  // 6) 출퇴근·직장
  let cmV: number | null = null, cmP: { n: string; lat: number; lng: number } | null = null, cmSay = false;
  const work = (raw: string): boolean => {
    for (const y of forms(raw)) { if (y.length < 2) continue; const p = place(y, P); if (p) { cmP = p; return true; } }
    return false;
  };
  const missW = (raw: string) => { const y = forms(raw).pop()!; if (y.length >= 2 && !/^(어디|여기|거기|집|지하철|대중교통|시간|편한|가까운|가까이|좋은|버스|자차)/.test(y)) r.workMiss = y; };
  // 40분 더·10분 더
  take(/(\d{1,2})\s*분\s*(정도|쯤)?\s*(더|덜)[가-힣]*(\s*(걸려도|멀어도|가도|늘려|늘려줘|괜찮아|돼|돼요))*/, (m) => { r.cmD = (m[3] === "덜" ? -1 : 1) * +m[1]; cmSay = true; });
  // 직장이 판교인데 / 회사는 강남역
  take(new RegExp(String.raw`(?:직장|회사|근무지|일터|출근지)\s*(?:은|는|이|가|을|를|위치는|위치가)?\s*([가-힣A-Za-z0-9]{2,14}?)(역)?\s*(?:이고|이면|면|이야|이에요|예요|입니다|이라서?|라서|인데요?|이거든|근처|쪽|으로|로|에서|에|까지|야|이|고)?(?=[\s,.!?]|$)`), (m) => {
    if (/^(가까|근처|까지|에서|출퇴근|다니|근방|주변|조건)/.test(m[1])) return false;
    cmSay = true;
    if (!work(m[1])) missW(m[1]);
  });
  // 삼성전자 다니는데 · 판교에서 일해
  for (let k = 0; k < 2; k++) take(/([가-힣A-Za-z0-9]{2,14}?)(역)?\s*(?:에서|에|로|으로|을|를)?\s+(?:다니|다녀|근무|일하|일해)[가-힣]*/, (m) => {
    if (/^(직장|회사|학교|지하철|버스|대중교통|초등학교|학원)$/.test(m[1])) return false;
    cmSay = true;
    if (!cmP) { if (!work(m[1])) missW(m[1]); return; }
    const y = forms(m[1]).map((z) => place(z, P)).find(Boolean); if (y && y.n !== cmP.n) r.work2 = y.n;
  });
  // 강남역까지 40분 · 판교로 출퇴근 1시간
  take(new RegExp(String.raw`([가-힣A-Za-z0-9]{2,14})(?:까지|으로|로)\s*(?:지하철로|대중교통으로|전철로)?\s*(?:출퇴근|출근|통근)?[가-힣]*\s*${TIME}(?:\s*(?:이내|안쪽|안|이하|정도|내))?[가-힣]{0,2}`), (m) => {
    if (/^(지하철|대중교통|전철|버스|출퇴근|출근|통근|직장|회사|학교|초등학교|역)$/.test(m[1])) return false;
    cmV = minOf(m[2], m[3], m[4], m[5]); cmSay = true;
    if (!work(m[1])) missW(m[1]);
  });
  // 판교 출퇴근 40분 · 판교로 출근해
  if (!cmP) take(new RegExp(String.raw`([가-힣A-Za-z0-9]{2,14})\s+(?:출퇴근|출근|통근)[가-힣]*`), (m) => {
    const x = m[1];
    if (/(에서|에|은|는|이하|이내|안)$/.test(x) || /^(지하철|대중교통|전철|버스|직장|회사|그리고|내|제)/.test(x)) return false;
    if (!work(x)) { if (/(으로|로|까지)$/.test(x)) missW(x); else return false; }
    cmSay = true;
  });
  // 강남역 40분 · 여의도 1시간 안쪽: 곳 이름 바로 옆의 시간(20분 이상)은 출퇴근. 걷는 시간·20분 미만은 아님. 역세권은 함께 말해도 되고(잠실역 40분 안 역세권), 역세권에 바로 붙은 시간(역세권 40분)은 아님
  if (!cmP && cmV == null && !/도보|걸어|걸으/.test(s)) {
    const at = (raw: string) => spot(raw, P);
    const isR = (raw: string) => !/역/.test(raw) && forms(raw).some((y) => y.length > 1 && findRegion(y, P));
    const wipe = (a: number, n: number) => { w = w.slice(0, a) + " ".repeat(n) + w.slice(a + n); };
    for (const m of [...w.matchAll(new RegExp(String.raw`([가-힣A-Za-z0-9]{2,14})\s*${TIME}(?:\s*(?:이내|안쪽|안(?=[\s에으의인]|$)|이하|정도|거리|내(?=\s|$)))?[가-힣]{0,2}`, "g"))]) {
      const v = minOf(m[2], m[3], m[4], m[5]), i = m.index!, end = i + m[0].length;
      if (v < 20 || v > 150 || /역세권/.test(m[1])) continue;
      // 띄어 쓴 역 이름('구로 디지털단지 40분')
      const pv = w.slice(0, i).match(/([가-힣A-Za-z0-9]{1,8})\s+$/), jn = pv && forms(m[1]).map((y) => findPlace(pv[1] + y.replace(/역$/, "") + "역", P)).find(Boolean);
      // '광명 40분 안 여의도역': 구·시 이름 뒤에 다른 곳이 오면 그곳까지의 시간
      const nx = isR(m[1]) ? w.slice(end).match(/^\s*([가-힣A-Za-z0-9]{2,14})(?!\s*\d)/) : null, np = nx && !isR(nx[1]) ? at(nx[1]) : null, p = jn || np || at(m[1]);
      // 직장을 이미 말한 대화에서 '광명 40분 안'은 광명에서, 그 직장까지 40분
      if (!p || (curCm?.t === "cm" && curCm.n && !jn && !np && isR(m[1]))) continue;
      if (cmP) { if (p.n !== (cmP as { n: string }).n) r.work2 = p.n; wipe(i, m[0].length); break; }
      cmP = p; cmV = v; cmSay = true;
      if (jn) wipe(i - pv![0].length, pv![0].length + m[0].length); else if (np) wipe(i + m[1].length, end - i - m[1].length + nx![0].length); else wipe(i, m[0].length);
    }
  }
  if (/출퇴근|통근|출근|회사|직장/.test(w)) cmSay = cmSay || /출퇴근|통근|출근/.test(w);
  // 시간만
  if (cmV == null && (cmSay || cmP || /출퇴근|통근|출근|회사|직장|거리/.test(s) || /\d\s*(분|시간)\s*(안|이내|이하)(?=[\s에으의,]|$)/.test(w) || curCm) && !/도보\s*\d+\s*분|걸어서?\s*\d+\s*분/.test(w))
    take(new RegExp(String.raw`(?:(?:출퇴근|출근|통근)[가-힣]{0,2}\s*(?:시간[가-힣]?)?|(?:시간|거리)[가-힣]?)?\s*${TIME}(?:\s*(?:이내|안쪽|안|이하|정도|거리|내))?[가-힣]{0,2}`), (m) => { cmV = minOf(m[1], m[2], m[3], m[4]); cmSay = true; });
  take(/(출퇴근|출근|통근)[가-힣]*(\s*(가능한|편한|시간)[가-힣]*)?/, () => true);
  const cp = cmP as { n: string; lat: number; lng: number } | null;
  if (cmV != null && (cmV < 10 || cmV > 150)) cmV = null;
  if (cp || cmV != null) {
    r.cmV = cmV != null;
    const v = cmV ?? (curCm?.t === "cm" ? curCm.v : 60);
    put(cp ? { t: "cm", v, ...cp } : { t: "cm", v });
    if (cp) r.workMiss = null;
  } else if (cmSay && !r.cmD && !r.workMiss) { put({ t: "cm", v: curCm?.t === "cm" ? curCm.v : 60 }); }

  // 7) 역·학교·학원가
  // 강남역 근처 3km
  take(/([가-힣A-Za-z0-9]{2,12})역\s*(?:에서|까지|에)?\s*(?:(근처|가까\S*|주변|인근|부근|앞|도보\s*(\d+)\s*분|도보권|쪽|역세권)|(\d+(?:\.\d+)?)\s*(km|킬로|키로|m|미터)(\s*(안|이내|이하))?)[가-힣]{0,2}/i, (m) => {
    const p = findPlace(m[1], P);
    if (!p || /지하철|초/.test(m[1])) return false;
    put({ t: "place", v: cl(m[3] ? WALK(+m[3]) : m[4] ? kmOf(m[4], m[5]) : 1, 0.3, 30), ...p });
  });
  const DU = String.raw`(\d+(?:\.\d+)?)\s*(km|킬로미터|킬로|키로|m|미터)(?:\s*(?:안|이내|이하|거리))?[가-힣]{0,2}`;
  if (!take(new RegExp(String.raw`(지하철\s*역?|역세권|역)\s*(?:까지|에서|이|은)?\s*(?:거리\s*)?${DU}`, "i"), (m) => put({ t: "stn", v: cl(kmOf(m[2], m[3]), 0.2, 3) })))
    if (!take(/(지하철\s*역?|역)\s*(?:까지|에서|이)?\s*(?:도보|걸어서)\s*(\d{1,2})\s*분(?:\s*(이내|안|이하|거리))?[가-힣]{0,2}|도보\s*(\d{1,2})\s*분(?:\s*(이내|안))?[가-힣]{0,1}\s*(지하철\s*)?역/, (m) => put({ t: "stn", v: cl(WALK(+(m[2] || m[4])), 0.2, 3) })))
      take(/초?역세권[가-힣]{0,2}|(지하철\s*역?|(^|\s)역)\s*(이|이랑|에|과|하고)?\s*(가까|근처|앞|도보|바로|인근|주변|옆)[가-힣]*/, () => put({ t: "stn", v: 0.5 }));
  if (!take(new RegExp(String.raw`(초등학교|초등|학교)\s*(?:까지|에서|이|가)?\s*${DU}`, "i"), (m) => put({ t: "sch", v: cl(kmOf(m[2], m[3]), 0.1, 3) })))
    take(/초품아[가-힣]{0,2}|초세권|(초등\s*)?(학교|초등)\s*(이|가|랑|하고|에|도)?\s*(가까|근처|앞|도보|옆|바로|인근|주변)[가-힣]*/, () => put({ t: "sch", v: 0.3 }));
  if (!take(new RegExp(String.raw`학원가?\s*(?:까지|에서|가|이)?\s*${DU}`, "i"), (m) => put({ t: "aca", v: cl(kmOf(m[1], m[2]), 0.3, 10) })))
    take(/학원가?[가-힣]{0,1}\s*((가까|근처|많|인근|주변|옆)[가-힣]*)?/, () => put({ t: "aca", v: 1 }));

  // 8) 연식·면적·세대수·전세가율('20년 이상'·'전세가율 70% 이상'은 앱에 없는 조건)
  take(/(\d{1,2})\s*년(차)?\s*(이상|넘은|넘는|초과)(?!\s*(살|산|거주|실거주|보유|다니|일))[가-힣]{0,2}(\s*(된|되는)(?=\s|$))?/, (m) => { r.chips.push({ t: "miss", v: `${m[1]}년 이상` }); });
  take(/전세가율\s*(?:이|은)?\s*(\d{2,3})\s*(%|프로|퍼센트)?\s*(이상|넘는|넘은|초과)[가-힣]{0,2}/, (m) => { r.chips.push({ t: "miss", v: `전세가율 ${m[1]}% 이상` }); });
  if (!take(/(\d{1,2})\s*년(차)?\s*(이내|안\s*된|안쪽|안|미만|이하|까지)[가-힣]{0,2}/, (m) => (+m[1] >= 1 && +m[1] <= 60 ? put({ t: "age", v: +m[1] }) : false)))
    if (!take(/((?:19|20)\d{2})\s*년(식)?\s*(이후|부터|넘은)[가-힣]{0,2}/, (m) => { const v = new Date().getFullYear() - +m[1] + 1; return v >= 1 && v <= 60 ? put({ t: "age", v }) : false; }))
      if (!take(/준\s*신축[가-힣]{0,2}/, () => put({ t: "age", v: 10 })))
        take(/신축[가-힣]{0,2}|새\s*아파트[가-힣]{0,1}/, () => put({ t: "age", v: 5 }));
  // 단위를 붙인 다른 면적('85㎡'·'84.9㎡'·'전용 60'·'114타입')은 드는 면적대로. 그 면적대로 거를 수 없는 '85㎡ 초과'·'100㎡ 이하'는 앱에 없는 조건
  const szU = take(/(전용\s*(?:면적\s*)?)?(\d{2,3}(?:\.\d+)?)\s*(㎡|m²|m2|제곱(?:미터)?|타입|형)?(?:형|대|짜리)?(?:\s*(이상|초과|넘는|넘은|이하|미만)[가-힣]{0,2})?(?:으로|로|은|는|이|의|도)?(?=\s|$|[,.?!])/i, (m) => {
    const v = +m[2], b = v < 300 ? band(v) : "etc";
    if (!(m[1] || m[3]) || /[\d.,]/.test(w[m.index! - 1] ?? "") || b === "etc" || ((v === 84 || v === 59) && m[3] !== "m²")) return false;
    const c = m[4], up = !!c && /이상|초과|넘/.test(c);
    if (c && (b === "L" ? !up : up)) r.chips.push({ t: "miss", v: `${m[2]}㎡ ${/넘/.test(c) ? "초과" : c}` }); else put({ t: "size", v: b as "59" | "84" | "L" });
  });
  if (!szU && !take(/국평[가-힣]{0,2}|국민\s*평형|3[0-5]\s*평[가-힣]{0,3}|(전용\s*)?84\s*(㎡|m2|제곱(미터)?|타입)?(형|로|짜리)?(?=\s|$|[,.?!은는])/i, () => put({ t: "size", v: "84" })))
    if (!take(/2[0-6]\s*평[가-힣]{0,3}|(전용\s*)?59\s*(㎡|m2|제곱(미터)?|타입)?(형|로|짜리)?(?=\s|$|[,.?!은는])|소형[가-힣]{0,2}|작은\s*평수/i, () => put({ t: "size", v: "59" })))
      take(/대형\s*(평수|평형|면적)?[가-힣]{0,2}|(4[0-9]|5[0-9]|6[0-9])\s*평[가-힣]{0,2}|큰\s*평수/, () => put({ t: "size", v: "L" }));
  take(/대단지[가-힣]{0,2}/, () => { if (!r.chips.some((c) => c.t === "hh")) put({ t: "hh", v: 1000 }); });
  if (!take(/전세가율\s*(?:이|은)?\s*(\d{2,3})\s*(%|프로|퍼센트)?(\s*(이하|미만|아래|밑|안))?[가-힣]{0,1}/, (m) => (+m[1] >= 20 && +m[1] <= 100 ? put({ t: "jr", v: +m[1] }) : false)))
    take(/전세가율\s*(이|은)?\s*(낮|안\s*높)[가-힣]*/, () => put({ t: "jr", v: 60 }));

  // 9) 우선순위로 읽는 말 · 못 거르는 말
  for (const [k, re] of PRI_W) take(re, () => { r.pri[k] = 5; });
  for (const [n, re] of MISS) if (take(re, () => true)) r.chips.push({ t: "miss", v: n });

  // 10) 지역(구·시), 없으면 역 이름 → 그 역 근처
  const ws = [...w.matchAll(/[^\s,.·/!?~()]+/g)].map((m) => ({ x: m[0], i: m.index! }));
  // 띄어 쓴 역 이름('구로 디지털단지')
  for (let i = 0; i + 1 < ws.length; i++) {
    const y = forms(ws[i + 1].x).find((z) => P.st.some((q) => q[0] === ws[i].x + z.replace(/역$/, "")) && z.length >= 2);
    if (y) { const e = ws[i + 1].i + ws[i + 1].x.length; ws.splice(i, 2, { x: ws[i].x + y.replace(/역$/, "") + "역", i: ws[i].i }); (ws[i] as { e?: number }).e = e; }
  }
  const regs: { v: string; li: number[] }[] = [];
  const gone: number[] = [];
  const free: number[] = [];
  let sdW = -1;
  const add = (g: { v: string; li: number[] }) => { if (!regs.some((x) => x.v === g.v)) regs.push(g); };
  for (let i = 0; i < ws.length; i++) {
    const x = ws[i].x, fs = forms(x);
    if (x.length > 12 || /\d/.test(x)) { free.push(i); continue; }
    if (fs.length > 1 && /도$/.test(x) && !(x in SIDO_OF) && fs.slice(1).some((y) => findRegion(y, P))) r.addR = true;
    const sd = fs.find((y) => y in SIDO_OF);
    if (sd) {
      const nx = ws[i + 1], g2 = nx && !/역$/.test(nx.x) ? forms(nx.x).map((y) => y.length >= 2 ? findRegion(sd + " " + y, P) : null).find(Boolean) : null;
      if (g2) { add(g2); gone.push(i, i + 1); i++; continue; }
      const g1 = findRegion(sd, P); // '광주'·'세종'
      if (g1) { add(g1); gone.push(i); continue; }
      sdW = i; gone.push(i); continue;
    }
    const al = fs.map((y) => ALIAS[y]).find(Boolean);
    if (al) { al.forEach((n) => { const g = findRegion(n, P); if (g) add(g); }); gone.push(i); continue; }
    let ok = false;
    for (const y of fs) {
      if (y.length < 2 || /역$/.test(y)) continue;
      const amb: string[] = [], g = findRegion(y, P, amb), word = WORD_R.has(y);
      if (g) {
        if (word && !(i > 0 && gone.includes(i - 1) && regs.some((q) => g.li.every((l) => q.li.includes(l))))) continue;
        add(g); ok = true; break;
      }
      if (amb.length > 1 && !word && !r.amb) { r.amb = { n: y, sd: amb }; ok = true; break; }
    }
    if (ok) gone.push(i); else free.push(i);
  }
  // 넣어 둔 지역 + 모르는 말 + 새 지역('관악구 버리고 광명'): 새 지역으로 바꿈. '관악구랑 광명'·'관악구, 광명'은 둘 다
  const curR = cur.flatMap((c) => (c.t === "region" ? c.li : []));
  if (curR.length && regs.length === 2 && regs[0].li.every((l) => curR.includes(l)) && !regs[1].li.some((l) => curR.includes(l))) {
    const a = gone.map((i) => ws[i]).filter((x) => forms(x.x).some((y) => { const g = y.length > 1 && findRegion(y, P); return g && g.v === regs[0].v; }))[0], b = gone.map((i) => ws[i]).filter((x) => forms(x.x).some((y) => { const g = y.length > 1 && findRegion(y, P); return g && g.v === regs[1].v; }))[0];
    const mid = a && b && b.i > a.i ? w.slice(a.i + a.x.length, b.i).trim() : "";
    if (a && b && b.i > a.i && !/(이?랑|하고|와|과|도|및)$/.test(a.x) && (/보다(는|도)?$/.test(a.x) || (/^[가-힣\s]{2,12}$/.test(mid) && !/그리고|또는|이나|아니면|혹은|둘|같이|함께|및/.test(mid)))) { r.rm.push({ t: "region", li: regs[0].li, n: regs[0].v }); regs.shift(); if (mid) w = w.slice(0, a.i + a.x.length) + " ".repeat(b.i - a.i - a.x.length) + w.slice(b.i); }
  }
  // '수원 영통'처럼 큰 곳 안의 작은 곳을 같이 말하면 작은 곳만
  const keep = regs.filter((a) => !regs.some((b) => b !== a && b.li.length < a.li.length && b.li.every((l) => a.li.includes(l)))).slice(0, 3);
  if (r.amb && keep.length) { // 같은 말 안에 이름이 하나로 정해지는 시·도가 있으면 그쪽
    const g = P.lv.find((l) => l[0] === keep[0].li[0])?.[1];
    if (g && r.amb.sd.includes(g)) { const q = findRegion(g + " " + r.amb.n, P); if (q) { keep.push(q); r.amb = null; } }
  }
  if (sdW >= 0 && !regs.length && !r.amb) r.sido = SIDO_OF[forms(ws[sdW].x).find((y) => y in SIDO_OF)!];
  keep.forEach((g) => r.chips.push({ t: "region", v: g.v, li: g.li }));
  const cmC = r.chips.find((c) => c.t === "cm") as Extract<Chip, { t: "cm" }> | undefined, needP = !!cmC && !cmC.n && !(curCm?.t === "cm" && curCm.n);
  if (!r.chips.some((c) => c.t === "place")) for (const i of free) {
    const x = ws[i].x, y = forms(x).find((z) => z.length >= 2 && (/역$/.test(z) || !WORD_S.has(z)) && P.st.some((q) => q[0] === z.replace(/역$/, "")));
    if (!y || FILLER.test(x)) continue;
    const p = findPlace(y, P);
    if (p) { if (needP) put({ t: "cm", v: cmC!.v, ...p }); else r.chips.push({ t: "place", v: /역/.test(x) ? 1 : 2, ...p }); gone.push(i); break; }
  }
  for (const i of gone) { const e = (ws[i] as { e?: number }).e ?? ws[i].i + ws[i].x.length; w = w.slice(0, ws[i].i) + " ".repeat(e - ws[i].i) + w.slice(e); }

  // 11) 남은 말. 못 뺀 말('임대 빼고')은 찾지 못하는 조건으로 알리고 AI에 보내지 않음
  const means = (x: string) => !!x && !FILL2.test(x) && !forms(x).some((y) => FILLER.test(y)) && !/^[ㄱ-ㅎㅏ-ㅣ]+$/.test(x) && !(x.length === 1 && /[가-힣]/.test(x));
  for (const q of noRm) if (w.slice(q.a, q.a + q.x.length) === q.x && means(q.x) && !/\d/.test(q.x) && !/지\s*(않|마|말)/.test(w.slice(q.a + q.x.length, q.b + 3))) { r.chips.push({ t: "miss", v: `${/^나홀로/.test(q.x) ? "나홀로" : forms(q.x).pop()} 빼기` }); w = w.slice(0, q.a) + " ".repeat(q.b - q.a) + w.slice(q.b); }
  r.left = w.split(/[\s,.·/!?~()'"…]+/).filter(means).join(" ");
  if (!/[가-힣A-Za-z]{2,}|\d/.test(r.left)) r.left = "";
  return r;
}

/** 조건만(점검·간단한 쓰임) */
export const localChips = (t: string, P: Places): Chip[] => {
  const r = readSay(t, P);
  return r.chips;
};

/** AI 답(left만 보낸 것)을 앱이 읽은 조건에 더함: 앱이 읽은 종류가 우선. 보낸 글에 없는 지역·장소·숫자는 AI가 지어낸 것으로 보고 버림 */
export function addAi(app: Chip[], out: unknown, sent: string, P: Places): { chips: Chip[]; pri: Partial<Pri>; dropped: number } | null {
  const p = parseChips(out, P);
  if (!p) return null;
  const flat = sent.replace(/\s/g, ""), said = (n: string) => { const x = n.replace(/\s/g, ""); return [x, x.replace(/(시|구|군|역)$/, ""), ...n.split(" ").map((y) => y.replace(/(시|구|군)$/, ""))].some((y) => y.length >= 2 && flat.includes(y)); };
  const nums = (sent.match(/\d+(?:\.\d+)?/g) || []).length > 0;
  const add = p.chips.filter((c) => {
    if (c.t === "pmax" || c.t === "jmax") return false;   // 금액은 보내지 않으므로 AI 가격은 늘 지어낸 값
    if (c.t === "bud") return false;                      // 내 예산은 앱이 읽음
    if (c.t === "region") return said(c.v) && !app.some((x) => x.t === "region" && x.li.some((l) => c.li.includes(l)));
    if (c.t === "place") return said(c.n) && !app.some((x) => x.t === "place");
    if (c.t === "cm") return (c.n ? said(c.n) : nums) && !app.some((x) => x.t === "cm");
    if (c.t === "stn") return /역|지하철|전철|교통/.test(sent) && !app.some((x) => x.t === "stn");
    if (c.t === "miss") return !app.some((x) => x.t === "miss" && x.v === c.v);
    return !app.some((x) => x.t === c.t);
  });
  const g = priGiven(out), pri: Partial<Pri> = {};
  if (p.pri) g.forEach((k) => { pri[k] = p.pri![k]; });
  return { chips: [...app, ...add], pri, dropped: p.dropped };
}
/** 말한 우선순위 항목만 바꿈 */
export const addPri = (cur: Pri, a: Partial<Pri>): Pri => { const ks = PRI_KEYS.filter((k) => a[k] != null); return mergePri(cur, { ...PRI0, ...a } as Pri, ks); };
