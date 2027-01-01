// 화면 상태(S)와 상수. React 부품도 window.YN.S로 같은 객체를 본다
import type { Pair } from "../bridge";
import type { LType } from "./policy";

export interface Work { n: string; lat: number; lng: number }
export interface State {
  poi: Set<string>; zone: boolean; aca: boolean; hh: number; cm: number; apl: boolean; pmin: number; pmax: number; nmin: number;
  near: Record<string, boolean>; pol: Record<string, boolean>; hide: Record<string, boolean>;
  job: boolean; sub: boolean; size: string;
  /** 찾은 면적: 찾기 결과를 지도에 표시한 동안만 size 대신 씀(빈 값이면 size) */ szx: string; /** 지도에 표시한 찾은 단지 수 */ fdn: number; age: string; fit: boolean;
  /** 동네 1위(같은 동 ㎡당 실거래 중위가 1위) 단지만 보기 */ lead: boolean; layer: string; /** 배경지도 */ base: string; dev: boolean; sel: number | null; work: Work | null;
  /** 내 예산(localStorage "ynBud") */
  bon: boolean; inc: number; cash: number; first: boolean; hm: number; dual: boolean; nw: boolean; bb: boolean; k2: boolean;
  /** 매달 갚을 수 있는 돈(만 원, 0 = 안 씀) · 대출 금리(%) · 기간(년) · 이사·기타 비용(만 원) · 매달 저축액(만 원) · 목표 집값(억, 0 = 없음) */
  mpay: number; rate: number; yrs: number; etc: number; save: number; goal: number;
  /** 대출 금리 유형(스트레스 DSR 유형별 적용비율, policy.ts stressType) */ ltype: LType;
  fav: Set<string>;
}
const ls = <T,>(k: string, d: T): T => JSON.parse(localStorage.getItem(k) || "null") ?? d;
/** 내 예산 처음 값(저장본이 없을 때·내 예산 초기화) */
export const BUD0: Pick<State, (typeof BUD_KEYS)[number]> = { bon: false, inc: 6000, cash: 1.5, first: false, hm: 3, dual: false, nw: false, bb: false, k2: false, mpay: 0, rate: 4, yrs: 30, etc: 0, save: 0, goal: 0, ltype: "var" };

export const S: State = {
  poi: new Set(JSON.parse(localStorage.ynPoi || "[]")), zone: localStorage.ynZone === "1", aca: false, hh: 0, cm: 0, apl: true, pmin: 0, pmax: 40, nmin: 0,
  near: {}, pol: {}, hide: {}, job: false, sub: true, size: "84", szx: "", fdn: 0, age: "0", fit: false, lead: false, layer: "price", base: "map", dev: false, sel: null,
  work: ls<Work | null>("ynWork", null),
  ...Object.assign({ ...BUD0 }, ls("ynBud", {})),
  fav: new Set(JSON.parse(localStorage.getItem("ynFav2") || "[]")),
};
/** 위쪽 칩(React Chips)에 보일 글자 */
/** localStorage "ynBud"에 저장할 칸(예전 저장본에 없는 칸은 위 기본값) */
export const BUD_KEYS = ["bon", "inc", "cash", "first", "hm", "dual", "nw", "bb", "k2", "mpay", "rate", "yrs", "etc", "save", "goal", "ltype"] as const;
export const CHIP = { bud: "내 예산 -", on2: false, apl: "청약", news: 0 };
/** 지도에 지금 보이는 면적대 */
export const mapSize = (s: Pick<State, "size" | "szx">) => s.szx || s.size;
export const SIZES: Pair[] = [["84", "84㎡형"], ["59", "59㎡형"], ["L", "대형"], ["all", "전체 면적"]];
export const AGES: Pair[] = [["0", "전체"], ["5", "5년 이내"], ["10", "10년 이내"], ["20", "20년 이내"], ["99", "20년 넘음"]];
/** 생활시설 종류: [지도 표시 글자, 이름] */
export const PC: Record<string, [string, string]> = { cv: ["편", "편의점"], mt: ["슈", "슈퍼마켓"], cf: ["카", "카페"], ph: ["약", "약국"], hp: ["병", "병원"], cl: ["의", "내과·소아과"] };
export const PG: Record<string, string> = { cv: "cv", mt: "mt", cf: "cf", ph: "ph", hp: "hp", cl: "hp" };
export const SCH_DT = "__SCHDT__";
/** React 부품에 "상태 바뀜"을 알림 */
export const railState = () => { dispatchEvent(new Event("yn:state")); };
export const prTxt = () => (S.pmin === 0 && S.pmax >= 40 ? "전체" : `${S.pmin}억~${S.pmax >= 40 ? "" : S.pmax + "억"}`);
