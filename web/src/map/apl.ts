// 청약 가점·1순위·특별공급 가능성·'내게 맞는 공고' 판정(순수 함수). 화면·상태와 상관없이 값만 받고 돌려준다
// 규칙 값은 policy.ts(주택공급에 관한 규칙 [시행 2026.11.24.] 별표1·2·제4·10·27·28·35조의2·35조의3·40·41·43·46·48·55조,
// 공공주택 특별법 시행규칙 별표6, 청약홈 — 국가법령정보센터 2026-12-23 확인). 날짜로 바뀌는 규칙은 공고일(없으면 오늘) 기준
//  - 가점: 별표1(무주택기간 32·부양가족 35·통장 17 = 84점), 비고2(배우자 통장 50% 기간 점수 최대 3점, 합산 17점 상한)
//    무주택기간은 만 30세(30세 전 혼인 시 혼인신고일)부터, 집을 판 적이 있으면 처분 후부터. 유주택·30세 미만 미혼은 0점(청약홈 계산기)
//  - 부양가족: 배우자, 미혼 자녀(30세 이상은 같은 등본 1년 → 2027-11-25 공고부터 3년 + 해외 90일 규칙), 직계존속은 세대주이고 3년 이상 같은 등본일 때만
//  - 1순위(제27·28조): 수도권 1년(국민 12회)·그 밖 6개월(6회), 투기과열·청약과열 2년(24회)+세대주+5년 안 세대 당첨 없음
//    (민영은 2주택 이상 세대 제외), 위축지역 1개월, 민영은 별표2 예치금(사는 곳·면적별). 모르는 입력은 '확인 필요'
//  - 특별공급: 노부모·생애최초·신생아는 위 1순위 필요, 신혼·다자녀·청년 등은 제48조(가입 6개월 + 국민 6회·민영 예치금)
//    소득·자산 금액 기준은 공고마다 달라(기준 초과 시 자산 기준 추첨 경로도 있음) 판정에 쓰지 않고 '공고문 확인'으로 남긴다
import { P, at, val, todayKST, regSince } from "./policy";
import { CAPITAL, sidoOf, type Sd } from "./sido";

/** 내 청약 정보(이 기기 localStorage "ynApl"에만 저장). null = 모름(판정은 '확인 필요') */
export interface AplMe {
  /** 만 나이(0 = 아직 안 적음) */ age: number;
  married: boolean;
  /** 혼인신고 후 햇수 */ myr: number;
  /** 세대주(null = 모름) */ head: boolean | null;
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
  /** 사는 시·도(짧은 이름, 예 "서울". 광주·전남은 옛 이름으로 저장) */ sido: string;
  /** 최근 5년 안에 나·세대원이 청약 당첨(null = 모름) */ win5: boolean | null;
  /** 지금 세대가 가진 집 수(own = now일 때, 2 = 2채 이상, null = 모름) */ homes: number | null;
  /** 청약통장에 넣은 돈(예치금·저축액, 만 원, null = 모름) */ dep: number | null;
  /** 국민주택용 납입 인정 횟수(null = 모름) */ pays: number | null;
  /** 최근 3년 안에 90일 넘게 계속 해외에 있었던 부모·자녀 수(2027-11-25 공고부터 부양가족에서 빠짐) */ abroad: number;
}
export const ME0: AplMe = { age: 0, married: false, myr: 0, head: null, own: "none", sold: 0, minors: 0, adults: 0, baby: false, par: 0, par65: false, acct: 0, spAcct: 0, tax5: false, sido: "", win5: null, homes: null, dep: null, pays: null, abroad: 0 };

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
export const homelessPts = (y: number | null) => (y == null ? 0 : Math.min(val("score").home, 2 * (Math.floor(y) + 1)));
/** 부양가족 인정 규칙(공고일 기준): 30세 이상 자녀 같은 등본 yrs년, abroad = 해외 90일 규칙 */
export const depRule = (d?: string) => val("dep30", d);
/** 부양가족 수(본인 제외): 배우자 + 미혼 자녀 + (세대주일 때) 3년 이상 함께 산 직계존속. 2027-11-25 공고부터 해외 체류 부모·자녀 제외 */
export function dependents(m: AplMe, d?: string): number {
  const fam = m.minors + m.adults + (m.head === true ? m.par : 0);
  return (m.married ? 1 : 0) + Math.max(0, fam - (depRule(d).abroad ? Math.max(0, m.abroad || 0) : 0));
}
/** 부양가족 점수: 0명 5점, 1명마다 5점, 6명 이상 35점 */
export const depPts = (n: number) => Math.min(val("score").dep, 5 + 5 * Math.max(0, Math.floor(n)));
/** 통장 가입기간 점수: 6개월 미만 1, 6개월~1년 2, 1~2년 3, 1년마다 1점, 15년 이상 17. 가입 안 함 0 */
export const acctPts = (y: number) => (y <= 0 ? 0 : y < 0.5 ? 1 : y < 1 ? 2 : Math.min(val("score").acct, Math.floor(y) + 2));
/** 배우자 통장: 가입기간의 50%에 대한 점수, 최대 3점 */
export const spAcctPts = (y: number) => (y <= 0 ? 0 : Math.min(val("score").sp, acctPts(y / 2)));

