// 배경지도(브이월드) 타일: 색 바꾸기는 작업자(tile.worker.ts)가 하고, 화면은 다 된 그림만 붙인다.
// - 작업자 1~2개, 바꾼 타일은 최근 200장까지 기억(다시 오면 바로 표시)
// - 지도에서 빠진 타일(이동·확대로 버려진 것)은 받기·계산을 멈춤
// - 작업자를 못 쓰는 브라우저(OffscreenCanvas 없음 등)는 예전처럼 화면 쪽에서 계산
import { recolor } from "./recolor";
declare const L: any;

type Done = (err: unknown, el: HTMLElement) => void;
interface Job { cv: HTMLCanvasElement; done: Done; url: string; w: number }

const CACHE_MAX = 200;
const cache = new Map<string, ImageBitmap>();
function cacheGet(url: string): ImageBitmap | undefined {
  const b = cache.get(url); if (b) { cache.delete(url); cache.set(url, b); } return b;
}
function cachePut(url: string, b: ImageBitmap) {
  const o = cache.get(url); if (o && o !== b) o.close(); cache.delete(url); cache.set(url, b);
  while (cache.size > CACHE_MAX) { const k = cache.keys().next().value as string; cache.get(k)!.close(); cache.delete(k); }
}

let pool: Worker[] | null = null, busy: number[] = [], nid = 0;
const jobs = new Map<number, Job>();
function workers(): Worker[] {
  if (pool) return pool;
  pool = [];
  try {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return pool;
    const n = Math.min(2, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./tile.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = e => onMsg(i, e.data);
      w.onerror = () => giveUp();
      pool.push(w); busy.push(0);
    }
  } catch { pool = []; }
  return pool;
}
/** 작업자가 안 되면 남은 일을 모두 화면 쪽 계산으로 돌림 */
function giveUp() {
  (pool || []).forEach(w => w.terminate()); pool = []; busy = [];
  const left = [...jobs.values()]; jobs.clear(); left.forEach(j => mainThread(j.cv, j.url, j.done));
}
function paint(cv: HTMLCanvasElement, bm: ImageBitmap, done: Done) {
  cv.getContext("2d")!.drawImage(bm, 0, 0);
  (cv as any).complete = true;  // Leaflet이 확대·축소 때 '다 받은 타일'로 보고 새 타일이 올 때까지 바탕으로 남김
  done(null, cv);
}
function onMsg(wi: number, m: { id: number; url: string; bm?: ImageBitmap; err?: string; fatal?: boolean }) {
  if (m.fatal) return giveUp();
  const j = jobs.get(m.id);
  if (j) { jobs.delete(m.id); busy[wi] = Math.max(0, busy[wi] - 1); }
  if (m.bm) {
    cachePut(m.url, m.bm);
    if (j) paint(j.cv, m.bm, j.done);
  } else if (j) mainThread(j.cv, j.url, j.done);  // 받기·해석 실패: 예전 방식으로 한 번 더(실패하면 Leaflet 오류 처리)
}
/** 예전 방식(화면 쪽에서 픽셀 계산) */
function mainThread(cv: HTMLCanvasElement, url: string, done: Done) {
  const im = new Image(); im.crossOrigin = "anonymous";
  im.onload = () => {
    const x = cv.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, 256, 256);
    try { const d = x.getImageData(0, 0, 256, 256); recolor(new Uint32Array(d.data.buffer)); x.putImageData(d, 0, 0); } catch { /* CORS 막힘: 원래 색 그대로 */ }
    (cv as any).complete = true; done(null, cv);
  };
  im.onerror = e => done(e, cv);
  im.src = url;
}
function cancel(cv: HTMLCanvasElement) {
  const id = (cv as any)._yj; if (id == null) return; (cv as any)._yj = null;
  const j = jobs.get(id); if (!j) return;
  jobs.delete(id); busy[j.w] = Math.max(0, busy[j.w] - 1);
  pool?.[j.w]?.postMessage({ cancel: id });
}

export const ReTile = L.TileLayer.extend({
  onAdd(map: any) {
    L.TileLayer.prototype.onAdd.call(this, map);
    this.on("tileunload tileabort", this._ynDrop, this);
  },
  onRemove(map: any) {
    this.off("tileunload tileabort", this._ynDrop, this);
    L.TileLayer.prototype.onRemove.call(this, map);
  },
  _ynDrop(e: { tile: HTMLCanvasElement }) { cancel(e.tile); },
  createTile(co: unknown, done: Done) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const url: string = this.getTileUrl(co), hit = cacheGet(url);
    // 기억해 둔 타일: 바로 그림(Leaflet은 done을 createTile이 끝난 뒤에 불러야 함)
    if (hit) { queueMicrotask(() => paint(cv, hit, done)); return cv; }
    const ws = workers();
    if (!ws.length) { mainThread(cv, url, done); return cv; }
    let w = 0; for (let i = 1; i < ws.length; i++) if (busy[i] < busy[w]) w = i;
    const id = ++nid; (cv as any)._yj = id; jobs.set(id, { cv, done, url, w }); busy[w]++;
    ws[w].postMessage({ id, url });
    return cv;
  },
});
