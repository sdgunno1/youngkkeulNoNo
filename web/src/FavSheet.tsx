// 관심단지 목록과 단지 비교(시트 안). 값 계산은 기존 코드(favSheet·cmpSheet)가, 비교 그래프의 기간·자리는 map/cmpHist.ts가 한다
import { useEffect, useMemo, useRef, useState } from "react";
import { call } from "./bridge";
import { useNavState } from "./navMem";
import { NewsBox, type NewsV } from "./AptSheet";
import { useMemos } from "./Memo";
import { geo, histLines, picks, qAt, qName, spans, type CmpQ, type QP } from "./map/cmpHist";
import { eokM } from "./map/util";
import { Icon } from "./viz";

export interface FavItem { i: number; li: number; key: string; name: string; f: string; p: string; /** 대표가의 전용면적 */ ar: number | null; news: NewsV | null }
export interface CmpCell { l: string[]; s?: string }
export interface Cmp {
  size: string; names: string[]; colors: string[];
  chart: CmpQ;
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
                    <button className="fdel" onClick={() => call("favDrop", a.key)} aria-label={`${a.name} 삭제`} title="관심단지에서 삭제"><Icon n="trash" s={18} /></button>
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

const LOAD = "과거 자료를 불러오는 중…", FAIL = "과거 자료를 불러오지 못해 최근 3년만 보여요";
/** 비교 그래프: 처음엔 3년. 단추·마우스 휠(아래로 = 길게)·방향키(← 길게, → 짧게)로 기간을 바꾸고, 올리거나 누른 분기의 값을 아래 한 줄에 보여 줌 */
/** now3(단지 상세): 3년은 거래 하나하나를 찍은 이 그림으로, 더 긴 기간만 분기 중위가 선으로. 상세 화면은 길게 스크롤하므로 휠·방향키는 쓰지 않음 */
export function CmpChart({ h, names, colors, now3 }: { h: CmpQ; names: string[]; colors: string[]; now3?: string }) {
  const now = useMemo(() => h.as.map((a) => a.r), [h]);
  const [old, setOld] = useState<QP[][] | null>(null), [bad, setBad] = useState(false), [at, setAt] = useState<number | null>(null);
  const [lv, setLv] = useNavState(now3 != null ? "aptSpan" : "cmpSpan", 0);
  useEffect(() => {
    let off = false;
    histLines(h).then((x) => { if (!off) setOld(x); }, () => { if (!off) setBad(true); });
    return () => { off = true; };
  }, [h]);
  const lines = old ?? now, sp = useMemo(() => (old ? spans(old, h.q1) : [12]), [old, h]), i = Math.min(lv, sp.length - 1);
  const g = useMemo(() => geo(lines, h.q1, sp[i]), [lines, h, sp, i]), ref = useRef<SVGSVGElement>(null), one = now3 != null, pts = one && i === 0;
  /** 한 단계 길게(1)·짧게(-1). 더 갈 데가 없으면 false */
  const step = (d: number): boolean => { const j = i + d; if (j < 0 || j >= sp.length) return false; setLv(j); return true; };
  const go = useRef(step), can = useRef((_: number): boolean => false); go.current = step; can.current = (d: number) => i + d >= 0 && i + d < sp.length;
  useEffect(() => {
    if (one) return;
    const el = ref.current;
    let sum = 0, t = 0;
    // 끝 단계에서는 막지 않아서 화면이 그대로 스크롤됨
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const n = performance.now();
      if (n - t > 250 || sum * e.deltaY < 0) sum = 0;
      t = n; sum += e.deltaMode ? e.deltaY * 40 : e.deltaY;
      const d = sum > 0 ? 1 : -1;
      if (!can.current(d)) { sum = 0; return; }
      e.preventDefault();
      if (Math.abs(sum) >= 50) { go.current(d); sum = 0; }
    };
    const key = (e: KeyboardEvent) => {
      const d = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0, a = document.activeElement as HTMLElement | null;
      if (!d || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable))) return;
      go.current(d); e.preventDefault(); e.stopPropagation();
    };
    el?.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", key, true);
    return () => { el?.removeEventListener("wheel", wheel); removeEventListener("keydown", key, true); };
  }, [!g, one]);
  if (!g && !one) return <div className="cap">최근 3년 거래가 없어요{!old && !bad && ` · ${LOAD}`}</div>;
  const P = picks(sp);
  const span = P.length > 0 && (
    <div className="cspan" role="group" aria-label="그래프 기간">
      <span>{i === sp.length - 1 ? `${qName(h.q1 - sp[i]).slice(0, 5)}부터` : `최근 ${sp[i] / 4}년`}</span>
      {P.map(([j, s]) => <button key={j} className={j === i ? "on" : ""} aria-pressed={j === i} onClick={() => setLv(j)}>{s}</button>)}
    </div>
  );
  if (pts || !g) return (
    <div className="cmpc one">
      {span || (!old && !bad && <div className="cspan" />)}
      {now3 ? <div dangerouslySetInnerHTML={{ __html: now3 }} /> : <div className="cap">최근 3년 거래가 없어요</div>}
      {bad && <div className="src">{FAIL}</div>}
    </div>
  );
  const t = { fontSize: one ? 10 : 9, fill: one ? "#6b7280" : "#888" }, many = sp[i] > 24, q = at != null && at >= g.q0 && at <= g.q1 ? at : null, qx = q != null ? g.pl + ((g.W - g.pl - g.pr) * (q - g.q0)) / (g.q1 - g.q0) : 0;
  const move = (e: { clientX: number; currentTarget: SVGSVGElement }) => { const r = e.currentTarget.getBoundingClientRect(); setAt(qAt(g, ((e.clientX - r.left) * g.W) / r.width)); };
  return (
    <div className="cmpc">
      {span}
      <svg ref={ref} viewBox={`0 0 ${g.W} ${g.H}`} width="100%" role="img" aria-label={`${qName(g.q0)}부터 ${qName(g.q1)}까지 매매 중위가`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }}>
        <rect width={g.W} height={g.H} fill="transparent" />
        {g.xl.map(([x, s]) => <g key={s}><line x1={x} x2={x} y1={6} y2={g.H - 14} stroke="#e8e4da" strokeWidth={0.7} /><text x={x} y={g.H - 3} {...t} textAnchor="middle">{s}</text></g>)}
        <text x={g.pl - 3} y={g.hi[0] + 3} {...t} textAnchor="end">{eokM(g.hi[1])}</text>
        {g.lo[1] !== g.hi[1] && <text x={g.pl - 3} y={g.lo[0] + 3} {...t} textAnchor="end">{eokM(g.lo[1])}</text>}
        {q != null && <line x1={qx} x2={qx} y1={6} y2={g.H - 14} stroke="#888" strokeWidth={0.8} strokeDasharray="3 2" />}
        {g.lines.map((p, j) => (
          <g key={j}>
            <polyline fill="none" stroke={colors[j]} strokeWidth={many ? 1.6 : 2.2} strokeLinejoin="round" points={p.map(([x, y]) => `${x},${y}`).join(" ")} />
            {p.map(([x, y, k]) => (!many || p.length < 2 || k === q) && <circle key={k} cx={x} cy={y} r={k === q ? 3.4 : 2.5} fill={colors[j]} stroke={k === q ? "#fff" : "none"} />)}
          </g>
        ))}
      </svg>
      <div className="cat" aria-live="polite">
        {q != null
          ? <><b>{qName(q)}</b>{g.lines.map((p, j) => { const v = p.find((x) => x[2] === q); return <span key={j}><i style={{ background: colors[j] }} />{names[j]} {v ? eokM(v[3]) : "거래 없음"}</span>; })}</>
          : <span>{one && `${names[0]} 분기별 중위가(직거래 제외) · `}{qName(g.q0)}~{qName(g.q1)}{bad ? ` · ${FAIL}` : !old ? ` · ${LOAD}` : ""}</span>}
      </div>
    </div>
  );
}

