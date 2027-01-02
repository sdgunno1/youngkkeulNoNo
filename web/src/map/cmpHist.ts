// 단지 비교 그래프의 기간 늘리기(3년 → 5년 → … → 전체) 계산만 모은 곳. 화면은 FavSheet.tsx
// - 최근 거래는 앱이 이미 받은 단지 자료, 그보다 옛 분기는 docs/data/cmph/<구코드>.json(research/grade_flow/cmp_hist.py → input/cmph → build.py가 복사)
// - 분기 번호 0 = 2006년 1분기. 값은 매매 중위가(만원), 해제된 거래와 직거래를 뺌
// 점검: (web/) npx esbuild src/map/cmpHist.check.ts --bundle --platform=node --log-level=warning | node
import { getJ } from "./util";

/** [분기 번호, 중위가(만원)] — 분기 순서대로 */
export type QP = [number, number];
/** 구 파일: 단지("동|이름|준공년") → 면적대 → [첫 분기, 값(백만원, 0 = 거래 없음), …] */
export type HistFile = Record<string, Record<string, number[]>>;
/** 비교 화면에 넘기는 값: 단지마다 구코드 c·열쇠 k·최근 거래 분기값 r, 면적대 b, q0 = 최근 거래가 온전히 들어 있는 첫 분기, q1 = 마지막 분기 */
export interface CmpQ { b: string; q0: number; q1: number; as: { c: string; k: string; r: QP[] }[] }

/** 해·달(1~12) → 분기 번호 */
export const qOf = (y: number, m: number): number => (y - 2006) * 4 + Math.floor((m - 1) / 3);
export const qYear = (q: number): number => 2006 + Math.floor(q / 4);
export const qName = (q: number): string => `${qYear(q)}년 ${(((q % 4) + 4) % 4) + 1}분기`;
/** 그 달부터의 자료로 온전히 채워지는 첫 분기(분기 첫 달이면 그 분기, 아니면 다음 분기) */
export const qFull = (y: number, m: number): number => qOf(y, m) + ((m - 1) % 3 ? 1 : 0);

/** 파일 칸 → 분기값 */
export const unpack = (a: number[] | undefined): QP[] => (a ? a.slice(1).map((v, i): QP => [a[0] + i, v * 100]).filter((x) => x[1] > 0) : []);
/** 옛 분기값에 최근 거래를 덮음. q0보다 앞(일부 달만 있는 분기)은 옛 자료가 있으면 옛 자료를 씀 */
export function merge(old: QP[], now: QP[], q0: number): QP[] {
  const m = new Map<number, number>(old);
  for (const [q, v] of now) if (q >= q0 || !m.has(q)) m.set(q, v);
  return [...m].sort((a, b) => a[0] - b[0]);
}

const YEARS = [3, 4, 5, 6, 7, 8, 10, 12, 15];
/** 고를 수 있는 기간(분기 수): 3년부터, 마지막은 '전체' = 비교하는 단지 가운데 가장 늦게 거래가 시작된 분기부터. 그 시작이 3년 안이면 3년 하나뿐 */
export function spans(lines: QP[][], q1: number): number[] {
  const f = lines.filter((l) => l.length).map((l) => l[0][0]), all = f.length ? q1 - Math.max(...f) : 0;
  return [...YEARS.map((y) => y * 4).filter((n, i) => !i || n < all), ...(all > YEARS[0] * 4 ? [all] : [])];
}
/** 단추에 보일 기간: 3년·5년·10년(있는 것만)·전체 */
export const picks = (s: number[]): [number, string][] =>
  s.length < 2 ? [] : [...[3, 5, 10].map((y) => s.indexOf(y * 4)).filter((i) => i >= 0 && i < s.length - 1).map((i): [number, string] => [i, `${s[i] / 4}년`]), [s.length - 1, "전체"]];

export interface Geo {
  W: number; H: number; pl: number; pr: number; q0: number; q1: number;
  hi: [number, number]; lo: [number, number]; // [y, 값]
  lines: [number, number, number, number][][]; // [x, y, 분기, 값]
  xl: [number, string][];
}
/** 그림 자리: n분기 전부터 q1까지. 그 기간에 거래가 하나도 없으면 null */
export function geo(lines: QP[][], q1: number, n: number, W = 340, H = 140): Geo | null {
  const q0 = q1 - n, pl = 38, pr = 8, L = lines.map((l) => l.filter(([q]) => q >= q0 && q <= q1)), v = L.flat().map((x) => x[1]);
  if (!v.length) return null;
  const lo = Math.min(...v), hi = Math.max(...v), x = (q: number) => pl + ((W - pl - pr) * (q - q0)) / (n || 1), y = (p: number) => 8 + (H - 26) * (1 - (p - lo) / (hi - lo || 1));
  const y0 = Math.ceil((q0 + 8024) / 4), yr = n / 4, st = yr <= 6 ? 1 : yr <= 12 ? 2 : yr <= 16 ? 3 : 4, xl: [number, string][] = [];
  for (let k = y0; k * 4 - 8024 <= q1; k++) { const X = x(k * 4 - 8024); if ((k - y0) % st === 0 && X < W - pr - 10) xl.push([X, String(k)]); }
  return { W, H, pl, pr, q0, q1, hi: [y(hi), hi], lo: [y(lo), lo], lines: L.map((l) => l.map(([q, p]) => [x(q), y(p), q, p])), xl };
}
/** 그림 안 가로 자리(viewBox 단위) → 분기 */
export const qAt = (g: Geo, x: number): number => Math.max(g.q0, Math.min(g.q1, Math.round(g.q0 + ((x - g.pl) * (g.q1 - g.q0)) / (g.W - g.pl - g.pr))));

const FILES = new Map<string, Promise<HistFile>>();
const file = (c: string): Promise<HistFile> => {
  let p = FILES.get(c);
  if (!p) { p = getJ<HistFile>(`data/cmph/${c}.json`); FILES.set(c, p); p.catch(() => FILES.delete(c)); }
  return p;
};
/** 단지 상세에서 옛 시세를 이어 보일 수 있는 면적인지: 옛 자료는 면적대로 묶여 있으므로, 그 면적대 타입들의 크기가 SPREAD㎡ 안일 때만(39㎡와 74㎡가 섞인 선을 보이지 않게) */
export const SPREAD = 10;
export const sameSize = (areas: number[]): boolean => areas.length > 0 && Math.max(...areas) - Math.min(...areas) <= SPREAD;
/** 단지마다 처음 거래부터 지금까지의 분기값. 구 파일을 하나라도 못 받으면 실패 */
export const histLines = async (h: CmpQ): Promise<QP[][]> => {
  const F = await Promise.all(h.as.map((a) => file(a.c)));
  return h.as.map((a, i) => merge(unpack(F[i][a.k]?.[h.b]), a.r, h.q0));
};
