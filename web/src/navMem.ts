// 목록 → 상세 → 뒤로 가기에서 목록을 그대로 되살리는 작은 도구
// - 시트 목록 화면은 useState 대신 useNavState를 쓰면, 다른 화면으로 넘어갈 때 지도 코드(navSave)가 그 값을 기록 칸에 적어 두고
//   뒤로·앞으로로 돌아오면(navGo) 그 값으로 다시 그린다. 스크롤·펼친 칸(details)·시트 높이는 지도 코드가 따로 되살림
// - 값은 이 창의 메모리에만 둔다(어디에도 보내거나 저장하지 않음)
import { useState } from "react";
import { sheetMem } from "./bridge";

type Setter<T> = (v: T | ((o: T) => T)) => void;

/** useState와 같고, 뒤로 가기로 이 화면에 돌아오면 떠날 때 값으로 시작한다(name은 화면 안에서 겹치지 않게) */
export function useNavState<T>(name: string, init: T | (() => T)): [T, Setter<T>] {
  const [v, set] = useState<T>(() => {
    const b = sheetMem.back;
    if (b && name in b) return b[name] as T;
    return typeof init === "function" ? (init as () => T)() : init;
  });
  sheetMem.cur[name] = v;
  return [v, set];
}
