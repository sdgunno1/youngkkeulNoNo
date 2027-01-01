// 기본 배경지도(직접 그린 지도)를 Leaflet에 까는 층 두 가지: 타일(땅·길·건물)과 이름 그림 한 장(단지·학교·공원·역·지하철 노선).
// 그리는 일은 모두 작업자(vec.worker.ts)가 하고 여기서는 다 된 그림을 붙이기만 한다 → 지도를 끌거나 확대할 때 화면이 멈추지 않음
// 못 쓰는 브라우저(작업자용 캔버스 없음, 아이폰 16.4 전)나 지도 서버 고장이면 fail()을 불러 예전 지도(브이월드)로 돌아가게 함
import type { Box, Sub, VName } from "./vec";
import type { Live } from "./vecLive";
declare const L: any;
type Job = { ok: (bm: ImageBitmap, more?: boolean, miss?: [number, number][]) => void; no: (e: string) => void; w: number };

let pool: Worker[] = [], busy: number[] = [], nid = 0, dead = "";
const jobs = new Map<number, Job>();
export const vecOk = () => typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined" && "transferToImageBitmap" in OffscreenCanvas.prototype;
let onDead: (why: string) => void = () => {};
function die(why: string) { if (dead) return; dead = why; pool.forEach((w) => w.terminate()); pool = []; jobs.clear(); onDead(why); }
function start() {
  if (pool.length || dead) return;
  const n = (navigator.hardwareConcurrency || 2) >= 4 ? 3 : 2;  // 마지막 작업자는 이름 그림 담당
  for (let i = 0; i < n; i++) {
    const w = new Worker(new URL("./vec.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e) => { const m = e.data, j = jobs.get(m.id); if (!j) { m.bm?.close(); return; } if (m.more) { j.ok(m.bm, true); return; } jobs.delete(m.id); busy[j.w]--; m.bm ? j.ok(m.bm, false, m.miss) : j.no(m.err); };
    w.onerror = () => die("작업자"); pool.push(w); busy.push(0);
  }
}
function send(w: number, m: object, ok: Job["ok"], no: Job["no"]): number { const id = ++nid; if (!pool[w]) return 0; jobs.set(id, { ok, no, w }); busy[w]++; pool[w].postMessage({ ...m, id }); return id; }
function cancel(id: number) { const j = jobs.get(id); if (!j) return; jobs.delete(id); busy[j.w]--; pool[j.w]?.postMessage({ k: "cancel", id }); }
function paint(cv: HTMLCanvasElement, bm: ImageBitmap) {
  if (cv.width !== bm.width) cv.width = bm.width; if (cv.height !== bm.height) cv.height = bm.height;
  const x = cv.getContext("bitmaprenderer") as ImageBitmapRenderingContext | null; if (x) x.transferFromImageBitmap(bm); else { cv.getContext("2d")!.drawImage(bm, 0, 0); bm.close(); }
}
const dpr = () => Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
// 다 그린 타일은 기억해 두고 다시 오면 그대로 씀(휴대폰은 한 장이 커서 적게)
let zv = 0;  // 상권 바탕으로 다시 그린 차례. 작업자가 여럿이라 먼저 시킨 그림이 늦게 올 수 있음 → 더 새 그림(_pv)이 있으면 버림
const mem = new Map<string, HTMLCanvasElement>(), MEM = () => (dpr() > 1 ? 70 : 200);

const Tiles = L.GridLayer.extend({
  options: { minZoom: 6, maxZoom: 19, keepBuffer: 2, updateWhenZooming: false, attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">&copy; OpenMapTiles</a> · 건물·상권 일부 <a href="https://www.vworld.kr" target="_blank" rel="noopener noreferrer">브이월드</a>' },
  createTile(this: any, c: { x: number; y: number; z: number }, done: (e: unknown, el: HTMLElement) => void) {
    const d = dpr(), key = `${c.z}/${c.x}/${c.y}@${d}`, old = mem.get(key);
    if (old && !old.isConnected) { mem.delete(key); mem.set(key, old); setTimeout(() => done(null, old), 0); return old; }
    const cv = document.createElement("canvas"); cv.width = cv.height = 256 * d;
    const n = Math.max(1, pool.length - 1); let w = 0; for (let i = 1; i < n; i++) if (busy[i] < busy[w]) w = i;
    (cv as any)._vj = send(w, { k: "tile", ...c, dpr: d }, (bm) => {
      this._bad = 0; if ((cv as any)._pv) bm.close(); else paint(cv, bm); (cv as any).complete = true; mem.delete(key); mem.set(key, cv); while (mem.size > MEM()) mem.delete(mem.keys().next().value as string); done(null, cv);
    }, (err) => { done(err, cv); if (navigator.onLine !== false && (this._bad = (this._bad || 0) + 1) >= 6) die("지도 서버 " + err.slice(0, 60)); });
    return cv;
  },
});

/** 타일 + 이름 그림을 한 층처럼 */
export const VecBase = L.Layer.extend({
  initialize(this: any, fail: (why: string) => void) { onDead = fail; this._nm = []; this._bx = []; this._ts = 1; this._sub = true; this._sh = []; },
  getEvents(this: any) { return { move: this._mv, zoom: this._zm, viewreset: this._zm, zoomanim: this._za }; },
  onAdd(this: any, map: any) {
    try { if (!vecOk()) throw new Error("작업자 캔버스 없음"); start(); } catch (e) { setTimeout(() => die(String(e).slice(0, 60)), 0); }
    this._tl = new Tiles(); this._tl.on("tileunload", (e: any) => { if (e.tile._vj) cancel(e.tile._vj); }); map.addLayer(this._tl);
    const el = (this._el = L.DomUtil.create("canvas", "vlab leaflet-zoom-animated", map.getPane("tilePane"))); el.style.zIndex = "5"; this._at = null;
  },
  onRemove(this: any, map: any) { map.removeLayer(this._tl); L.DomUtil.remove(this._el); this._run = this._next = 0; this._gone = true; },
  setSub(this: any, d: Sub) { if (this._sd === d || !d.lines.length) return; this._sd = d; pool[pool.length - 1]?.postMessage({ k: "sub", d: { lines: d.lines.map((l: any) => ({ c: l.c, w: l.w })), stations: d.stations } }); this._sg = ""; },
  /** 단지 이름과 비워 둘 자리(지도판 좌표), 글자 배율, 지하철을 그릴지 */
  setNames(this: any, names: VName[], boxes: Box[], ts: number, sub: boolean, shops: [number, number, string][] = []) { this._sh = shops; this._nm = names; this._bx = boxes; this._ts = ts; this._sub = sub; this._req(); },
  /** 따로 불러온 건물·단지 땅(vecLive.ts)을 이름 그림 아래에 그림 */
  addLive(this: any, d: Live) { const again = () => { this._sg = ""; if (!this._gone) this._req(); }; send(pool.length - 1, { k: "live", ...d }, again, again); },
  /** 상업지역(상권 바탕)이 오면 모든 작업자에 알리고, 지금 보이는 타일 중 걸친 것만 다시 그려 덮음(깜빡이지 않음) */
  addZone(this: any, zs: Float64Array[][]) {
    if (!zs.length || !pool.length) return; pool.forEach((w) => w.postMessage({ k: "zone", z: zs }));
    const bx = zs.map(([r]) => { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; });
    const hit = (z: number, x: number, y: number) => { const n = 2 ** z; return z >= 15 && bx.some((b) => b[0] * n < x + 1 && b[2] * n > x && b[1] * n < y + 1 && b[3] * n > y); };
    for (const [k, cv] of [...mem]) { const [z, x, y] = k.split(/[/@]/).map(Number); if (!cv.isConnected && hit(z, x, y)) mem.delete(k); }
    const T = this._tl?._tiles || {}, n = Math.max(1, pool.length - 1), v = ++zv; let i = 0;
    for (const k in T) { const { coords: c, el } = T[k]; if (hit(c.z, c.x, c.y)) send(i++ % n, { k: "tile", x: c.x, y: c.y, z: c.z, dpr: dpr() }, (bm) => { if ((el._pv || 0) > v) bm.close(); else { el._pv = v; paint(el, bm); } }, () => {}); }
    this._sg = ""; if (!this._gone) this._req();
  },
  _req(this: any) {
    const m = this._map; if (!m || this._gone || m._animatingZoom) return; if (this._run) { this._next = 1; return; }
    const s = m.getSize(), ph = s.x < 820, px = Math.round(s.x * (ph ? .25 : .15)), py = Math.round(s.y * .15), tl = m.containerPointToLayerPoint([-px, -py]).round(), o = m.getPixelOrigin().add(tl), z = m.getZoom(), w = s.x + 2 * px, h = s.y + 2 * py;
    const q = { k: "lab", z, ox: o.x, oy: o.y, w, h, dpr: Math.min(3, window.devicePixelRatio || 1), ts: this._ts, names: this._nm, boxes: this._bx.map((b: Box) => [b[0] - tl.x, b[1] - tl.y, b[2] - tl.x, b[3] - tl.y]), sub: this._sub, shops: this._sh };
    const sg = JSON.stringify(q); if (sg === this._sg) return; this._sg = sg;
    const ctr = m.unproject(o.add([w / 2, h / 2]), z), end = () => { this._run = 0; if (this._next) { this._next = 0; this._req(); } };
    this._run = send(pool.length - 1, q, (bm, more, miss) => {
      if (!this._gone && this._map && this._map.getZoom() === z && !this._map._animatingZoom) { paint(this._el, bm); this._el.style.width = w + "px"; this._el.style.height = h + "px"; this._at = { z, c: ctr, w, h, px, py, tl }; this._zm(); } else { bm.close(); this._sg = ""; }
      if (!more) { end(); if (!this._gone) this.onLab?.(miss || []); }
    }, () => { this._sg = ""; end(); });
  },
  _mv(this: any) {
    const a = this._at, m = this._map; if (!a || m._animatingZoom || m.getZoom() !== a.z) return;
    const d = m.containerPointToLayerPoint([-a.px, -a.py]).subtract(a.tl); if ((Math.abs(d.x) > a.px * .75 || Math.abs(d.y) > a.py * .75) && !this._run) this._req();
  },
  _zm(this: any) { const m = this._map; if (!m._animatingZoom) this._tf(m.getCenter(), m.getZoom()); },
  _za(this: any, e: any) { this._tf(e.center, e.zoom); },
  _tf(this: any, c: any, z: number) { const a = this._at, m = this._map; if (!a) return; const k = m.getZoomScale(z, a.z); L.DomUtil.setTransform(this._el, m.project(a.c, z).subtract(m._getNewPixelOrigin(c, z)).subtract([(a.w * k) / 2, (a.h * k) / 2]), k); },
});
