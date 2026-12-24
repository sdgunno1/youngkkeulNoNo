// 급지 흐름 판(모드를 처음 켤 때 받음): 해 고르기·재생·나이테·작은 범례(누르면 설명)·면책 한 줄. 지도 그림은 map/flowLayer.ts
// 휴대폰: 아래쪽에 접힌 판(AI 단추 위) · 넓은 화면: 왼쪽 위 작은 판
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { FlowMap, loadIndex, type FlowErr } from "./map/flowLayer";
import { TIER_COL, TIER_ORDER, RING_COL, RING_W, LIVE_COL, T_TOP, TOP_SHORT, tierName, tierRanges, winText, periodOf, disclaimer, type FlowIndex } from "./map/flow";
import { flowExit } from "./map/flowMode";
import "./styles/flow.css";

const MSG: Record<FlowErr | "index", string> = {
  index: "급지 흐름 자료를 불러오지 못했어요. 닫았다가 다시 열어 주세요.",
  region: "일부 지역 자료를 불러오지 못했어요.",
  rings: "나이테 자료를 불러오지 못했어요.",
};
const NOTE = "지도 칸 급지는 1km 칸의 ㎡당 가격으로 매긴 것이라, 목록의 구·시 급지와 한 단계쯤 다를 수 있습니다.";
const PLAY_MS = 800;

