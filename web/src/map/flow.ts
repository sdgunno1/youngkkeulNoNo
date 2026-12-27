// 급지 흐름(1km 육각 칸마다 해마다 급지) 계산만 모은 곳 — 화면(Leaflet·React)과 떼어 flow.check.ts로 점검한다
// - 좌표: 격자는 EPSG:5179(횡메르카토르, GRS80) 위 뾰족한 위 육각 칸. 역변환·정변환은 index.json grid.proj4 값으로(pyproj와 1mm 안)
// - 자료: docs/data/flow/(index.json + 권역 8 + 나이테 8). 원본은 research/grade_flow(수동으로 다시 만듦) → input/flow → build.py가 복사
// - 급지 = 칸 ㎡당 중위가 ÷ 그 해 강남·서초·송파·용산구 ㎡당 중위가(index.json ref). 구간은 index.json bins(모든 해 같음): 80·50·37·25%
//   2026년 84.9㎡로 치면 12.2·9.1·6.1억 — 구·시 급지(grade.ts)와 같은 금액. 구·시와 같이 네 구 칸(index.json fix)은 1급지로 고정, 그 밖은 아무리 비싸도 2급지까지
// 점검: (web/) npx esbuild src/map/flow.check.ts --bundle --platform=node --log-level=warning | node

/** 자료 판: 구간·기준처럼 자료의 뜻이 바뀌면 함께 올림(브라우저·서비스워커에 남은 옛 자료와 새 화면이 섞이지 않게 주소에 붙임) */
export const DATA_V = "20261227b";
/** 화면 단계 이름 */
export const tierName = (t: number): string => `${t}급지`;

// ── 자료 모양(index.json·권역 파일·나이테 파일에서 화면이 쓰는 칸만) ──
/** [남, 서, 북, 동] 위경도 */
export type BBox = [number, number, number, number];
export interface Grid { crs: string; proj4: string; d: number; ox: number; oy: number }
export interface Period { kind: string; years: number[]; win: [number, number][] }
export interface Group { id: string; label: string; file: string; rings: string; bbox: BBox; cells: number; gz: number; ringsGz: number }
export interface FlowIndex { src: string; filters: string; grid: Grid; period: Period; minN: number; bins: number[]; /** 1급지로 고정한 구(이름표 앞부분) */ fix: string[]; ref: number[]; ringYears: number[]; groups: Group[] }
/** 권역 파일: 칸 i의 (q,r)·이름표 번호, 해 k마다 g(급지 숫자 글자 '0'~'5')·s(점수×100)·n(거래 수)·m(㎡당 중위가, 만원) */
export interface FlowRegion { region: string; labels: string[]; q: number[]; r: number[]; lab: number[]; g: string[]; s: number[][]; n: number[][]; m: number[][] }
/** 나이테 덩어리: c 칸 수, r 고리들(첫째 = 바깥, 나머지 = 구멍, [위도, 경도]), h 구멍마다 칸 수 */
export interface RingComp { c: number; r: [number, number][][]; h: number[] }
/** t2 = 2급지 이상(1·2급지) 덩어리 — 1급지는 네 구로 고정이라 경계가 움직이지 않으므로 나이테는 이것으로 그림 */
export interface RingYear { y: number; t2: RingComp[] }
export interface FlowRings { region: string; rings: RingYear[] }

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isArr = Array.isArray;
/** index.json 모양 확인(빠진 칸이 있으면 화면이 깨지지 않게 '못 받음'으로 처리) */
export function okIndex(x: any): x is FlowIndex {
  const p = x?.period, g = x?.grid;
  return !!x && typeof x.src === "string" && !!g && typeof g.proj4 === "string" && [g.d, g.ox, g.oy].every(isNum) && g.d > 0
    && !!p && isArr(p.years) && p.years.length > 0 && p.years.every(isNum) && isArr(p.win) && p.win.length === p.years.length
    && isArr(x.bins) && x.bins.length === 4 && x.bins.every(isNum) && isArr(x.fix) && x.fix.length > 0 && isArr(x.ref) && x.ref.length === p.years.length && x.ref.every(isNum) && isNum(x.minN) && isArr(x.ringYears)
    && isArr(x.groups) && x.groups.every((o: any) => o && typeof o.id === "string" && typeof o.file === "string" && typeof o.rings === "string" && isArr(o.bbox) && o.bbox.length === 4 && o.bbox.every(isNum));
}
/** 권역 파일 모양 확인(해 수는 index.json과 같아야 함) */
export function okRegion(x: any, years: number): x is FlowRegion {
  if (!x || !isArr(x.q) || !isArr(x.r) || !isArr(x.lab) || !isArr(x.labels)) return false;
  const n = x.q.length;
  return x.r.length === n && x.lab.length === n && ["g", "s", "n", "m"].every((k) => isArr(x[k]) && x[k].length === years)
    && x.g.every((v: unknown) => typeof v === "string" && v.length === n) && ["s", "n", "m"].every((k) => x[k].every((v: unknown) => isArr(v) && v.length === n));
}
/** 나이테 파일 모양 확인 */
export const okRings = (x: any): x is FlowRings => !!x && isArr(x.rings) && x.rings.every((o: any) => o && isNum(o.y) && isArr(o.t2));