export interface Score { hy: number | null; hp: number; dn: number; dp: number; ap: number; sp: number; acc: number; total: number; homeOwner: boolean }
export function score(m: AplMe, d?: string): Score {
  const hy = homelessYears(m), hp = homelessPts(hy), dn = dependents(m, d), dp = depPts(dn), ap = acctPts(m.acct), sp = m.married ? spAcctPts(m.spAcct) : 0;
  const acc = Math.min(val("score").acct, ap + sp);
  return { hy, hp, dn, dp, ap, sp, acc, total: hp + dp + acc, homeOwner: m.own === "now" };
}
/** 부양가족 인정 기준 글(날짜에 따라 바뀜) */
export function depRuleTxt(d?: string): string {
  const r = depRule(d);
  return `30세 이상 자녀는 ${r.yrs}년 이상 같은 등본일 때만${r.abroad ? ", 최근 3년 안에 90일 넘게 계속 해외에 있었던 부모·자녀는 빠져요(30세 미만 자녀가 공고일에 국내면 예외)" : ""}`;
}

/** 부양가족에서 빼고 적을 사람(청약홈 청약가점계산기 기준, 2026-12-21 확인). 해외 체류를 따로 묻는 공고일(2027-11-25~)부터는 요양시설만 — 두 번 빠지지 않게 */
export function depOut(who: "par" | "kid", d?: string): string {
  const ab = depRule(d).abroad;
  return who === "par" ? (ab ? "요양시설에 계신 분은 빼요" : "요양시설에 있거나 해외에 90일 넘게 있었던 분은 빼요") : ab ? "" : "해외에 90일 넘게 있으면 빼요";
}
/** 위 안내의 자세한 기준 */
export function depOutTxt(d?: string): string {
  return depRule(d).abroad ? "노인요양시설에 계신 부모·조부모는 부양가족이 아니니 빼고 적어요."
    : "노인요양시설에 계시거나 최근 3년 안에 90일 넘게 계속 해외에 있었던 부모·조부모, 지금 90일 넘게 해외에 있는 자녀(30세 이상은 최근 1년 안)는 부양가족이 아니니 빼고 적어요(청약홈 가점계산기 기준).";
}

/** 다음에 바뀌는 부양가족 규칙(없으면 빈 글) */
export function depRuleNext(d = todayKST()): string {
  const nx = P.dep30.find((e) => e.eff > d);
  return nx ? `${nx.eff} 공고부터 ${depRuleTxt(nx.eff)}` : "";
}

// ── 공고 정보(지역·규제·면적) ──
export type St = "ok" | "chk" | "no";
/** hot 투기과열·청약과열 · cap 수도권 · loc 수도권 밖 · wk 위축지역 */
export type Zone = "hot" | "cap" | "loc" | "wk";
export interface Notice {
  pub: boolean; /** null = 규제 여부 확인 필요(시·군·구를 못 찾음 등) */ zone: Zone | null; /** 시·도(짧은 이름) */ sido: string;
  /** 입주자모집공고일 YYYY-MM-DD */ ann: string; /** 주택형 전용면적(㎡) */ areas: number[];
  /** 전남광주 공고의 옛 시·도 */ gj?: "광주" | "전남" | null; /** 시·군·구(지도 자료 이름) */ sgg?: string | null;
  /** 제4조①3호 지역 이름(사는 곳 밖도 청약 가능할 수 있음) */ exc?: string | null; /** 주소에 '공공주택지구' */ pubZone?: boolean;
}
// 시·도 이름(sidoOf·수도권 CAPITAL·'사는 곳' 목록)은 sido.ts 한곳에 있다

