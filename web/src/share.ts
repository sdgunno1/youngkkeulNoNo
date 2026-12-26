// 단지 공유: 휴대폰·PC의 공유 창(navigator.share)을 열고, 없으면 링크를 복사한다
// 넘기는 값은 단지 이름·지역과 주소(단지 열쇠)뿐. 내 예산·청약 정보 등 이 기기에 적은 값은 넣지 않음
import { call } from "./bridge";
import { aptLink } from "./map/link";

async function copy(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 옛 브라우저·앱 안 브라우저: 아래 방법 */ }
  const el = document.createElement("textarea");
  el.value = t;
  el.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(el);
  el.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { el.remove(); }
}

/** s 시·도, f 구·시, umd 동 */
export async function shareApt(a: { key: string; name: string; s: string; f: string; umd: string }) {
  const url = aptLink(a.key), t = `${a.name} · ${a.s} ${a.f} ${a.umd}`;
  if (navigator.share) {
    try { await navigator.share({ title: t, text: t, url }); return; } catch (e) {
      // 사용자가 공유 창을 닫음 · 이미 열려 있음. 그 밖(앱 안 브라우저가 막음 등)은 복사로
      if (["AbortError", "InvalidStateError"].includes((e as Error)?.name)) return;
    }
  }
  call("alertBox", (await copy(url)) ? "링크를 복사했어요" : "링크를 복사하지 못했어요");
}
