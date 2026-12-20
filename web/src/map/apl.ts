// 청약 가점·특별공급 가능성·'내게 맞는 공고' 판정(순수 함수). 화면·상태와 상관없이 값만 받고 돌려준다
// 근거(국가법령정보센터 주택공급에 관한 규칙 [시행 2026.11.24.], 청약홈 청약가점계산기·특별공급 안내, 2026-12-21 확인):
//  - 가점: 별표1(무주택기간 32·부양가족 35·통장 17 = 84점), 비고2(배우자 통장 50% 기간 점수 최대 3점, 합산 17점 상한)
//    무주택기간은 만 30세(30세 전 혼인 시 혼인신고일)부터, 집을 판 적이 있으면 처분 후부터. 유주택·30세 미만 미혼은 0점(청약홈 계산기)
//  - 부양가족: 배우자, 미혼 자녀(30세 이상은 1년 이상 같은 등본), 직계존속은 세대주이고 3년 이상 같은 등본일 때만
//  - 1순위 가입기간: 제27조·제28조(수도권 1년, 그 밖 6개월. 투기과열·청약과열 2년, 시도지사 연장 가능 → 자료에 없어 확인 필요 표시)
//  - 특별공급: 제35조의2(청년) 제35조의3(신생아) 제40조(다자녀) 제41조(신혼부부) 제43조(생애최초) 제46조(노부모) 제48조(통장 6개월)
//    소득·자산 금액 기준은 공고마다 달라(기준 초과 시 자산 기준 추첨 경로도 있음) 판정에 쓰지 않고 '공고문 확인'으로 남긴다

/** 내 청약 정보(이 기기 localStorage "ynApl"에만 저장) */
export interface AplMe {
  /** 만 나이(0 = 아직 안 적음) */ age: number;
  married: boolean;
  /** 혼인신고 후 햇수 */ myr: number;
  /** 세대주 */ head: boolean;
  /** 집: none 가진 적 없음 · past 예전에 있었음 · now 지금 있음(나·배우자·같은 등본 세대원) */ own: "none" | "past" | "now";
  /** 마지막으로 집을 판 뒤 햇수(own = past) */ sold: number;
  /** 미성년 자녀 수 */ minors: number;
  /** 같은 등본 성인 미혼 자녀 수 */ adults: number;
  /** 2세 미만 자녀(임신·입양 포함) */ baby: boolean;
  /** 3년 이상 같은 등본에서 함께 산 부모·조부모(배우자 쪽 포함) 수 */ par: number;
  /** 그중 65세 이상이 있음 */ par65: boolean;
  /** 내 청약통장 가입 햇수 */ acct: number;
  /** 배우자 청약통장 가입 햇수(0 = 없음) */ spAcct: number;
  /** 근로·사업 소득세 5년 이상 납부 */ tax5: boolean;
  /** 사는 시·도(짧은 이름, 예 "서울") */ sido: string;
}
export const ME0: AplMe = { age: 0, married: false, myr: 0, head: true, own: "none", sold: 0, minors: 0, adults: 0, baby: false, par: 0, par65: false, acct: 0, spAcct: 0, tax5: false, sido: "" };