export interface Leaf { s: string; f: string; reg?: number; m?: number }
/** 공고 주소 → 지도 자료의 시·군·구(build.py와 같은 규칙: 첫 낱말 시·도 + 다음 두 낱말 안에 시·군·구 이름) */
export function leafOf<T extends Leaf>(addr: string, L: T[]): T | null {
  const tk = (addr || "").trim().split(/\s+/), sd = sidoOf(tk[0] || ""), s = " " + tk.slice(1, 3).join(" ") + " ";
  return L.find((l) => l.s === sd && (sd === "세종" || s.includes(" " + l.f + " "))) ?? null;
}
/** 공고 → 판정용 정보. leaf: 공고 시·군·구(지도 자료, 규제 표시 reg) */
export function noticeOf(x: { addr: string; name: string; pub: boolean; ann: string; ty: string[] }, leaf: Leaf | null): Notice {
  const sd = sidoOf(x.addr), d = x.ann || todayKST(), R = val("region", d), cap = CAPITAL.has(sd), plain: Zone = cap ? "cap" : "loc";
  let zone: Zone | null;
  if (leaf) {
    if (leaf.reg === 1) { const since = regSince(leaf.s, leaf.f, d); zone = since == null ? null : d >= since ? "hot" : plain; }
    else zone = leaf.reg ? null : plain;
  } else if (!val("reg", d).areas.some(([s]) => s === sd)) zone = plain;
  else { const since = regSince(sd, "*", d); zone = sd === "서울" && since && d >= since ? "hot" : null; }
  const txt = `${x.name} ${x.addr}`;
  const exc = R.exc.find(([, re]) => new RegExp(re).test(txt))?.[0] ?? R.excSgg.find(([, s, f]) => s === sd && leaf?.f === f)?.[0] ?? null;
  return {
    pub: x.pub, zone, sido: sd, ann: x.ann, areas: x.ty.map((t) => parseFloat(t)).filter((v) => v > 0),
    gj: sd === "전남광주" && leaf ? (val("gjOld", d).includes(leaf.f) ? "광주" : "전남") : null, sgg: leaf?.f ?? null, exc, pubZone: /공공주택지구/.test(txt),
  };
}
export const ZONE_TXT: Record<Zone, string> = { hot: "투기과열·청약과열", cap: "수도권 비규제", loc: "수도권 밖 비규제", wk: "위축지역" };
/** 시·군이 없는 시·도(시·도 전체가 한 주택건설지역) */
const ONE: string[] = ["서울", "부산", "대구", "인천", "대전", "울산", "세종", "제주"] satisfies Sd[];
/** 해당지역(우선 공급 지역) 이름. 모르면 null */
export function homeArea(n: Notice): string | null {
  if (n.sido === "전남광주") return n.gj === "광주" ? "옛 광주광역시" : n.gj === "전남" && n.sgg ? `옛 전라남도 ${n.sgg}` : null;
  return ONE.includes(n.sido) ? n.sido : n.sgg ? n.sgg.split(" ")[0] : null;
}
/** 내 사는 곳(저장값)과 공고 지역 관계: same 같은 시·도 · group 같은 광역권(제4조③) · exc 제4조①3호 지역 · out 밖 */
export function areaOf(res: string, n: Notice, d?: string): "same" | "group" | "exc" | "out" {
  const r = sidoOf(res);
  if (r === n.sido) return "same";
  if (val("region", d).groups.some((g) => (g.includes(res) || g.includes(r)) && g.includes(n.sido))) return "group";
  return n.exc ? "exc" : "out";
}
/** 공고 지역에서 내 위치 한 줄(해당지역·기타지역). 시·군까지는 몰라 도 지역은 '같은 시·군이면' */
export function areaTxt(res: string, n: Notice): string {
  const h = homeArea(n), a = areaOf(res, n);
  if (!res) return h ? `해당지역 ${h} 거주자 우선 · 사는 곳을 고르면 내 위치를 보여 줘요` : "해당지역·기타지역은 공고 확인";
  if (a === "same") {
    if (n.gj && (res === "광주" || res === "전남")) return res === n.gj ? (n.gj === "광주" ? "해당지역(옛 광주광역시)" : `같은 시·군(${n.sgg})이면 해당지역, 아니면 기타지역`) : "기타지역(광주·전남 광역권)";
    return ONE.includes(n.sido) ? `해당지역(${n.sido})` : `같은 시·군${h ? `(${h})` : ""}이면 해당지역, 아니면 기타지역`;
  }
  if (a === "group") return "기타지역(같은 광역권, 제4조③)";
  if (a === "exc") return `${n.exc}: 사는 곳 밖도 청약 가능할 수 있어요(제4조①3호) — 공고 확인`;
  return "사는 지역 밖(이 공고 대상 아님일 가능성)";
}

// ── 예치금(별표2) ──
/** 예치금 등급: A 특별시·부산, B 그 밖 광역시(옛 광주 포함), C 그 외(옛 전남 포함), null = 모름·세종·전남광주(옛 구분 필요) */
export function depTier(res: string, d?: string): "A" | "B" | "C" | null {
  const D = val("deposit", d);
  if (!res || res === "전남광주" || D.unsure.includes(res)) return null;
  return D.cityA.includes(res) ? "A" : D.cityB.includes(res) ? "B" : "C";
}
/** 전용면적(㎡) → 예치금 열(0: 85㎡ 이하, 1: 102㎡ 이하, 2: 135㎡ 이하, 3: 모든 면적) */
export const depCol = (a: number, d?: string) => { const i = val("deposit", d).area.findIndex((x) => a <= x); return i < 0 ? 3 : i; };
/** 사는 곳·면적의 예치금(만 원), 등급을 모르면 null */
export const depNeed = (res: string, area: number, d?: string) => { const t = depTier(res, d); return t ? val("deposit", d)[t][depCol(area, d)] : null; };
const colTxt = (c: number, d?: string) => (c >= 3 ? "모든 면적" : `${val("deposit", d).area[c]}㎡ 이하`);
export interface Cond { t: string; st: St; d?: string; /** 투기과열·청약과열에서만 따지는 조건 */ hot?: boolean }
const worst = (L: St[]): St => (L.includes("no") ? "no" : L.includes("chk") ? "chk" : "ok");
/** 민영 예치금 조건: 이 공고에서 가장 작은 주택형 기준(넣은 돈이 되는 면적까지 안내) */
export function depCond(m: AplMe, n: Notice, d?: string): Cond {
  const D = val("deposit", d), col = depCol(n.areas.length ? Math.min(...n.areas) : 0, d), t = depTier(m.sido, d);
  const need = t ? D[t][col] : null, all = [D.A[col], D.B[col], D.C[col]], lo = Math.min(...all), hi = Math.max(...all), lab = `예치금(${colTxt(col, d)})`;
  const why = !m.sido ? "사는 곳을 고르면 정확히" : t == null ? `${m.sido} 등급 확인 필요` : "";
  if (m.dep == null) return { t: lab, st: "chk", d: need != null ? `${need.toLocaleString()}만 원 이상인지 확인` : `사는 곳에 따라 ${lo}~${hi.toLocaleString()}만 원 · ${why}` };
  if (need != null) {
    if (m.dep < need) return { t: lab, st: "no", d: `${need.toLocaleString()}만 원 필요(${m.sido} 거주)` };
    const top = [3, 2, 1, 0].find((c) => D[t!][c] <= m.dep!)!, big = n.areas.some((a) => depCol(a, d) > top);
    return { t: lab, st: "ok", d: `${colTxt(top, d)} 주택형까지${big ? " · 더 큰 주택형은 예치금 부족" : ""}` };
  }
  return { t: lab, st: m.dep >= hi ? "ok" : m.dep < lo ? "no" : "chk", d: `사는 곳에 따라 ${lo}~${hi.toLocaleString()}만 원 · ${why}` };
}

