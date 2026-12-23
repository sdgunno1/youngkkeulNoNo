// 출퇴근 추정(순수 함수, app.ts에서 옮김 — 계산은 그대로). 직장 1.5km 안 역에서 출발해 지하철 그래프(역 × 노선, 환승 5분)를
// 최단거리로 펼친 뒤, 단지 1.5km 안 역까지 걷기를 더한다. 걷기 = 직선거리 × 1.3 ÷ 시속 4.5km. 버스는 모름(지하철·철도만)
// 그래프(core.json TRANSIT)는 전국 운행 노선(수도권·부산·대구·광주·대전 도시철도, 동해선, 1호선 천안·아산 등)이라 지역을 가리지 않는다.
// 다만 직장 1.5km 안에 노선 역이 없으면 걷기 1.5km 안 단지 말고는 계산이 안 됨(stnNear로 미리 알 수 있음)
import { km } from "./util";

export interface Transit { stations: [string, number, number][]; sl?: number[][]; g?: [number, number, number, number][] }
export interface LL { lat: number; lng: number }
/** 역까지 걸어갈 수 있다고 보는 거리(km) */
export const WALK_KM = 1.5;
const NL = 64;
const walk = (k: number) => k * 1.3 / 4.5 * 60;

/** 직장에서 각 역까지 최단 시간(분). 열쇠 = 역 번호. 직장 1.5km 안에 노선 역이 없으면 빈 표 */
export function commuteBase(T: Transit, w: LL): Record<number, number> {
  const st = T.stations, sl = T.sl || [], dist: Record<number, number> = {}, adj: Record<number, [number, number][]> = {};
  const add = (u: number, v: number, c: number) => { (adj[u] = adj[u] || []).push([v, c]); };
  (T.g || []).forEach(([i, j, li, m]) => { add(i * NL + li, j * NL + li, m); add(j * NL + li, i * NL + li, m); });
  // 같은 이름 역(여러 노선)끼리 환승 5분
  const grp: Record<string, number[]> = {};
  st.forEach((s, i) => { const g = grp[s[0]] = grp[s[0]] || []; g.push(i); });
  Object.values(grp).forEach((g) => {
    const nodes: number[] = [];
    g.forEach((i) => (sl[i] || []).forEach((li) => nodes.push(i * NL + li)));
    nodes.forEach((u) => nodes.forEach((v) => { if (u !== v) add(u, v, 5); }));
  });
  const q: number[] = [];
  st.forEach((s, i) => { const k = km(w, { lat: s[1], lng: s[2] }); if (k <= WALK_KM) (sl[i] || []).forEach((li) => { const u = i * NL + li; dist[u] = walk(k); q.push(u); }); });
  const done = new Set<number>();
  while (q.length) {
    let bi = 0;
    for (let t = 1; t < q.length; t++) if (dist[q[t]] < dist[q[bi]]) bi = t;
    const u = q.splice(bi, 1)[0];
    if (done.has(u)) continue;
    done.add(u);
    (adj[u] || []).forEach(([v, c]) => { const nd = dist[u] + c; if (dist[v] == null || nd < dist[v]) { dist[v] = nd; q.push(v); } });
  }
  const best: Record<number, number> = {};
  Object.entries(dist).forEach(([u, d]) => { const i = Math.floor(+u / NL); if (best[i] == null || d < best[i]) best[i] = d; });
  return best;
}

/** 단지 a → 직장 w 출퇴근(분, 5분 단위). B = commuteBase(T, w). 못 가면 null */
export function commuteMin(T: Transit, B: Record<number, number>, w: LL, a: LL): number | null {
  let m = km(a, w) <= WALK_KM ? walk(km(a, w)) : Infinity;
  T.stations.forEach((s, i) => { if (B[i] == null) return; const k = km(a, { lat: s[1], lng: s[2] }); if (k <= WALK_KM) m = Math.min(m, B[i] + walk(k)); });
  return isFinite(m) ? Math.round(m / 5) * 5 : null;
}

/** 이 곳 1.5km 안에 노선 역(그래프 출발점이 되는 역)이 있는지 = 직장으로 정하면 지하철 출퇴근을 계산할 수 있는지 */
export function stnNear(T: Transit, p: LL): boolean {
  const sl = T.sl || [];
  return T.stations.some((s, i) => (sl[i] || []).length > 0 && km(p, { lat: s[1], lng: s[2] }) <= WALK_KM);
}
