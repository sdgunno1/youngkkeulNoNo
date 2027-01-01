// 기본 배경지도 작업자: 자료를 받아(무료 서버 OpenFreeMap) 타일 그림과 이름 그림을 만들어 돌려준다. 화면 쪽은 다 된 그림만 붙인다.
// 받는 말: {k:"tile",id,z,x,y,dpr} · {k:"cancel",id} · {k:"lab",id,...LabReq} · {k:"sub",d} · {k:"live",g,b,s} · {k:"zone",z}   보내는 말: {id,bm,more?,miss?} / {id,err}
import { dataZ, decode, drawLabels, drawTile, emptyTile, hasB, inCom, inLot, overB, subPrep, type Com, type Extra, type LabReq, type SubP, type VTile } from "./vec";

const SRC = "https://tiles.openfreemap.org/planet";
const post = (m: unknown, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t || []);
/** 12초 안에 다 못 받으면 실패로 봄(서버가 대답 없이 멈춘 때 빈 지도로 남지 않게) */
async function grab<T>(u: string, f: (r: Response) => Promise<T>): Promise<T> { const a = new AbortController(), t = setTimeout(() => a.abort(), 12000); try { return await f(await fetch(u, { signal: a.signal, credentials: "omit" })); } finally { clearTimeout(t); } }
let url: Promise<string> | null = null, sub: SubP | null = null;
const tpl = () => (url ??= grab(SRC, async (r) => { if (!r.ok) throw new Error("HTTP " + r.status); return (await r.json()).tiles[0] as string; }).catch((e) => { url = null; throw e; }));
const MAX = 40, cache = new Map<string, Promise<VTile>>();
function get(z: number, x: number, y: number): Promise<VTile> {
  const n = 2 ** z; if (y < 0 || y >= n || x < 0 || x >= n) return Promise.resolve(emptyTile());
  const k = `${z}/${x}/${y}`; let p = cache.get(k);
  if (p) { cache.delete(k); cache.set(k, p); return p; }
  p = tpl().then((t) => grab(t.replace("{z}", "" + z).replace("{x}", "" + x).replace("{y}", "" + y), async (r) => { if (r.status === 204 || r.status === 404) return emptyTile(); if (!r.ok) throw new Error("HTTP " + r.status); const b = await r.arrayBuffer(); return b.byteLength ? decode(b) : emptyTile(); }));
  p.catch(() => cache.delete(k)); cache.set(k, p); while (cache.size > MAX) cache.delete(cache.keys().next().value as string);
  return p;
}
// 브이월드에서 그때그때 불러온 건물·단지 땅(vecLive.ts). 지도 자료에 이미 있는 건물과 겹치는 것은 빼고 기억(작업자가 끝나면 사라짐)
const ex: { g: Extra[]; b: Extra[] } = { g: [], b: [] }, ck = new Map<string, boolean>(), none = emptyTile();
const exOf = (a: Float64Array): Extra => { let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } return { a, b: [x0, y0, x1, y1] }; };
let zone: Com[] = []; const bk = new Set<string>(), bkey = (e: Extra) => e.a[0] + "," + e.a[1];
const inZ = (e: Extra) => inCom(zone, (e.b[0] + e.b[2]) / 2, (e.b[1] + e.b[3]) / 2);
async function live(g: Float64Array[], b: Float64Array[][], s: Float64Array[] = []) {
  const N = 2 ** 14;
  for (const e of g.map(exOf)) {  // 단지 땅: 그 안에 지도 건물이나 길이 이미 그려져 있으면 깔지 않음(이 그림은 타일 위에 얹혀서 가려 버림)
    let has = false; for (let x = Math.floor(e.b[0] * N); !has && x <= Math.floor(e.b[2] * N); x++) for (let y = Math.floor(e.b[1] * N); !has && y <= Math.floor(e.b[3] * N); y++) { const t = await get(14, x, y).catch(() => none); has = t === none || inLot(t, e, N, x, y); }
    if (!has) ex.g.push(e);
  }
  for (const gr of b) {  // 한 단지(묶음)의 건물이 지도에 이미 30% 넘게 있으면 그 단지는 지도 것을 그대로 둠(대충 그린 네모와 진짜 모양이 겹쳐 지저분해지지 않게)
    const L = gr.map(exOf), keep: Extra[] = [];
    for (const e of L) { const x = Math.floor(((e.b[0] + e.b[2]) / 2) * N), y = Math.floor(((e.b[1] + e.b[3]) / 2) * N), t = await get(14, x, y).catch(() => none); if (!overB(t, e, N, x, y)) keep.push(e); }
    if (keep.length > L.length * .7) for (const e of keep) { e.z = inZ(e); if (!bk.has(bkey(e))) { bk.add(bkey(e)); ex.b.push(e); } }
  }
  for (const e of s.map(exOf)) {  // 상업지역 건물: 지도에 없는 것만 하나씩
    const x = Math.floor(((e.b[0] + e.b[2]) / 2) * N), y = Math.floor(((e.b[1] + e.b[3]) / 2) * N), t = await get(14, x, y).catch(() => none);
    if (t !== none && !bk.has(bkey(e)) && !overB(t, e, N, x, y)) { e.z = true; bk.add(bkey(e)); ex.b.push(e); }
  }
  if (ex.b.length > 6000) ex.b.splice(0, ex.b.length - 6000).forEach((e) => bk.delete(bkey(e))); if (ex.g.length > 400) ex.g.splice(0, ex.g.length - 400);
}
const off = new Set<number>();
let tc: OffscreenCanvas | null = null, lc: OffscreenCanvas | null = null;
function ctx(cv: OffscreenCanvas, alpha: boolean) { const x = cv.getContext("2d", { alpha }); if (!x) throw new Error("2d 없음"); return x as OffscreenCanvasRenderingContext2D; }
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.k === "cancel") { off.add(m.id); return; }
  if (m.k === "sub") { sub = subPrep(m.d); return; }
  if (m.k === "zone") { for (const r of m.z as Float64Array[][]) zone.push({ r, b: exOf(r[0]).b }); if (zone.length > 1500) zone = zone.slice(-1500); for (const x of ex.b) x.z = inZ(x); return; }
  try {
    if (m.k === "live") { await live(m.g, m.b, m.s); post({ id: m.id, err: "" }); return; }
    if (m.k === "tile") {
      const dz = dataZ(m.z), s = 2 ** (m.z - dz), X = Math.floor(m.x / s), Y = Math.floor(m.y / s), t = await get(dz, X, Y);
      if (off.delete(m.id)) return;
      const px = 256 * m.dpr; if (!tc || tc.width !== px) tc = new OffscreenCanvas(px, px);
      drawTile(ctx(tc, false), t, m.z, (m.x - X * s) * 256, (m.y - Y * s) * 256, 256, m.dpr, zone, X, Y);
      const bm = tc.transferToImageBitmap(); post({ id: m.id, bm }, [bm]); off.delete(m.id);
    } else if (m.k === "lab") {
      const q = m as LabReq & { id: number }, dz = dataZ(q.z), S = 256 * 2 ** (q.z - dz), js: Promise<[VTile, number, number]>[] = [];
      // 이름은 z13부터: 그보다 멀리서는 지하철 노선만
      if (q.z >= 13) for (let X = Math.floor(q.ox / S); X * S < q.ox + q.w; X++) for (let Y = Math.floor(q.oy / S); Y * S < q.oy + q.h; Y++) js.push(get(dz, X, Y).catch(() => none).then((t) => [t, X, Y]));
      const W = Math.round(q.w * q.dpr), H = Math.round(q.h * q.dpr), got: [VTile, number, number][] = [];
      const draw = (more: boolean, miss?: [number, number][]) => {
        if (!lc) lc = new OffscreenCanvas(W, H); if (lc.width !== W) lc.width = W; if (lc.height !== H) lc.height = H;
        drawLabels(ctx(lc, true), q, got, sub, ex); const bm = lc.transferToImageBitmap(); post({ id: m.id, bm, more, miss }, [bm]);
      };
      // 자료가 늦으면 단지 이름·지하철부터 먼저 보여 주고, 다 오면 학교·공원까지 넣어 다시 그림
      const all = Promise.all(js.map((p) => p.then((t) => got.push(t)))), late = await Promise.race([all.then(() => false), new Promise<boolean>((r) => setTimeout(r, 180, true))]);
      if (late && (q.names.length || q.sub)) draw(true);
      await all; got.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
      // 둘레에 아파트만 한 건물이 하나도 없는 단지를 화면 쪽에 알림(단지마다 한 번만 셈)
      const miss: [number, number][] = [];
      if (q.z >= 16 && !got.some((t) => t[0] === none)) for (const [la, lo] of q.names) { const k = la + "," + lo; let v = ck.get(k); if (v === undefined) ck.set(k, (v = hasB(got, la, lo))); if (!v) miss.push([la, lo]); }
      draw(false, miss);
    }
  } catch (err) { if (!off.delete(m.id)) post({ id: m.id, err: String(err) }); }
};