// ── 가점(별표1) ──
/** 무주택기간(년). null = 0점 대상(유주택, 30세 미만 미혼) */
export function homelessYears(m: AplMe): number | null {
  if (m.own === "now") return null;
  let y: number;
  if (m.age >= 30) y = m.married ? Math.max(m.age - 30, m.myr) : m.age - 30;
  else if (m.married) y = m.myr;
  else return null;
  if (m.own === "past") y = Math.min(y, m.sold);
  return Math.max(0, y);
}
/** 무주택기간 점수: 1년 미만 2점, 1년마다 2점, 15년 이상 32점 */
export const homelessPts = (y: number | null) => (y == null ? 0 : Math.min(32, 2 * (Math.floor(y) + 1)));
/** 부양가족 수(본인 제외): 배우자 + 미혼 자녀 + (세대주일 때) 3년 이상 함께 산 직계존속 */
export const dependents = (m: AplMe) => (m.married ? 1 : 0) + m.minors + m.adults + (m.head ? m.par : 0);
/** 부양가족 점수: 0명 5점, 1명마다 5점, 6명 이상 35점 */
export const depPts = (n: number) => Math.min(35, 5 + 5 * Math.max(0, Math.floor(n)));
/** 통장 가입기간 점수: 6개월 미만 1, 6개월~1년 2, 1~2년 3, 1년마다 1점, 15년 이상 17. 가입 안 함 0 */
export const acctPts = (y: number) => (y <= 0 ? 0 : y < 0.5 ? 1 : y < 1 ? 2 : Math.min(17, Math.floor(y) + 2));
/** 배우자 통장: 가입기간의 50%에 대한 점수, 최대 3점 */
export const spAcctPts = (y: number) => (y <= 0 ? 0 : Math.min(3, acctPts(y / 2)));

export interface Score { hy: number | null; hp: number; dn: number; dp: number; ap: number; sp: number; acc: number; total: number; homeOwner: boolean }
export function score(m: AplMe): Score {
  const hy = homelessYears(m), hp = homelessPts(hy), dn = dependents(m), dp = depPts(dn), ap = acctPts(m.acct), sp = m.married ? spAcctPts(m.spAcct) : 0;
  const acc = Math.min(17, ap + sp);
  return { hy, hp, dn, dp, ap, sp, acc, total: hp + dp + acc, homeOwner: m.own === "now" };
}

// ── 1순위 가입기간(제27·28조) ──
/** 수도권 1년, 그 밖 6개월(투기과열·청약과열 2년, 연장 공고는 자료에 없음) */
export const rank1Acct = (m: AplMe, capital: boolean) => m.acct >= (capital ? 1 : 0.5);

// ── 특별공급 ──
export type St = "ok" | "chk" | "no";
export interface Sp { k: SpKey; n: string; st: St; why: string; law: string }
export type SpKey = "nw" | "lf" | "bb" | "mc" | "op" | "yg";
/** 공급 세대수 배열(m.sp, 파이프라인 순서)에서 이 유형 자리 */
export const SP_IDX: Record<SpKey, number> = { nw: 2, lf: 3, bb: 4, mc: 5, op: 6, yg: 8 };
export const INC = "공고문의 소득·자산 기준 확인 필요";