// ── 1순위(제27·28조) ──
const per = (mo: number) => (mo % 12 ? `${mo}개월` : `${mo / 12}년`);
export interface R1 { st: St; conds: Cond[]; zone: Zone | null; note?: string }
/** 이 공고 일반공급 1순위. 규제 여부를 모르면 투기과열 기준으로 보되 그 조건은 '확인 필요'까지만 */
export function rank1(m: AplMe, n: Notice, d = n.ann || todayKST()): R1 {
  const R = val("rank1", d), mo = Math.round(m.acct * 12 * 10) / 10;
  const ev = (z: Zone): Cond[] => {
    const q = R[z], hot = z === "hot", C: Cond[] = [];
    const ext = !hot && z !== "wk" && mo >= q.mo && mo < q.ext ? ` · 시·도지사가 ${per(q.ext)}까지 늘려 공고할 수 있어 공고 확인` : "";
    C.push({ t: `통장 가입 ${per(q.mo)} 이상`, st: mo >= q.mo ? "ok" : "no", d: `내 통장 ${per(Math.floor(mo))}${ext}`, hot });
    if (n.pub) {
      if (q.pay > 0) C.push({ t: `납입 ${q.pay}회 이상`, st: m.pays == null ? "chk" : m.pays >= q.pay ? "ok" : "no", d: m.pays == null ? "납입 횟수를 적으면 판정" : `${m.pays}회`, hot });
      C.push({ t: "무주택세대구성원", st: m.own === "now" ? "no" : "ok" });
    } else C.push(depCond(m, n, d));
    if (hot) {
      C.push({ t: "세대주", st: m.head == null ? "chk" : m.head ? "ok" : "no", d: m.head == null ? "세대주인지 적으면 판정" : undefined, hot });
      C.push({ t: "5년 안 세대 당첨 없음", st: m.win5 == null ? "chk" : m.win5 ? "no" : "ok", d: m.win5 == null ? "최근 5년 당첨 여부를 적으면 판정" : undefined, hot });
      if (!n.pub) C.push({ t: "2주택 이상 세대 아님", st: m.own !== "now" ? "ok" : m.homes == null ? "chk" : m.homes >= 2 ? "no" : "ok", d: m.own === "now" && m.homes == null ? "가진 집 수를 적으면 판정" : undefined, hot });
    } else if (!n.pub && z === "cap" && n.pubZone && m.own === "now" && m.homes !== 1)
      C.push({ t: "2주택 이상 세대 아님", st: "chk", d: "개발제한구역 해제 50% 이상 공공주택지구면 필요 — 공고 확인" });
    return C;
  };
  if (n.zone) { const C = ev(n.zone); return { st: worst(C.map((c) => c.st)), conds: C, zone: n.zone }; }
  // 규제 여부 모름: 비규제 기준을 못 채우면 못 채움, 투기과열 기준까지 채우면 채움, 그 사이는 확인 필요
  const base = ev(CAPITAL.has(n.sido) ? "cap" : "loc"), b = worst(base.map((c) => c.st));
  const C = ev("hot").map((c) => (c.hot && c.st === "no" && b !== "no" ? { ...c, st: "chk" as St, d: `투기과열·청약과열 지역이면 필요${c.d ? " · " + c.d : ""}` } : c));
  return { st: b === "no" ? "no" : worst(C.map((c) => c.st)), conds: b === "no" ? base : C, zone: null, note: "이 공고가 투기과열·청약과열 지역인지 자료로 못 정했어요 — 공고 확인" };
}

// ── 특별공급 ──
export interface Sp { k: SpKey; n: string; st: St; why: string; law: string }
export type SpKey = "nw" | "lf" | "bb" | "mc" | "op" | "yg";
/** 공급 세대수 배열(m.sp, 파이프라인 순서)에서 이 유형 자리 */
export const SP_IDX: Record<SpKey, number> = { nw: 2, lf: 3, bb: 4, mc: 5, op: 6, yg: 8 };
export const INC = "공고문의 소득·자산 기준 확인 필요";

