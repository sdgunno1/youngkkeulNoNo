// 위쪽 칩: (내 예산 — 켰을 때만) · 직장 · 면적 · 급지 · 청약 (.top 맨 끝에 붙음)
// 내 예산은 하단 '내 예산' 탭이 입구. 예산을 켜면 여기 칩에 최대 집값이 보이고 누르면 예산 화면
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef } from "react";
import { call, useYN } from "./bridge";
import { mapSize } from "./map/state";
import { useScrollHint } from "./scrollHint";

/** 크기가 바뀌면 다시 맞춤(탭 버튼 줄은 칩보다 늦게 붙을 수 있어, 처음 보일 때 지켜보기 시작) */
let ro: ResizeObserver | null = null;
const seen = new WeakSet<Element>();
function watch(...els: (Element | null)[]) {
  ro ??= new ResizeObserver(() => requestAnimationFrame(fitTop));
  for (const e of els) if (e && !seen.has(e)) { seen.add(e); ro.observe(e); }
}
/** PC(821px~) 윗줄 맞추기: 오른쪽 위 탭 버튼 폭(--tabw)만큼 첫 줄을 비우고, 칩이 검색칸 옆 한 줄에 다 안 들어가면
 *  칩 줄을 둘째 줄 전체로 내린다(.top.two — 어느 폭에서도 칩이 숨지 않게). 윗줄 높이(--toph)는 레이어 버튼·펼침 판·시트·안내 위치에 씀 */
function fitTop() {
  const app = document.getElementById("app"), top = document.querySelector<HTMLElement>(".top");
  if (!app || !top) return;
  const tb = document.querySelector<HTMLElement>(".tabbar"), ch = top.querySelector<HTMLElement>(".chips");
  watch(app, top, tb);
  if (matchMedia("(min-width:821px)").matches && tb && ch) {
    const tw = Math.ceil(tb.getBoundingClientRect().width) + 14, cs = getComputedStyle(top);
    const inner = top.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const logo = top.querySelector<HTMLElement>(".logo")?.getBoundingClientRect().width ?? 0;
    const kids = [...ch.children] as HTMLElement[];
    const cw = kids.reduce((s, c) => s + c.getBoundingClientRect().width, 0) + 6 * Math.max(0, kids.length - 1);
    app.style.setProperty("--tabw", tw + "px");
    top.classList.toggle("two", logo + 8 + 340 + 14 + cw + 2 + tw > inner);
  } else top.classList.remove("two");
  app.style.setProperty("--toph", Math.round(top.getBoundingClientRect().height) + "px");
}

export function Chips() {
  const yn = useYN();
  useLayoutEffect(fitTop);
  useEffect(() => {
    // 글꼴(Pretendard·Jua)을 다 받으면 칩·탭 버튼 폭이 바뀜
    const f = () => fitTop();
    document.fonts?.ready.then(f).catch(() => {});
    document.fonts?.addEventListener("loadingdone", f);
    return () => document.fonts?.removeEventListener("loadingdone", f);
  }, []);
  const host = document.querySelector(".top");
  const ref = useRef<HTMLDivElement>(null);
  useScrollHint(ref, !!host);   // 휴대폰에서 칩 줄이 넘치면 '더 있음' 표시
  if (!host) return null;
  const C = yn?.CHIP, S = yn?.S;
  const wn = S?.work?.n ?? "";
  return createPortal(
    <div className="chips" ref={ref}>
      {S?.bon && <button className="chip bud on2" id="cBud" onClick={() => { call("setTab", "bud"); call("budSheet"); }}>{C?.bud ?? "내 예산 -"}</button>}
      {!!S?.fdn && <button className="chip fdc" id="cFound" onClick={() => call("findClear")} aria-label={`찾은 ${S.fdn}곳 표시 지우기`}>찾은 {S.fdn}곳 <b>✕</b></button>}
      <button className={`chip wk${S?.work ? " set" : ""}`} id="cWork" onClick={() => call("workSheet")} title={S?.work ? `직장: ${wn} (출퇴근 시간 계산에 씀)` : "직장 위치(출퇴근 시간 계산에 씀)"}>{S?.work ? `직장 ${wn.length > 9 ? wn.slice(0, 8) + "…" : wn}` : "직장 설정"}</button>
      <button className="chip on" id="cSize" onClick={() => call("cycleSize")}>{yn ? yn.SIZES.find((x) => x[0] === mapSize(yn.S))![1] : "84㎡형"}</button>
      <button className={`chip${S?.layer === "grade" ? " on" : ""}`} id="cGrade" onClick={() => call("setGrade")}>급지</button>
      <button className="chip apl-c" id="cApl" onClick={() => call("aplSheet")}>{C?.apl ?? "청약"}</button>
    </div>,
    host,
  );
}
