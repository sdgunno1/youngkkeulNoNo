// 작은 도구 함수(숫자 표시·거리·자료 받기)
import type { Pair } from "../bridge";

export const $ = (s: string) => document.querySelector(s) as any;
export const $$ = (s: string) => document.querySelectorAll(s) as NodeListOf<any>;
// 공공·외부 자료 글자(가게 이름 등)는 지도 이름표에 HTML로 들어가기도 하므로, 읽을 때 < > 를 전각 ＜ ＞ 로 바꿔
// 태그로 해석되지 않게 한다(보안: 자료에 섞인 스크립트 차단). 꺾쇠가 없는 파일은 그대로 빠르게 읽는다.
const noTag = (_k: string, v: unknown) => (typeof v === "string" && /[<>]/.test(v) ? v.replace(/</g, "＜").replace(/>/g, "＞") : v);
const getT = (u: string) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.text(); });
/** 한 번 끊기면(통신 끊김·서버 오류) 0.4초 뒤 한 번만 다시 받음. 없는 파일(4xx)은 바로 실패.
 *  gate: 글자를 받은 뒤 해석하기 전에 기다릴 차례(큰 파일 여럿이 한꺼번에 와도 한 프레임에 몰리지 않게) */
export const getJ = <T = any>(u: string, gate?: () => Promise<unknown>): Promise<T> =>
  getT(u).catch((e) => { if (/ 4\d\d$/.test(e?.message ?? "")) throw e; return new Promise((r) => setTimeout(r, 400)).then(() => getT(u)); })
    .then((t) => (gate ? gate().then(() => t) : t))
    .then((t) => (/[<>]/.test(t) ? JSON.parse(t, noTag) : JSON.parse(t)));
/** 억 단위 숫자 → "3.65억" */
export const eok = (v: number | null | undefined): string =>
  v == null ? "-" : (v >= 10 ? v.toFixed(1) : v.toFixed(2).replace(/0$/, "")) + "억";
/** 만 원 단위 → "3.65억" */
export const eokM = (m: number | null | undefined): string => (m == null ? "-" : eok(m / 10000));
/** 전용면적 → 면적 묶음 */
export const band = (a: number): string => (a >= 55 && a < 65 ? "59" : a >= 80 && a < 90 ? "84" : a >= 100 ? "L" : "etc");
export const med = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const esc = (t: unknown): string =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** 자료 이름에 글자로 남은 HTML 표기(&amp; &lt; &gt;)를 풂. 꺾쇠는 위 getJ처럼 전각으로 바꿔 지도 이름표에 HTML로 넣어도 태그가 되지 않게 함 */
export const unEnt = (t: string): string => (t.includes("&") ? t.replace(/&lt;/g, "＜").replace(/&gt;/g, "＞").replace(/&amp;/g, "&") : t);
export interface LatLng { lat: number; lng: number }
/** 두 점 사이 직선거리(km) */
export const km = (a: LatLng, b: LatLng): number => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
export const dist = (d: number): string => (d < 1 ? Math.round(d * 1000) + "m" : d.toFixed(1) + "km");
export const next = (arr: Pair[], v: string): Pair => arr[(arr.findIndex((x) => x[0] === v) + 1) % arr.length];