/** 특별공급 유형별 가능성. n: 공고(없으면 공고와 상관없는 대략 판정 — 1순위는 가입기간만, 수도권 1년·그 밖 6개월) */
export function specials(m: AplMe, n: Notice | null = null, d?: string): Sp[] {
  const dd = d ?? (n?.ann || todayKST()), R = val("rank1", dd), S48 = val("sp48", dd), SR = val("spRule", dd), mo = m.acct * 12;
  const home = m.own !== "now", acct6 = mo >= S48.mo, a6 = `통장 가입 ${per(S48.mo)} 이상 필요`;
  // 1순위(노부모·생애최초·신생아)
  let r1: St, r1Why: string;
  if (n) {
    const r = rank1(m, n, dd), bad = r.conds.filter((c) => c.st !== "ok");
    r1 = r.st; r1Why = bad.length ? "1순위: " + bad.map((c) => `${c.t} ${c.st === "no" ? "못 채움" : "확인 필요"}`).join(", ") : "";
  } else {
    r1 = mo >= R.cap.mo ? "ok" : mo >= R.loc.mo ? "chk" : "no";
    r1Why = r1 === "no" ? `통장 가입 ${per(R.loc.mo)} 이상 필요` : r1 === "chk" ? `1순위 기간: 수도권 ${per(R.cap.mo)}·그 밖 ${per(R.loc.mo)}` : "";
  }
  // 제48조(신혼·다자녀·청년): 가입 6개월 + 국민 6회·민영 예치금
  const [s48, s48Why]: [St, string] = !acct6 ? ["no", a6] : !n ? ["ok", ""]
    : n.pub ? (m.pays == null ? ["chk", `납입 ${S48.pay}회 이상인지 확인`] : m.pays >= S48.pay ? ["ok", ""] : ["no", `납입 ${S48.pay}회 이상 필요`])
    : ((c) => [c.st, c.st === "ok" ? "" : `${c.t}: ${c.d}`] as [St, string])(depCond(m, n, dd));
  const noHome = "무주택세대구성원만(세대원 모두 집 없어야)";
  const L: Sp[] = [];
  const add = (k: SpKey, nm: string, law: string, st: St, why: string) => L.push({ k, n: nm, st, why, law });
  const w2 = (a: St, b: St) => worst([a, b]), j = (...a: string[]) => a.filter(Boolean).join(" · ");

  // 신혼부부(제41조): 혼인 7년 이내, 무주택세대구성원, 제48조. 1순위 = 혼인 중 낳은 자녀(임신·입양 포함) 또는 민법 제855조②로 혼인 중 출생자가 되는 혼인 전 자녀(제41조①2)
  //   공공분양(청약홈 신혼부부(공공주택) 표): 혼인 7년 이내 또는 만 6세 이하 자녀, 예비신혼부부(입주 전까지 혼인 증명), 만 6세 이하 자녀 한부모가족도 대상.
  //   공고가 공공주택사업자 것인지(민간 국민주택은 제41조④ 혼인 7년 이내만) 앱이 몰라 '확인 필요'까지만. 7년이 지나도 자녀가 있으면 확인 필요(자녀 나이는 모름)
  const nwIn = m.married && m.myr <= SR.nwYrs, kid = m.minors > 0 || m.baby, nwPubMay = !m.married || kid;
  const nwX = !m.married ? `혼인 중이어야 해요(혼인신고 ${SR.nwYrs}년 이내)` : `혼인신고 ${SR.nwYrs}년이 지났어요`;
  const nwP = !m.married ? "공공분양은 예비신혼부부(입주 전까지 혼인 증명)·만 6세 이하 자녀 한부모가족도 대상이에요" : `공공분양은 혼인 ${SR.nwYrs}년이 지나도 만 6세 이하 자녀가 있으면 대상이에요`;
  if (!nwIn && !(n?.pub && nwPubMay)) add("nw", "신혼부부", "제41조", "no", !n && nwPubMay ? j(nwX, nwP) : nwX);
  else if (!home) add("nw", "신혼부부", "제41조", "no", noHome);
  else if (s48 === "no") add("nw", "신혼부부", "제41조", "no", s48Why);
  else if (!nwIn) add("nw", "신혼부부", "제41조", "chk", j(nwP + " — 공고문 확인", s48Why, INC));
  else add("nw", "신혼부부", "제41조", s48, j(`혼인 ${SR.nwYrs}년 이내·무주택 · 혼인 중 낳은 자녀(임신·입양 포함)나 혼인 전 둘 사이에 낳은 자녀가 있으면 1순위, 없으면 2순위`, s48Why, INC));

  // 생애최초(제43조): 세대 전원 주택 소유 이력 없음, 1순위 무주택세대구성원, 소득세 5년, 혼인·자녀(미혼 1인은 추첨 물량만), 국민주택은 저축 600만 원
  //   미혼·자녀 없음: 규칙 제43조①②③④는 나머지(추첨) 물량만·단독세대 60㎡ 이하(국가법령정보센터 2026-12-24 확인).
  //   공공분양(공공주택사업자)은 혼인 중이거나 자녀가 있어야 함(LH 안내, 블로그 대조 2026-12-24) → 국민주택 공고는 '공고문 확인'
  const fs = val("firstSave", dd), save: [St, string] = !n || !n.pub ? ["ok", ""] : m.dep == null ? ["chk", `저축액 ${fs}만 원 이상인지 확인`] : m.dep >= fs ? ["ok", ""] : ["no", `국민주택은 저축액 ${fs}만 원 이상`];
  if (m.own !== "none") add("lf", "생애최초", "제43조", "no", "세대원 모두 집을 가진 적이 없어야 해요");
  else if (!m.tax5) add("lf", "생애최초", "제43조", "no", "근로·사업 소득세를 5년 이상 낸 사람만");
  else if (r1 === "no") add("lf", "생애최초", "제43조", "no", r1Why);
  else if (save[0] === "no") add("lf", "생애최초", "제43조", "no", save[1]);
  else {
    const fam = m.married || m.minors + m.adults > 0 || m.baby;
    const single = !n ? "미혼·자녀 없음은 추첨 물량만, 1인 세대는 60㎡ 이하만 · 공공분양은 혼인 중이거나 자녀가 있어야 해요(공고문 확인)"
      : n.pub ? "공공분양은 혼인 중이거나 자녀가 있어야 해요(민간이 짓는 국민주택은 미혼도 추첨 물량, 1인 세대 60㎡ 이하) — 공고문 확인"
      : "미혼·자녀 없음은 추첨 물량만, 1인 세대는 60㎡ 이하만";
    add("lf", "생애최초", "제43조", worst([r1, save[0], fam ? "ok" : "chk"]),
      j(fam ? "혼인 또는 자녀 있음" : single, r1Why, save[1] || (!n ? `국민주택은 저축액 ${fs}만 원 이상` : ""), INC));
  }

  // 신생아(제35조의3): 2세 미만 자녀(임신·입양 포함), 1순위 무주택세대구성원
  if (!m.baby) add("bb", "신생아", "제35조의3", "no", `${SR.bbAge}세 미만 자녀(임신·입양 포함)가 있어야 해요`);
  else if (!home) add("bb", "신생아", "제35조의3", "no", noHome);
  else if (r1 === "no") add("bb", "신생아", "제35조의3", "no", r1Why);
  else add("bb", "신생아", "제35조의3", w2(r1, s48), j(`${SR.bbAge}세 미만 자녀·무주택`, r1Why, s48 === "ok" ? "" : s48Why, INC));

  // 다자녀(제40조): 미성년 자녀 2명 이상, 무주택세대구성원, 제48조
  if (m.minors < SR.mcKids) add("mc", "다자녀", "제40조", "no", `미성년 자녀 ${SR.mcKids}명 이상이어야 해요`);
  else if (!home) add("mc", "다자녀", "제40조", "no", noHome);
  else if (s48 === "no") add("mc", "다자녀", "제40조", "no", s48Why);
  else add("mc", "다자녀", "제40조", s48, j(`미성년 자녀 ${m.minors}명·무주택 · 배점`, s48Why, INC));

  // 노부모부양(제46조): 65세 이상 직계존속 3년 이상 부양, 세대주, 1순위, 무주택세대구성원
  if (!(m.par > 0 && m.par65)) add("op", "노부모부양", "제46조", "no", `${SR.opAge}세 이상 부모·조부모를 ${SR.opYrs}년 이상 같은 등본으로 모셔야 해요`);
  else if (m.head === false) add("op", "노부모부양", "제46조", "no", "세대주만 신청할 수 있어요");
  else if (!home) add("op", "노부모부양", "제46조", "no", noHome + " · 부모의 배우자 집도 포함");
  else if (r1 === "no") add("op", "노부모부양", "제46조", "no", r1Why);
  else add("op", "노부모부양", "제46조", worst([r1, m.head == null ? "chk" : "ok"]), j(`${SR.opAge}세 이상 부양·세대주${m.head == null ? "(세대주인지 확인 필요)" : ""} · 민영은 가점 순`, r1Why));

  // 청년(제35조의2): 공공주택사업자가 짓는 국민주택만. 19~39세, 혼인 중 아님, 주택 소유 이력 없음, 제48조
  if (!(m.age >= SR.yg[0] && m.age <= SR.yg[1])) add("yg", "청년", "제35조의2", "no", `만 ${SR.yg[0]}~${SR.yg[1]}세만`);
  else if (m.married) add("yg", "청년", "제35조의2", "no", "혼인 중이 아니어야 해요");
  else if (m.own !== "none") add("yg", "청년", "제35조의2", "no", "집을 가진 적이 없어야 해요");
  else if (s48 === "no") add("yg", "청년", "제35조의2", "no", s48Why);
  else add("yg", "청년", "제35조의2", s48, j("공공분양(국민주택)만", s48Why, "본인 소득·자산 기준은 공고문 확인"));
  return L;
}

