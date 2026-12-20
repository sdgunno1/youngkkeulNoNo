// ④ 전세 위험 신호(순수 함수). 근거: research/upgrade/sources-G4.md
// - 전세가율: 같은 단지·면적, 최근 1년 실거래(국토부 매매·전월세, 월세 0원 = 전세) 중위값 비교. 판정은 하지 않고
//   HUG 전세사기예방센터 안내 문장("보증금이 시세의 80%를 넘는다면 그 집은 피하는 게 좋아요")과 나란히 보여 줄 숫자만 만든다
// - HUG 전세보증금반환보증: 보증한도 = 주택가격 × 90% − 선순위채권, 선순위채권 ≤ 주택가격 60%,
//   보증금 수도권 7억·그 외 5억 이하, 아파트 주택가격 ②순위 = 공시가격 × 140% (HUG 상품개요, 2026-12-21 확인)
// 금액 단위는 모두 만 원

/** 거래가 이보다 적으면(매매·전세 각각) 비율을 내지 않고 "거래가 적어 판단 어려움" */
export const MIN_N = 3;
/** HUG 전세사기예방센터 '이 집 얼마예요?' 안내 기준(보증금 ÷ 시세) */
export const HUG_WARN = 0.8;

export const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface Ratio { sN: number; jN: number; sMed: number | null; jMed: number | null; ratio: number | null; few: boolean; over: boolean }
/** 매매가·전세 보증금 목록(같은 단지·면적·기간) → 중위값 전세가율. 한쪽이라도 MIN_N 건 미만이면 ratio=null, few=true */
export function jeonseRatio(sale: number[], jeon: number[], minN = MIN_N): Ratio {
  const sMed = median(sale), jMed = median(jeon), few = sale.length < minN || jeon.length < minN;
  const ratio = !few && sMed && jMed ? jMed / sMed : null;
  return { sN: sale.length, jN: jeon.length, sMed, jMed, ratio, few, over: ratio != null && ratio > HUG_WARN };
}

/** HUG 전세보증금반환보증 규칙(상품개요) */
export const HUG = { ltv: 0.9, seniorMax: 0.6, pubMul: 1.4, capMetro: 70000, capElse: 50000 };

export interface HugIn { deposit: number; price: number; senior: number; metro: boolean }
export interface HugCond { ok: boolean; t: string }
export interface HugOut { limit: number; conds: HugCond[]; ok: boolean }
const won = (v: number) => (v === 0 ? "0원" : Math.abs(v) >= 1e4 ? `${+(v / 1e4).toFixed(2)}억` : `${Math.round(v).toLocaleString()}만`);
/** 금액 조건 3가지만 계산(등기부 갑구 권리침해·전입·확정일자·임대인 보증금지 여부 등 나머지 조건은 HUG 심사) */
export function hugCheck(x: HugIn): HugOut {
  const cap = x.metro ? HUG.capMetro : HUG.capElse;
  const limit = x.price * HUG.ltv - x.senior;
  const conds: HugCond[] = [
    { ok: x.deposit + x.senior <= x.price * HUG.ltv + 1e-9, t: `보증금 + 선순위채권(${won(x.deposit + x.senior)}) ≤ 주택가격 × 90%(${won(x.price * HUG.ltv)})` },
    { ok: x.senior <= x.price * HUG.seniorMax + 1e-9, t: `선순위채권(${won(x.senior)}) ≤ 주택가격 × 60%(${won(x.price * HUG.seniorMax)})` },
    { ok: x.deposit <= cap, t: `보증금(${won(x.deposit)}) ≤ ${x.metro ? "수도권 7억" : "그 외 지역 5억"}` },
  ];
  return { limit, conds, ok: x.price > 0 && x.deposit > 0 && conds.every((c) => c.ok) };
}
/** 공시가격 → HUG 주택가격(②순위 기준, ×140%) */
export const pubToPrice = (pub: number) => pub * HUG.pubMul;

export interface Step { t: string; d: string; src: string; url: string }
const HUGC = "HUG 전세사기예방센터", LAW = "주택임대차보호법";
const U = {
  before: "https://www.khug.or.kr/jeonse/web/s03/s030104.jsp",
  reg: "https://www.khug.or.kr/jeonse/web/s03/s030105.jsp",
  owner: "https://www.khug.or.kr/jeonse/web/s03/s030202.jsp",
  after: "https://www.khug.or.kr/jeonse/web/s03/s030301.jsp",
  law: "https://www.law.go.kr/법령/주택임대차보호법",
  hug: "https://www.khug.or.kr/hug/web/ig/dr/igdr000001.jsp",
};
/** 전세 계약 단계별 확인(공식 안내 요약, 각 항목 출처) */
export const STEPS: { g: string; items: Step[] }[] = [
  { g: "계약 전", items: [
    { t: "매매가와 보증금 비교", d: "보증금이 시세의 80%를 넘으면 피하는 게 좋다고 안내(깡통주택 위험)", src: HUGC, url: U.before },
    { t: "등기부등본(등기사항전부증명서) 확인", d: "갑구: 소유자·압류·가압류·가등기 등, 을구: 근저당권 등 빚의 규모. 대법원 인터넷등기소에서 누구나 열람", src: HUGC, url: U.reg },
    { t: "임대인 정보 제시 요구", d: "계약할 때 임대인은 확정일자 부여일·차임·보증금 정보와 국세·지방세 납세증명서를 임차인에게 제시해야 함(제3조의7)", src: LAW, url: U.law },
  ] },
  { g: "계약할 때", items: [
    { t: "계약 상대가 소유자 본인인지", d: "눈앞의 사람·계약서 임대인·등기부 소유자가 같은지 신분증으로 확인, 대리인이면 위임 확인", src: HUGC, url: U.owner },
  ] },
  { g: "계약 후·이사", items: [
    { t: "전입신고 + 실제 입주(대항력)", d: "주택 인도와 주민등록을 마친 다음 날부터 제3자에게 효력(제3조①)", src: LAW, url: U.law },
    { t: "확정일자(우선변제권)", d: "대항요건과 계약서 확정일자를 갖추면 경매·공매 때 후순위보다 먼저 변제(제3조의2②). 계약서만 있으면 이사 전에도 받을 수 있음", src: `${LAW} · ${HUGC}`, url: U.after },
    { t: "전세보증금반환보증 가입 검토", d: "계약기간의 1/2이 지나기 전까지 신청(HUG). 금액 조건은 위 계산기로 먼저 확인", src: "HUG 전세보증금반환보증", url: U.hug },
  ] },
];