const Cell = ({ c }: { c: CmpCell }) => (
  <td>{c.l.map((x, k) => <span key={k}>{k > 0 && <br />}{x}</span>)}{c.s != null && <><br /><small>{c.s}</small></>}</td>
);

export function CmpSheet({ d }: { d: Cmp }) {
  return (
    <>
      <div className="sh">
        <h2>단지 비교</h2><div className="meta">{d.size} 기준 · 그래프는 3개월 묶음 중위가(직거래 제외)</div>
        <div className="act"><Close /></div>
      </div>
      <div className="sec" style={{ borderTop: 0 }}>
        <div className="lg">{d.names.map((n, j) => <span key={j}><i style={{ background: d.colors[j] }} />{n}</span>)}</div>
        <CmpChart h={d.chart} names={d.names} colors={d.colors} />
        <div style={{ overflowX: "auto" }}>
          <table className="tr cmp"><tbody>
            <tr><th />{d.names.map((n, j) => <th key={j} style={{ color: d.colors[j] }}>{n}</th>)}</tr>
            {d.rows.map((r) => <tr key={r.t}><td>{r.t}</td>{r.c.map((c, j) => <Cell key={j} c={c} />)}</tr>)}
          </tbody></table>
        </div>
        <div className="cap">그래프 기간은 단추, 마우스 휠, ← → 키로 바꿔요 · ‘전체’는 비교하는 단지 모두 거래가 있는 때부터 · 국토교통부 실거래·공동주택관리정보 · 거리는 직선, 출퇴근은 지하철 추정 · 가격 전망 없음</div>
      </div>
    </>
  );
}
