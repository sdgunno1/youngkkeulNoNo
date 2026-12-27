// 정책·금융·청약 규칙 값 한곳(출처·시행일·확인일). 대출·세금·HUG·청약 계산과 화면 글은 모두 여기 값을 읽는다
// at(키, 날짜) = 그날 효력 있는 항목(날짜 기본값 = 오늘, 한국 시간). until이 지난 항목은 sunset이면 없음(null), 아니면 '확인 필요'를 붙여 그대로 씀
// 출처는 공식 원문만(국가법령정보센터·금융위원회·국토교통부·주택도시기금·HUG·청약홈·행정안전부). 공식 대조: 2026-12-23~24
// verify = 공식 원문으로 확인 못 한 점(화면에 '확인 필요'로 보임). 확인 못 한 값은 기존 동작을 그대로 두고 이유만 적는다
import type { Sd, SdOld } from "./sido";
export interface Src { title: string; url: string }
export interface Entry<T> {
  value: T; src: Src;
  /** 시행(효력) 시작일 YYYY-MM-DD */ eff: string;
  /** 마지막 효력일(있으면) */ until?: string;
  /** until 뒤에는 규칙 자체가 없음(예: 감면 일몰) */ sunset?: boolean;
  /** 공식 원문 확인일 */ checked: string;
  note?: string;
  /** 확인 못 한 점 */ verify?: string;
}

/** 오늘(한국 시간) YYYY-MM-DD */
export const todayKST = (now = Date.now()) => new Date(now + 9 * 36e5).toISOString().slice(0, 10);

