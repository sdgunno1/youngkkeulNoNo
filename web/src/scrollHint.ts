// 가로로 넘치는 줄(단지 면적 탭·위쪽 칩)에 '더 있음' 표시: 밀어서 더 볼 게 남은 쪽 끝을 흐리게 한다(lean.css [data-fade]).
// 줄 폭·내용이 바뀌거나(글꼴을 다 받음·칩 글자 바뀜·탭 수 바뀜) 밀 때마다 다시 잰다. 넘치지 않으면 아무 표시도 없음
import { useEffect, type RefObject } from "react";

/** 지금 밀 수 있는 쪽: "l"(왼쪽에 더 있음)·"r"(오른쪽)·"lr" 또는 없음 */
export function fadeEdges(el: HTMLElement) {
  const max = el.scrollWidth - el.clientWidth, x = Math.abs(el.scrollLeft);
  const v = max > 1 ? (x > 1 ? "l" : "") + (x < max - 1 ? "r" : "") : "";
  if ((el.dataset.fade || "") === v) return;
  if (v) el.dataset.fade = v;
  else delete el.dataset.fade;
}

/** ref 요소에 '더 있음' 표시를 붙임. on이 바뀌면(요소가 새로 생김) 다시 붙임 */
export function useScrollHint(ref: RefObject<HTMLElement | null>, on: unknown = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => fadeEdges(el);
    const ro = new ResizeObserver(f);
    const watchKids = () => { for (const c of el.children) ro.observe(c); };
    const mo = new MutationObserver(() => { watchKids(); f(); });
    ro.observe(el);
    watchKids();
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    el.addEventListener("scroll", f, { passive: true });
    f();
    return () => { ro.disconnect(); mo.disconnect(); el.removeEventListener("scroll", f); };
  }, [ref, on]);
}
