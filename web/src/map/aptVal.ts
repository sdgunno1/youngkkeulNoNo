// 단지 하나의 값 계산(순수 함수): 대표가·면적 타입·전세가율. 단지 상세(app.ts openApt)와 AI 대화의 요약·비교가 같은 함수를 써서 숫자가 갈리지 않게 한다
import { band, eokM, med } from "./util";

/** 매매 거래: d 기준일에서 며칠(0 이상 = 최근 1년) · a 전용면적 · p 만 원 · fl 층 · x 해제 · r 직거래 */
export interface Tr { d: number; a: number; p: number; fl: number; x?: number | boolean; r?: number | boolean }
export interface Jr { d: number; a: number; p: number }
export interface Rep { p: number; n: number; a: number; d0: number; d1: number; ref?: boolean }
/** app.ts loadLeaf가 만드는 단지에서 여기서 쓰는 칸. T는 최근 거래부터 */
export interface AptV { T: Tr[]; J: Jr[]; rep: Record<string, Rep | null | undefined> }

// 대표가 계산(호갱노노 공식 기준은 확인 못 함 → 운영자 결정 2026-12-22):
// 해제·직거래·1~3층(REP_FL 미만)을 뺀 거래로, 전용면적 타입마다 최근 6개월 최근 3건 평균(3건이 안 되면 1년 안 최근 3건까지).
// 타입 중 가장 비싼 평균을 대표가로. 남는 거래가 없으면 저층·직거래까지 넣어 계산하고 ref(참고)로 표시
const REP_N = 3, REP_FL = 4, REP_6M = 183;
export function repOf(ts: Tr[]): Rep | null {
  const pick = (strict: boolean): Rep | null => {
    const g: Record<string, Tr[]> = {};
    ts.forEach((t) => { if (t.x || t.d < 0) return; if (strict && (t.r || t.fl < REP_FL)) return; (g[t.a] = g[t.a] || []).push(t); });
    let best: Rep | null = null;
    for (const k in g) {
      const L = g[k].sort((x, y) => y.d - x.d);
      let u = L.filter((t) => t.d >= REP_6M).slice(0, REP_N);
      if (u.length < REP_N) u = L.slice(0, REP_N);
      const p = Math.round(u.reduce((s, t) => s + t.p, 0) / u.length);
      if (!best || p > best.p) best = { p, n: u.length, a: +k, d0: u[u.length - 1].d, d1: u[0].d };
    }
    return best;
  };
  const s = pick(true);
  if (s) return s;
  const r = pick(false);
  if (r) r.ref = true;
  return r;
}

/** 전용면적 타입별 거래 수(많은 순) */
export function areasOf(a: Pick<AptV, "T">): { areas: Record<string, number>; keys: string[] } {
  const areas: Record<string, number> = {};
  a.T.forEach((t) => { const k = String(t.a); areas[k] = (areas[k] || 0) + 1; });
  return { areas, keys: Object.keys(areas).sort((x, y) => areas[y] - areas[x]) };
}
/** 단지 화면이 처음 고르는 면적 타입: 지도 대표가를 낸 타입 → 같은 면적대에서 거래 많은 타입 → 거래가 가장 많은 타입 */
export function defFa(a: AptV, size: string): string | undefined {
  const { areas, keys } = areasOf(a), rb = size !== "all" ? a.rep[size] : null;
  return (rb && areas[String(rb.a)] && String(rb.a)) || (size !== "all" && keys.find((k) => band(+k) === size)) || keys[0];
}
/** 전세가율(%): 매매·전세가 각각 3건 이상일 때만 */
export const jrOf = (s: number[], j: number[]): number | null => (s.length >= 3 && j.length >= 3 ? Math.round((med(j)! / med(s)!) * 100) : null);

/** 고른 면적(fa, "all"이면 전체)의 값. big: 대표가(없으면 마지막 거래) */
export function aptVal(a: AptV, fa: string | undefined) {
  const inA = (t: { a: number }) => fa === "all" || String(t.a) === fa;
  const ts = a.T.filter(inA), okA = ts.filter((t) => !t.x), ok = okA.filter((t) => t.d >= 0), last = okA[0] as Tr | undefined, md = med(ok.map((t) => t.p));
  const rp = (fa === "all" ? a.rep.all : repOf(ts)) || null, big = rp ? rp.p : last ? last.p : null;
  const js = a.J.filter((t) => t.d >= 0 && inA(t)), jmd = med(js.map((t) => t.p)), jr = jrOf(ok.map((t) => t.p), js.map((t) => t.p));
  return { ts, okA, ok, last, md, rp, big, js, jmd, jFew: js.length < 3 || ok.length < 3, jr };
}
/** 전세가율 아래 한 줄(단지 상세·AI 요약이 같은 글) */
export const jTxt = (v: Pick<ReturnType<typeof aptVal>, "js" | "jmd" | "jFew" | "ok">): string =>
  !v.js.length ? "1년 전세 거래 없음" : v.jFew ? `거래가 적어 판단 어려움 (매매 ${v.ok.length}·전세 ${v.js.length}건)` : `전세 중위 ${eokM(v.jmd)} · ${v.js.length}건`;
/** 면적대(59·84·대형·all)의 전세가율과 1년 전세 중위: 단지 화면이 처음 고르는 타입(대표가를 낸 타입)끼리 비교해서 화면마다 같은 값이 나오게 함 */
export function jrBand(a: AptV, k: string): { jr: number | null; jmd: number | null } {
  const fa = defFa(a, k);
  if (fa == null || (k !== "all" && band(+fa) !== k)) return { jr: null, jmd: null };
  const J = a.J.filter((t) => t.d >= 0 && String(t.a) === fa).map((t) => t.p);
  return { jr: jrOf(a.T.filter((t) => !t.x && t.d >= 0 && String(t.a) === fa).map((t) => t.p), J), jmd: med(J) };
}
/** 비교 화면의 면적대(59·84·대형) 값. jmd: 전세가율을 낸 1년 전세 중위 */
export function bandVal(a: AptV, k: string) {
  const T = a.T.filter((t) => !t.x && band(t.a) === k), T1 = T.filter((t) => t.d >= 0);
  return { rp: a.rep[k] || null, last: T[0] as Tr | undefined, ...jrBand(a, k), n: T1.length };
}

export type BandK = "59" | "84" | "L";
/** 비교할 면적대. 사용자가 고른 면적(hard)이면 거래가 없는 곳이 있어도 그대로, 아니면 모두 거래가 있는 면적대로. 같은 면적대가 없으면 null(단지마다 다른 면적) */
export function pickBand(as: Pick<AptV, "rep">[], want: BandK, hard: boolean): BandK | null {
  if (hard) return want;
  return ([want, "84", "59", "L"] as BandK[]).find((k) => as.every((a) => a.rep[k])) ?? null;
}
