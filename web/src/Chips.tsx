// 위쪽 칩: (내 예산 — 켰을 때만) · 직장 · 면적 · 급지 · 청약 (.top 맨 끝에 붙음)
// 내 예산은 하단 '내 예산' 탭이 입구. 예산을 켜면 여기 칩에 최대 집값이 보이고 누르면 예산 화면
import { createPortal } from "react-dom";
import { call, useYN } from "./bridge";

export function Chips() {
  const yn = useYN();
  const host = document.querySelector(".top");
  if (!host) return null;
  const C = yn?.CHIP, S = yn?.S;
  return createPortal(
    <div className="chips">
      {S?.bon && <button className="chip bud on2" id="cBud" onClick={() => { call("setTab", "bud"); call("budSheet"); }}>{C?.bud ?? "내 예산 -"}</button>}
      <button className={`chip wk${S?.work ? " set" : ""}`} id="cWork" onClick={() => call("workSheet")} title="직장 위치(출퇴근 시간 계산에 씀)">{S?.work ? `직장 ${S.work.n.slice(0, 8)}` : "직장 설정"}</button>
      <button className="chip on" id="cSize" onClick={() => call("cycleSize")}>{yn ? yn.SIZES.find((x) => x[0] === yn.S.size)![1] : "84㎡형"}</button>
      <button className={`chip${S?.layer === "grade" ? " on" : ""}`} id="cGrade" onClick={() => call("setGrade")}>급지</button>
      <button className="chip apl-c" id="cApl" onClick={() => call("aplSheet")}>{C?.apl ?? "청약"}</button>
    </div>,
    host,
  );
}
