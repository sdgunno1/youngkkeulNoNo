// 작은 도구 함수(숫자 표시·거리·자료 받기)
import type { Pair } from "../bridge";

export const $ = (s: string) => document.querySelector(s) as any;
export const $$ = (s: string) => document.querySelectorAll(s) as NodeListOf<any>;
export const getJ = <T = any>(u: string): Promise<T> =>
  fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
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
export interface LatLng { lat: number; lng: number }
/** 두 점 사이 직선거리(km) */
export const km = (a: LatLng, b: LatLng): number => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
export const dist = (d: number): string => (d < 1 ? Math.round(d * 1000) + "m" : d.toFixed(1) + "km");
export const next = (arr: Pair[], v: string): Pair => arr[(arr.findIndex((x) => x[0] === v) + 1) % arr.length];
