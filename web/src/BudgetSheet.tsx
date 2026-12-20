// 내 예산(시트 안): 입력칸은 S에 바로 반영하고 이 기기(localStorage "ynBud")에만 저장
// 최대 집값·정책대출 계산은 기존 코드(budView)가 하고, 여기서는 배치만 맡는다
import { useEffect, useRef, useState } from "react";
import { call, useYN } from "./bridge";

export interface PolLoan { n: string; why?: string; mx?: string; ln?: string; r0?: number; r1?: number; cap?: number; lim?: number; u?: string; up?: boolean; capHit?: boolean }
export interface BudView {
  first: boolean; max0: string; max1: string; max2: string; dsrOver: boolean; cash: string; loanCap: string;
  byInc: string; byLtv: string; ltvPct: number; ltvLoan: string; wInc: string; wLtv: string; incMin: boolean; ltvMin: boolean; dsr: string;
  bank: string; pol: PolLoan[];
}
export interface WorkRow { n: string; sub?: string; lat: number; lng: number }

const Bar = ({ t, v, on, w }: { t: string; v: string; on: boolean; w: string }) => (
  <div className={`bar2 ${on ? "min" : ""}`}>
    {t} <b style={{ fontSize: 14, color: "inherit" }}>{v}</b>{on ? " ← 이게 한도" : ""}<i><s style={{ width: `${w}%` }} /></i>
  </div>
);

function MaxBox({ v }: { v: BudView }) {
  return (
    <div className="maxbox" id="mbox">
      비규제지역 최대 <b>{v.max0}</b><br />규제지역 최대 {v.max1}{v.first ? " (생애최초 70%)" : ""}<br />지방(수도권 밖) 최대 {v.max2}
      <small style={{ color: "#8a83a0" }}>{v.first ? " (생애최초 80%)" : ""}{v.dsrOver ? " · 6억 상한 없음" : ""}</small>
      <div style={{ marginTop: 10, fontSize: 13 }}>두 계산 중 <b style={{ fontSize: 13, color: "inherit" }}>작은 쪽</b>이 살 수 있는 최대예요(수도권 비규제 기준)</div>
      <Bar t={`① 연봉(DSR)으로: 모은 돈 ${v.cash} + 대출 ${v.loanCap}`} v={v.byInc} on={v.incMin} w={v.wInc} />
      <Bar t={`② LTV ${v.ltvPct}%로: 모은 돈 ${v.cash} + 대출 ${v.ltvLoan} (집값의 ${v.ltvPct}%)`} v={v.byLtv} on={v.ltvMin} w={v.wLtv} />
      <div className="src" style={{ marginTop: 8 }}>
        {v.ltvMin ? "지금은 모은 돈이 한도예요. 연봉을 올려도 최대가 그대로이고, 모은 돈을 늘려야 올라가요." : "지금은 연봉이 한도예요. 연봉이 오르면 최대도 올라가요."}
        <br />DSR 40%(스트레스 금리 7%, 30년) 대출 {v.dsr}{v.dsrOver ? " → 수도권 대출 상한 6억 적용" : ""} · LTV 비규제 {v.ltvPct}%/규제 {v.first ? 70 : 40}%
      </div>
    </div>
  );
}

function PolBox({ v }: { v: BudView }) {
  return (
    <div id="polbox"><div className="polw">
      <h4 style={{ margin: "14px 0 6px" }}>정책대출로 보면</h4>
      {v.pol.map((p) => p.why != null ? (
        <div key={p.n} className="pl off"><b>{p.n}</b><span>{p.why}</span></div>
      ) : (
        <div key={p.n} className={`pl ${p.up ? "up" : ""}`}>
          <b>{p.n}</b><span>최대 집값 <em>{p.mx}</em> · 대출 {p.ln} · 금리 {p.r0}~{p.r1}%</span>
          <small>주택가격 {p.cap}억 이하 · 한도 {p.lim}억 · LTV 70%(지방 생애최초 80%) · DTI 60%{p.capHit ? " · 주택가격 상한이 한도" : ""} <a href={p.u} target="_blank">조건 원문</a></small>
        </div>
      ))}
      <div className="src">은행 대출 기준 최대(위) {v.bank}와 비교해 더 크면 초록색이에요. 공통 조건: 무주택, 순자산 5.11억 원 이하, 전용 85㎡ 이하 등. 한도는 2025.6.27. 이후 계약분 기준(주택도시기금, 2026-12-20 확인). 소득·만기별 세부 금리와 보금자리론 조건은 공식 원문을 확인하지 못해 넣지 않았어요. 실제 가능 여부는 은행 심사로 정해져요.</div>
    </div></div>
  );
}

