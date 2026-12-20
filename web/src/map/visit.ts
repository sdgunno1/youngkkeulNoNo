// 방문 수 세기: 공개 사이트에서 브라우저당 하루 1번. 관리자 브라우저·자동 확인용(헤드리스) 브라우저는 세지 않음
import { FBON, fbPost } from "../feedback";

export function visitPing() {
  if (!FBON || location.hostname !== "sdgunno1.github.io" || /Headless/.test(navigator.userAgent) || navigator.webdriver) return;
  const d = new Date().toISOString().slice(0, 10);
  try { if (localStorage.ynAdmin === "1" || localStorage.ynVd === d) return; localStorage.ynVd = d; } catch (e) { /* 저장 못 하면 그냥 셈 */ }
  setTimeout(() => fbPost({ t: "visit" }).catch(() => {}), 3000);
}
