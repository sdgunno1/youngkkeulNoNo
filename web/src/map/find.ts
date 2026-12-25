// 조건 겹쳐 찾기: 앱에 이미 있는 값(최근 실거래가·예산 판정·세대수·연차·역/배정 초등학교 직선거리·지하철 출퇴근 추정)으로만 거른다
// 값 만들기(단지 자료 읽기)는 지도 코드(app.ts findRun)가 하고, 여기서는 거르기·정렬만 한다

export interface Row {
  i: number; li: number; name: string; f: string; umd: string;
  /** 고른 면적의 최근 실거래가(만 원) */
  p: number | null;
  /** 내 예산 판정: in(안) · near(10% 안쪽 초과) · out · "" (예산 끔) */
  fit: string;
  hh: number | null; age: number | null;
  /** 가까운 지하철역 직선거리(km) */
  stn: { n: string; d: number } | null;
  /** 배정 초등학교 직선거리(km), 학교 위치를 못 찾으면 null */
  sch: { n: string; d: number } | null;
  /** 지하철 기준 출퇴근 추정(분), 직장 미설정·근처 역 없음이면 null */
  cm: number | null;
  /** 위치가 근사(동·구 중심)인 단지 */
  ap: boolean;
  cnt: number;
  /** 규제지역·지방(내 예산 최대 집값이 다름). 조건 겹쳐 찾기 화면이 지금 내 예산으로 판정할 때 씀 */
  reg?: boolean; jb?: boolean;
}
export interface Crit {
  bud: boolean; cm: number; stn: number; sch: number; hh: number; age: number; exact: boolean; sort: "p" | "cnt" | "stn";
}
export const CRIT0: Crit = { bud: false, cm: 0, stn: 0, sch: 0, hh: 0, age: 0, exact: false, sort: "p" };

/** 조건을 모두 만족하는 단지(0 = 조건 안 씀). 값이 없는 단지는 그 조건을 켰을 때 빠진다 */
export function pick(rows: Row[], c: Crit): Row[] {
  const out = rows.filter((r) => {
    if (r.p == null) return false;
    if (c.bud && r.fit !== "in") return false;
    if (c.cm > 0 && (r.cm == null || r.cm > c.cm)) return false;
    if (c.stn > 0 && (!r.stn || r.stn.d > c.stn)) return false;
    if (c.sch > 0 && (!r.sch || r.sch.d > c.sch)) return false;
    if (c.hh > 0 && (r.hh == null || r.hh < c.hh)) return false;
    if (c.age > 0 && (r.age == null || r.age > c.age)) return false;
    if (c.exact && r.ap) return false;
    return true;
  });
  const key = c.sort === "cnt" ? (r: Row) => -r.cnt : c.sort === "stn" ? (r: Row) => (r.stn ? r.stn.d : 99) : (r: Row) => r.p ?? 1e12;
  return out.sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name, "ko"));
}
/** 직선거리 → 걸어서 약 몇 분(앱 다른 화면과 같은 가정: 직선 × 1.3, 시속 4.5km) */
export const walkMin = (km: number) => Math.round((km * 1.3) / 4.5 * 60);

/** 저장된 조건 읽기(모양이 틀린 칸은 기본값) */
export function readCrit(raw: string | null): Crit {
  let o: any = {};
  try { o = JSON.parse(raw || "{}") || {}; } catch { o = {}; }
  const n = (v: unknown, ok: number[]) => (typeof v === "number" && ok.includes(v) ? v : 0);
  return {
    bud: o.bud === true, cm: n(o.cm, [30, 45, 60, 90]), stn: n(o.stn, [0.5, 1, 1.5]), sch: n(o.sch, [0.3, 0.5, 1]),
    hh: n(o.hh, [300, 500, 1000]), age: n(o.age, [5, 10, 20]), exact: o.exact === true, sort: o.sort === "cnt" || o.sort === "stn" ? o.sort : "p",
  };
}
