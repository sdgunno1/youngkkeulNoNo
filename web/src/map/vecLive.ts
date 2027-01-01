// 지도 자료(오픈스트리트맵)에 빠진 아파트 건물과, 거래 신고가 없어 앱에 없던 단지의 자리를 브이월드에서 그때그때 불러온다.
// 저장하지 않음(브이월드 약관 19조 6항): 창을 닫으면 사라지고, 파일이나 localStorage에 남기지 않는다.
// 한 번에 하나씩, 지금 보는 곳만, 세 번 이어 실패하면 5분 쉼
import type { Box } from "./vec";

/** 거래 없는 단지(docs/data/nt): [이름, 읍면동, PNU, 동 중심 위도, 경도, 사용승인일, 세대수, 동수, 최고층, 주차, 분양/임대/혼합, 난방] */
export type NtRow = [string, string, string, number, number, string, number, number, number, number, string, string];
/** la·lo = 땅 모양의 가운데(아직 못 찾았으면 null) */
export interface Nt { r: NtRow; li: number; la: number | null; lo: number }
type Ring = [number, number][];
/** 화면 쪽에서 작업자로 보내는 도형: g = 단지 땅, b = 건물 묶음(같은 도로명 번호끼리), s = 상업지역 건물. 좌표는 0~1 세계 좌표(x,y,x,y…) */
export interface Live { g: Float64Array[]; b: Float64Array[][]; s?: Float64Array[] }
/** 상업지역 한 덩어리: [[위도, 경도], …] 고리들(바깥, 구멍…) */
export type Zone = [number, number][][];
type Task = { k: string; d: number; f: () => Promise<boolean> };

const X = (lo: number) => (lo + 180) / 360, Y = (la: number) => { const s = Math.sin((la * Math.PI) / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const flat = (r: Ring) => { const a = new Float64Array(r.length * 2); r.forEach(([lo, la], i) => { a[i * 2] = X(lo); a[i * 2 + 1] = Y(la); }); return a; };
/** 넓이(㎡)와 무게중심 [경도, 위도] */
export function area(r: Ring): [number, number, number] {
  const [x0, y0] = r[0], kx = 111320 * Math.cos((y0 * Math.PI) / 180), ky = 110950; let s = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = (r[j][0] - x0) * kx, ay = (r[j][1] - y0) * ky, bx = (r[i][0] - x0) * kx, by = (r[i][1] - y0) * ky, c = ax * by - bx * ay; s += c; cx += (ax + bx) * c; cy += (ay + by) * c; }
  return s ? [Math.abs(s) / 2, x0 + cx / (3 * s) / kx, y0 + cy / (3 * s) / ky] : [0, x0, y0];
}
const rings = (f: any): Ring[] => { const c = f?.geometry?.coordinates; return !c ? [] : f.geometry.type === "Polygon" ? [c[0]] : c.map((p: Ring[]) => p[0]); };
const M = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 88300, (a[1] - b[1]) * 110950);

/** 단지 둘레에서 불러온 건물 중 그릴 것: 같은 도로명 번호끼리 묶어 5층 이상이 있는 묶음과, 단지 자리에 닿은 묶음만(철거된 옛 마을 집은 뺌) */
export function pickB(fs: any[], at: [number, number]): Ring[][] {
  const g = new Map<string, { r: Ring[]; top: number; near: number }>();
  for (const f of fs) {
    const p = f.properties || {}, k = `${p.rd_nm}|${p.buld_no}`; let o = g.get(k); if (!o) g.set(k, (o = { r: [], top: 0, near: 1e9 }));
    o.top = Math.max(o.top, +p.gro_flo_co || 0);
    for (const r of rings(f)) { if (r.length < 4) continue; const [a, x, y] = area(r); if (a < 40) continue; o.r.push(r); o.near = Math.min(o.near, M([x, y], at)); }
  }
  return [...g.values()].filter((o) => o.r.length && (o.top >= 5 || o.near < 40)).map((o) => o.r);
}