// ── 좌표 변환(횡메르카토르, Snyder 급수) ──
export interface TM { lat0: number; lon0: number; k0: number; x0: number; y0: number; a: number; f: number }
const ELL: Record<string, [number, number]> = { GRS80: [6378137, 1 / 298.257222101], WGS84: [6378137, 1 / 298.257223563] };
/** proj4 글자(+proj=tmerc …)에서 값 읽기. 횡메르카토르·아는 타원체가 아니면 null */
export function tmOf(proj4: string): TM | null {
  const kv: Record<string, string> = {};
  for (const t of proj4.trim().split(/\s+/)) { const m = /^\+(\w+)(?:=(.*))?$/.exec(t); if (m) kv[m[1]] = m[2] ?? ""; }
  const e = ELL[kv.ellps ?? ""];
  if (kv.proj !== "tmerc" || !e || (kv.units && kv.units !== "m")) return null;
  const v = (k: string, d: number) => (kv[k] == null ? d : +kv[k]);
  const p: TM = { lat0: v("lat_0", 0), lon0: v("lon_0", 0), k0: v("k", v("k_0", 1)), x0: v("x_0", 0), y0: v("y_0", 0), a: e[0], f: e[1] };
  return Object.values(p).every(isNum) ? p : null;
}
const R2D = 180 / Math.PI;
function tmConst(p: TM) {
  const e2 = p.f * (2 - p.f), e4 = e2 * e2, e6 = e4 * e2, A0 = 1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256;
  const M = (q: number) => p.a * (A0 * q - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * q) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * q) - (35 * e6 / 3072) * Math.sin(6 * q));
  return { e2, A0, M, M0: M(p.lat0 / R2D), ep2: e2 / (1 - e2), lon0: p.lon0 / R2D };
}
/** 미터(x 동, y 북) → [위도, 경도] */
export function tmInv(p: TM): (x: number, y: number) => [number, number] {
  const { e2, A0, M0, ep2, lon0 } = tmConst(p), a = p.a, k0 = p.k0, sq = Math.sqrt(1 - e2), e1 = (1 - sq) / (1 + sq);
  return (x, y) => {
    const mu = (M0 + (y - p.y0) / k0) / (a * A0);
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1), C1 = ep2 * c * c, T1 = t * t, w = 1 - e2 * s * s, N1 = a / Math.sqrt(w), R1 = a * (1 - e2) / (w * Math.sqrt(w)), D = (x - p.x0) / (N1 * k0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return [lat * R2D, lon * R2D];
  };
}
/** [위도, 경도] → 미터(x, y). 칸 찾기(누른 곳이 어느 칸인지)에 씀 */
export function tmFwd(p: TM): (lat: number, lng: number) => [number, number] {
  const { e2, M, M0, ep2, lon0 } = tmConst(p), a = p.a, k0 = p.k0;
  return (lat, lng) => {
    const f = lat / R2D, s = Math.sin(f), c = Math.cos(f), t = Math.tan(f), N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = (lng / R2D - lon0) * c;
    const x = p.x0 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
    const y = p.y0 + k0 * (M(f) - M0 + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
    return [x, y];
  };
}

// ── 육각 칸(뾰족한 위): 가운데 x = ox + d(q + r/2), y = oy + d·√3/2·r. 꼭짓점은 정수 격자 (X, Y)로 이웃 칸과 정확히 공유 ──
export const S3 = Math.sqrt(3);
/** 꼭짓점 6개의 정수 격자 차이(반시계) — research/grade_flow/hexgrid.py VOFF와 같음 */
export const VOFF: readonly (readonly [number, number])[] = [[1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1], [0, -2]];
/** 이웃 칸 6개(변을 공유) */
export const NEI: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
/** 칸 (q, r)의 꼭짓점 k → 정수 격자 [X, Y] */
export const vtx = (q: number, r: number, k: number): [number, number] => [2 * q + r + VOFF[k][0], 3 * r + VOFF[k][1]];
/** 정수 격자 → 미터 */
export const vxy = (g: Grid, X: number, Y: number): [number, number] => [g.ox + X * g.d / 2, g.oy + Y * g.d / (2 * S3)];
/** 칸 가운데 → 미터 */
export const cxy = (g: Grid, q: number, r: number): [number, number] => [g.ox + g.d * (q + r / 2), g.oy + g.d * S3 / 2 * r];
/** 미터 → 칸 (q, r): 큐브 반올림(hexgrid.py xy_to_axial과 같음) */
export function axial(g: Grid, x: number, y: number): [number, number] {
  const rf = ((y - g.oy) / g.d) * 2 / S3, qf = (x - g.ox) / g.d - rf / 2, yf = -qf - rf;
  let rx = Math.round(qf), ry = Math.round(yf), rz = Math.round(rf);
  const dx = Math.abs(rx - qf), dy = Math.abs(ry - yf), dz = Math.abs(rz - rf);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  return [rx + 0, rz + 0];  // -0 → 0
}
/** 칸 열쇠(숫자 하나): |q|,|r| < 32768 */
export const ck = (q: number, r: number): number => (q + 32768) * 65536 + (r + 32768);
export const ckQR = (k: number): [number, number] => [Math.floor(k / 65536) - 32768, (k % 65536) - 32768];
/** 꼭짓점 열쇠(숫자 하나): |X|,|Y| < 4096 */
export const vk = (X: number, Y: number): number => (X + 4096) * 8192 + (Y + 4096);
export const vkXY = (k: number): [number, number] => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096];

