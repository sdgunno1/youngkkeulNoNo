// 지도 코드(map/)와 React 부품을 잇는 통로
// - 지도 코드는 window.YN 에 상태(S)·지도(map)·상수를 올려 두고, "yn:ready" "yn:pop" "yn:state" "yn:tab" "yn:sheet" 신호를 보낸다
// - 지도 코드의 함수는 register()로 등록되고, React는 call("이름", 인자)로 부른다
import { useEffect, useReducer, useState } from "react";
import type { State } from "./map/state";

export type Pair = [string, string];
type Fn = (...a: any[]) => unknown;
export interface YN {
  S: State;
  map: any;
  SIZES: Pair[];
  AGES: Pair[];
  PC: Record<string, [string, string]>;
  SCH_DT: string;
  prTxt: () => string;
  CHIP: { bud: string; on2: boolean; apl: string; news: number };
  /** 전역 번호 → 단지(불러온 것만) */
  AP: Record<number, any>;
  /** 등록된 지도 함수(점검·자동 확인용) */
  fn: Record<string, Fn>;
}
declare global {
  interface Window {
    YN?: YN;
  }
}

/** 시트 목록 화면의 '뒤로 오면 되살릴 값'(목록 결과·고른 칸 등).
 *  cur: 지금 시트가 useNavState로 쓰는 값(지도 코드 navSave가 떠나기 직전에 기록 칸에 베껴 둠)
 *  back: 뒤로·앞으로로 그 칸에 돌아왔을 때 시트가 처음 그릴 때 쓸 값(Sheet.tsx가 넣고, 그리기가 끝나면 비움) */
export const sheetMem: { cur: Record<string, unknown>; back: Record<string, unknown> | null } = { cur: {}, back: null };

/** 지도 코드가 등록한 함수들 */
export const API: Record<string, Fn> = {};
export const register = (f: Record<string, Fn>) => { Object.assign(API, f); };

export const call = (name: string, ...args: unknown[]) => {
  const f = API[name];
  if (typeof f === "function") return f(...args);
  console.warn("등록되지 않은 함수:", name);
};

/** 지도 코드가 준비되면 YN을 돌려주고, 상태가 바뀔 때마다 다시 그린다 */
export function useYN(): YN | undefined {
  const [yn, setYn] = useState<YN | undefined>(window.YN);
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const ready = () => setYn(window.YN);
    addEventListener("yn:ready", ready);
    addEventListener("yn:state", force);
    addEventListener("yn:pop", force);
    return () => {
      removeEventListener("yn:ready", ready);
      removeEventListener("yn:state", force);
      removeEventListener("yn:pop", force);
    };
  }, []);
  return yn;
}

/** 열린 오른쪽 메뉴 이름(filter·near·policy·hide 또는 null) */
export function usePop(): string | null {
  const [k, setK] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setK((e as CustomEvent<string | null>).detail);
    addEventListener("yn:pop", on);
    return () => removeEventListener("yn:pop", on);
  }, []);
  return k;
}
