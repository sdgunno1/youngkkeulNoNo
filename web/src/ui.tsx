// 시트 머리(제목·설명·닫기 버튼) — 여러 화면이 같이 씀
import type { ReactNode } from "react";
import { call } from "./bridge";

export const Close = () => <button onClick={() => call("hideSheet")}>✕</button>;
export function Head({ t, m, extra }: { t: ReactNode; m?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="sh">
      <h2>{t}</h2>
      {m != null && <div className="meta">{m}</div>}
      <div className="act">{extra}<Close /></div>
    </div>
  );
}
