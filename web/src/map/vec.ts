// 기본 배경지도 그리기(작업자 vec.worker.ts 안에서만 돎): 오픈스트리트맵 벡터 자료(OpenMapTiles 구조, MVT)를 풀어 영끌노노 색으로 그린다.
// 원칙(국내 부동산 지도에서 편했던 것): 바탕은 아주 옅게, 건물은 단지 바닥보다 밝게(가격표가 먼저 보이게), 도로는 흰색에 가는 회색 테두리,
// 도로 이름은 큰길만, 단지 이름은 앱이 가진 단지 자료로, 지하철은 앱이 가진 노선 공식 색으로
type Ctx = OffscreenCanvasRenderingContext2D;
/** 도형 하나: 속성, 좌표 묶음(x,y,x,y…), 테두리 상자 */
export interface Feat { p: Record<string, any>; g: Int32Array[]; x0: number; y0: number; x1: number; y1: number; c?: number }  // c = 건물 종류(kind)
/** 자료 타일 하나를 그리기 좋게 나눈 것 */
export interface VTile { ext: number; fill: [string, number, Feat[]][]; water: Feat[]; ww: Feat[]; bd: Feat[]; rd: Record<string, Feat[]>; con: Feat[]; tun: Feat[]; rail: Feat[]; bound: Feat[]; poi: Feat[]; peak: Feat[]; place: Feat[]; rname: Feat[]; kn?: number }