const Svg = ({ d, s = 14 }: { d: string; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" /></svg>
);
const Line = ({ col, w, dash }: { col: string; w: number; dash?: boolean }) => (
  <svg width="18" height="8" aria-hidden="true"><line x1="1" y1="4" x2="17" y2="4" stroke={col} strokeWidth={w} strokeLinecap="round" strokeDasharray={dash ? "4 3" : undefined} /></svg>
);
const Sw = ({ t }: { t: number }) => <i className={t === T_TOP ? "sw fl-top" : "sw"} style={{ background: TIER_COL[t] }} />;

export default function FlowPanel() {
  const [idx, setIdx] = useState<FlowIndex | null>(null);
  const [errs, setErrs] = useState<(FlowErr | "index")[]>([]);
  const [k, setK] = useState(-1);
  const [play, setPlay] = useState(false);
  const [rings, setRings] = useState(false);
  const [open, setOpen] = useState(false);
  const fm = useRef<FlowMap | null>(null);
  const err = (e: FlowErr | "index") => setErrs((a) => (a.includes(e) ? a : [...a, e]));

  useEffect(() => {
    let dead = false;
    const map = window.YN?.map;
    if (!map) { err("index"); return; }
    loadIndex().then((x) => {
      if (dead) return;
      const last = x.period.years.length - 1;
      fm.current = new FlowMap(map, x, last, err);
      setIdx(x); setK(last);
    }, () => { if (!dead) err("index"); });
    return () => { dead = true; fm.current?.stop(); fm.current = null; };
  }, []);
  useEffect(() => { if (k >= 0) fm.current?.setYear(k); }, [k]);
  useEffect(() => { fm.current?.setRings(rings); }, [rings]);
  const n = idx ? idx.period.years.length : 0;
  useEffect(() => {
    if (!play || !n) return;
    const t = setInterval(() => setK((v) => Math.min(v + 1, n - 1)), PLAY_MS);
    return () => clearInterval(t);
  }, [play, n]);
  useEffect(() => { if (play && k >= n - 1) setPlay(false); }, [k, play, n]);

  const host = document.getElementById("app");
  if (!host) return null;
  const close = <button className="fl-x" onClick={() => flowExit()} aria-label="급지 흐름 닫기">✕</button>;
  if (!idx || k < 0)
    return createPortal(
      <div className="flowp fl-pn" role="region" aria-label="급지 흐름">
        <div className="fl-r1"><span className="fl-wait">{errs.includes("index") ? MSG.index : "급지 흐름을 불러오는 중…"}</span>{close}</div>
      </div>, host);

  const P = idx.period, y = P.years[k], period = periodOf(idx.src, P.years), base = (idx as FlowIndex & { baseNote?: string }).baseNote;
  const span = (w: [number, number]) => w[1] - w[0] + 1, mid = span(P.win[n >> 1]), edge = Math.min(span(P.win[0]), span(P.win[n - 1]));
  const winNote = P.kind === "C3" ? `해마다 그 해와 앞뒤 해의 거래를 묶어 계산합니다${edge < mid ? `(맨 처음·맨 끝 해는 ${edge}년치)` : ""}.` : "";
  const onPlay = () => { if (play) { setPlay(false); return; } if (k >= n - 1) setK(0); setPlay(true); };
  return createPortal(
    <div className={`flowp fl-pn${open ? " open" : ""}`} role="region" aria-label="급지 흐름">
      <div className="fl-r1">
        <button className="fl-play" onClick={onPlay} aria-label={play ? "멈춤" : "재생"}>
          <Svg d={play ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5.5v13l10.5-6.5z"} />
        </button>
        <div className="fl-yr"><b>{y}</b><span>{winText(P.win[k])}</span></div>
        <input className="fl-sl" type="range" min={0} max={n - 1} step={1} value={k} aria-label="해" aria-valuetext={`${y}년`}
          onChange={(e) => { setPlay(false); setK(+e.target.value); }} />
        {close}
      </div>
      <div className="fl-body">{/* 첫 줄 아래(범례·설명·안내)만 판 안에서 스크롤(flow.css) */}
      <div className="fl-r2">
        <button className="fl-lg" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "설명 접기" : "급지 설명 보기"}>
          {rings
            ? <>{idx.ringYears.map((ry, ri) => <span key={ry}><Line col={RING_COL[ri] ?? RING_COL[4]} w={RING_W[ri] ?? 3} />{ry}</span>)}<span><Line col={LIVE_COL} w={2} dash />지금</span></>
            : TIER_ORDER.map((t) => <span key={t}><Sw t={t} />{t === T_TOP ? TOP_SHORT : t === 5 ? "5급지" : t}</span>)}
          <Svg d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} s={12} />
        </button>
        <button className={`fl-ring${rings ? " on" : ""}`} aria-pressed={rings} onClick={() => setRings(!rings)}>나이테</button>
      </div>
      {open && (
        <div className="fl-ex">
          {rings ? (
            <>
              <h5>나이테 — 해마다 1급지 경계</h5>
              {idx.ringYears.map((ry, ri) => { const w = P.win[P.years.indexOf(ry)]; return <p key={ry}><Line col={RING_COL[ri] ?? RING_COL[4]} w={RING_W[ri] ?? 3} />{ry}년{w ? ` (${winText(w)})` : ""}</p>; })}
              <p><Line col={LIVE_COL} w={2.2} dash />지금 보는 해의 경계(재생·막대로 바뀜)</p>
              <p><i className="sw" style={{ background: LIVE_COL, opacity: 0.25 }} />지금 보는 해의 1급지 칸</p>
              <p className="fl-mu">2칸 이하 작은 덩어리·구멍은 숨김</p>
            </>
          ) : (
            <>
              <h5>급지 = 칸 ㎡당 중위가 ÷ 같은 해 전국 중위가</h5>
              {tierRanges(idx.bins, idx.top).map(([t, r]) => (
                <p key={t}><Sw t={t} /><b>{tierName(t)}</b> 전국 중위가의 {r}{t === T_TOP ? " · 앱 목록에 없는 구분(1급지 안 맨 위), 지도에 흰 선" : ""}</p>
              ))}
              <p><i className="sw fl-none" />색 없음 — 그 기간 거래 {idx.minN}건 미만</p>
            </>
          )}
          <p className="fl-mu">{winNote}{base ? ` 전국 중위가: ${base.replace(/^\w+\s*=\s*/, "")}.` : ""}</p>
          <p className="fl-mu">{NOTE}</p>
        </div>
      )}
      {errs.map((e) => <p key={e} className="fl-err">{MSG[e]}</p>)}
      <p className="fl-note">{disclaimer(period)}</p>
      </div>
    </div>, host);
}
