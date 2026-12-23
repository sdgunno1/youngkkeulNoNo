// 처음 온 사람에게 한 번만 보이는 작은 안내: ① 예산 입력 → ② 직장 입력 → ③ 추천 보기
// - 지도를 막지 않게 왼쪽 아래 작은 상자(시트가 열리면 CSS로 숨김)
// - '다음에'·✕ 를 누르거나 ③ 추천 보기를 누르면 끝(localStorage "ynOnb"=1), 다시 안 보임
// - ①·②는 이미 해 둔 상태(예산 켬·직장 있음)면 체크 표시
import { createPortal } from "react-dom";
import { useState } from "react";
import { call, useYN } from "./bridge";

const KEY = "ynOnb";

export function Onboard() {
  const yn = useYN();
  const [gone, setGone] = useState(() => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } });
  const host = document.getElementById("app");
  if (gone || !host || !yn) return null;
  const end = () => { try { localStorage.setItem(KEY, "1"); } catch { /* 저장 못 해도 이번엔 닫음 */ } setGone(true); };
  const S = yn.S;
  const steps: { t: string; done: boolean; go: () => void }[] = [
    { t: "예산 입력", done: !!S.bon, go: () => { call("setTab", "bud"); call("budSheet"); } },
    { t: "직장 입력", done: !!S.work, go: () => call("workSheet") },
    { t: "추천 보기", done: false, go: () => { end(); call("rankSheet", "onb"); } },
  ];
  return createPortal(
    <div className="onb" role="dialog" aria-label="처음 쓰는 방법">
      <div className="onb-h"><b>3단계로 내 집 찾기</b><button className="onb-x" onClick={end} aria-label="안내 닫기">✕</button></div>
      <ol>
        {steps.map((s, i) => (
          <li key={s.t}>
            <button className={s.done ? "done" : ""} onClick={s.go}>
              <i>{s.done ? "✓" : i + 1}</i>{s.t}
            </button>
            {i < 2 && <span className="onb-ar" aria-hidden="true">›</span>}
          </li>
        ))}
      </ol>
      <button className="onb-later" onClick={end}>다음에</button>
    </div>,
    host,
  );
}
