// 기본 배경지도 작업자: 자료를 받아(무료 서버 OpenFreeMap) 타일 그림과 이름 그림을 만들어 돌려준다. 화면 쪽은 다 된 그림만 붙인다.
// 받는 말: {k:"tile",id,z,x,y,dpr} · {k:"cancel",id} · {k:"lab",id,...LabReq} · {k:"sub",d}   보내는 말: {id,bm,more?} / {id,err}
import { dataZ, decode, drawLabels, drawTile, emptyTile, subPrep, type LabReq, type SubP, type VTile } from "./vec";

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
const off = new Set<number>();
let tc: OffscreenCanvas | null = null, lc: OffscreenCanvas | null = null;
function ctx(cv: OffscreenCanvas, alpha: boolean) { const x = cv.getContext("2d", { alpha }); if (!x) throw new Error("2d 없음"); return x as OffscreenCanvasRenderingContext2D; }
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.k === "cancel") { off.add(m.id); return; }
  if (m.k === "sub") { sub = subPrep(m.d); return; }
  try {
    if (m.k === "tile") {
      const dz = dataZ(m.z), s = 2 ** (m.z - dz), X = Math.floor(m.x / s), Y = Math.floor(m.y / s), t = await get(dz, X, Y);
      if (off.delete(m.id)) return;
      const px = 256 * m.dpr; if (!tc || tc.width !== px) tc = new OffscreenCanvas(px, px);
      drawTile(ctx(tc, false), t, m.z, (m.x - X * s) * 256, (m.y - Y * s) * 256, 256, m.dpr);
      const bm = tc.transferToImageBitmap(); post({ id: m.id, bm }, [bm]); off.delete(m.id);
    } else if (m.k === "lab") {
      const q = m as LabReq & { id: number }, dz = dataZ(q.z), S = 256 * 2 ** (q.z - dz), js: Promise<[VTile, number, number]>[] = [];
      // 이름은 z13부터: 그보다 멀리서는 지하철 노선만
      if (q.z >= 13) for (let X = Math.floor(q.ox / S); X * S < q.ox + q.w; X++) for (let Y = Math.floor(q.oy / S); Y * S < q.oy + q.h; Y++) js.push(get(dz, X, Y).catch(() => emptyTile()).then((t) => [t, X, Y]));
      const W = Math.round(q.w * q.dpr), H = Math.round(q.h * q.dpr), got: [VTile, number, number][] = [];
      const draw = (more: boolean) => {
        if (!lc) lc = new OffscreenCanvas(W, H); if (lc.width !== W) lc.width = W; if (lc.height !== H) lc.height = H;
        drawLabels(ctx(lc, true), q, got, sub); const bm = lc.transferToImageBitmap(); post({ id: m.id, bm, more }, [bm]);
      };
      // 자료가 늦으면 단지 이름·지하철부터 먼저 보여 주고, 다 오면 학교·공원까지 넣어 다시 그림
      const all = Promise.all(js.map((p) => p.then((t) => got.push(t)))), late = await Promise.race([all.then(() => false), new Promise<boolean>((r) => setTimeout(r, 180, true))]);
      if (late && (q.names.length || q.sub)) draw(true);
      await all; got.sort((a, b) => a[1] - b[1] || a[2] - b[2]); draw(false);
    }
  } catch (err) { if (!off.delete(m.id)) post({ id: m.id, err: String(err) }); }
};
