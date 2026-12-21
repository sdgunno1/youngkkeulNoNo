// 배경지도 타일 색 바꾸기 작업자: 화면(메인 스레드)을 막지 않도록 타일을 받아 픽셀 색을 여기서 바꾼 뒤 그림(ImageBitmap)으로 돌려준다.
// 받는 말: {id, url} 또는 {cancel:id}. 보내는 말: {id, url, bm} / {id, url, err} / {fatal}
import { recolor } from "./recolor";

const ctl = new Map<number, AbortController>();
let cv: OffscreenCanvas | null = null, cx: OffscreenCanvasRenderingContext2D | null = null;
const post = (m: unknown, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t || []);

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.cancel != null) { ctl.get(m.cancel)?.abort(); ctl.delete(m.cancel); return; }
  const { id, url } = m as { id: number; url: string };
  const ac = new AbortController(); ctl.set(id, ac);
  try {
    if (!cx) {
      cv = new OffscreenCanvas(256, 256);
      cx = cv.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | null;
      if (!cx) { post({ fatal: true, id, url }); return; }
    }
    // <img crossOrigin="anonymous"> 와 같은 요청(쿠키 없음, CORS)
    const r = await fetch(url, { signal: ac.signal, mode: "cors", credentials: "omit" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const src = await createImageBitmap(await r.blob());
    if (ac.signal.aborted) { src.close(); return; }
    cx.clearRect(0, 0, 256, 256); cx.drawImage(src, 0, 0, 256, 256); src.close();
    const d = cx.getImageData(0, 0, 256, 256);
    recolor(new Uint32Array(d.data.buffer));
    cx.putImageData(d, 0, 0);
    const bm = cv!.transferToImageBitmap();
    post({ id, url, bm }, [bm]);
  } catch (err) {
    if (!ac.signal.aborted) post({ id, url, err: String(err) });
  } finally { ctl.delete(id); }
};