/** 화면 상자([남,서,북,동])와 겹치는 권역 */
export const groupsIn = (gs: Group[], b: BBox): Group[] => gs.filter((g) => g.bbox[0] <= b[2] && g.bbox[2] >= b[0] && g.bbox[1] <= b[3] && g.bbox[3] >= b[1]);

// ── 급지 ──
/** 네 구(1급지 고정) 칸인지: 이름표 '서울 강남구 일원동' */
export const isTop = (label: string, fix: string[]): boolean => fix.some((f) => label.startsWith(f + " "));
/** 점수(×100 정수 = 네 구 중위가의 %) → 1~5급지. bins 앞 3개(5·4·3·2급지 사이)만 씀. top = 네 구 칸. 경계값은 위 단계(이상) */
export function tierOf(s100: number, bins: number[], top = false): number {
  const B = bins.map((b) => Math.round(b * 100));
  return top ? 1 : s100 >= B[2] ? 2 : s100 >= B[1] ? 3 : s100 >= B[0] ? 4 : 5;
}
/** 범례 구간 글자: [단계, 네 구 중위가의 %, 그 해 값을 84㎡형으로 치면 얼마(ref = 그 해 네 구 ㎡당 중위가, 만원)] (2급지부터. 1급지는 네 구 고정) */
export function tierRanges(bins: number[], ref: number): [number, string, string][] {
  const p = (i: number) => String(Math.round(bins[i] * 100)), w = (i: number) => (bins[i] * ref * 84.9 / 10000).toFixed(1);
  const mid = (t: number, i: number): [number, string, string] => [t, `${p(i)}~${p(i + 1)}%`, `${w(i)}~${w(i + 1)}억`];
  return [[2, `${p(2)}% 이상`, `${w(2)}억 이상`], mid(3, 1), mid(4, 0), [5, `${p(0)}% 미만`, `${w(0)}억 미만`]];
}