/** 직장 검색: 검색은 기존 코드(workFind, 브이월드)가 하고 결과 목록만 여기서 그림 */
function WorkSearch() {
  const [rows, setRows] = useState<WorkRow[] | "wait" | null>(null);
  const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);
  const onInput = (q: string) => {
    clearTimeout(t.current);
    q = q.trim();
    if (q.length < 2) { setRows(null); return; }
    t.current = window.setTimeout(async () => {
      setRows("wait");
      setRows(((await call("workFind", q)) as WorkRow[]) ?? []);
    }, 300);
  };
  return (
    <>
      <input id="workq" placeholder="회사·역·도로명 주소 검색" autoComplete="off" onChange={(e) => onInput(e.target.value)} />
      <div id="workres">
        {rows === "wait" ? <div className="sm">찾는 중…</div>
          : rows == null ? null
          : rows.length ? rows.map((r, i) => <div key={i} onClick={() => call("setWork", r)}><b>{r.n}</b><small>{r.sub || ""}</small></div>)
          : <div className="sm">찾지 못했어요</div>}
      </div>
    </>
  );
}

type Key = "bon" | "inc" | "cash" | "first" | "hm" | "dual" | "nw" | "bb" | "k2";

export function BudgetSheet() {
  const yn = useYN();
  const S = yn?.S;
  // 숫자 칸은 적는 그대로 보여 주고(빈칸 허용), S에는 숫자로 넣는다(예전 동작: +값||0)
  const [txt, setTxt] = useState(() => ({ inc: String(S?.inc ?? ""), cash: String(S?.cash ?? "") }));
  if (!yn || !S) return null;
  const v = call("budView") as BudView;
  const set = (k: Key, val: boolean | number) => {
    if (k !== "bon") S.bon = true; // 값을 고치면 예산 색칠을 켠다
    S[k] = val;
    call("budChanged");
  };
  const sw = (k: Key, label: string) => (
    <label>{label}<input type="checkbox" id={k} className="sw" checked={!!S[k]} onChange={(e) => set(k, e.target.checked)} /></label>
  );
  return (
    <>
      <div className="sh">
        <h2>내 예산</h2>
        <div className="meta">입력값은 이 기기에만 저장되고 서버로 보내지 않아요. 직장 검색어만 브이월드 검색으로 보내요</div>
        <div className="act"><button onClick={() => call("hideSheet")}>✕</button></div>
      </div>
      <div className="sec form" style={{ borderTop: 0 }}>
        <label className="tgl">예산으로 지도 색칠하기<input type="checkbox" id="bon" className="sw" checked={!!S.bon} onChange={(e) => set("bon", e.target.checked)} /></label>
        <div className="sm" style={{ fontSize: 12, color: "#8a83a0", margin: "0 4px 6px" }}>끄면 예산과 상관없이 모든 단지를 같은 색으로 보여 줘요</div>
        <label>가구 연봉(만 원)<input type="number" id="inc" value={txt.inc} step={500}
          onChange={(e) => { setTxt({ ...txt, inc: e.target.value }); set("inc", +e.target.value || 0); }} /></label>
        <label>모은 돈(억 원)<input type="number" id="cash" value={txt.cash} step={0.1}
          onChange={(e) => { setTxt({ ...txt, cash: e.target.value }); set("cash", +e.target.value || 0); }} /></label>
        {sw("first", "생애최초 구입")}
        <label>가구원 수<select id="hm" value={String(S.hm)} onChange={(e) => set("hm", +e.target.value)}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={String(n)}>{n}{n === 6 ? "명 이상" : "명"}</option>)}
        </select></label>
        {sw("dual", "맞벌이")}
        {sw("nw", "신혼(혼인 7년 이내)")}
        {sw("bb", "2년 안에 출산·입양")}
        {sw("k2", "자녀 2명 이상")}
        <div className="wk">
          <div className="wkh">직장 위치{S.work && <span><b>{S.work.n}</b><button onClick={() => call("setWork", null)}>지우기</button></span>}</div>
          <WorkSearch />
        </div>
        <MaxBox v={v} />
        <PolBox v={v} />
      </div>
    </>
  );
}
