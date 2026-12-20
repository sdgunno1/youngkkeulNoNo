// 관심단지 새 소식: 지난번에 본 실거래 목록(이 기기 localStorage "ynNews")과 지금 자료를 비교해 새로 반영된 거래를 찾는다
// - 계약일은 신고가 늦게 들어오면 과거 날짜로 새로 생기므로 "계약일이 더 최근"이 아니라 "지난번 목록에 없던 거래"로 센다
// - 최근 WIN일 안 계약만 비교(오래된 거래는 새 소식으로 치지 않음). 서버로 보내지 않는다
// - 숫자 비교(직전 같은 면적 거래와 차이)만 하고 오르내림 전망은 하지 않는다

/** 거래 하나: 계약일(YYYY.MM.DD), 전용면적, 가격(만 원), 층, 해제 여부 */
export interface Tr { day: string; a: number; p: number; fl: number; x: boolean }
/** 지난번에 본 기록: 확인한 날(YYYY-MM-DD), 비교 시작 계약일(YYYY.MM.DD), 본 거래 서명 */
export interface Snap { t: string; from: string; s: string[] }
export interface NewTr { day: string; a: number; p: number; fl: number; dp: number | null }
export interface News { n: number; items: NewTr[]; cx: number; since: string }

export const WIN = 180;
const sig0 = (t: Tr) => `${t.day}|${Math.floor(t.a * 100)}|${t.p}|${t.fl}`;
/** 같은 날·면적·가격·층 거래가 두 건이면 #0 #1 로 구분 */
function sigs(ts: Tr[]): { t: Tr; s: string }[] {
  const n: Record<string, number> = {};
  return ts.map((t) => { const b = sig0(t), k = (n[b] = (n[b] ?? -1) + 1); return { t, s: `${b}#${k}` }; });
}
/** YYYY-MM-DD 날짜에서 d일 뺀 계약일 문자열(YYYY.MM.DD) */
export function dayMinus(today: string, d: number): string {
  const t = new Date(today + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() - d);
  return t.toISOString().slice(0, 10).replace(/-/g, ".");
}
/** 지금 보이는 거래로 '본 기록'을 만든다(해제 거래 제외) */
export function snap(ts: Tr[], today: string): Snap {
  const from = dayMinus(today, WIN);
  const live = ts.filter((t) => !t.x && t.day >= from);
  return { t: today, from, s: sigs(live).map((x) => x.s) };
}
/** 지난번 기록 이후 새로 생긴 거래(해제 제외)와, 지난번에 봤던 거래 중 해제로 바뀐 건수 */
export function diff(ts: Tr[], sn: Snap | null | undefined): News | null {
  if (!sn || !Array.isArray(sn.s)) return null;
  const seen = new Set(sn.s);
  const live = ts.filter((t) => !t.x), cut = ts.filter((t) => t.x);
  const items: NewTr[] = [];
  for (const { t, s } of sigs(live)) {
    if (t.day < sn.from || seen.has(s)) continue;
    // 직전 거래: 같은 면적(소수점 버림)에서 계약일이 더 이른 정상 거래 중 가장 최근
    const prev = live.filter((u) => u !== t && Math.floor(u.a) === Math.floor(t.a) && u.day < t.day).sort((x, y) => (x.day < y.day ? 1 : -1))[0];
    items.push({ day: t.day, a: t.a, p: t.p, fl: t.fl, dp: prev ? t.p - prev.p : null });
  }
  // 해제: 지난번에는 정상 거래로 봤는데 지금은 해제로 표시된 것(같은 서명)
  // (같은 서명의 정상 거래가 지금도 있으면 해제 후 다시 신고된 것과 구분이 안 되므로 세지 않음)
  const liveS = new Set(sigs(live).map((x) => x.s));
  const cx = sigs(cut).filter((x) => seen.has(x.s) && !liveS.has(x.s)).length;
  items.sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : 0));
  return { n: items.length, items, cx, since: sn.t };
}
/** 만 원 차이 → "+3,000만" "−1.2억" (부호만 붙인 산술 차이) */
export function dpTxt(dp: number | null): string {
  if (dp == null) return "";
  if (dp === 0) return "직전 거래와 같음";
  const s = dp > 0 ? "+" : "−", v = Math.abs(dp);
  return `직전 거래보다 ${s}${v >= 10000 ? (v / 10000).toFixed(2).replace(/\.?0+$/, "") + "억" : v.toLocaleString("ko-KR") + "만"}`;
}

/** 저장된 기록 전체를 읽고 모양이 틀린 칸은 버린다 */
export function readAll(raw: string | null): Record<string, Snap> {
  try {
    const o = JSON.parse(raw || "{}"), out: Record<string, Snap> = {};
    if (!o || typeof o !== "object") return out;
    for (const [k, v] of Object.entries(o as Record<string, any>))
      if (v && typeof v.t === "string" && typeof v.from === "string" && Array.isArray(v.s)) out[k] = { t: v.t, from: v.from, s: v.s.filter((x: unknown) => typeof x === "string") };
    return out;
  } catch { return {}; }
}
