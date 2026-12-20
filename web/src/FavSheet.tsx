// 관심단지 목록과 단지 비교(시트 안). 값 계산은 기존 코드(favSheet·cmpSheet)가 한다
import { useState } from "react";
import { call } from "./bridge";

export interface FavItem { i: number; li: number; name: string; f: string; p: string }
export interface CmpCell { l: string[]; s?: string }
export interface Cmp {
  size: string; names: string[]; colors: string[];
  chart: { W: number; H: number; pl: number; hi: [number, string]; lo: [number, string]; lines: [number, number][][]; xl: [number, string][] } | null;
  rows: { t: string; c: CmpCell[] }[];
}

const Close = () => <button onClick={() => call("hideSheet")}>✕</button>;

export function FavSheet({ list }: { list: FavItem[] }) {
  const [pick, setPick] = useState<number[]>([]);
  const tog = (i: number, on: boolean) => setPick((p) => (on ? [...p, i] : p.filter((x) => x !== i)));
  return (
    <>
      <div className="sh"><h2>관심단지</h2><div className="meta">이 기기에만 저장돼요</div><div className="act"><Close /></div></div>
      <div className="sec" style={{ borderTop: 0 }}>
        {list.length ? (
          <>
            <div className="list cmpl">
              {list.map((a) => (
                <div key={a.i}>
                  <label><input type="checkbox" className="cmpk" value={a.i} onChange={(e) => tog(a.i, e.target.checked)} /></label>
                  <span onClick={() => call("goApt", a.i, a.li)} style={{ flex: 1 }}>{a.name} <small style={{ color: "#888" }}>{a.f}</small></span>
                  <span>{a.p}</span>
                </div>
              ))}
            </div>
            {/* 고른 순서가 아니라 목록 순서대로(예전과 같음) */}
            <button className="btn g" style={{ width: "100%", border: 0, cursor: "pointer" }}
              onClick={() => call("cmpSheet", list.map((a) => a.i).filter((i) => pick.includes(i)))}>고른 단지 비교 (2~4곳)</button>
          </>
        ) : (
          <div className="src">단지 화면에서 ☆를 누르면 여기 모여요. 2~3곳을 모아 비교해 보세요.</div>
        )}
      </div>
    </>
  );
}

function CmpChart({ c, colors }: { c: NonNullable<Cmp["chart"]>; colors: string[] }) {
  const t = { fontSize: 9, fill: "#888" };
  return (
    <svg viewBox={`0 0 ${c.W} ${c.H}`} width="100%">
      <text x={c.pl - 3} y={c.hi[0]} {...t} textAnchor="end">{c.hi[1]}</text>
      <text x={c.pl - 3} y={c.lo[0]} {...t} textAnchor="end">{c.lo[1]}</text>
      {c.lines.map((p, j) => (
        <g key={j}>
          <polyline fill="none" stroke={colors[j]} strokeWidth={2.2} points={p.map(([x, y]) => `${x},${y}`).join(" ")} />
          {p.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={2.5} fill={colors[j]} />)}
        </g>
      ))}
      {c.xl.map(([x, s]) => <text key={s} x={x} y={c.H - 3} {...t}>{s}</text>)}
    </svg>
  );
}

const Cell = ({ c }: { c: CmpCell }) => (
  <td>{c.l.map((x, k) => <span key={k}>{k > 0 && <br />}{x}</span>)}{c.s != null && <><br /><small>{c.s}</small></>}</td>
);

export function CmpSheet({ d }: { d: Cmp }) {
  return (
    <>
      <div className="sh">
        <h2>단지 비교</h2><div className="meta">{d.size} 기준 · 그래프는 3개월 묶음 중위가</div>
        <div className="act"><button onClick={() => call("favSheet")}>←</button><Close /></div>
      </div>
      <div className="sec" style={{ borderTop: 0 }}>
        <div className="lg">{d.names.map((n, j) => <span key={j}><i style={{ background: d.colors[j] }} />{n}</span>)}</div>
        {d.chart && <CmpChart c={d.chart} colors={d.colors} />}
        <div style={{ overflowX: "auto" }}>
          <table className="tr cmp"><tbody>
            <tr><th />{d.names.map((n, j) => <th key={j} style={{ color: d.colors[j] }}>{n}</th>)}</tr>
            {d.rows.map((r) => <tr key={r.t}><td>{r.t}</td>{r.c.map((c, j) => <Cell key={j} c={c} />)}</tr>)}
          </tbody></table>
        </div>
        <div className="src">국토교통부 매매·전월세 실거래, 공동주택관리정보. 거리는 직선, 출퇴근은 지하철 기준 추정. 가격 전망 없음.</div>
      </div>
    </>
  );
}