/** 특별공급 유형별 가능성. capital: 수도권 공고인지(null = 공고 모름, 1순위 기간은 '확인 필요') */
export function specials(m: AplMe, capital: boolean | null = null): Sp[] {
  const home = m.own !== "now", acct6 = m.acct >= 0.5;
  const r1: St = m.acct >= 1 ? "ok" : acct6 ? (capital == null ? "chk" : capital ? "no" : "ok") : "no";
  const r1Why = r1 === "no" ? (acct6 ? "수도권 1순위는 통장 1년 이상" : "통장 가입 6개월 이상 필요") : r1 === "chk" ? "1순위 기간: 수도권 1년·그 밖 6개월" : "";
  const noHome = "무주택세대구성원만(세대원 모두 집 없어야)";
  const L: Sp[] = [];
  const add = (k: SpKey, n: string, law: string, st: St, why: string) => L.push({ k, n, st, why, law });
  const worst = (a: St, b: St): St => (a === "no" || b === "no" ? "no" : a === "chk" || b === "chk" ? "chk" : "ok");

  // 신혼부부(제41조): 혼인 7년 이내, 무주택세대구성원, 통장 6개월
  if (!m.married) add("nw", "신혼부부", "제41조", "no", "혼인 중이어야 해요(혼인신고 7년 이내)");
  else if (m.myr > 7) add("nw", "신혼부부", "제41조", "no", "혼인신고 7년이 지났어요");
  else if (!home) add("nw", "신혼부부", "제41조", "no", noHome);
  else if (!acct6) add("nw", "신혼부부", "제41조", "no", "통장 가입 6개월 이상 필요");
  else add("nw", "신혼부부", "제41조", "ok", `혼인 7년 이내·무주택 · 혼인 중 낳은 자녀(임신·입양 포함)가 있으면 1순위, 없으면 2순위 · ${INC}`);

  // 생애최초(제43조): 세대 전원 주택 소유 이력 없음, 1순위, 소득세 5년, 혼인·자녀(미혼 1인은 추첨 물량만)
  if (m.own !== "none") add("lf", "생애최초", "제43조", "no", "세대원 모두 집을 가진 적이 없어야 해요");
  else if (!m.tax5) add("lf", "생애최초", "제43조", "no", "근로·사업 소득세를 5년 이상 낸 사람만");
  else if (r1 === "no") add("lf", "생애최초", "제43조", "no", r1Why);
  else {
    const fam = m.married || m.minors + m.adults > 0 || m.baby;
    const st = worst(r1, fam ? "ok" : "chk");
    add("lf", "생애최초", "제43조", st,
      `${fam ? "혼인 또는 자녀 있음" : "미혼·자녀 없음은 추첨 물량만, 1인 세대는 60㎡ 이하만"}${r1Why ? " · " + r1Why : ""} · 국민주택은 저축액 600만 원 이상 · ${INC}`);
  }

  // 신생아(제35조의3): 2세 미만 자녀(임신·입양 포함), 1순위 무주택세대구성원
  if (!m.baby) add("bb", "신생아", "제35조의3", "no", "2세 미만 자녀(임신·입양 포함)가 있어야 해요");
  else if (!home) add("bb", "신생아", "제35조의3", "no", noHome);
  else if (r1 === "no") add("bb", "신생아", "제35조의3", "no", r1Why);
  else add("bb", "신생아", "제35조의3", r1, `2세 미만 자녀·무주택${r1Why ? " · " + r1Why : ""} · ${INC}`);

  // 다자녀(제40조): 미성년 자녀 2명 이상, 무주택세대구성원
  if (m.minors < 2) add("mc", "다자녀", "제40조", "no", "미성년 자녀 2명 이상이어야 해요");
  else if (!home) add("mc", "다자녀", "제40조", "no", noHome);
  else if (!acct6) add("mc", "다자녀", "제40조", "no", "통장 가입 6개월 이상 필요");
  else add("mc", "다자녀", "제40조", "ok", `미성년 자녀 ${m.minors}명·무주택 · 배점·${INC}`);

  // 노부모부양(제46조): 65세 이상 직계존속 3년 이상 부양, 세대주, 1순위, 무주택세대구성원
  if (!(m.par > 0 && m.par65)) add("op", "노부모부양", "제46조", "no", "65세 이상 부모·조부모를 3년 이상 같은 등본으로 모셔야 해요");
  else if (!m.head) add("op", "노부모부양", "제46조", "no", "세대주만 신청할 수 있어요");
  else if (!home) add("op", "노부모부양", "제46조", "no", noHome + " · 부모의 배우자 집도 포함");
  else if (r1 === "no") add("op", "노부모부양", "제46조", "no", r1Why);
  else add("op", "노부모부양", "제46조", r1, `65세 이상 부양·세대주 · 민영은 가점 순${r1Why ? " · " + r1Why : ""}`);

  // 청년(제35조의2): 공공주택사업자가 짓는 국민주택만. 19~39세, 혼인 중 아님, 주택 소유 이력 없음
  if (!(m.age >= 19 && m.age <= 39)) add("yg", "청년", "제35조의2", "no", "만 19~39세만");
  else if (m.married) add("yg", "청년", "제35조의2", "no", "혼인 중이 아니어야 해요");
  else if (m.own !== "none") add("yg", "청년", "제35조의2", "no", "집을 가진 적이 없어야 해요");
  else if (!acct6) add("yg", "청년", "제35조의2", "no", "통장 가입 6개월 이상 필요");
  else add("yg", "청년", "제35조의2", "ok", `공공분양(국민주택)만 · 본인 소득·자산 기준은 공고문 확인`);
  return L;
}

