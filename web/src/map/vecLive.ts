// 지도 자료(오픈스트리트맵)에 빠진 아파트 건물과, 거래 신고가 없어 앱에 없던 단지의 자리를 브이월드에서 그때그때 불러온다.
// 저장하지 않음(브이월드 약관 19조 6항): 창을 닫으면 사라지고, 파일이나 localStorage에 남기지 않는다.
// 한 번에 하나씩, 지금 보는 곳만, 세 번 이어 실패하면 5분 쉼
import type { Box } from "./vec";

/** 거래 없는 단지(docs/data/nt): [이름, 읍면동, PNU, 동 중심 위도, 경도, 사용승인일, 세대수, 동수, 최고층, 주차, 분양/임대/혼합, 난방] */
export type NtRow = [string, string, string, number, number, string, number, number, number, number, string, string];
/** la·lo = 땅 모양의 가운데(아직 못 찾았으면 null) */
export interface Nt { r: NtRow; li: number; la: number | null; lo: number }
type Ring = [number, number][];
/** 화면 쪽에서 작업자로 보내는 도형: g = 단지 땅, b = 건물 묶음(같은 도로명 번호끼리). 좌표는 0~1 세계 좌표(x,y,x,y…) */
export interface Live { g: Float64Array[]; b: Float64Array[][] }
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

export function liveMap(o: { key: string; call: (u: string) => Promise<any>; add: (m: Live) => void; placed: () => void }) {
  const done = new Set<string>(), seen = new Set<string>(), miss = new Map<string, [number, number]>(); let q: Task[] = [], run = false, bad = 0, rest = 0;
  const api = (data: string, f: string) => o.call(`https://api.vworld.kr/req/data?service=data&request=GetFeature&version=2.0&format=json&errorformat=json&size=1000&geometry=true&attribute=true&crs=EPSG:4326&data=${data}&${f}&domain=https://sdgunno1.github.io&key=${o.key}`);
  /** 자료 목록 · 없으면 [] · 실패면 null */
  const get = async (data: string, f: string): Promise<any[] | null> => { const r = await api(data, f); return r?.status === "OK" ? r.result.featureCollection.features : r?.status === "NOT_FOUND" ? [] : null; };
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
    /** 지도 그림 쪽이 알려 준 '건물이 없는 단지' */
    miss(ps: [number, number][]) { for (const p of ps) miss.set(p.join(), p); },
    /** 지금 보는 곳에 필요한 것만 다시 줄 세움(가까운 것부터). b = [남, 서, 북, 동], nts = 지금 보는 동의 거래 없는 단지 */
    want(b: Box, nts: Nt[], z: number) {
      const cy = (b[0] + b[2]) / 2, cx = (b[1] + b[3]) / 2, out = (la: number, lo: number) => M([Math.max(b[1], Math.min(b[3], lo)), Math.max(b[0], Math.min(b[2], la))], [lo, la]), t: Task[] = [];
      for (const n of nts) if (n.la === null) t.push({ k: n.r[2], d: M([cx, cy], [n.r[4], n.r[3]]), f: () => lot(n) });
      if (z >= 16) miss.forEach(([la, lo], k) => { const d = out(la, lo); if (d < 60) t.push({ k, d: M([cx, cy], [lo, la]) - 1e5, f: () => bld(la, lo) }); });  // 건물 먼저
      q = t.filter((x) => !done.has(x.k)).sort((x, y) => x.d - y.d).slice(0, 40); void pump();
    },
  };
}
