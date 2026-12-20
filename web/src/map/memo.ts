// 임장 메모·체크리스트: 단지별로 이 기기(localStorage "ynMemo")에만 저장. 서버로 보내지 않는다
// 내보내기·가져오기는 사용자가 고른 JSON 파일로만(네트워크 없음). 가져온 파일은 모양·길이를 검사해 걸러 넣는다

export const CK: [string, string][] = [
  ["noise", "소음"], ["sun", "일조·채광"], ["park", "주차"], ["slope", "경사·언덕"], ["school", "학교 가는 길"],
  ["shop", "상가·편의시설"], ["mng", "관리 상태"], ["elev", "엘리베이터"],
];
/** 체크 값: 0 안 봄 · 1 좋음 · 2 보통 · 3 아쉬움 */
export const CKV = ["-", "좋음", "보통", "아쉬움"];
export interface Memo {
  /** 단지 이름·구·동(목록 표시용) */
  name: string; f: string; umd: string;
  /** 1~5, 0 = 안 매김 */
  r: number;
  c: Record<string, number>;
  t: string;
  /** 다녀온 날(YYYY-MM-DD, 빈칸 가능) · 마지막 수정(YYYY-MM-DD) */
  vd: string; d: string;
}
export type Memos = Record<string, Memo>;
export const TMAX = 2000, NMAX = 300, FILE_MAX = 1_000_000;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
/** 단지 열쇠: "구코드(5자리)|동|이름" (관심단지와 같은 열쇠) */
export const okKey = (k: string) => /^\d{5}\|[^|]{1,40}\|[^|]{1,80}$/.test(k);

/** 메모 하나를 정해진 모양으로 다듬는다. 쓸 내용이 없으면 null */
export function clean(v: any): Memo | null {
  if (!v || typeof v !== "object") return null;
  const c: Record<string, number> = {};
  if (v.c && typeof v.c === "object") for (const [k] of CK) { const x = v.c[k]; if (x === 1 || x === 2 || x === 3) c[k] = x; }
  const r = Number.isInteger(v.r) && v.r >= 1 && v.r <= 5 ? v.r : 0;
  const m: Memo = { name: str(v.name, 80), f: str(v.f, 30), umd: str(v.umd, 40), r, c, t: str(v.t, TMAX), vd: day(v.vd), d: day(v.d) };
  return empty(m) ? null : m;
}
export const empty = (m: Memo) => !m.r && !m.t.trim() && !m.vd && !Object.keys(m.c).length;

export function readAll(raw: string | null): Memos {
  try {
    const o = JSON.parse(raw || "{}"), out: Memos = {};
    const src = o && typeof o === "object" ? (o.m && typeof o.m === "object" ? o.m : o) : {};
    for (const [k, v] of Object.entries(src)) { if (!okKey(k)) continue; const m = clean(v); if (m) out[k] = m; }
    return out;
  } catch { return {}; }
}
/** 내보낼 파일 내용 */
export const toFile = (all: Memos, today: string) => JSON.stringify({ app: "youngkkeulNoNo-memo", v: 1, at: today, m: all }, null, 1);

export interface Merge { out: Memos; added: number; updated: number; kept: number; bad: number }
/** 가져온 파일을 지금 메모에 합친다. 같은 단지는 수정일이 더 늦은(같으면 가져온) 쪽을 남긴다 */
export function merge(cur: Memos, text: string): Merge | null {
  if (text.length > FILE_MAX) return null;
  let o: any;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== "object" || o.app !== "youngkkeulNoNo-memo" || !o.m || typeof o.m !== "object") return null;
  const out: Memos = { ...cur };
  let added = 0, updated = 0, kept = 0, bad = 0;
  for (const [k, v] of Object.entries(o.m)) {
    const m = okKey(k) ? clean(v) : null;
    if (!m) { bad++; continue; }
    const c = out[k];
    if (!c) { if (Object.keys(out).length >= NMAX) { bad++; continue; } out[k] = m; added++; }
    else if (m.d >= c.d) { out[k] = m; updated++; }
    else kept++;
  }
  return { out, added, updated, kept, bad };
}
