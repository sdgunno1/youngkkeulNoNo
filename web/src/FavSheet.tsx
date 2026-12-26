// 관심단지 목록과 단지 비교(시트 안). 값 계산은 기존 코드(favSheet·cmpSheet)가 한다
import { call } from "./bridge";
import { useNavState } from "./navMem";
import { NewsBox, type NewsV } from "./AptSheet";
import { useMemos } from "./Memo";

export interface FavItem { i: number; li: number; key: string; name: string; f: string; p: string; /** 대표가의 전용면적 */ ar: number | null; news: NewsV | null }
export interface CmpCell { l: string[]; s?: string }
export interface Cmp {
  size: string; names: string[]; colors: string[];
  chart: { W: number; H: number; pl: number; hi: [number, string]; lo: [number, string]; lines: [number, number][][]; xl: [number, string][] } | null;
  rows: { t: string; c: CmpCell[] }[];
}

const Close = () => <button onClick={() => call("hideSheet")}>✕</button>;

export function FavSheet({ list }: { list: FavItem[] }) {
  // 비교하려고 고른 단지: 단지·비교 화면에 갔다가 뒤로 오면 그대로(navMem.ts)
  const [pick, setPick] = useNavState<number[]>("pick", []);
  const tog = (i: number, on: boolean) => setPick((p) => (on ? [...p, i] : p.filter((x) => x !== i)));
  const memos = useMemos();
  const nNews = list.filter((a) => a.news && (a.news.n || a.news.cx)).length;
  return (
    <>
      <div className="sh"><h2>관심단지</h2><div className="meta">이 기기에만 저장{nNews > 0 && " · 새 실거래 있음"}</div><div className="act"><Close /></div></div>
      <div className="sec" style={{ borderTop: 0 }}>
        {list.length ? (
          <>
            <div className="list cmpl">
              {list.map((a) => (
                <div key={a.i} className={a.news ? "hasnews" : ""}>
                  <div className="fr">
                    <label><input type="checkbox" className="cmpk" value={a.i} checked={pick.includes(a.i)} onChange={(e) => tog(a.i, e.target.checked)} /></label>
                    <span onClick={() => call("goApt", a.i, a.li)} style={{ flex: 1 }}>{a.name} <small style={{ color: "#888" }}>{a.f}</small>
                      {memos[a.key] && <small className="mtag" title="내 임장 메모 있음">메모{memos[a.key].r ? ` ${memos[a.key].r}점` : ""}</small>}
                      {a.news && a.news.n > 0 && <small className="ntag">새 거래 {a.news.n}건</small>}</span>
                    <span style={{ textAlign: "right" }}>{a.p}{a.ar != null && <small style={{ display: "block", color: "#888" }}>{a.ar}㎡</small>}</span>
                  </div>
                  {a.news && <div onClick={() => call("goApt", a.i, a.li)}><NewsBox v={a.news} /></div>}
                </div>
              ))}
            </div>
            {/* 고른 순서가 아니라 목록 순서대로(예전과 같음) */}
            <button className="btn g" style={{ width: "100%", border: 0, cursor: "pointer" }}
              onClick={() => call("cmpSheet", list.map((a) => a.i).filter((i) => pick.includes(i)))}>고른 단지 비교 (2~4곳)</button>
            {nNews > 0 && <button className="btn o" style={{ width: "100%", cursor: "pointer", marginTop: 8 }} onClick={() => call("newsSeenAll")}>새 소식 모두 확인함</button>}
            <div className="cap">새 거래 = 지난번 본 뒤 새로 반영된 실거래(최근 180일 계약, 늦은 신고 포함) · 국토교통부 실거래</div>
          </>
        ) : (
          <div className="cap">단지 화면에서 별 버튼을 누르면 여기 모여요 · 2~4곳을 골라 비교할 수 있어요</div>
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
        <div className="act"><Close /></div>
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
        <div className="cap">국토교통부 실거래·공동주택관리정보 · 거리는 직선, 출퇴근은 지하철 추정 · 가격 전망 없음</div>
      </div>
    </>
  );
}
