// 급지 흐름 모드 켜고 끄기(작은 부분만 첫 화면에 둠). 지도 그림·판은 켤 때 받는 FlowPanel.tsx·flowLayer.ts가 맡음
// - 켜면: 열린 시트·메뉴를 닫고, 앱이 지도 위에 그린 것(단지·가격표·구역 등)을 CSS(#app.flow)로 숨기고 다시 그리기를 멈춤(app.ts flowHold)
// - 끄면: 숨긴 것을 그대로 보이고 지금 화면으로 다시 그림. ✕·Esc·버튼·휴대폰 뒤로 가기로 끔
// - 뒤로 가기: 켤 때 기록 한 칸(yf 표시)을 더함. 이 칸을 떠나면 끄고, 다음 기록으로 다시 이 칸에 오면 켬
//   (앱 기록 칸 번호 nav를 함께 적어, 앱이 이 칸 위에 새 칸을 쌓으며 yf를 베껴도 구별됨)
import { call } from "../bridge";

let on = false, hooked = false;
const FID = Math.random().toString(36).slice(2);
const isMark = (st: any) => !!st && st.yf === FID && st.yfn === st.nav;
export const flowIsOn = () => on;

function set(v: boolean) {
  on = v;
  document.getElementById("app")?.classList.toggle("flow", v);
  call("flowHold", v);
  dispatchEvent(new CustomEvent("yn:flow", { detail: v }));
}
/** 켜기. fromHistory = 브라우저 기록 이동(뒤로·다음)으로 이 칸에 왔을 때(기록을 더하지 않고, 시트는 앱 기록이 이미 맞춤) */
export function flowEnter(fromHistory = false) {
  if (on) return;
  hook();
  if (!fromHistory && document.getElementById("sheet")?.className) call("hideSheet");
  call("closePop");
  set(true);
  // 레이어 판 등을 열어 꺼진 뒤 같은 칸에서 다시 켜면 이미 표시된 칸이므로 더하지 않음(겹치면 ✕·뒤로 가기를 두 번 눌러야 꺼짐)
  if (!fromHistory && !isMark(history.state)) { const st = history.state || {}; history.pushState({ ...st, yf: FID, yfn: st.nav }, "", location.href); }
}
/** 끄기. back = 켤 때 더한 기록 칸을 되돌림(✕·Esc·버튼). 다른 화면을 열어 꺼질 때는 기록을 건드리지 않음 */
export function flowExit(back = true) {
  if (!on) return;
  set(false);
  if (back && isMark(history.state)) history.back();
}
export const flowToggle = () => (on ? flowExit() : flowEnter());

// 처음 켤 때 한 번만 붙임 → 앱(app.ts)의 뒤로 가기 처리보다 늦게 불려, 앱이 시트·지도 위치를 먼저 맞춘 뒤 켜고 끔
function hook() {
  if (hooked) return;
  hooked = true;
  addEventListener("popstate", (e) => { const y = isMark(e.state); if (y && !on) flowEnter(true); else if (!y && on) flowExit(false); });
  addEventListener("yn:sheet", () => flowExit(false));
  addEventListener("yn:pop", (e) => { if ((e as CustomEvent).detail) flowExit(false); });
  addEventListener("keydown", (e) => {
    const t = e.target as HTMLInputElement | null, typing = !!t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !/^(range|checkbox|radio|button)$/.test(t.type)));
    if (on && e.key === "Escape" && !e.defaultPrevented && !typing && !document.querySelector(".aic")) { e.preventDefault(); flowExit(); }
  });
}