// ── 공고 걸러 보기 ──
export const CAPITAL = new Set(["서울", "경기", "인천"]);
/** 주소 첫 낱말 → 짧은 시·도 이름(서울특별시 → 서울, 경상남도 → 경남, 전북특별자치도 → 전북) */
export function sidoOf(addr: string): string {
  const w = (addr || "").trim().split(/\s+/)[0] || "";
  const M: Record<string, string> = { 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 전북특별자치도: "전북" };
  return M[w] ?? w.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, "");
}
export const SIDOS = ["서울", "경기", "인천", "부산", "대구", "광주", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];

export interface AplData {
  /** 국민주택(true) / 민영(false) */ pub: boolean;
  /** 공급 세대수 [일반, 특공 합, 신혼, 생애최초, 신생아, 다자녀, 노부모, 기관추천, 청년, 이전기관, 기타], 없으면 null */ sp: number[] | null;
  /** 분양가(주택형별 최고가) [가장 싼, 가장 비싼] 만 원 */ amt: number[];
  /** 공급 위치 시·도(짧은 이름) */ sido: string;
  /** 청약 마감 */ end: boolean;
}
export interface MatchOpt { /** 내 예산 최대 집값(억), 수도권·그 밖 */ bud?: { cap: number; loc: number } | null; area?: boolean }
export interface Match { ok: boolean; why: string[]; out: string }
/** 이 공고가 '내게 맞는 공고'인지: 마감 아님 + (내 특공 유형 물량 있음 또는 일반공급 1순위 가입기간) + 선택한 예산·지역 */
export function match(m: AplMe, d: AplData, o: MatchOpt = {}): Match {
  const cap = CAPITAL.has(d.sido), why: string[] = [];
  if (d.end) return { ok: false, why, out: "청약 마감" };
  if (d.sp) for (const s of specials(m, cap)) {
    if (s.st === "no") continue;
    if (s.k === "yg" && !d.pub) continue;
    const c = d.sp[SP_IDX[s.k]] || 0;
    if (c > 0) why.push(`${s.n} ${c}`);
  }
  const genOk = (!d.sp || d.sp[0] > 0) && m.acct > 0 && rank1Acct(m, cap) && (!d.pub || m.own !== "now");
  if (genOk) why.push("일반 1순위");
  if (!why.length) return { ok: false, why, out: m.acct <= 0 ? "청약통장 없음" : "맞는 공급 유형 없음" };
  if (o.bud && d.amt.length) {
    const lim = cap ? o.bud.cap : o.bud.loc;
    if (d.amt[0] > lim * 1e4) return { ok: false, why, out: "분양가가 예산 밖" };
  }
  if (o.area && m.sido) {
    const same = d.sido === "세종" || d.sido === m.sido || (CAPITAL.has(m.sido) && cap);
    if (!same) return { ok: false, why, out: "사는 지역 밖" };
  }
  return { ok: true, why, out: "" };
}