// ── 글자 ──
/** 천 단위 쉼표(지역 설정과 상관없이 같은 글자) */
export const comma = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** 거래 묶음 글자: '2020–2022 거래' */
export const winText = (w: [number, number]): string => `${w[0]}–${w[1]} 거래`;
/** 자료 기간 '2006-01~2026-11': index.json src 글자 속 연-월 중 가장 이른 것~가장 늦은 것. 없으면 해 목록 처음~끝 */
export function periodOf(src: string, years: number[]): string {
  const ms = (src.match(/\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])\b/g) || []).sort();
  return ms.length ? `${ms[0]}~${ms[ms.length - 1]}` : years.length ? `${years[0]}~${years[years.length - 1]}` : "";
}
/** 늘 보이는 면책 한 줄 */
export const disclaimer = (period: string): string => `과거 실거래 기록(${period}, 국토교통부)만으로 그린 그림이며 공식 등급이 아닙니다.`;
/** 칸 말풍선 글줄(' · '로 이으면 한 줄 설명) */
export function tipLines(place: string, year: number, w: [number, number], t: number, s100: number, m: number, n: number, minN: number): string[] {
  const head = [`${place} 부근`, `${year}년(${w[0]}–${w[1]} 거래)`];
  if (t) return [...head, `${tierName(t)} · 강남 3구·용산 중위가의 ${s100}%`, `㎡당 중위 ${comma(m)}만원 · 거래 ${comma(n)}건`];
  return [...head, n > 0 ? `거래 ${comma(n)}건 · ${minN}건 미만이라 색칠 안 함` : "이 기간 거래 없음"];
}

