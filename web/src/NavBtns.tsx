// 휴대폰 화면 왼쪽 아래 뒤로·앞으로 버튼(PC는 브라우저 버튼을 쓰므로 숨김)
// 기록은 지도 코드(map/app.ts의 navRec·navGo)가 갖고, 여기서는 "yn:nav" 신호로 누를 수 있는지만 받는다
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { call } from "./bridge";

const Chev = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export function NavBtns() {
  const [st, set] = useState({ back: false, fwd: false });
  useEffect(() => {
    const on = (e: Event) => set((e as CustomEvent<{ back: boolean; fwd: boolean }>).detail);
    addEventListener("yn:nav", on);
    return () => removeEventListener("yn:nav", on);
  }, []);
  const host = document.getElementById("app");
  if (!host || (!st.back && !st.fwd)) return null;
  return createPortal(
    <div className="navb">
      <button aria-label="뒤로 가기" disabled={!st.back} onClick={() => call("navBack")}><Chev d="M15 5l-7 7 7 7" /></button>
      <button aria-label="앞으로 가기" disabled={!st.fwd} onClick={() => call("navFwd")}><Chev d="M9 5l7 7-7 7" /></button>
    </div>,
    host,
  );
}