// ── 공고 걸러 보기 ──
export interface AplData {
  /** 국민주택(true) / 민영(false) */ pub: boolean;
  /** 공급 세대수 [일반, 특공 합, 신혼, 생애최초, 신생아, 다자녀, 노부모, 기관추천, 청년, 이전기관, 기타], 없으면 null */ sp: number[] | null;
  /** 분양가(주택형별 최고가) [가장 싼, 가장 비싼] 만 원 */ amt: number[];
  /** 공급 위치 시·도(짧은 이름) */ sido: string;
  /** 청약 마감 */ end: boolean;
  /** 공고 판정 정보(noticeOf). 없으면 시·도만으로 수도권/수도권 밖 */ n?: Notice;
}
export interface MatchOpt { /** 내 예산 최대 집값(억), 수도권·그 밖 */ bud?: { cap: number; loc: number } | null; area?: boolean }
export interface Match { ok: boolean; why: string[]; out: string }
/** 이 공고가 '내게 맞는 공고'인지: 마감 아님 + (내 특공 유형 물량 있음 또는 일반공급 1순위) + 선택한 예산·지역. 확인 필요인 것도 넣되 표시 */
export function match(m: AplMe, d: AplData, o: MatchOpt = {}): Match {
  const n: Notice = d.n ?? { pub: d.pub, zone: CAPITAL.has(d.sido) ? "cap" : "loc", sido: d.sido, ann: "", areas: [] }, cap = CAPITAL.has(n.sido), why: string[] = [];
  if (d.end) return { ok: false, why, out: "청약 마감" };
  const q = (s: St) => (s === "chk" ? "(확인 필요)" : "");
  if (d.sp) for (const s of specials(m, n)) {
    if (s.st === "no") continue;
    if (s.k === "yg" && !d.pub) continue;
    const c = d.sp[SP_IDX[s.k]] || 0;
    if (c > 0) why.push(`${s.n} ${c}${q(s.st)}`);
  }
  const g = m.acct > 0 ? rank1(m, n) : null;
  if ((!d.sp || d.sp[0] > 0) && g && g.st !== "no") why.push(`일반 1순위${q(g.st)}`);
  if (!why.length) return { ok: false, why, out: m.acct <= 0 ? "청약통장 없음" : "맞는 공급 유형 없음" };
  if (o.bud && d.amt.length) {
    const lim = cap ? o.bud.cap : o.bud.loc;
    if (d.amt[0] > lim * 1e4) return { ok: false, why, out: "분양가가 예산 밖" };
  }
  if (o.area && m.sido) { const a = areaOf(m.sido, n); if (a === "out") return { ok: false, why, out: "사는 지역 밖" }; if (a === "exc") why.push(`${n.exc}(사는 곳 밖 공고 확인)`); }
  return { ok: true, why, out: "" };
}

