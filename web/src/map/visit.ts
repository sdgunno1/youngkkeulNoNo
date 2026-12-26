// 방문 수 세기: 공개 사이트에서 브라우저당 하루 1번. 관리자 브라우저·자동 확인용(헤드리스) 브라우저는 세지 않음
import { FBON, fbPost } from "../feedback";
import type { From } from "./link";

const kstDay = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);   // 한국 날짜(UTC+9)
let memCid = "";
/** 남용 막기용 무작위 번호(앱스 스크립트 요청의 c). 앱스 스크립트는 IP를 못 봐서 이것으로 브라우저별 상한·방문 하루 1번을 셈.
 *  한국 날짜가 바뀌면 새로 만들어 여러 날을 이어 볼 수 없게 함. 이 기기 localStorage("ynCid")에만 두고, 스크립트는 해시로만 씀 */
export function clientId(): string {
  const d = kstDay();
  let v = memCid;
  try { v = String(localStorage.ynCid || "") || memCid; } catch (e) { /* 못 읽으면 이 화면 동안의 값 */ }
  if (v.startsWith(d + ".") && /^[0-9a-f]{32}$/.test(v.slice(11))) return v.slice(11);
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  const id = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  memCid = d + "." + id;
  try { localStorage.ynCid = memCid; } catch (e) { /* 저장 못 하면 이 화면 동안만 같은 값 */ }
  return id;
}

/** s: 블로그 글의 링크(blog)나 공유 링크(share)로 왔을 때만 그 표시를 붙임(들어온 주소·리퍼러는 보내지 않음).
 *  오늘 이미 센 브라우저가 링크로 다시 오면 그 표시로 하루 한 번 더 보내고, 전체 수는 앱스 스크립트가 c를 보고 늘리지 않음 */
export function visitPing(s?: From | null) {
  if (!FBON || location.hostname !== "sdgunno1.github.io" || /Headless/.test(navigator.userAgent) || navigator.webdriver) return;
  const d = kstDay();   // 한국 날짜로 하루를 셈
  try {
    if (localStorage.ynAdmin === "1") return;
    const vs = String(localStorage.ynVs || ""), done = vs.startsWith(d) ? vs : d;   // 오늘 센 표시들("2026-12-27.blog.share")
    if (localStorage.ynVd === d && (!s || done.includes("." + s))) return;
    localStorage.ynVd = d;
    if (s) localStorage.ynVs = done + "." + s;
  } catch (e) { /* 저장 못 하면 그냥 셈 */ }
  setTimeout(() => fbPost(s ? { t: "visit", c: clientId(), s } : { t: "visit", c: clientId() }).catch(() => {}), 3000);
}
