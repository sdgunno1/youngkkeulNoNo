// '기준일 · 출처' 한 줄: 이 화면 계산에 쓴 규칙 값(map/policy.ts)의 공식 출처·확인일과 확인 못 한 점. 누르면 목록
import { basis, type PKey } from "./map/policy";

/** k: 쓴 규칙 값, d: 기준일(기본 오늘, 청약 단지는 공고일), lab: 앞 글 */
export function Basis({ k, d, lab = "기준일" }: { k: PKey[]; d?: string; lab?: string }) {
  const b = basis(k, d);
  return (
    <details className="more basis">
      <summary>{lab} {b.d} · 출처 {b.src.length}곳{b.verify.length ? ` · 확인 필요 ${b.verify.length}건` : ""}</summary>
      <div className="morein src">
        {b.src.map((s) => <div key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></div>)}
        <div>공식 원문 확인 {b.checked}</div>
        {b.verify.map((v) => <div key={v}>확인 필요: {v}</div>)}
      </div>
    </details>
  );
}