// ── 특별공급 소득 기준표(전년도 도시근로자 가구당 월평균소득 대비 %, policy.ts spIncPriv·spIncPub) ──
// 민영주택: 주택공급에 관한 규칙 제41조①③ 신혼부부 우선 50% 100(맞벌이 120) · 20% 140(160) · 나머지 추첨. 140(160) 초과라도 부동산가액이 29등급 기준 이하면 신청 가능
//   제43조③④ 생애최초 50% 130 · 20% 160 · 나머지 추첨(초과 시 부동산가액 경로 같음). 제35조의3③④ 신생아 50% 130 · 20% 160 · 나머지 추첨
//   제40조(다자녀)·제46조(노부모)는 민간 사업주체 민영주택에 소득 기준 없음
// 공공분양(국민주택, 공공주택사업자): 공공주택 특별법 시행규칙 제19조① 별표 6 — 다자녀 자격 120(200)·90% 120(130), 신혼 130(200)·70% 100(120)·20% 130(140),
//   생애최초 130(200)·70% 100(120)·20% 130(140), 노부모 120(200)·90% 120(130), 신생아 140(200)·70% 100(120)·20% 140(150)
//   제3호가목: 2023.3.28. 이후 출생 자녀 1명 +10%p, 2명 이상 등 +20%p.  자산 기준(제13조③)도 따로 있음
//   별표 6의5(지분적립형)·6의6(이익공유형·토지임대부): 신혼부부 130(140) 가점순 · 나머지 추첨(자격 130/200). 청년 본인 소득 140 — 확인 필요(policy.ts verify)
//   민간 사업주체가 짓는 국민주택은 주택공급에 관한 규칙(신혼 140/160, 생애최초·신생아 130)이 적용됨 → 화면에 안내만
// 맞벌이 한 사람 상한(민영 신혼부부만): 청약홈 특별공급 안내 — 우선공급은 부부 중 1인 소득이 100% 넘으면 안 됨(넘으면 일반공급), 일반공급은 140% 넘으면 안 됨
//   (신생아 및 신혼부부 주택 특별공급 운용지침 제9조⑤, 2026-12-24 블로그 대조). 값은 외벌이 우선·일반 %와 같아 spIncPriv에서 읽음(새 숫자 없음).
//   앱은 부부 합산 소득만 알아서 한 사람 상한이 걸릴 수 있는 구간(합산 100% 초과~120%, 140% 초과~160%)에만 조건을 붙인다. 공공·생애최초·신생아는 근거 기록이 없어 적용 안 함
/** 특별공급 소득 기준표 한 줄. a 우선 %, b 일반 %(없으면 null), cap 신청 상한 %(넘으면 탈락·민영은 부동산가액 경로), ok 기준 안일 때 글, one 맞벌이 한 사람 상한 [우선, 일반] */
export interface SpInc { k: SpKey; n: string; c: number; a: number | null; b: number | null; cap: number | null; ok?: string; one?: [number, number] }
type IncR = [[number, number], [number, number] | null, [number, number]];
const dot = (s: string) => s.replace(/-/g, ".") + ".";
/** 특별공급 소득 기준표. sp = 청약홈 주택형별 세대수 합(SPF 순서), name = 공고명, dual = 본인·배우자 모두 소득 */
export function spIncome(pub: boolean, name: string, sp: number[], dual: boolean, d?: string): { rows: SpInc[]; law: string } {
  const i = dual ? 1 : 0, [, , nw, lf, bb, mc, op, , yg] = sp;
  const row = (k: SpKey, n: string, c: number, r?: IncR, ok?: string, one?: [number, number]): SpInc => {
    const o: SpInc = r ? { k, n, c, a: r[0][i], b: r[1] ? r[1][i] : null, cap: r[2][i] } : { k, n, c, a: null, b: null, cap: null };
    if (ok) o.ok = ok;
    if (one) o.one = one;
    return o;
  };
  if (!pub) {
    const e = at("spIncPriv", d)!, T = e.value, one: [number, number] | undefined = dual && T.nw[1] ? [T.nw[0][0], T.nw[1][0]] : undefined;
    return { law: `주택공급에 관한 규칙 제35조의3·제41조·제43조 · ${dot(e.eff)} 시행`, rows: [row("nw", "신혼부부", nw, T.nw, undefined, one), row("lf", "생애최초", lf, T.lf), row("bb", "신생아", bb, T.bb), row("mc", "다자녀", mc), row("op", "노부모", op)] };
  }
  const v = /지분적립형/.test(name) ? "6의5" : /토지임대부|이익공유형/.test(name) ? "6의6" : "6", e = at("spIncPub", d)!, T = e.value;
  return {
    law: `공공주택 특별법 시행규칙 별표 ${v} · ${dot(e.eff)} 시행`,
    rows: [row("nw", "신혼부부", nw, v === "6" ? T.nw : T.nw2), row("lf", "생애최초", lf, T.lf), row("bb", "신생아", bb, T.bb), row("mc", "다자녀", mc, T.mc), row("op", "노부모", op, T.op), row("yg", "청년(본인 소득)", yg, T.yg, "기준 안")],
  };
}
export type Tone = "ok" | "warn" | "bad" | "na";
/** 표 한 칸: t 점 옆 글(짧게), s 아래 작은 글(조건·이유, 없으면 ""), d 점 색 */
export interface SpCell { t: string; s: string; d: Tone }
/** 내 소득 %(반올림 전 값)로 소득 구간 판정 */
export function spJudge(pub: boolean, r: SpInc, pc: number): SpCell {
  const { a, b, cap, ok, one } = r;
  if (a == null) return { t: "소득기준 없음", s: "", d: "na" };
  if (pc <= a) return { t: ok || "우선", s: one && pc > one[0] ? `부부 각자 ${one[0]}% 이하일 때(아니면 일반)` : "", d: "ok" };
  if (b != null && pc <= b) return { t: "일반", s: one && pc > one[1] ? `부부 각자 ${one[1]}% 이하일 때` : "", d: "ok" };
  if (cap != null && pc <= cap) return { t: "남은 물량 추첨", s: "", d: "warn" };
  return { t: "초과", s: pub ? "" : "부동산 기준 이하면 추첨", d: "bad" };
}
/** 화면에 보일 내 소득 %: 정수로 반올림. 반올림해서 기준 %(정수)와 같아 보이지만 실제로는 넘는 경우만 소수 한 자리(판정과 숫자가 어긋나 보이지 않게) */
export function pcShow(x: number, rows: SpInc[]): number {
  const r = Math.round(x);
  if (!(x > r)) return r;
  const T = rows.flatMap((w) => [w.a, w.b, w.cap, ...(w.one ?? [])]);
  return T.includes(r) ? Math.max(Math.round(x * 10) / 10, r + 0.1) : r;
}

