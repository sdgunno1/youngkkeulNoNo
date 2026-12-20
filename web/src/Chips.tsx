// 위쪽 칩: 내 예산 · 면적 · 급지 · 청약 (.top 맨 끝에 붙음)
import { createPortal } from "react-dom";
import { call, useYN } from "./bridge";

export function Chips() {
  const yn = useYN();
  const host = document.querySelector(".top");
  if (!host) return null;
  const C = yn?.CHIP, S = yn?.S;
  return createPortal(
    <div className="chips">
      <button className={`chip bud${C?.on2 ? " on2" : ""}`} id="cBud" onClick={() => { call("setTab", "bud"); call("budSheet"); }}>{C?.bud ?? "내 예산 -"}</button>
      <button className="chip on" id="cSize" onClick={() => call("cycleSize")}>{yn ? yn.SIZES.find((x) => x[0] === yn.S.size)![1] : "84㎡형"}</button>
      <button className={`chip${S?.layer === "grade" ? " on" : ""}`} id="cGrade" onClick={() => call("setGrade")}>급지</button>
      <button className="chip apl-c" id="cApl" onClick={() => call("aplSheet")}>{C?.apl ?? "청약"}</button>
    </div>,
    host,
  );
}