// 색은 예전 지도(브이월드 타일을 recolor.ts로 밝게 바꾼 것)에서 잰 값에 맞춤: 흰 바탕, 노란 큰길, 연두 공원, 노랑 땅·하늘 건물 학교
const C = {
  bg: "#ffffff", home: "#f5f5f3", school: "#fff6d6", hosp: "#fbeaee", shop: "#fff3ea", fac: "#d9e5fa", yard: "#eff1f9", etc: "#f5f5f3",
  wood: "#c9eab2", grass: "#b5e19d", field: "#f9fcf2", play: "#a9da8f", park: "#9dd683", water: "#b3dcee",
  road: "#ffffff", edge: "#dbdbd7", main: "#fff1c0", mainE: "#eedd9f", sub: "#fff8dd", subE: "#ebe2c2", hwy: "#f6dc8e", hwyE: "#dfc069", plan: "#fdfaf0", planE: "#cdc5b0", rail: "#b9c0cf",
  schoolB: "#c9e0f6", hospB: "#f4d7e0", shopB: "#ffe7d8", shopL: "#e6bfa4",
};
const BLD = (z: number) => `rgba(122,120,114,${z >= 17 ? .4 : z >= 16 ? .32 : .25})`;  // 건물 테두리
// ── 자료 풀기(MVT = protobuf) ──
const KEEP = new Set(["class", "subclass", "brunnel", "ramp", "name", "name:ko", "admin_level", "maritime", "service", "rank"]);
const LAYS = new Set(["landcover", "landuse", "park", "water", "waterway", "transportation", "building", "boundary", "poi", "mountain_peak", "place", "transportation_name"]);
const TD = new TextDecoder();
class PB {
  i = 0; constructor(public b: Uint8Array, public n = b.length) {}
  v(): number { let r = 0, m = 1, c; do { c = this.b[this.i++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; }
  sub(): PB { const n = this.v(), s = new PB(this.b.subarray(this.i, this.i + n)); this.i += n; return s; }
  skip(w: number) { if (w === 0) this.v(); else if (w === 1) this.i += 8; else if (w === 2) { const n = this.v(); this.i += n; } else this.i += 4; }
}
function val(p: PB): any {
  let r: any = null;
  while (p.i < p.n) { const t = p.v(), f = t >> 3; if (f === 1) { const s = p.sub(); r = TD.decode(s.b); } else if (f === 4 || f === 5) r = p.v(); else if (f === 6) { const n = p.v(); r = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f === 7) r = !!p.v(); else p.skip(t & 7); }
  return r;
}
function layer(p: PB): { name: string; ext: number; fs: Feat[] } | null {
  let name = "", ext = 4096; const keys: string[] = [], vals: PB[] = [], raw: PB[] = [];
  while (p.i < p.n) { const t = p.v(), f = t >> 3; if (f === 1) { name = TD.decode(p.sub().b); if (!LAYS.has(name)) return null; } else if (f === 2) raw.push(p.sub()); else if (f === 3) keys.push(TD.decode(p.sub().b)); else if (f === 4) vals.push(p.sub()); else if (f === 5) ext = p.v(); else p.skip(t & 7); }
  const ck = keys.map((k) => KEEP.has(k)), vc: any[] = [];
  const fs = raw.map((q) => {
    const o: Feat = { p: {}, g: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; let type = 0;
    while (q.i < q.n) {
      const t = q.v(), f = t >> 3;
      if (f === 2) { const s = q.sub(); while (s.i < s.n) { const k = s.v(), v = s.v(); if (ck[k]) o.p[keys[k]] = vc[v] !== undefined ? vc[v] : (vc[v] = val(vals[v])); } }
      else if (f === 3) type = q.v();
      else if (f === 4) {
        const s = q.sub(); let x = 0, y = 0, cur: number[] = []; const end = () => { if (cur.length) o.g.push(Int32Array.from(cur)); cur = []; };
        while (s.i < s.n) {
          const c = s.v(), cmd = c & 7, n = c >> 3; if (cmd === 7) continue;
          for (let k = 0; k < n; k++) { const a = s.v(), b = s.v(); x += a & 1 ? -((a + 1) / 2) : a / 2; y += b & 1 ? -((b + 1) / 2) : b / 2; if (cmd === 1 && type !== 1) end(); cur.push(x, y); if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y; }
        }
        end();
      } else q.skip(t & 7);
    }
    return o;
  });
  return { name, ext, fs };
}
export const emptyTile = (): VTile => ({ ext: 4096, fill: [], water: [], ww: [], bd: [], rd: { r1: [], rt: [], r2: [], r3: [], r4: [], r5: [] }, con: [], tun: [], rail: [], bound: [], poi: [], peak: [], place: [], rname: [] });
const LC: Record<string, string> = { wood: C.wood, grass: C.grass, farmland: C.field, wetland: "#e0f2e2", sand: "#fdf5dc" };
const LU: Record<string, string> = { residential: C.home, commercial: C.shop, retail: C.shop, industrial: C.fac, garages: C.yard, railway: C.yard, bus_station: C.yard, cemetery: C.wood, school: C.school, university: C.school, college: C.school, kindergarten: C.school, library: C.school, hospital: C.hosp, pitch: C.play, playground: C.play, stadium: C.play, track: C.play, theme_park: C.school, zoo: C.play, military: C.etc, quarry: C.etc, dam: C.etc };
const LUO = [C.home, C.etc, C.wood, C.yard, C.fac, C.shop, C.hosp, C.school, C.play];
const RK: Record<string, string> = { motorway: "r1", trunk: "rt", primary: "r2", secondary: "r2", tertiary: "r3", minor: "r4", service: "r4", track: "r4", busway: "r4", path: "r5", pedestrian: "r5" };
/** 자료는 건물 수백 채를 한 덩어리로 묶어 보냄 → 한 채씩 나눔(바깥 고리마다 새 건물, 구멍은 그 건물에). 안 나누면 타일마다 안 보이는 건물까지 다 그려 아주 느림 */
function split(f: Feat, out: Feat[]) {
  let o: Feat | null = null;
  for (const a of f.g) {
    let s = 0; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) s += a[j] * a[i + 1] - a[i] * a[j + 1];
    if (!o || s > 0) { o = { p: f.p, g: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (let i = 0; i < a.length; i += 2) { o.x0 = Math.min(o.x0, a[i]); o.x1 = Math.max(o.x1, a[i]); o.y0 = Math.min(o.y0, a[i + 1]); o.y1 = Math.max(o.y1, a[i + 1]); } out.push(o); }
    o.g.push(a);
  }
}
export function decode(buf: ArrayBuffer): VTile {
  const t = emptyTile(), p = new PB(new Uint8Array(buf)), fl = new Map<string, Feat[]>();
  const put = (k: string, f: Feat) => { const a = fl.get(k); if (a) a.push(f); else fl.set(k, [f]); };
  while (p.i < p.n) {
    const tg = p.v(); if (tg >> 3 !== 3) { p.skip(tg & 7); continue; }
    const l = layer(p.sub()); if (!l) continue; t.ext = l.ext;
    for (const f of l.fs) {
      const c = f.p.class;
      if (l.name === "landcover") { if (LC[c]) put("a" + LC[c], f); }
      else if (l.name === "landuse") { if (LU[c]) put("b" + LU[c], f); }
      else if (l.name === "park") put("c" + C.park, f);
      else if (l.name === "water") { if (f.p.brunnel !== "tunnel") t.water.push(f); }
      else if (l.name === "waterway") { if (f.p.brunnel !== "tunnel") t.ww.push(f); }
      else if (l.name === "building") split(f, t.bd);
      else if (l.name === "transportation") {
        if (c === "rail") { if (!f.p.service && (f.p.subclass === "rail" || f.p.subclass === "light_rail")) t.rail.push(f); }
        else if (/_construction$/.test(c)) { if (f.p.brunnel !== "tunnel" && !/^(motorway|path)/.test(c)) t.con.push(f); }
        else if (RK[c]) { if (f.p.brunnel === "tunnel") { if (!/^r[45]$/.test(RK[c])) t.tun.push(f); } else t.rd[RK[c]].push(f); }
      }
      else if (l.name === "boundary") { if (f.p.admin_level <= 6 && f.p.maritime !== 1) t.bound.push(f); }
      else if (l.name === "poi") t.poi.push(f); else if (l.name === "mountain_peak") t.peak.push(f); else if (l.name === "place") t.place.push(f);
      else if (l.name === "transportation_name") { if (RK[c] && RK[c] !== "r5") t.rname.push(f); }
    }
  }
  const ord = (k: string) => (k[0] === "a" ? 0 : k[0] === "b" ? 10 + LUO.indexOf(k.slice(1)) : 30);
  t.fill = [...fl].sort((a, b) => ord(a[0]) - ord(b[0])).map(([k, v]) => [k.slice(1), k[0] === "c" ? 1 : 0, v]);
  return t;
}

// ── 타일 그리기 ── z = 지도 단계(Leaflet)
/** 단계별 너비(1.5배씩 커지는 곡선 보간) */
function W(a: number[], z: number): number {
  if (z <= a[0]) return a[1];
  for (let i = 2; i < a.length; i += 2) if (z <= a[i]) { const d = a[i] - a[i - 2], t = (1.5 ** (z - a[i - 2]) - 1) / (1.5 ** d - 1); return a[i - 1] + (a[i + 1] - a[i - 1]) * t; }
  return a[a.length - 1];
}
const RW: Record<string, [number[], number]> = {
  r5: [[16.5, .6, 18, 3, 20, 8], 17], r4: [[13, .5, 15, 2.2, 16, 4.5, 17, 7.5, 19, 20], 13], r3: [[11, .6, 14, 2.6, 15, 5, 16, 9, 17, 14, 19, 34], 11],
  r2: [[9, .8, 13, 3, 14, 4.6, 15, 8, 16, 13, 17, 20, 19, 46], 9], rt: [[7, .9, 11, 2.6, 14, 6, 16, 14, 19, 46], 7], r1: [[7, .9, 11, 2.6, 14, 6, 16, 14, 19, 46], 7],
};
/** 자료 타일 단계: 지도보다 한 단계 낮은 것(최대 14) */
export const dataZ = (z: number) => Math.min(14, z - 1);
/** 상업지역(국토부 용도지역, vecLive.ts가 불러옴): 고리들(바깥·구멍)과 네모 범위. 0~1 세계 좌표 */
export interface Com { r: Float64Array[]; b: Box }
export const inCom = (zs: Com[], x: number, y: number) => zs.some((p) => x >= p.b[0] && x <= p.b[2] && y >= p.b[1] && y <= p.b[3] && p.r.reduce((v, r) => v !== inP(r, x, y), false));
const BC = ["rgba(255,255,255,.74)", C.shopB, C.schoolB, C.hospB];
/** 건물마다 종류를 한 번만 정해 둠: 0 그냥, 1 상가(상업지역·상업 땅), 2 학교, 3 병원. 상업지역이 더 오면 다시 */
function kind(t: VTile, zn: Com[], nz: number, X: number, Y: number) {
  if (t.kn === zn.length) return; t.kn = zn.length;
  const g: [number, Feat][] = []; for (const [k, col] of [[2, C.school], [3, C.hosp], [1, C.shop]] as [number, string][]) for (const q of t.fill) if (q[0] === col) for (const f of q[2]) g.push([k, f]);
  const zs = zn.filter(({ b }) => b[2] * nz > X && b[0] * nz < X + 1 && b[3] * nz > Y && b[1] * nz < Y + 1);
  for (const f of t.bd) {
    const x = (f.x0 + f.x1) / 2, y = (f.y0 + f.y1) / 2, h = g.find(([, q]) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1 && q.g.reduce((v, a) => v !== inP(a, x, y), false));
    f.c = h ? h[0] : zs.length && inCom(zs, (x / t.ext + X) / nz, (y / t.ext + Y) / nz) ? 1 : 0;
  }
}
export function drawTile(c: Ctx, t: VTile, z: number, ox: number, oy: number, size: number, dpr: number, zn: Com[] = [], X = 0, Y = 0) {
  const u = (256 * 2 ** (z - dataZ(z))) / t.ext, k = u * dpr;               // 자료 1칸 = u 픽셀
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = C.bg; c.fillRect(0, 0, size * dpr, size * dpr);
  c.setTransform(k, 0, 0, k, -ox * dpr, -oy * dpr); c.lineJoin = "round"; c.setLineDash([]);
  const m = 30 / u, bx0 = ox / u - m, by0 = oy / u - m, bx1 = (ox + size) / u + m, by1 = (oy + size) / u + m;
  const path = (fs: Feat[], close: boolean, ok?: (f: Feat) => boolean) => {
    c.beginPath(); let n = 0;
    for (const f of fs) { if (f.x1 < bx0 || f.x0 > bx1 || f.y1 < by0 || f.y0 > by1 || (ok && !ok(f))) continue; n++;
      for (const a of f.g) { c.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]); if (close) c.closePath(); } }
    return n > 0;
  };
  const line = (fs: Feat[], w: number, col: string, cap: CanvasLineCap = "round", ok?: (f: Feat) => boolean, dash?: number[]) => { if (!path(fs, false, ok)) return; c.lineWidth = w / u; c.strokeStyle = col; c.lineCap = cap; c.setLineDash(dash ? dash.map((x) => x / u) : []); c.stroke(); if (dash) c.setLineDash([]); };
  // 상권 바탕: 상업지역. 단지·공원·학교 땅은 그 위에 덮여 제 색 그대로
  const nz = 2 ** dataZ(z), zs = z < 15 ? [] : zn.filter(({ b }) => (b[2] * nz - X) * t.ext > bx0 && (b[0] * nz - X) * t.ext < bx1 && (b[3] * nz - Y) * t.ext > by0 && (b[1] * nz - Y) * t.ext < by1);
  const com = (p: Com) => { c.beginPath(); for (const a of p.r) { for (let i = 0; i < a.length; i += 2) { const x = (a[i] * nz - X) * t.ext, y = (a[i + 1] * nz - Y) * t.ext; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); } };
  for (const p of zs) { com(p); c.fillStyle = C.shop; c.fill("evenodd"); }
  for (const [col, pk, fs] of t.fill) { if (!path(fs, true)) continue; c.globalAlpha = pk ? (z <= 10 ? .35 : z <= 13 ? .55 : .8) : 1; c.fillStyle = col; c.fill(); } c.globalAlpha = 1;
  if (path(t.water, true)) { c.fillStyle = C.water; c.fill(); }
  line(t.ww, W([11, .5, 15, 2, 19, 8], z), C.water);
  const isR = (f: Feat) => f.p.ramp === 1, noR = (f: Feat) => f.p.ramp !== 1;
  if (z >= 14) { const w = W([14, 2.4, 16, 8, 19, 30], z); line(t.con, w + 1.6, C.planE, "butt", undefined, [4, 3]); line(t.con, w, C.plan, "butt"); }
  if (z >= 13) { const w = W([13, .8, 16, 7.6, 19, 30], z); line(t.tun, w + 1.4, "#d5cfb8", "butt", undefined, [5, 4]); line(t.tun, w, "#fdfaee", "butt"); }
  // 건물: 종류(집·상가·학교·병원)별 색. 한 번에 다 이어 그리면 빽빽한 도심에서 아주 느려서 40개씩 끊어 그림
  if (z >= 14) { kind(t, zn, nz, X, Y); for (const [k, col] of BC.entries()) {
    const L = t.bd.filter((f) => f.c === k && !(f.x1 < bx0 || f.x0 > bx1 || f.y1 < by0 || f.y0 > by1)); c.lineWidth = .8 / u; c.strokeStyle = k === 1 ? C.shopL : BLD(z);
    for (let i = 0; i < L.length; i += 40) { path(L.slice(i, i + 40), true); c.fillStyle = col; c.fill(); if (z >= 15) c.stroke(); }
  } }
  const R = ["r5", "r4", "r3", "r2", "rt", "r1"].filter((r) => z >= RW[r][1]), edge = (r: string) => (r === "r1" || r === "rt" ? C.hwyE : r === "r2" ? C.mainE : r === "r3" ? C.subE : r === "r5" ? "#e6e6e2" : C.edge);
  for (const r of R) { if (r === "r4" && z < 14) continue; const w = W(RW[r][0], z), e = r === "r5" ? .8 : 1.5; if (r === "r1" || r === "rt" || r === "r2") line(t.rd[r], w * .55 + e, edge(r), "butt", isR); line(t.rd[r], w + e, edge(r), "butt", noR); }
  if (z >= 10) line(t.rail, W([10, .6, 15, 1.6, 19, 4], z), C.rail, "butt");
  for (const r of R) { const w = W(RW[r][0], z), col = r === "r1" || r === "rt" ? C.hwy : r === "r2" ? C.main : r === "r3" ? C.sub : C.road; if (r === "r1" || r === "rt" || r === "r2") line(t.rd[r], w * .55, col, "round", isR); line(t.rd[r], w, col, "round", noR); }
  if (z < 15) { c.globalAlpha = .7; line(t.bound, W([6, .6, 13, 1.4], z), "#a9a3b8", "butt", undefined, [4, 3]); c.globalAlpha = 1; }
}

// ── 이름·역·그림표(화면 전체를 한 장으로) ──
export type Box = [number, number, number, number];
/** 단지 이름: [위도, 경도, 이름, 가격표가 있는지, 거래 수] */
export type VName = [number, number, string, 0 | 1, number];
export interface Sub { lines: { c: string; w: [number, number][][] }[]; stations: [string, number, number][] }
export interface SubP { lines: { c: string; w: { a: Float64Array; b: Box }[] }[]; st: [string, number, number][] }
const lat = (y: number, N: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI;
const mx = (lo: number) => (lo + 180) / 360, my = (la: number) => { const s = Math.sin((la * Math.PI) / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export function subPrep(s: Sub): SubP {
  const seen = new Set<string>();
  return {
    lines: s.lines.map((l) => ({ c: l.c, w: l.w.map((w) => { const a = new Float64Array(w.length * 2), b: Box = [9, 9, -9, -9]; w.forEach(([la, lo], i) => { const x = (a[i * 2] = mx(lo)), y = (a[i * 2 + 1] = my(la)); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }); return { a, b }; }) })),
    st: s.stations.filter(([n, la, lo]) => { const k = `${n}|${la.toFixed(2)}|${lo.toFixed(2)}`; return !seen.has(k) && !!seen.add(k); }).map(([n, la, lo]) => [/역$/.test(n) ? n : n + "역", mx(lo), my(la)]),
  };
}
const BR = "로제비앙|힐스테이트|푸르지오|센트레빌|풍경채|금강펜테리움|펜테리움|아이파크|롯데캐슬|래미안|자이|더샵|휴먼빌|우미린|호반써밋|호반베르디움|e편한세상|이편한세상|스위첸|데시앙|하늘채|금호어울림|베르디움|디에트르|파밀리에|해링턴플레이스|꿈에그린|포레나|한라비발디|아이유쉘|코오롱|쌍용|두산위브|더제니스|센트럴|파크|캐슬|아파트|어린이공원|근린공원|초등학교|중학교|고등학교|대학교|주민센터|행정복지센터";
const BRAND = new RegExp(`(${BR}|마을|시티|신도시|단지|[0-9]차)$`), BRS = new RegExp(`^(${BR})`), BRA = new RegExp(BR, "g");
/** 지도에 적을 이름: 괄호 속 지번·블록은 빼고, 길면 읽기 좋은 곳(역·동네·브랜드 이름 뒤, 띄어쓰기)에서 두 줄로 */
export function wrapName(s: string): string[] {
  const par = /^(.{2,}?)\s*[([]([^)\]]*)[)\]]?$/.exec(s);
  if (par) { if (/\d/.test(par[2]) || par[2].length < 2) s = par[1]; else return [par[1].trim(), "(" + par[2] + ")"]; }
  s = s.trim(); const n = s.length; if (n <= 9) return [s];
  let bi = -1, bv = 1e9; const cut = [...s.matchAll(BRA)].map((m) => [m.index!, m.index! + m[0].length]);
  for (let i = 3; i <= n - 3; i++) {
    const h = s.slice(0, i); let v = Math.abs(i - n / 2);
    if (s[i] === " " || s[i - 1] === " ") v -= 3;
    if (h.endsWith("역") && !/^(세권|사)/.test(s.slice(i))) v -= 3.5; else if (BRAND.test(h)) v -= 2.5;
    if (BRS.test(s.slice(i))) v -= 2; if (cut.some(([a, b]) => i > a && i < b)) v += 5;
    if (/[0-9A-Za-z]/.test(s[i - 1]) && /[0-9A-Za-z차단동]/.test(s[i])) v += 6;
    if (v < bv) { bv = v; bi = i; }
  }
  return [s.slice(0, bi).trim(), s.slice(bi).trim()];
}
const FONT = "'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR','Noto Sans CJK KR',sans-serif";
type Ic = "shop" | "home" | "sch" | "park" | "mt" | "hosp" | "pub";
const ICC: Record<Ic, string> = { shop: "#a65cc0", home: "#f0a62a", sch: "#3f86dc", park: "#1fae9f", mt: "#3f9e57", hosp: "#e5535d", pub: "#5b9be6" };
function icon(c: Ctx, k: Ic, x: number, y: number, s: number) {  // 지름 18·s
  const q = (...p: number[]) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
  c.save(); c.translate(x, y); c.scale(s * .5, s * .5); c.translate(-18, -18);
  c.fillStyle = "#fff"; c.beginPath(); c.arc(18, 18, 17.5, 0, 7); c.fill(); c.fillStyle = ICC[k]; c.beginPath(); c.arc(18, 18, 15.5, 0, 7); c.fill(); c.fillStyle = "#fff";
  if (k === "home") { q(18, 9, 27, 17, 9, 17); c.fillRect(11.5, 16, 13, 10); c.fillStyle = ICC.home; c.fillRect(16, 20, 4, 6); }
  else if (k === "sch") { q(18, 9, 28, 14.5, 18, 20, 8, 14.5); q(12, 18, 12, 23, 15, 25, 18, 25.6, 21, 25, 24, 23, 24, 18, 18, 21.5); }
  else if (k === "park") { q(18, 8, 25, 17, 11, 17); q(18, 13, 27, 23, 9, 23); c.fillRect(16.5, 22, 3, 5); }
  else if (k === "shop") { q(11, 15, 25, 15, 26.5, 26, 9.5, 26); c.strokeStyle = "#fff"; c.lineWidth = 2.2; c.beginPath(); c.arc(18, 15, 4, Math.PI, 0); c.stroke(); }
  else if (k === "mt") q(14, 12, 19, 19, 22, 15, 28, 25, 8, 25);
  else if (k === "hosp") { c.fillRect(16, 10, 4, 16); c.fillRect(10, 16, 16, 4); }
  else { c.fillRect(11, 12, 14, 14); c.fillStyle = ICC.pub; for (const [a, b] of [[14, 15], [20, 15], [14, 20], [20, 20]]) c.fillRect(a, b, 2.5, 2.5); }
  c.restore();
}
export interface LabReq { z: number; ox: number; oy: number; w: number; h: number; dpr: number; ts: number; names: VName[]; boxes: Box[]; sub: boolean; shops: [number, number, string][] }
const LAND = (k: string, n: string) => !/폐업|예정|주차/.test(n) && (/^(stadium|theme_park|museum|aquarium|zoo)$/.test(k) || (/^(mall|department_store|supermarket)$/.test(k) && /백화점|아울렛|아웃렛|에비뉴엘|롯데월드몰|스타필드|타임빌라스|이마트(?!24)|트레이더스|홈플러스(?! ?익스)|코스트코|롯데마트|하나로클럽|NC|뉴코아|몰$/.test(n)) || (k === "marketplace" && /시장$/.test(n)));
export const nameOf = (f: Feat): string => f.p["name:ko"] || f.p.name || "";
/** ox,oy = 그림 왼쪽 위의 세계 픽셀 좌표(단계 z). tiles = [자료 타일, x, y] */
export interface Extra { a: Float64Array; b: Box; z?: boolean }  // z = 상업지역 안
const areaOf = (f: Feat) => { let s = 0; for (const a of f.g) { let t = 0; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) t += a[j] * a[i + 1] - a[i] * a[j + 1]; s = Math.max(s, Math.abs(t) / 2); } return s; };
/** 단지 둘레 110m 안에 바닥 250㎡가 넘는 건물이 있는지(z14 자료) */
export function hasB(tiles: [VTile, number, number][], la: number, lo: number): boolean {
  const N = 2 ** 14, x = mx(lo) * N, y = my(la) * N, m = (40075017 * Math.cos((la * Math.PI) / 180)) / N;   // 타일 한 칸 = m 미터
  for (const [t, X, Y] of tiles) { const u = t.ext / m, px = (x - X) * t.ext, py = (y - Y) * t.ext, r = 110 * u;
    for (const f of t.bd) if (f.x1 > px - r && f.x0 < px + r && f.y1 > py - r && f.y0 < py + r && Math.hypot((f.x0 + f.x1) / 2 - px, (f.y0 + f.y1) / 2 - py) < r && areaOf(f) > 250 * u * u) return true; }
  return false;
}
const inP = (a: ArrayLike<number>, x: number, y: number) => { let c = false; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (a[i + 1] > y !== a[j + 1] > y && x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) c = !c; return c; };
/** 단지 땅 안에 지도 자료의 건물(가운데)이나 길(꺾인 점)이 있는지 */
export function inLot(t: VTile, e: Extra, N: number, X: number, Y: number): boolean {
  const a = Array.from(e.a, (v, i) => (v * N - (i % 2 ? Y : X)) * t.ext), x0 = (e.b[0] * N - X) * t.ext, y0 = (e.b[1] * N - Y) * t.ext, x1 = (e.b[2] * N - X) * t.ext, y1 = (e.b[3] * N - Y) * t.ext;
  const near = (f: Feat) => !(f.x1 < x0 || f.x0 > x1 || f.y1 < y0 || f.y0 > y1);
  for (const f of t.bd) if (near(f) && inP(a, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2)) return true;
  for (const k in t.rd) for (const f of t.rd[k]) if (near(f)) for (const g of f.g) for (let i = 0; i < g.length; i += 2) if (inP(a, g[i], g[i + 1])) return true;
  return false;
}
/** 불러온 건물이 지도 자료(z14 타일 X,Y)의 건물과 겹치는지: 서로의 가운데나 꼭짓점이 상대 안에 있는지 */
export function overB(t: VTile, e: Extra, N: number, X: number, Y: number): boolean {
  const a = Array.from(e.a, (v, i) => (v * N - (i % 2 ? Y : X)) * t.ext), x0 = (e.b[0] * N - X) * t.ext, y0 = (e.b[1] * N - Y) * t.ext, x1 = (e.b[2] * N - X) * t.ext, y1 = (e.b[3] * N - Y) * t.ext;
  for (const f of t.bd) { if (f.x1 < x0 || f.x0 > x1 || f.y1 < y0 || f.y0 > y1) continue;
    if (inP(a, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2)) return true;
    for (const g of f.g) { if (inP(g, (x0 + x1) / 2, (y0 + y1) / 2)) return true; for (let i = 0; i < a.length; i += 2) if (inP(g, a[i], a[i + 1])) return true; } }
  return false;
}
export function drawLabels(c: Ctx, q: LabReq, tiles: [VTile, number, number][], sub: SubP | null, ex: { g: Extra[]; b: Extra[] } = { g: [], b: [] }) {
  const { z, ox, oy, w, h, ts } = q, N = 256 * 2 ** z, dz = dataZ(z), S = 256 * 2 ** (z - dz), P: Box[] = q.boxes.slice();
  c.setTransform(q.dpr, 0, 0, q.dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "alphabetic";
  // 지도 자료에 없어 따로 불러온 단지 땅과 건물(타일과 같은 색)
  if (z >= 15 && (ex.g.length || ex.b.length)) {
    const a0 = ox / N, b0 = oy / N, a1 = (ox + w) / N, b1 = (oy + h) / N;
    const shp = (L: Extra[]) => { c.beginPath(); let n = 0; for (const { a, b } of L) { if (b[2] < a0 || b[0] > a1 || b[3] < b0 || b[1] > b1) continue; n++; for (let i = 0; i < a.length; i += 2) { const x = a[i] * N - ox, y = a[i + 1] * N - oy; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); } return n > 0; };
    if (shp(ex.g)) { c.fillStyle = C.home; c.fill(); }
    // 흰 바탕에서도 건물이 보이게 둘레 5m를 단지 바닥색으로 먼저 깖
    if (shp(ex.b.filter((e) => !e.z))) { c.fillStyle = c.strokeStyle = C.home; c.lineWidth = (10 * N) / (40075017 * Math.cos((lat(oy + h / 2, N) * Math.PI) / 180)); c.stroke(); c.fill(); c.fillStyle = "rgba(255,255,255,.74)"; c.fill(); c.lineWidth = .8; c.strokeStyle = BLD(z); c.stroke(); }
    const sb = ex.b.filter(({ b, z: s }) => s && !(b[2] < a0 || b[0] > a1 || b[3] < b0 || b[1] > b1)); for (let i = 0; i < sb.length; i += 40) { shp(sb.slice(i, i + 40)); c.fillStyle = C.shopB; c.fill(); c.lineWidth = .8; c.strokeStyle = C.shopL; c.stroke(); }
  }
  // 지하철 노선
  const st: [string, number, number][] = [];
  if (q.sub && sub && z >= 10) {
    const a0 = (ox - 20) / N, b0 = (oy - 20) / N, a1 = (ox + w + 20) / N, b1 = (oy + h + 20) / N;
    const lw = W([10, .8, 14, 2, 17, 3.2], z); c.lineCap = "round"; c.globalAlpha = z <= 11 ? .6 : z <= 13 ? .8 : 1;
    for (const l of sub.lines) { c.beginPath(); let n = 0; for (const { a, b } of l.w) { if (b[2] < a0 || b[0] > a1 || b[3] < b0 || b[1] > b1) continue; n++; for (let i = 0; i < a.length; i += 2) { const x = a[i] * N - ox, y = a[i + 1] * N - oy; i ? c.lineTo(x, y) : c.moveTo(x, y); } } if (n) { if (z >= 14) { c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = lw + 2; c.stroke(); } c.strokeStyle = l.c; c.lineWidth = lw; c.stroke(); } }
    c.globalAlpha = 1;
    if (z >= 13) for (const [n, x, y] of sub.st) if (x > a0 && x < a1 && y > b0 && y < b1) st.push([n, x * N - ox, y * N - oy]);
  }
  const hit = (b: Box) => { for (const p of P) if (b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]) return true; return false; };
  const font = (px: number, wt = 600) => { c.font = `${wt} ${px * ts}px ${FONT}`; };
  const text = (s: string, x: number, y: number, col: string) => { c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 3.2 * ts; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
  /** 점 아래 이름(그림표 있으면 그 밑). 자리가 없으면 안 그림 */
  const put = (ls: string[], x: number, y: number, px: number, col: string, ic?: Ic, pad = 2): boolean => {
    font(px); const lh = px * 1.17 * ts, tw = Math.max(...ls.map((s) => c.measureText(s).width)), top = ic ? y + 11 * ts : y + 3 * ts;
    const b: Box = [x - tw / 2 - pad, (ic ? y - 9 * ts : top) - pad, x + tw / 2 + pad, top + lh * ls.length + pad];
    if (b[2] < 0 || b[0] > w || b[3] < 0 || b[1] > h || hit(b)) return false; P.push(b);
    if (ic) icon(c, ic, x, y, ts); font(px); ls.forEach((s, i) => text(s, x, top + lh * (i + .82), col)); return true;
  };
  const r = z >= 17 ? 6 : z >= 15 ? 5 : z >= 14 ? 4 : 3;
  for (const [, x, y] of st) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = "#fff"; c.fill(); c.lineWidth = r * .55; c.strokeStyle = "#3f5f9e"; c.stroke(); P.push([x - r, y - r, x + r, y + r]); }
  if (z >= 14) for (const [n, x, y] of st) put([n], x, y + r, z >= 16 ? 12.5 : 11.5, "#22304a");
  // 단지 이름: 가격표가 있는 단지, 거래 많은 순
  const nm = q.names.map(([la, lo, n, on, cnt]) => ({ x: mx(lo) * N - ox, y: my(la) * N - oy, n, on, cnt })).filter((a) => a.x > -60 && a.x < w + 60 && a.y > -40 && a.y < h + 40).sort((a, b) => b.on - a.on || b.cnt - a.cnt);
  const apx = z >= 18 ? 13 : z >= 16 ? 12 : 11.5, AC = "#5d6066"; for (const a of nm) if (a.on) put(wrapName(a.n), a.x, a.y, apx, AC);
  // 학교·산·공원·병원·주민센터
  const pts = (k: "poi" | "peak" | "place") => tiles.flatMap(([t, X, Y]) => t[k].filter((f) => nameOf(f) && f.g[0] && f.x0 >= 0 && f.y0 >= 0 && f.x0 < t.ext && f.y0 < t.ext).map((f) => ({ f, x: X * S + (f.g[0][0] * S) / t.ext - ox, y: Y * S + (f.g[0][1] * S) / t.ext - oy }))).filter((a) => a.x > -60 && a.x < w + 60 && a.y > -40 && a.y < h + 40).sort((a, b) => (a.f.p.rank || 99) - (b.f.p.rank || 99) || (nameOf(a.f) < nameOf(b.f) ? -1 : 1));
  const wrap = (s: string) => (s.length > 9 ? wrapName(s) : [s]);
  if (z >= 13) {
    const poi = pts("poi"), of = (...cl: string[]) => poi.filter((a) => cl.includes(a.f.p.class));
    if (z >= 15) for (const a of of("school", "college")) { const n = nameOf(a.f); if (a.f.p.subclass !== "kindergarten" && !/유치원|어린이집/.test(n)) put(wrap(n), a.x, a.y, 11.5, "#3b6fb3", "sch"); }
    for (const a of pts("peak")) if (z >= 14) put(wrap(nameOf(a.f)), a.x, a.y, 11.5, "#3a8149", "mt");
    if (z >= 15) for (const a of of("park")) if (/^(park|garden|nature_reserve)$/.test(a.f.p.subclass)) put(wrap(nameOf(a.f)), a.x, a.y, 11.5, "#1c8277", "park");
    if (z >= 16) for (const a of of("hospital")) if (a.f.p.subclass === "hospital") put(wrap(nameOf(a.f)), a.x, a.y, 11.5, "#c4434d", "hosp");
    // 이정표: 백화점·대형마트·시장·경기장·놀이공원·박물관
    if (z >= 16) { const seen = new Set<string>(); for (const a of poi) { const n = nameOf(a.f), k = a.f.p.subclass; if (!seen.has(n) && LAND(k, n) && put(wrap(n), a.x, a.y, 11.5, "#87489e", "shop")) seen.add(n); } }
    for (const a of nm) if (!a.on) put(wrapName(a.n), a.x, a.y, apx, AC, "home");
    if (z >= 17) for (const a of of("town_hall")) if (/주민센터|행정복지센터|구청|시청|군청|읍사무소|면사무소/.test(nameOf(a.f)) && a.f.p.subclass === "townhall") put(wrap(nameOf(a.f)), a.x, a.y, 11, "#4772ac", "pub");
    if (z >= 17) for (const [la, lo, n] of q.shops) { const x = mx(lo) * N - ox, y = my(la) * N - oy; if (x > -60 && x < w + 60 && y > -20 && y < h + 20) put(wrap(n), x, y - 9 * ts, 10.5, "#9a6b50", undefined, 7); }  // 상가 건물 이름(높은 건물부터)
    if (z <= 16) for (const a of pts("place")) if (/^(suburb|quarter|neighbourhood|village|town)$/.test(a.f.p.class)) put([nameOf(a.f)], a.x, a.y - 8, z >= 15 ? 13.5 : 12, "#566072", undefined, 8);
  }
  // 도로 이름: 큰길만(아주 크게 보면 골목까지). 곧은 구간 가운데에 기울여 적음
  if (z >= 16) {
    const last = new Map<string, [number, number][]>();
    for (const [t, X, Y] of tiles) for (const f of t.rname) {
      const small = f.p.class === "minor" || f.p.class === "service"; if (small && z < 18) continue;
      const n = nameOf(f); if (!n) continue; font(small ? 10 : 10.5); const need = c.measureText(n).width + 14, k = S / t.ext;
      for (const a of f.g) for (let i = 0; i + 3 < a.length; ) {
        const x0 = X * S + a[i] * k - ox, y0 = Y * S + a[i + 1] * k - oy; let j = i + 2, x1 = 0, y1 = 0, len = 0;
        for (; j < a.length; j += 2) { x1 = X * S + a[j] * k - ox; y1 = Y * S + a[j + 1] * k - oy; const d = Math.hypot(x1 - x0, y1 - y0); len += Math.hypot(x1 - (X * S + a[j - 2] * k - ox), y1 - (Y * S + a[j - 1] * k - oy)); if (len > d * 1.01 + 1.5 || d >= need * 2.2) break; }
        const je = Math.min(j, a.length - 2); i = Math.max(i + 2, je); const d = Math.hypot(x1 - x0, y1 - y0); if (d < need || len > d * 1.03 + 2) continue;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (cx < 20 || cy < 20 || cx > w - 20 || cy > h - 20) continue;
        const L = last.get(n) || []; if (L.some(([a0, b0]) => Math.hypot(a0 - cx, b0 - cy) < 420)) continue;
        let an = Math.atan2(y1 - y0, x1 - x0); if (an > Math.PI / 2) an -= Math.PI; else if (an <= -Math.PI / 2) an += Math.PI;
        const cs = Math.abs(Math.cos(an)), sn = Math.abs(Math.sin(an)), hw = (need - 14) / 2, bw = hw * cs + 7 * sn, bh = hw * sn + 7 * cs, b: Box = [cx - bw, cy - bh, cx + bw, cy + bh];
        if (hit(b)) continue; P.push(b); L.push([cx, cy]); last.set(n, L);
        c.save(); c.translate(cx, cy); c.rotate(an); font(small ? 10 : 10.5, 500); c.textBaseline = "middle"; text(n, 0, .5, "#8f8b84"); c.restore(); break;
      }
    }
  }
}
