// AI 대화에서 비교할 관심단지 고르기(5곳 이상 담았을 때, 2~4곳까지). 비교표는 대화의 단지 비교와 같음
import { useState } from "react";
import type { AptRef } from "./map/aptName";

/** 먼저 보여 줄 이름 수 */
const N = 10;
export function FavPick({ as, busy, onGo }: { as: AptRef[]; busy: boolean; onGo: (as: AptRef[]) => void }) {
  const [on, setOn] = useState<number[]>([]);
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="aact" role="group" aria-label="비교할 단지 고르기">
        {(all ? as : as.slice(0, N)).map((a) => {
          const x = on.includes(a.i);
          return <button key={a.i} className={`qb${x ? " on" : ""}`} aria-pressed={x} disabled={busy || (!x && on.length >= 4)} onClick={() => setOn((o) => (x ? o.filter((i) => i !== a.i) : [...o, a.i]))}>{a.n}</button>;
        })}
        {!all && as.length > N && <button className="qb" onClick={() => setAll(true)}>{as.length - N}곳 더 보기</button>}
      </div>
      <div className="aact"><button className="qb" disabled={busy || on.length < 2} onClick={() => onGo(as.filter((a) => on.includes(a.i)))}>{on.length < 2 ? "비교하기" : `${on.length}곳 비교하기`}</button></div>
    </>
  );
}
