// 기존 지도 코드(legacy/app.js)와 React 부품을 잇는 통로
// - 기존 코드는 window.YN 에 상태(S)·지도(map)·상수를 올려 두고, "yn:ready" "yn:pop" "yn:state" 신호를 보낸다
// - 기존 코드의 function 선언(fSize, tPoi 등)은 전역이라 call("이름", 인자)로 부른다
import { useEffect, useReducer, useState } from "react";

export type Pair = [string, string];
export interface YN {
  S: any;
  map: any;
  SIZES: Pair[];
  AGES: Pair[];
  PC: Record<string, [string, string]>;
  SCH_DT: string;
  prTxt: () => string;
  CHIP: { bud: string; on2: boolean; apl: string };
}
declare global {
  interface Window {
    YN?: YN;
  }
}

export const call = (name: string, ...args: unknown[]) => {
  const f = (window as unknown as Record<string, unknown>)[name];
  if (typeof f === "function") return (f as (...a: unknown[]) => unknown)(...args);
};

/** 기존 코드가 준비되면 YN을 돌려주고, 상태가 바뀔 때마다 다시 그린다 */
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