// ── 경계선(1급지 흰 선·나이테 '지금 해' 선): 나이테 JSON(hexgrid.py)과 같은 규칙 ──
/** 이웃으로 이어진 칸 묶음 */
export function comps(set: Set<number>): number[][] {
  const seen = new Set<number>(), out: number[][] = [];
  for (const s of set) {
    if (seen.has(s)) continue;
    const st = [s], c: number[] = [];
    seen.add(s);
    while (st.length) {
      const x = st.pop()!, [q, r] = ckQR(x);
      c.push(x);
      for (const [dq, dr] of NEI) { const n = ck(q + dq, r + dr); if (set.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } }
    }
    out.push(c);
  }
  return out;
}
/** 묶음에 둘러싸인 빈 곳 중 모든 칸이 '그 기간 자료 없음'인 곳을 메움(6칸 미만 묶음은 둘러쌀 수 없어 건너뜀) */
export function fillEnclosed(set: Set<number>, hasData: (k: number) => boolean): Set<number> {
  const out = new Set(set);
  for (const comp of comps(set)) {
    if (comp.length < 6) continue;
    let q0 = 1e9, q1 = -1e9, r0 = 1e9, r1 = -1e9;
    for (const k of comp) { const [q, r] = ckQR(k); q0 = Math.min(q0, q); q1 = Math.max(q1, q); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    q0--; q1++; r0--; r1++;
    const seen = new Set<number>();
    for (let q = q0; q <= q1; q++) for (let r = r0; r <= r1; r++) {
      const c = ck(q, r);
      if (set.has(c) || seen.has(c)) continue;
      const st: [number, number][] = [[q, r]], cc: number[] = [];
      let border = false, allNo = true;
      seen.add(c);
      while (st.length) {
        const [a, b] = st.pop()!, k = ck(a, b);
        cc.push(k);
        if (a === q0 || a === q1 || b === r0 || b === r1) border = true;
        if (hasData(k)) allNo = false;
        for (const [dq, dr] of NEI) {
          const na = a + dq, nb = b + dr, nk = ck(na, nb);
          if (na >= q0 && na <= q1 && nb >= r0 && nb <= r1 && !set.has(nk) && !seen.has(nk)) { seen.add(nk); st.push([na, nb]); }
        }
      }
      if (!border && allNo) cc.forEach((x) => out.add(x));
    }
  }
  return out;
}
/** 경계 고리: 꼭짓점 열쇠(vk) 목록. c = 칸 수, r = 고리들(넓은 것 먼저: 바깥 → 구멍), h = 구멍마다 칸 수 */
export interface Outline { c: number; r: number[][]; h: number[] }
/** 칸 묶음 하나 → 경계 고리(안쪽 변은 지우고 남은 변을 이어 붙임. 육각 격자는 꼭짓점에서 경계가 갈라지지 않음) */
export function ringsOf(cells: number[]): Outline {
  const E = new Map<number, number>();   // 남은 변: 시작 꼭짓점 → 끝 꼭짓점(꼭짓점마다 나가는 변은 하나)
  const ek = (a: number, b: number) => a * 67108864 + b;
  const edges = new Set<number>();
  for (const k of cells) {
    const [q, r] = ckQR(k), v = VOFF.map((_, i) => { const [X, Y] = vtx(q, r, i); return vk(X, Y); });
    for (let i = 0; i < 6; i++) { const a = v[i], b = v[(i + 1) % 6]; if (edges.has(ek(b, a))) edges.delete(ek(b, a)); else edges.add(ek(a, b)); }
  }
  for (const e of edges) E.set(Math.floor(e / 67108864), e % 67108864);
  const seen = new Set<number>(), rs: { ring: number[]; cells: number }[] = [];
  for (const st of E.keys()) {
    if (seen.has(st)) continue;
    const ring: number[] = [];
    let c = st;
    while (!seen.has(c)) { seen.add(c); ring.push(c); const nx = E.get(c); if (nx == null) break; c = nx; }
    let A = 0;
    for (let i = 0; i < ring.length; i++) { const [x1, y1] = vkXY(ring[i]), [x2, y2] = vkXY(ring[(i + 1) % ring.length]); A += x1 * y2 - x2 * y1; }
    rs.push({ ring, cells: Math.round(Math.abs(A) / 12) });   // 칸 하나 = 넓이 12(정수 격자 단위)
  }
  rs.sort((a, b) => b.cells - a.cells);
  return { c: cells.length, r: rs.map((o) => o.ring), h: rs.slice(1).map((o) => o.cells) };
}
/** 칸 집합의 경계(둘러싸인 '자료 없는' 빈 곳은 메운 뒤), 큰 묶음 먼저 */
export const outline = (set: Set<number>, hasData: (k: number) => boolean): Outline[] =>
  set.size ? comps(fillEnclosed(set, hasData)).sort((a, b) => b.length - a.length).map(ringsOf) : [];
/** 나이테로 그릴 고리: 2칸 이하 덩어리·구멍은 숨김(시제품 기본값) */
export const ringsToDraw = <T,>(c: number, r: T[], h: number[]): T[] => (c < 3 ? [] : r.filter((_, i) => i === 0 || (h[i - 1] ?? 3) >= 3));

// ── 표시용 선 다듬기(칸 경계를 둥글게, 시제품과 같음) ──
function chaikin(p: number[][]): number[][] {
  const o: number[][] = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); }
  return o;
}
/** 닫힌 고리 다듬기: 이웃 평균 1~3번 + 모서리 깎기 1번 */
export function smooth(pts: number[][]): number[][] {
  let p = pts;
  const passes = p.length >= 12 ? 3 : 1;
  for (let k = 0; k < passes; k++) {
    const n = p.length, o = new Array<number[]>(n);
    for (let i = 0; i < n; i++) { const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n]; o[i] = [0.25 * a[0] + 0.5 * b[0] + 0.25 * c[0], 0.25 * a[1] + 0.5 * b[1] + 0.25 * c[1]]; }
    p = o;
  }
  return chaikin(p);
}

// ── 색(밝은 화면 전용). 노랑 → 주황 → 빨강, 비쌀수록 어두움. 구·시 급지표·태그(legacy/app.css .db.gN, .tag.gN)도 같은 색 ──
/** 단계 → 색: [없음, 1급지, 2급지, 3급지, 4급지, 5급지] */
export const TIER_COL = ["", "#c21821", "#e14f02", "#ed7b06", "#f7a307", "#f2cf3b"];
/** 작은 범례 순서(위 단계부터) */
export const TIER_ORDER = [1, 2, 3, 4, 5];
/** 나이테 5개 해 색(오래된 해 밝음 → 최근 어두움)·굵기 */
export const RING_COL = ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0e3d7e"];
export const RING_W = [1.8, 2.1, 2.4, 2.7, 3.2];
/** 지금 보는 해의 경계(점선)·칸 */
export const LIVE_COL = "#191919";
