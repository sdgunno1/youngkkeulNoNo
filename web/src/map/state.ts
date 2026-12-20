// 화면 상태(S)와 상수. React 부품도 window.YN.S로 같은 객체를 본다
import type { Pair } from "../bridge";

export interface Work { n: string; lat: number; lng: number }
export interface State {
  poi: Set<string>; zone: boolean; aca: boolean; hh: number; cm: number; apl: boolean; pmin: number; pmax: number; nmin: number;
  near: Record<string, boolean>; pol: Record<string, boolean>; hide: Record<string, boolean>;
  job: boolean; sub: boolean; size: string; age: string; fit: boolean; layer: string; dev: boolean; sel: number | null; work: Work | null;
  /** 내 예산(localStorage "ynBud") */
  bon: boolean; inc: number; cash: number; first: boolean; hm: number; dual: boolean; nw: boolean; bb: boolean; k2: boolean;
  fav: Set<string>;
}
const ls = <T,>(k: string, d: T): T => JSON.parse(localStorage.getItem(k) || "null") ?? d;

export const S: State = {
  poi: new Set(JSON.parse(localStorage.ynPoi || "[]")), zone: localStorage.ynZone === "1", aca: false, hh: 0, cm: 0, apl: true, pmin: 0, pmax: 40, nmin: 0,
  near: {}, pol: {}, hide: {}, job: false, sub: true, size: "84", age: "0", fit: false, layer: "price", dev: false, sel: null,
  work: ls<Work | null>("ynWork", null),
  ...Object.assign({ bon: false, inc: 6000, cash: 1.5, first: false, hm: 3, dual: false, nw: false, bb: false, k2: false }, ls("ynBud", {})),
  fav: new Set(JSON.parse(localStorage.getItem("ynFav2") || "[]")),
};
/** 위쪽 칩(React Chips)에 보일 글자 */
export const CHIP = { bud: "내 예산 -", on2: false, apl: "청약" };
export const SIZES: Pair[] = [["84", "84㎡형"], ["59", "59㎡형"], ["L", "대형"], ["all", "전체 면적"]];
export const AGES: Pair[] = [["0", "전체"], ["5", "5년 이내"], ["10", "10년 이내"], ["20", "20년 이내"], ["99", "20년 넘음"]];
/** 생활시설 종류: [아이콘, 이름] */
export const PC: Record<string, [string, string]> = { cv: ["🏪", "편의점"], mt: ["🛒", "슈퍼마켓"], cf: ["☕", "카페"], ph: ["💊", "약국"], hp: ["🏥", "병원"], cl: ["🩺", "내과·소아과"] };
export const PG: Record<string, string> = { cv: "cv", mt: "mt", cf: "cf", ph: "ph", hp: "hp", cl: "hp" };
export const SCH_DT = "__SCHDT__";
/** React 부품에 "상태 바뀜"을 알림 */
export const railState = () => { dispatchEvent(new Event("yn:state")); };
export const prTxt = () => (S.pmin === 0 && S.pmax >= 40 ? "전체" : `${S.pmin}억~${S.pmax >= 40 ? "" : S.pmax + "억"}`);