// ── 공고 화면 특별공급 표: 소득 구간 + 내가 아는 자격 ──
/** 내 예산 '가구 조건'(내 예산을 저장한 적이 있을 때만 넘김): 신혼(혼인 7년 이내)·생애최초 구입·2년 안 출산·입양·자녀 2명 이상 */
export interface BudFam { nw: boolean; first: boolean; bb: boolean; k2: boolean }
/** 자격 상태 + 표에 쓸 짧은 이유. null = 모름(소득만 봄) */
export type Elig = { st: St; why: string } | null;
const OK: Elig = { st: "ok", why: "" };
/** 표 한 줄의 자격: '내 청약 가점'을 적었으면 그 판정(specials, 공고 기준), 아니면 내 예산 가구 조건, 둘 다 없으면 모름.
 *  내 예산 스위치가 꺼져 있으면 해당 없음(공공분양 신혼은 예비신혼부부 등이 있어 확인 필요). 노부모·청년은 스위치가 없어 모름 */
export function spElig(k: SpKey, pub: boolean, L: Sp[] | null, f: BudFam | null): Elig {
  if (L) {
    const s = L.find((x) => x.k === k);
    return s ? { st: s.st, why: s.st === "no" ? s.why : s.st === "chk" ? "조건 확인 필요 · 아래 '내 기준으로 보면'" : "" } : null;
  }
  if (!f) return null;
  if (k === "nw") return f.nw ? OK : pub ? { st: "chk", why: "내 예산 '신혼' 꺼짐 · 예비신혼부부·만 6세 이하 자녀 가구면 공고 확인" } : { st: "no", why: "내 예산 '신혼' 꺼짐" };
  if (k === "lf") return f.first ? OK : { st: "no", why: "내 예산 '생애최초 구입' 꺼짐" };
  if (k === "bb") return f.bb ? OK : { st: "no", why: "내 예산 '출산·입양' 꺼짐 · 임신 중이면 공고 확인" };
  if (k === "mc") return f.k2 ? OK : { st: "no", why: "내 예산 '자녀 2명 이상' 꺼짐" };
  return null;
}
export interface SpRow extends SpCell { k: SpKey; n: string; c: number }
/** 공고 화면 특별공급 표: 해당 없음이면 그렇게, 자격을 모르면 '소득만 보면', 확인 필요면 이유를 아래 작은 글로(점은 노랑). pc = 반올림 전 내 소득 % */
export function spTable(pub: boolean, rows: SpInc[], pc: number, L: Sp[] | null, f: BudFam | null): SpRow[] {
  return rows.map((r) => {
    const el = spElig(r.k, pub, L, f), j = spJudge(pub, r, pc), x = { k: r.k, n: r.n, c: r.c };
    if (el?.st === "no") return { ...x, t: "해당 없음", s: el.why, d: "na" };
    if (!el) return { ...x, ...j, t: r.a == null ? j.t : `소득만 보면 ${j.t}` };
    if (el.st === "ok") return { ...x, ...j };
    return { ...x, ...j, s: [j.s, el.why].filter(Boolean).join(" · "), d: j.d === "ok" ? "warn" : j.d };
  });
}
