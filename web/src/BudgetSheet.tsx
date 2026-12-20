// 내 예산(시트 안): 입력칸은 S에 바로 반영하고 이 기기(localStorage "ynBud")에만 저장
// 최대 집값·정책대출 계산은 map/budget.ts(budView)가 하고, 여기서는 배치만 맡는다
import { useEffect, useRef, useState } from "react";
import { call, useYN } from "./bridge";
import { budView, payView, saveView, type BudView } from "./map/budget";
import type { State } from "./map/state";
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

/** 숫자 칸: 적는 그대로 보여 주고(빈칸 허용) S에는 숫자로 넣는다 */
function Num({ id, label, v, step, on }: { id: string; label: string; v: number; step: number; on: (n: number) => void }) {
  const [txt, setTxt] = useState(v ? String(v) : "");
  return (
    <label>{label}<input type="number" id={id} value={txt} step={step} min={0} placeholder="0"
      onChange={(e) => { setTxt(e.target.value); on(Math.max(0, +e.target.value || 0)); }} /></label>
  );
}

/** 월 상환 역산: 매달 갚을 수 있는 돈 → 대출·최대 집값(모은 돈·부대비용 포함) */
function PayBox({ set }: { set: (k: NumKey, n: number) => void }) {
  const S = window.YN!.S, p = payView();
  return (
    <div className="maxbox paybox">
      <h4 style={{ margin: "0 0 4px" }}>매달 갚을 수 있는 돈으로 보면</h4>
      <div className="form">
        <Num id="mpay" label="매달 갚을 수 있는 돈(만 원)" v={S.mpay} step={10} on={(n) => set("mpay", n)} />
        <Num id="rate" label="대출 금리(%)" v={S.rate} step={0.1} on={(n) => set("rate", n || 4)} />
        <Num id="yrs" label="대출 기간(년)" v={S.yrs} step={5} on={(n) => set("yrs", n || 30)} />
        <Num id="etc" label="이사·기타 비용(만 원)" v={S.etc} step={50} on={(n) => set("etc", n)} />
      </div>
      {p.on ? (
        <>
          <div style={{ marginTop: 8 }}>월 {S.mpay.toLocaleString()}만 원이면 대출 최대 {p.loan}</div>
          비규제지역 최대 <b>{p.m0}</b><br />규제지역 최대 {p.m1} · 지방 최대 {p.m2}
          <div className="src" style={{ marginTop: 6 }}>
            세금·중개보수까지 내고 남는 현금으로 계산했어요(전용 85㎡ 이하 가정). 위 '최대'({p.plain0})보다 작거나 같고, 지도 색칠도 이 값으로 바뀌어요. 지금 한도: {p.by === "LTV" ? "모은 돈(LTV)" : p.by}.
            DSR은 위 계산(연소득 40%·스트레스 7%·30년)을 그대로 쓰고, 이번에 새 규제 기준을 넣지는 않았어요.
          </div>
        </>
      ) : <div className="src" style={{ marginTop: 6 }}>금액을 적으면 월 상환·모은 돈·부대비용을 모두 맞춘 최대 집값을 보여 주고, 지도 색칠도 그 값으로 해요. 0이면 안 써요.</div>}
    </div>
  );
}

/** 몇 년 모으면: 목표 집값에 필요한 현금과 모자란 돈 ÷ 매달 저축액 */
function SaveBox({ set }: { set: (k: NumKey, n: number) => void }) {
  const S = window.YN!.S, v = saveView();
  return (
    <div className="maxbox paybox">
      <h4 style={{ margin: "0 0 4px" }}>몇 년 모으면 될까</h4>
      <div className="form">
        <Num id="goal" label="목표 집값(억 원)" v={S.goal} step={0.5} on={(n) => set("goal", n)} />
        <Num id="save" label="매달 저축액(만 원)" v={S.save} step={10} on={(n) => set("save", n)} />
      </div>
      {v ? (
        <div style={{ marginTop: 8 }}>
          필요 현금 {v.cash} <small>(부대비용 {v.costs} 포함, 대출 {v.loan} 뺌)</small><br />
          {v.enough ? <>지금 모은 돈으로 <b>충분해요</b></> : v.noSave ? <>모자란 돈 <b>{v.short}</b> · 매달 저축액을 적어 주세요</> : <>모자란 돈 {v.short} → 약 <b>{v.time}</b></>}
          <div className="src" style={{ marginTop: 6 }}>지금 시세 기준이에요. 집값 변동·이자·연봉 변화는 반영하지 않았어요. 수도권 비규제지역, 전용 85㎡ 이하로 계산.</div>
        </div>
      ) : <div className="src" style={{ marginTop: 6 }}>목표 집값을 적으면 필요 현금과 모으는 데 걸리는 기간을 보여 줘요. 단지 화면에서도 모자란 돈에 맞춰 보여 줘요.</div>}
    </div>
  );
}

/** 직장 검색: 검색은 지도 코드(workFind, 브이월드)가 하고 결과 목록만 여기서 그림 */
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
type NumKey = "mpay" | "rate" | "yrs" | "etc" | "save" | "goal";

export function BudgetSheet() {
  const yn = useYN();
  const S = yn?.S;
  // 숫자 칸은 적는 그대로 보여 주고(빈칸 허용), S에는 숫자로 넣는다(예전 동작: +값||0)
  const [txt, setTxt] = useState(() => ({ inc: String(S?.inc ?? ""), cash: String(S?.cash ?? "") }));
  if (!yn || !S) return null;
  const v = budView();
  const set = <K extends Key>(k: K, val: State[K]) => {
    if (k !== "bon") S.bon = true; // 값을 고치면 예산 색칠을 켠다
    S[k] = val;
    call("budChanged");
  };
  const setN = (k: NumKey, n: number) => {
    if (k === "mpay") S.bon = true; // 월 상환은 색칠에 쓰이니 켠다
    S[k] = n;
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
        <button className="btn g findb" onClick={() => call("findSheet")}>🔎 조건 겹쳐 찾기 <small>예산·출퇴근·역·초등학교·세대수</small></button>
        <MaxBox v={v} />
        <PayBox set={setN} />
        <SaveBox set={setN} />
        <PolBox v={v} />
      </div>
    </>
  );
}