const C1 = "2026-12-23", C2 = "2026-12-24", C3 = "2026-12-26";
/** 시·도 이름 목록: sido.ts의 짧은 이름(옛 '광주'·'전남' 포함)이 아니면 tsc가 잡음. 값·타입(string[])은 그대로 */
const sd = (a: (Sd | SdOld)[]): string[] => a;
const LAW = "https://www.law.go.kr/법령/";
export const SRC = {
  dsr: { title: "금융위원회 은행업감독규정 일부개정(DSR)", url: "https://www.fsc.go.kr/po040200/78432" },
  stress: { title: "금융위원회 가계부채 점검회의(2026-12-10) 표1·표2", url: "https://www.fsc.go.kr/no010101/88341" },
  cap0627: { title: "금융위원회 가계부채 관리 강화 방안(2025-06-27)", url: "https://www.fsc.go.kr/no010101/84824" },
  cap1015: { title: "금융위원회 대출수요 관리 방안(2025-10-15)", url: "https://www.fsc.go.kr/po010101/85432" },
  ltv: { title: "국토교통부 규제지역 추가 지정(2026-06-30) 참고1", url: "https://www.molit.go.kr/USR/NEWS/m_72/dtl.jsp?lcmspage=1&id=95092167" },
  ddd: { title: "주택도시기금 내집마련 디딤돌대출", url: "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030101.jsp" },
  nw: { title: "주택도시기금 신혼부부전용 구입자금", url: "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030601.jsp" },
  bb: { title: "주택도시기금 신생아 특례 디딤돌대출", url: "https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030801.jsp" },
  jl: { title: "주택도시기금 버팀목전세자금", url: "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05020101.jsp" },
  jlYg: { title: "주택도시기금 청년전용 버팀목전세자금", url: "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05020301.jsp" },
  jlNw: { title: "주택도시기금 신혼부부전용 전세자금", url: "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05020401.jsp" },
  jlBb: { title: "주택도시기금 신생아 특례 버팀목대출", url: "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05021401.jsp" },
  acq: { title: "지방세법 제11조", url: LAW + "지방세법/제11조" },
  edu: { title: "지방세법 제151조", url: LAW + "지방세법/제151조" },
  rural: { title: "농어촌특별세법 제4·5조", url: LAW + "농어촌특별세법/제5조" },
  first: { title: "지방세특례제한법 제36조의3", url: LAW + "지방세특례제한법/제36조의3" },
  pd: { title: "행정안전부 인구감소지역 지정", url: "https://www.mois.go.kr/frt/sub/a06/b06/populationDecline/screen.do" },
  broker: { title: "공인중개사법 시행규칙 별표1", url: LAW + "공인중개사법시행규칙/제20조" },
  hug: { title: "HUG 전세보증금반환보증 상품개요", url: "https://www.khug.or.kr/hug/web/ig/dr/igdr000001.jsp" },
  hugWarn: { title: "HUG 전세사기예방센터 「이 집 얼마예요?」", url: "https://www.khug.or.kr/jeonse/web/s03/s030104.jsp" },
  uw: { title: "청약홈 특별공급 안내(도시근로자 월평균소득)", url: "https://www.applyhome.co.kr/ar/ara/selectSubscrptIntroSpetialView.do" },
  r4: { title: "주택공급에 관한 규칙 제4조", url: LAW + "주택공급에관한규칙/제4조" },
  r10: { title: "주택공급에 관한 규칙 제10조", url: LAW + "주택공급에관한규칙/제10조" },
  r27: { title: "주택공급에 관한 규칙 제27·28조", url: LAW + "주택공급에관한규칙/제28조" },
  r35: { title: "주택공급에 관한 규칙 제35조의3·41·43조", url: LAW + "주택공급에관한규칙/제41조" },
  r43: { title: "주택공급에 관한 규칙 제43조", url: LAW + "주택공급에관한규칙/제43조" },
  r48: { title: "주택공급에 관한 규칙 제48조", url: LAW + "주택공급에관한규칙/제48조" },
  byl1: { title: "주택공급에 관한 규칙 별표1(가점)", url: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylSeq=18618101&lsiSeq=292055&viewerPopYn=Y" },
  byl2: { title: "주택공급에 관한 규칙 별표2(예치금)", url: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylSeq=18618103&lsiSeq=292055&viewerPopYn=Y" },
  pub6: { title: "공공주택 특별법 시행규칙 별표6", url: "https://www.law.go.kr/LSW/lsBylInfoPLinkR.do?bylSeq=18597867&lsiSeq=291921&viewerPopYn=Y" },
  gj: { title: "청약홈 공고 2026000447(국토교통부 주택기금과-13229 인용)", url: "https://static.applyhome.co.kr/ai/aia/getAtchmnfl.do?houseManageNo=2026000447&pblancNo=2026000447&atchmnflSeqNo=2050138&atchmnflSn=5" },
  reg: { title: "국토교통부 수도권 규제지역 유지(2026-12-18)", url: "https://www.molit.go.kr/USR/NEWS/m_72/dtl.jsp?lcmspage=1&id=95092762" },
  per: { title: "국토교통부 토지거래허가구역 연장(2026-12-18)", url: "https://www.korea.kr/news/policyNewsView.do?newsId=148978329" },
  per0: { title: "관계부처 합동 토지거래허가구역 지정(2025-10-15)", url: "https://www.korea.kr/news/policyNewsView.do?newsId=148950973" },
  per3: { title: "국토교통부 규제지역 추가·경기도 허가구역 지정(2026-06-30)", url: "https://www.korea.kr/news/policyNewsView.do?newsId=148967354" },
} satisfies Record<string, Src>;

const e = <T,>(value: T, src: Src, eff: string, checked: string, o: Partial<Entry<T>> = {}): Entry<T> => ({ value, src, eff, checked, ...o });
type Pair = [number, number];
/** [가구원 1인, 맞벌이] 소득 % */
type IncRow = [Pair, Pair | null, Pair];

export const P = {
  // ── 대출(은행) ──
  /** DSR 한도(은행권, 총대출 1억 원 초과 차주) */
  dsr: [e(0.4, SRC.dsr, "2022-09-01", C1, { note: "은행 40%, 비은행 50%. 시행일은 확인한 고시 게시본 날짜" })],
  /** 스트레스 DSR: [스트레스 금리 %p, 기본 적용비율]. metro = 수도권·규제지역 주담대, local = 지방(규제지역 밖) 주담대 */
  stress: [
    e({ metro: [3.0, 1] as Pair, local: [1.5, 0.5] as Pair }, SRC.stress, "2025-10-16", C2, { until: "2026-12-31", note: "수도권·규제 3.0%(10.15 대책 하한)×3단계 100%, 지방 1.5%×2단계 50%" }),
    e({ metro: [3.0, 1] as Pair, local: [1.5, 0.5] as Pair }, SRC.stress, "2027-01-01", C2, { until: "2027-06-30", note: "2027 상반기: 수도권·규제 3단계 100%, 지방 2단계 50% 유지", verify: "2027 상반기 스트레스 금리 수준은 12월말 은행연합회 고시 예정(2026-12-24 미고시) — 하한값(수도권·규제 3.0%, 지방 1.5%)으로 계산" }),
  ],
  /** 대출유형별 적용비율(표2): 고정(주기) 기간 ÷ 만기 구간 [30% 미만, 30~50%, 50~70%, 70% 이상] × [3단계, 2단계]. 5년 미만·변동형 100% */
  stressType: [e({ under5: 5, bands: [0.3, 0.5, 0.7], mix: [[0.8, 0.6], [0.6, 0.4], [0.4, 0.2], [0, 0]] as Pair[], cyc: [[0.4, 0.3], [0.3, 0.2], [0.2, 0.1], [0, 0]] as Pair[] }, SRC.stress, "2025-07-01", C2)],
  /** 수도권·규제지역 주택구입 주담대 한도: [주택 시가 이하(억), 한도(억)] */
  loanCap: [
    e([[Infinity, 6]] as Pair[], SRC.cap0627, "2025-06-28", C1, { note: "최대 6억" }),
    e([[15, 6], [25, 4], [Infinity, 2]] as Pair[], SRC.cap1015, "2025-10-16", C1, { note: "15억 이하 6억, 15억 초과~25억 4억, 25억 초과 2억" }),
  ],
  /** 주담대 만기 상한(수도권·규제지역) */
  term: [e(30, SRC.ltv, "2025-06-28", C1)],
  /** LTV(무주택): 비규제 70%, 규제지역 40%, 생애최초 수도권·규제 70%·지방 80% */
  ltv: [e({ base: 0.7, reg: 0.4, first: 0.7, firstLocal: 0.8 }, SRC.ltv, "2025-10-16", C2, { note: "생애최초 수도권·규제 70%: 2025-06-28부터(금융위 2025-06-27)" })],
  // ── 정책대출(주택도시기금, 2025-06-27 이후 계약분) ──
  pol: [e({
    ddd: { inc: [6000, 7000, 8500], cap: [5, 6], lim: [2, 2.4, 3.2], r: [2.85, 4.15] as Pair, kids: 2, single: { cap: 3, lim: [1.5, 2] as Pair, area: 60, age: 30 } },
    /** 신혼: 혼인 yrs년 이내 */ nw: { inc: 8500, cap: 6, lim: 3.2, r: [2.55, 3.85] as Pair, yrs: 7 },
    /** 신생아 특례: 대출접수일 기준 yrs년 안 출산·입양 */ bb: { inc: [13000, 20000] as Pair, cap: 9, lim: 4, r: [1.8, 4.5] as Pair, yrs: 2 },
    ltv: 0.7, ltvLocal: 0.8, dti: 0.6, net: 5.11, netYear: 2026, area: 85,
  }, SRC.ddd, "2025-06-27", C1, { note: "LTV 70%, 생애최초(디딤돌·신생아)·신혼전용은 수도권·규제지역 밖 80%. 1인 가구(만 30세 이상 미혼 단독세대주) 60㎡·3억·한도 1.5억(생애최초 2억)", verify: "순자산 5.11억은 2026년도 기준값(2027년도 값 발표일 확인 못 함)" })],
  // ── 전세대출(주택도시기금 4종, 새로 계약할 때) ── 금액은 만 원, [수도권, 그 밖]
  jl: [e({
    /** 성년 */ adult: 19, /** 부부 합산 연소득(일반·청년): 기본, 2자녀 이상, 신혼 */ inc: [5000, 6000, 7500],
    /** 일반 버팀목: [기본, 신혼·2자녀 이상]. cap 보증금 상한, lim 한도, pct 보증금 대비 % */ std: { cap: [[30000, 20000], [40000, 30000]], lim: [[12000, 8000], [25000, 16000]], pct: [70, 80], r: [2.5, 3.5] as Pair },
    /** 청년전용. u25: 만 25세 미만 단독세대주 [나이, 한도, 전용 ㎡] */ yg: { age: [19, 34] as Pair, cap: 30000, lim: 15000, u25: [25, 12000, 60], pct: 80, r: [2.2, 3.3] as Pair },
    /** 신혼부부전용: 혼인 yrs년 이내·mon개월 안 결혼 예정. 연소득이 inc를 넘어도 신청인이 ap 이하면 됨 */ nw: { yrs: 7, mon: 3, inc: 7500, ap: 5000, cap: [40000, 30000], lim: [25000, 16000], pct: 80, r: [1.9, 3.3] as Pair },
    /** 신생아 특례: yrs년 안 출산·입양(임신 중은 빠짐). inc [기본, 맞벌이(각자 기본 이하)] */ bb: { yrs: 2, inc: [13000, 20000], cap: [50000, 40000], lim: 24000, pct: 80, r: [1.3, 4.3] as Pair },
    /** 부부 순자산 */ net: 34500, area: 85, /** 수도권 밖 읍·면 */ areaR: 100,
  }, SRC.jl, "2025-06-28", C3, { note: "2025-06-27까지 계약한 건은 옛 한도(넣지 않음). 상품별 출처 jlYg·jlNw·jlBb", verify: "담보별 한도(보증기관 심사)는 계산할 수 없음. 순자산 3.45억은 2026년도 기준값" })],
  // ── 세금·중개 ──
  /** 취득세(주택 유상거래): lo억 이하 rLo, hi억 초과 rHi, 그 사이 (가액×2/3억 − 3)% */
  acq: [e({ lo: 6, hi: 9, rLo: 0.01, rHi: 0.03 }, SRC.acq, "2026-07-01", C1, { note: "시행일은 확인한 법률 현행본(제11조①8호 내용은 그대로)" })],
  /** 지방교육세: 취득세율 × half로 낸 금액의 rate */
  edu: [e({ half: 0.5, rate: 0.2 }, SRC.edu, "2026-07-01", C1)],
  /** 농어촌특별세: 표준세율 rate로 낸 취득세의 mul, 감면세액의 cut. 전용 area㎡ 이하 비과세 */
  rural: [e({ rate: 0.02, mul: 0.1, cut: 0.2, area: 85 }, SRC.rural, "2026-05-12", C2, { verify: "수도권 밖 비도시 읍·면 100㎡ 예외는 넣지 않음" })],
  /** 생애최초 취득세 감면: max(만 원) 이하, amt 공제(인구감소지역 amtPd) */
  first: [e({ max: 120000, amt: 200, amtPd: 300 }, SRC.first, "2026-01-01", C1, { until: "2028-12-31", sunset: true, note: "12억 이하·본인 거주·미성년 제외, 3년 안 매각·임대 시 추징. 인구감소지역 주택 300만(제1호 라목)", verify: "감면분이 지방교육세에도 미치는지 공식 해석 확인 못 함 — 감면 없이 계산(더 많이 나옴)" })],
  /** 인구감소지역(지방자치분권 및 균형성장에 관한 특별법 제2조, 2026-10-20 시행 92곳·인구활력+ 3곳 포함, 관심지역 18곳 제외) */
  pd: [e({
    부산: ["금정구", "서구", "영도구", "동구"], 대구: ["군위군", "남구", "서구"], 인천: ["강화군", "옹진군"], 경기: ["가평군", "동두천시", "연천군"],
    강원: ["고성군", "삼척시", "양구군", "양양군", "영월군", "정선군", "철원군", "태백시", "평창군", "홍천군", "화천군", "횡성군"],
    충북: ["괴산군", "단양군", "보은군", "영동군", "옥천군", "제천시"], 충남: ["공주시", "금산군", "논산시", "보령시", "부여군", "서천군", "예산군", "청양군", "태안군"],
    전북: ["고창군", "김제시", "남원시", "무주군", "부안군", "순창군", "임실군", "장수군", "정읍시", "진안군"],
    전남광주: ["강진군", "고흥군", "곡성군", "구례군", "담양군", "보성군", "신안군", "영암군", "완도군", "장성군", "장흥군", "진도군", "함평군", "해남군", "화순군", "영광군"],
    경북: ["고령군", "문경시", "봉화군", "상주시", "성주군", "안동시", "영덕군", "영양군", "영주시", "영천시", "울릉군", "울진군", "의성군", "청도군", "청송군"],
    경남: ["거창군", "고성군", "남해군", "밀양시", "산청군", "의령군", "창녕군", "통영시", "하동군", "함안군", "함양군", "합천군"],
  } as Record<string, string[]>, SRC.pd, "2026-10-20", C2, { note: "5년 단위 지정" })],
  /** 중개보수 상한(매매·교환): [이 금액 미만(만 원), 상한요율, 한도(만 원)] */
  broker: [e([[5000, 0.006, 25], [20000, 0.005, 80], [90000, 0.004], [120000, 0.005], [150000, 0.006], [Infinity, 0.007]] as [number, number, number?][], SRC.broker, "2021-10-19", C1)],
  // ── 전세(HUG) ──
  hug: [e({ ltv: 0.9, senior: 0.6, pubMul: 1.4, capMetro: 70000, capElse: 50000, due: "1/2" }, SRC.hug, "2023-05-01", C1, { note: "보증금+선순위 ≤ 주택가격×90%(2023-05-01 신규), 선순위 ≤ 60%, 보증금 수도권 7억·그 외 5억, 공시가격×140%(2023-01-01 신규), 계약기간 1/2 전 신청" })],
  /** HUG 전월세전환율(신규 신청 건, %) */
  hugConv: [e(6.5, SRC.hug, "2026-07-01", C1), e(6.7, SRC.hug, "2027-01-01", C1)],
  /** HUG 안내 '보증금이 시세의 80%를 넘으면 피하는 게 좋아요'(규정 아닌 안내, 시행일 표시 없어 확인일을 씀) */
  hugWarn: [e(0.8, SRC.hugWarn, C2, C2)],
  // ── 청약 ──
  /** 전년도 도시근로자 가구원수별 월평균소득(원): 3인 이하·4·5·6·7·8인, 9인 이상은 8인 + add × (가구원 − 8) */
  uw: [e({ year: 2025, m: [7533763, 8802202, 9326985, 9906263, 10485541, 11064819], add: 579278 }, SRC.uw, "2026-12-11", C1, { note: "2025년도 기준표 — 시행일은 공고 2026000610(2026-12-11)에서 쓰인 것을 확인한 날짜", verify: "2026년도 기준표로 바뀌는 날짜 확인 못 함(청약홈 표가 바뀌면 교체)" })],
  /** 민영 특공 소득 %: [우선 [외벌이, 맞벌이], 일반 [..], 신청 상한 [..]] */
  spIncPriv: [e({ nw: [[100, 120], [140, 160], [140, 160]] as IncRow, lf: [[130, 130], [160, 160], [160, 160]] as IncRow, bb: [[130, 130], [160, 160], [160, 160]] as IncRow }, SRC.r35, "2026-11-24", C1)],
  /** 공공분양 특공 소득 %(별표6). 지분적립형·이익공유형·토지임대부(별표6의5·6의6) 신혼은 nw2 */
  spIncPub: [e({ nw: [[100, 120], [130, 140], [130, 200]] as IncRow, nw2: [[130, 140], [130, 140], [130, 200]] as IncRow, lf: [[100, 120], [130, 140], [130, 200]] as IncRow, bb: [[100, 120], [140, 150], [140, 200]] as IncRow, mc: [[120, 130], null, [120, 200]] as IncRow, op: [[120, 130], null, [120, 200]] as IncRow, yg: [[140, 140], null, [140, 140]] as IncRow }, SRC.pub6, "2026-11-13", C2, { verify: "청년(본인 소득 140%)과 별표6의5·6의6 값은 원문을 다시 열어 확인하지 못함" })],
  /** 가점 상한(별표1) */
  score: [e({ home: 32, dep: 35, acct: 17, sp: 3, total: 84 }, SRC.byl1, "2026-11-24", C1)],
  /** 부양가족 인정: 30세 이상 자녀 같은 등본 yrs년, abroad = 최근 3년 안 90일 넘게 계속 해외 체류 시 제외 */
  dep30: [
    e({ yrs: 1, abroad: false }, SRC.byl1, "2026-11-24", C1),
    e({ yrs: 3, abroad: true }, SRC.byl1, "2027-11-25", C1, { note: "국토교통부령 제1635호 부칙: 2027-11-25 이후 공고부터. 30세 미만 자녀가 공고일에 국내 체류면 해외 체류 예외" }),
  ],
  /** 미성년 때 가입기간 인정: 2023년 이전분 pre년, 합쳐 max년 */
  minorAcct: [e({ pre: 2, max: 5 }, SRC.r10, "2026-11-24", C1)],
  /** 1순위(제27조①1호·제28조①1호): 가입 개월·국민 납입 횟수·시·도지사 연장 상한 */
  rank1: [e({ cap: { mo: 12, pay: 12, ext: 24 }, loc: { mo: 6, pay: 6, ext: 12 }, hot: { mo: 24, pay: 24, ext: 24 }, wk: { mo: 1, pay: 0, ext: 1 }, /** 국민주택 순차: pubHome년 이상 무주택 + 저축총액 순(제27조) */ pubHome: 3 }, SRC.r27, "2026-11-24", C1, { note: "투기과열·청약과열: 2년(국민 24회)+세대주+5년 안 세대 당첨 없음(민영은 2주택 이상 세대 아님). 위축지역 1개월" })],
  /** 특별공급 통장(제48조): 가입 mo개월 + 국민 pay회 / 민영 예치금 */
  sp48: [e({ mo: 6, pay: 6 }, SRC.r48, "2026-11-24", C1)],
  /** 생애최초 국민주택 저축액(만 원, 제43조) */
  firstSave: [e(600, SRC.r43, "2026-11-24", C1)],
  /** 특별공급 자격 숫자: 신혼 혼인 nwYrs년 이내(제41조), 노부모 opAge세 이상 opYrs년 부양(제46조), 청년 yg세(제35조의2), 신생아 bbAge세 미만(제35조의3), 다자녀 미성년 mcKids명(제40조) */
  spRule: [e({ nwYrs: 7, opAge: 65, opYrs: 3, yg: [19, 39] as Pair, bbAge: 2, mcKids: 2 }, SRC.r35, "2026-11-24", C1)],
  /** 민영 예치금(별표2, 만 원): area㎡ 이하 구간별 [85, 102, 135, 모든 면적]. A = 특별시·부산, B = 그 밖 광역시, C = 그 외 */
  deposit: [e({ area: [85, 102, 135], A: [300, 600, 1000, 1500], B: [250, 400, 700, 1000], C: [200, 300, 400, 500], cityA: sd(["서울", "부산"]), cityB: sd(["인천", "대구", "광주", "대전", "울산"]), unsure: sd(["세종"]) }, SRC.byl2, "2023-05-10", C1, { note: "공고일 현재 신청자 주민등록 지역 기준. 전남광주는 옛 광주광역시 = 그 밖 광역시, 옛 전라남도 = 그 외(주택기금과-13229)", verify: "세종특별자치시 등급 공식 해석 확인 못 함" })],
  /** 사는 지역(제4조): ③ 같은 광역권, ①3호 해당 지역 밖 거주자도 대상인 곳 [이름, 공고명·주소 정규식] */
  region: [e({
    groups: [sd(["서울", "인천", "경기"]), sd(["대전", "세종", "충남"]), sd(["충북"]), sd(["광주", "전남", "전남광주"]), sd(["전북"]), sd(["대구", "경북"]), sd(["부산", "울산", "경남"]), sd(["강원"])],
    exc: [["행정중심복합도시 예정지역", "행정중심복합도시"], ["도청이전신도시", "도청(이전)?신도시"], ["혁신도시", "혁신도시"], ["기업도시", "기업도시"], ["산업단지", "산업단지"], ["도심융합특구", "도심융합특구"]] as [string, string][],
    excSgg: ([["평택시등", "경기", "평택시"]] satisfies [string, Sd, string][]) as [string, string, string][],
    /** 수도권 투기과열지구 거주기간 우선(년, 제4조) */ resHot: 2,
  }, SRC.r4, "2026-11-24", C1, { verify: "위축지역(①3호아) 목록 확인 못 함 · 평택시등·산업단지 등은 공고마다 대상이 달라 공고 확인" })],
  /** 전남광주 공고의 옛 광주광역시 구(나머지 시·군은 옛 전라남도) */
  gjOld: [e(["동구", "서구", "남구", "북구", "광산구"], SRC.gj, "2026-07-01", C2, { note: "통합 전 관할의 주택 공급대상지역·예치금 기준 유지(국토교통부 주택기금과-13229, 2026-06-15)" })],
  /** 투기과열지구·조정대상지역(청약과열지역): [시·도, 시·군·구('|'로 여럿, '*' = 나머지 전부), 효력일]. 지도 자료(build.py)의 규제 표시와 같은 목록 */
  reg: [e({ asOf: "2026-12-18", areas: ([
    ["서울", "강남구|서초구|송파구|용산구", "2017-08-03"], ["서울", "*", "2025-10-16"],
    ["경기", "과천시|광명시|성남시 분당구|성남시 수정구|성남시 중원구|수원시 영통구|수원시 장안구|수원시 팔달구|안양시 동안구|용인시 수지구|의왕시|하남시", "2025-10-16"],
    ["경기", "화성시 동탄구|용인시 기흥구|구리시", "2026-07-01"],
  ] satisfies [Sd, string, string][]) as [string, string, string][] }, SRC.reg, "2025-10-16", C1, { note: "2025-10-15·2026-06-30 발표, 2026-12-18 유지 발표" })],
  /** 아파트 토지거래허가구역: [시·도, 시·군·구('*' = 전부), 시작, 끝, 아파트만인지, 출처]. 강남·서초·송파·용산은 이보다 먼저 지정돼 시작일은 화면에 쓰지 않음 */
  per: [e({ areas: ([
    ["서울", "*", "2025-10-20", "2027-06-30", false, "per"],
    ["경기", "과천시|광명시|성남시 분당구|성남시 수정구|성남시 중원구|수원시 영통구|수원시 장안구|수원시 팔달구|안양시 동안구|용인시 수지구|의왕시|하남시", "2025-10-20", "2027-06-30", false, "per"],
    ["경기", "화성시 동탄구|용인시 기흥구|구리시", "2026-07-05", "2027-12-31", true, "per3"],
  ] satisfies [Sd, string, string, string, boolean, "per" | "per3"][]) as [string, string, string, string, boolean, "per" | "per3"][] }, SRC.per, "2025-10-20", "2026-12-27", { note: "지정 2025-10-15 발표(SRC.per0), 2026-12-18 연장 발표. 허가 전 계약은 효력 없음(부동산거래신고법 제11조), 거주 2년(같은 법 시행령 제14조)", verify: "동탄·기흥·구리는 국토교통부 발표의 지정 계획과 2026-06-30 경기도 공고 보도로 확인. 공고 원문은 못 읽음" })],
  /** 위축지역(1순위 1개월·전국 청약) */
  wk: [e([] as string[], SRC.r27, "2026-11-24", C1, { verify: "위축지역 지정 목록을 공식 자료에서 확인 못 함" })],
};
export type PKey = keyof typeof P;
type Val<K extends PKey> = (typeof P)[K][number]["value"];

/** 그날(기본 오늘) 효력 있는 항목. 첫 시행일보다 앞이면 가장 이른 항목, until 지났으면 sunset은 null·아니면 '확인 필요' 붙임 */
export function at<K extends PKey>(k: K, d: string = todayKST()): Entry<Val<K>> | null {
  const L = P[k] as Entry<Val<K>>[];
  let x = L[0];
  for (const y of L) if (y.eff <= d) x = y;
  if (x.until && d > x.until) return x.sunset ? null : { ...x, verify: `${x.verify ? x.verify + " · " : ""}${x.until} 뒤 값은 확인 필요` };
  return x;
}
/** 그날 값(sunset이 지나 없으면 오류 — sunset 항목은 at으로 읽을 것) */
export const val = <K extends PKey>(k: K, d?: string): Val<K> => at(k, d)!.value;

// ── 자주 쓰는 계산 ──
export const pc = (r: number) => `${+(r * 100).toFixed(1)}%`;
/** 가구원 수 → 도시근로자 월평균소득(원) */
export function uwOf(hm: number, d?: string): number {
  const u = val("uw", d), n = Math.max(1, Math.floor(hm || 3));
  return n <= 3 ? u.m[0] : n <= 8 ? u.m[n - 3] : u.m[5] + u.add * (n - 8);
}
/** 대출유형별 적용비율. t: var 변동형 · mix5 혼합형 5년 고정 · cyc5 주기형 5년 · fix 만기까지 고정, yrs: 만기(년), stage3: 3단계(수도권·규제) */
export type LType = "var" | "mix5" | "cyc5" | "fix";
export function typeRatio(t: LType, yrs: number, stage3: boolean, d?: string): number {
  if (t === "var") return 1;
  const s = val("stressType", d), fix = t === "fix" ? yrs : 5;
  if (fix < s.under5) return 1;
  const share = fix / Math.max(1, yrs), i = s.bands.findIndex((b) => share < b), row = (t === "cyc5" ? s.cyc : s.mix)[i < 0 ? 3 : i];
  return row[stage3 ? 0 : 1];
}
/** 스트레스 가산 금리(%p): 스트레스 금리 × 기본 적용비율 × 유형비율 */
export function stressAdd(metro: boolean, t: LType, yrs: number, d?: string): number {
  const [r, b] = val("stress", d)[metro ? "metro" : "local"];
  return r * b * typeRatio(t, yrs, metro, d);
}
/** 수도권·규제지역 주담대 한도(억): 집값(억) 구간별 */
export const capAt = (p: number, d?: string) => (val("loanCap", d).find(([hi]) => p <= hi) ?? [0, 0])[1];
/** 투기과열·청약과열 효력일(목록에 없으면 null) */
export function regSince(s: string, f: string, d?: string): string | null {
  for (const [ss, ff, since] of val("reg", d).areas) if (ss === s && (ff === "*" || ff.split("|").includes(f))) return since;
  return null;
}
/** 아파트 토지거래허가구역이면 끝나는 날·아파트만인지. 끝난 뒤에는 end(연장 확인 필요). 목록에 없거나 시작 전이면 null */
export function permitOf(s: string, f: string, d: string = todayKST()): { until: string; apt: boolean; end: boolean; src: "per" | "per3" } | null {
  for (const [ss, ff, a, z, apt, src] of val("per", d).areas) if (ss === s && a <= d && (ff === "*" || ff.split("|").includes(f))) return { until: z, apt, end: d > z, src };
  return null;
}
/** 인구감소지역인지(시·도 짧은 이름, 시·군·구 이름) */
export const isPD = (s: string, f: string, d?: string) => !!val("pd", d)[s]?.includes(f);
/** 화면 '기준일 · 출처' 줄에 쓸 항목들(중복 출처는 한 번) */
export function basis(keys: PKey[], d = todayKST()) {
  const E = keys.map((k) => at(k, d)).filter(Boolean) as Entry<unknown>[];
  const src = [...new Map(E.map((x) => [x.src.url, x.src])).values()];
  const ch = E.map((x) => x.checked).sort();
  return { d, src, checked: ch.length ? (ch[0] === ch[ch.length - 1] ? ch[0] : `${ch[0]}~${ch[ch.length - 1].slice(5)}`) : "", verify: [...new Set(E.map((x) => x.verify).filter(Boolean) as string[])] };
}