/** 상가 건물 이름으로 쓸 만한 것만(괄호 안 설명은 뺌). 아파트 이름은 앱이 따로 보여 줌 */
export function shopName(s: string): string {
  const n = (s || "").replace(/\([^)]*\)?/g, "").replace(/\s+/g, " ").trim();
  return n.length < 2 || n.length > 18 || !/[가-힣A-Za-z]{2}/.test(n) || /모텔|여관|여인숙|아파트|주차|창고|경비|관리동|관리사무|기숙사/.test(n) ? "" : n;
}
const inR = (r: [number, number][], la: number, lo: number) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][0] > la !== r[j][0] > la && lo < ((r[j][1] - r[i][1]) * (la - r[i][0])) / (r[j][0] - r[i][0]) + r[i][1]) c = !c; return c; };
export const inZone = (z: Zone, la: number, lo: number) => z.reduce((v, r) => v !== inR(r, la, lo), false);

const ZC = .04, SC = .01;  // 상업지역은 약 4km 칸, 상가 건물은 약 1km 칸으로 나눠 받음
export function liveMap(o: { key: string; call: (u: string) => Promise<any>; add: (m: Live) => void; placed: () => void; zone: (k: string) => Promise<Zone[] | null>; ground: (z: Float64Array[][]) => void; named: () => void }) {
  const zs: { z: Zone; b: Box }[] = [], zk = new Set<string>(), sk = new Set<string>(), shops: [number, number, string, number][] = [];
  const cells = (b: Box, c: number) => { const r: [number, number][] = []; for (let i = Math.floor(b[0] / c); i * c < b[2]; i++) for (let j = Math.floor(b[1] / c); j * c < b[3]; j++) r.push([i, j]); return r; };
  /** 상업지역 한 칸 */
  async function zone(k: string) {
    const L = await o.zone(k); if (!L) return false; const nu: Zone[] = [];
    for (const z of L) { const id = z[0].length + "," + z[0][0].join(); if (zk.has(id)) continue; zk.add(id); let b: Box = [90, 180, -90, -180]; z[0].forEach(([la, lo]) => { b = [Math.min(b[0], la), Math.min(b[1], lo), Math.max(b[2], la), Math.max(b[3], lo)]; }); zs.push({ z, b }); nu.push(z); }
    if (nu.length) { o.ground(nu.map((z) => z.map((r) => flat(r.map(([la, lo]) => [lo, la]))))); o.placed(); } return true;
  }
  const com = (la: number, lo: number) => zs.some(({ z, b }) => la >= b[0] && la <= b[2] && lo >= b[1] && lo <= b[3] && inZone(z, la, lo));
  /** 이 칸에 상업지역이 걸치는지: 꼭짓점이 칸 안에 있거나, 칸의 25개 점 중 하나가 상업지역 안 */
  const near = (i: number, j: number) => { const s = i * SC, w = j * SC; if (zs.some(({ z }) => z[0].some(([la, lo]) => la >= s && la <= s + SC && lo >= w && lo <= w + SC))) return true; for (let a = 0; a < 25; a++) if (com(s + ((a % 5) * SC) / 4, w + (Math.floor(a / 5) * SC) / 4)) return true; return false; };
  /** 상업지역 안 3층 이상 건물(모양·이름) 한 칸 */
  async function shop(i: number, j: number) {
    const f = (v: number) => v.toFixed(4), fs = await get("LT_C_SPBD", `columns=buld_nm,gro_flo_co,ag_geom&attrFilter=gro_flo_co:%3E=:3&geomFilter=BOX(${f(j * SC)},${f(i * SC)},${f((j + 1) * SC)},${f((i + 1) * SC)})`); if (!fs) return false;
    const s: Float64Array[] = [];
    for (const q of fs) for (const r of rings(q)) {
      if (r.length < 4) continue; const k = r[0].join(); if (sk.has(k)) continue; const [a, x, y] = area(r); if (a < 60 || !com(y, x)) continue; sk.add(k); s.push(flat(r));
      const n = shopName(q.properties?.buld_nm); if (n) shops.push([y, x, n, +q.properties.gro_flo_co || 0]);
    }
    if (s.length) { shops.sort((a, b) => b[3] - a[3]); o.add({ g: [], b: [], s }); o.named(); } return true;
  }
  const done = new Set<string>(), seen = new Set<string>(), miss = new Map<string, [number, number]>(); let q: Task[] = [], run = false, bad = 0, rest = 0;
  const api = (data: string, f: string) => o.call(`https://api.vworld.kr/req/data?service=data&request=GetFeature&version=2.0&format=json&errorformat=json&size=1000&geometry=true&attribute=true&crs=EPSG:4326&data=${data}&${f}&domain=https://sdgunno1.github.io&key=${o.key}`);
  /** 자료 목록 · 없으면 [] · 실패면 null */
  const get = async (data: string, f: string): Promise<any[] | null> => { const L: any[] = []; for (let p = 1; p <= 3; p++) { const r = await api(data, `page=${p}&${f}`); if (r?.status === "NOT_FOUND") break; if (r?.status !== "OK") return null; L.push(...r.result.featureCollection.features); if (p >= +(r.page?.total || 1)) break; } return L; };
  async function bld(la: number, lo: number) {
    const fs = await get("LT_C_SPBD", `columns=rd_nm,buld_no,gro_flo_co,ag_geom&geomFilter=BOX(${(lo - .0026).toFixed(5)},${(la - .0021).toFixed(5)},${(lo + .0026).toFixed(5)},${(la + .0021).toFixed(5)})`); if (!fs) return false;
    const b = pickB(fs, [lo, la]).map((g) => g.filter((r) => { const k = r[0].join(); return !seen.has(k) && !!seen.add(k); }).map(flat)).filter((g) => g.length); if (b.length) o.add({ g: [], b }); return true;
  }
  async function lot(n: Nt) {
    const fs = await get("LP_PA_CBND_BUBUN", `attrFilter=pnu:=:${n.r[2]}`); if (!fs) return false;
    const rs = fs.flatMap(rings).filter((r) => r.length > 3); if (!rs.length) return true;
    const [a, x, y] = rs.map(area).sort((p, c) => c[0] - p[0])[0]; if (a < 150) return true;
    n.la = y; n.lo = x; o.add({ g: rs.map(flat), b: [] }); o.placed(); return true;
  }
  async function pump() {
    if (run || Date.now() < rest) return; run = true;
    while (q.length) { const t = q.shift()!; if (done.has(t.k)) continue; done.add(t.k); if (await t.f()) bad = 0; else { done.delete(t.k); if (++bad >= 3) { bad = 0; rest = Date.now() + 3e5; q = []; } } }
    run = false;
  }
  return {
    /** 상가 건물 이름 [위도, 경도, 이름, 층] — 높은 건물부터 */
    shops,
    /** 지도 그림 쪽이 알려 준 '건물이 없는 단지' */
    miss(ps: [number, number][]) { for (const p of ps) miss.set(p.join(), p); },
    /** 지금 보는 곳에 필요한 것만 다시 줄 세움(가까운 것부터). b = [남, 서, 북, 동], nts = 지금 보는 동의 거래 없는 단지, com = 상권도(기본 지도일 때만) */
    want(b: Box, nts: Nt[], z: number, com: boolean) {
      const cy = (b[0] + b[2]) / 2, cx = (b[1] + b[3]) / 2, out = (la: number, lo: number) => M([Math.max(b[1], Math.min(b[3], lo)), Math.max(b[0], Math.min(b[2], la))], [lo, la]), t: Task[] = [];
      for (const n of nts) if (n.la === null) t.push({ k: n.r[2], d: M([cx, cy], [n.r[4], n.r[3]]), f: () => lot(n) });
      if (z >= 16) miss.forEach(([la, lo], k) => { const d = out(la, lo); if (d < 60) t.push({ k, d: M([cx, cy], [lo, la]) - 1e5, f: () => bld(la, lo) }); });  // 건물 먼저
      if (com && z >= 15) for (const [i, j] of cells(b, ZC)) t.push({ k: "z" + i + "," + j, d: -3e5 + M([cx, cy], [(j + .5) * ZC, (i + .5) * ZC]), f: () => zone(i + "," + j) });
      if (com && z >= 16) for (const [i, j] of cells(b, SC)) { const k = "s" + i + "," + j; if (!done.has(k) && near(i, j)) t.push({ k, d: -5e4 + M([cx, cy], [(j + .5) * SC, (i + .5) * SC]), f: () => shop(i, j) }); }
      q = t.filter((x) => !done.has(x.k)).sort((x, y) => x.d - y.d).slice(0, 40); void pump();
    },
  };
}
