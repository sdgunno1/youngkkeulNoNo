// 시트 머리(제목·설명·닫기 버튼)·초기화 버튼 — 여러 화면이 같이 씀
import { useState, type ReactNode } from "react";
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
/** 초기화: 누르면 무엇을 지우는지 한 줄과 [초기화]·[취소]로 한 번 더 확인(window.confirm 안 씀). 누르는 칸은 휴대폰 44px 이상(lean.css .rsb·.rsq) */
export function ResetBtn({ t = "초기화", what, on }: { t?: string; what: string; on: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <div className="rsrow">
      {ask ? (
        <div className="rsq" role="alertdialog" aria-label={`${t} 확인`}>
          <p>{what}</p>
          <div>
            <button type="button" className="rsy" onClick={() => { setAsk(false); on(); }}>초기화</button>
            <button type="button" className="rsn" autoFocus onClick={() => setAsk(false)}>취소</button>
          </div>
        </div>
      ) : <button type="button" className="rsb" onClick={() => setAsk(true)}>{t}</button>}
    </div>
  );
}