// ── 특별공급 소득 기준표(전년도 도시근로자 가구당 월평균소득 대비 %, 2026-12-21 국가법령정보센터 원문 확인) ──
// 민영주택: 주택공급에 관한 규칙 [시행 2026.11.24., 국토교통부령 제1635호]
//   제41조①③ 신혼부부 우선 50% 100(맞벌이 120) · 20% 140(160) · 나머지 추첨. 140(160) 초과라도 부동산가액이 29등급 기준 이하면 신청 가능
//   제43조③④ 생애최초 50% 130 · 20% 160 · 나머지 추첨(초과 시 부동산가액 경로 같음). 제35조의3③④ 신생아 50% 130 · 20% 160 · 나머지 추첨
//   제40조(다자녀)·제46조(노부모)는 민간 사업주체 민영주택에 소득 기준 없음
// 공공분양(국민주택, 공공주택사업자): 공공주택 특별법 시행규칙 [시행 2026.11.13., 국토교통부령 제1637호] 제19조① 별표 6 <개정 2026.6.22.>
//   제2호가목 다자녀: 자격 120(본인·배우자 모두 소득 200) · 90% 120(130) · 나머지 추첨
//   나목 신혼부부: 자격 130(200) · 70% 100(120) · 20% 130(140) · 나머지 추첨
//   다목 생애최초: 자격 130(200) · 70% 100(120) · 20% 130(140) · 나머지 추첨
//   라목 노부모: 자격 120(200) · 90% 120(130) · 나머지 추첨.  마목 신생아: 자격 140(200) · 70% 100(120) · 20% 140(150) · 나머지 추첨
//   제3호가목: 2023.3.28. 이후 출생 자녀 1명 +10%p, 2명 이상 등 +20%p.  자산 기준(제13조③)도 따로 있음
//   별표 6의5(지분적립형, 제23조의4①) <개정 2026.6.22.>·별표 6의6(이익공유형·토지임대부, 제23조의5②) <개정 2026.11.13.>:
//   신혼부부 30%·60% 모두 130(140) 가점순 · 나머지 추첨(자격 130/200). 청년 본인 소득 140(가구원수별). 나머지 유형은 별표 6과 같은 %
//   민간 사업주체가 짓는 국민주택은 주택공급에 관한 규칙(신혼 140/160, 생애최초·신생아 130)이 적용됨 → 화면에 안내만
/** [유형, 세대수, 우선 %, 일반 %(없으면 null), 신청 상한 %(넘으면 탈락·민영은 부동산가액 경로), 기준 안일 때 문구] */
export type SpInc = [string, number, number | null, number | null, number | null, string?];
/** 특별공급 소득 기준표. sp = 청약홈 주택형별 세대수 합(SPF 순서), name = 공고명, dual = 본인·배우자 모두 소득 */
export function spIncome(pub: boolean, name: string, sp: number[], dual: boolean): { rows: SpInc[]; law: string } {
  const D = dual, [, , nw, lf, bb, mc, op, , yg] = sp;
  if (!pub) return {
    law: "주택공급에 관한 규칙 제35조의3·제41조·제43조 · 2026.11.24. 시행",
    rows: [["신혼부부", nw, D ? 120 : 100, D ? 160 : 140, D ? 160 : 140], ["생애최초", lf, 130, 160, 160], ["신생아", bb, 130, 160, 160],
      ["다자녀", mc, null, null, null], ["노부모", op, null, null, null]],
  };
  const v = /지분적립형/.test(name) ? "6의5" : /토지임대부|이익공유형/.test(name) ? "6의6" : "6";
  return {
    law: `공공주택 특별법 시행규칙 별표 ${v} · 2026.11.13. 시행`,
    rows: [["신혼부부", nw, v === "6" ? (D ? 120 : 100) : (D ? 140 : 130), D ? 140 : 130, D ? 200 : 130], ["생애최초", lf, D ? 120 : 100, D ? 140 : 130, D ? 200 : 130],
      ["신생아", bb, D ? 120 : 100, D ? 150 : 140, D ? 200 : 140], ["다자녀", mc, D ? 130 : 120, null, D ? 200 : 120], ["노부모", op, D ? 130 : 120, null, D ? 200 : 120],
      ["청년(본인 소득)", yg, 140, null, 140, "✅ 기준 안"]],
  };
}
/** 내 소득 %로 한 줄 판정 */
export function spJudge(pub: boolean, [, , a, b, cap, ok]: SpInc, pc: number): string {
  if (a == null) return "소득기준 없음";
  if (pc <= a) return ok || "✅ 우선";
  if (b != null && pc <= b) return "🟡 일반";
  if (cap != null && pc <= cap) return "🎲 남은 물량 추첨";
  return pub ? "❌ 초과" : "❌ 초과(부동산 기준 이하면 추첨)";
}
