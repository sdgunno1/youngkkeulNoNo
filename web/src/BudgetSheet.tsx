// 내 예산(시트 안): 입력칸은 S에 바로 반영하고 이 기기(localStorage "ynBud")에만 저장
// 최대 집값·정책대출 계산은 map/budget.ts(budView)가 하고, 여기서는 배치만 맡는다
import { useEffect, useRef, useState } from "react";
import { call, useYN } from "./bridge";
import { budget, budView, payView, saveView, type Budget, type BudView } from "./map/budget";
import { eok } from "./map/util";
import { Dot, HBar, Legend, More, SegBar, type Part } from "./viz";
import type { State } from "./map/state";
export interface WorkRow { n: string; sub?: string; lat: number; lng: number }

const ek = (v: number) => eok(Math.max(0, v));

/** 최대 집값: 지역별 (모은 돈 + 대출) 막대, 어느 한도에 걸리는지 막대 2개 */
function MaxBox({ v }: { v: BudView }) {
  const B: [string, Budget][] = [["수도권 비규제", budget(false)], ["규제지역", budget(true)], ["지방", budget(false, true)]];
  const top = Math.max(...B.map(([, b]) => b.max), 0.01);
  const b0 = B[0][1], byInc = b0.cash + b0.loanCap, byLtv = b0.cash / (1 - b0.ltv), lt = Math.max(byInc, byLtv, 0.01);
  return (
    <div className="maxbox lean" id="mbox">
      <div className="hl"><span className="hlt">살 수 있는 최대 집값</span><span className="hlv">수도권 비규제<b>{v.max0}</b></span></div>
      {B.map(([t, b]) => {
        const parts: Part[] = [{ k: "c", t: "모은 돈", v: b.cash, c: "v3", lab: ek(b.cash) }, { k: "l", t: "대출", v: b.max - b.cash, c: "v1", lab: ek(b.max - b.cash) }];
        return (
          <div key={t} className="rowbar">
            <div className="glab" style={{ marginTop: 6 }}><span>{t}{t !== "수도권 비규제" && b.ltv !== b0.ltv ? ` · LTV ${Math.round(b.ltv * 100)}%` : ""}</span><b>{eok(b.max)}</b></div>
            <SegBar parts={parts} total={top} label={`${t} 최대 ${eok(b.max)}`} h={18} />
          </div>
        );
      })}
      <Legend parts={[{ k: "c", t: "모은 돈", v: 1, c: "v3" }, { k: "l", t: "대출", v: 1, c: "v1" }]} />
      <div className="hl" style={{ marginTop: 14 }}><span className="hlt">어느 한도에 걸리나</span><span className="hlv">작은 쪽이 최대</span></div>
      <HBar t="연봉(DSR)으로" v={byInc} max={lt} lab={eok(byInc)} c={v.incMin ? "v1" : "vn"} tag={v.incMin ? "한도" : undefined} />
      <HBar t={`LTV ${v.ltvPct}%로`} v={byLtv} max={lt} lab={eok(byLtv)} c={v.ltvMin ? "v1" : "vn"} tag={v.ltvMin ? "한도" : undefined} />
      <div className="cap">{v.ltvMin ? "모은 돈이 한도 · 모은 돈을 늘려야 올라가요" : "연봉이 한도 · 연봉이 오르면 올라가요"}</div>
      <More t="근거">
        <div className="src">DSR 40%(스트레스 금리 7%, 30년) 대출 {v.dsr}{v.dsrOver ? " → 수도권 대출 상한 6억 적용(지방은 상한 없음)" : ""} · LTV 비규제 {v.ltvPct}% / 규제 {v.first ? 70 : 40}%{v.first ? " / 지방 생애최초 80%" : ""} · 금융위 2025.6.27·10.15 대책 기준. 부대비용은 빼지 않은 값이에요(단지 화면에서 따로 계산).</div>
      </More>
    </div>
  );
}

/** 정책대출: 은행 기준 최대와 나란히 막대로 */
function PolBox({ v }: { v: BudView }) {
  const bank = budget(false).max, on = v.pol.filter((p) => p.why == null), off = v.pol.filter((p) => p.why != null);
  const top = Math.max(bank, ...on.map((p) => p.mxN ?? 0), 0.01);
  return (
    <div id="polbox"><div className="polw">
      <div className="hl" style={{ marginTop: 16 }}><span className="hlt">정책대출로 보면</span><span className="hlv">최대 집값</span></div>
      <HBar t="은행 대출 기준" v={bank} max={top} lab={eok(bank)} c="vn" />
      {on.map((p) => (
        <HBar key={p.n} t={p.n} v={p.mxN ?? 0} max={top} lab={p.mx!} c="v1" tag={p.up ? "더 큼" : undefined}
          sub={<>대출 {p.ln} · 금리 {p.r0}~{p.r1}% · <a href={p.u} target="_blank" rel="noopener">조건 원문</a></>} />
      ))}
      {off.map((p) => <div key={p.n} className="cap">{p.n}: 대상 아님({p.why})</div>)}
      <More t="조건">
        <div className="src">
          {on.map((p) => <div key={p.n}>{p.n}: 주택가격 {p.cap}억 이하 · 한도 {p.lim}억 · LTV 70%(지방 생애최초 80%) · DTI 60%{p.capHit ? " · 주택가격 상한이 한도" : ""}</div>)}
          공통: 무주택, 순자산 5.11억 원 이하, 전용 85㎡ 이하 등. 2025.6.27. 이후 계약분 한도(주택도시기금, 2026-12-20 확인). 소득·만기별 세부 금리와 보금자리론은 넣지 않았어요.
        </div>
      </More>
      <div className="cap">실제 가능 여부는 은행 심사로 정해져요</div>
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
    <div className="maxbox paybox lean">
      <div className="hl"><span className="hlt">매달 갚을 수 있는 돈으로</span>{p.on && <span className="hlv">최대<b>{p.m0}</b></span>}</div>
      <div className="form">
        <Num id="mpay" label="매달 갚을 돈(만 원)" v={S.mpay} step={10} on={(n) => set("mpay", n)} />
        <Num id="rate" label="대출 금리(%)" v={S.rate} step={0.1} on={(n) => set("rate", n || 4)} />
        <Num id="yrs" label="대출 기간(년)" v={S.yrs} step={5} on={(n) => set("yrs", n || 30)} />
        <Num id="etc" label="이사·기타 비용(만 원)" v={S.etc} step={50} on={(n) => set("etc", n)} />
      </div>
      {p.on ? (
        <>
          <div className="nums">
            <div><small>대출 최대</small><b>{p.loan}</b></div>
            <div><small>수도권 비규제</small><b>{p.m0}</b></div>
            <div><small>규제지역</small><b>{p.m1}</b></div>
            <div><small>지방</small><b>{p.m2}</b></div>
          </div>
          <div className="cap">세금·중개보수 낸 뒤 기준(85㎡ 이하) · 지도 색칠도 이 값 · 한도: {p.by === "LTV" ? "모은 돈(LTV)" : p.by}</div>
        </>
      ) : <div className="cap">적으면 월 상환·부대비용까지 맞춘 최대 집값을 보여 줘요(0이면 안 씀)</div>}
    </div>
  );
}

/** 몇 년 모으면: 목표 집값에 필요한 현금 대비 모은 돈 막대 */
function SaveBox({ set }: { set: (k: NumKey, n: number) => void }) {
  const S = window.YN!.S, v = saveView();
  const fill = v && v.cashN > 0 ? Math.min(100, (S.cash / v.cashN) * 100) : 100;
  return (
    <div className="maxbox paybox lean">
      <div className="hl"><span className="hlt">몇 년 모으면 될까</span>
        {v && (v.enough ? <Dot s="ok" t="지금 충분" /> : v.noSave ? <Dot s="warn" t={`${v.short} 부족`} /> : <span className="hlv">약<b>{v.time}</b></span>)}</div>
      <div className="form">
        <Num id="goal" label="목표 집값(억 원)" v={S.goal} step={0.5} on={(n) => set("goal", n)} />
        <Num id="save" label="매달 저축액(만 원)" v={S.save} step={10} on={(n) => set("save", n)} />
      </div>
      {v ? (
        <>
          <div className="gauge" role="img" aria-label={`필요 현금 ${v.cash} 중 모은 돈 ${eok(S.cash)}`} style={{ marginTop: 12 }}>
            <s className={v.enough ? "ok" : "v1"} style={{ width: `${fill}%` }} title={`모은 돈 ${eok(S.cash)}`} />
          </div>
          <div className="glab"><span>모은 돈 <b>{eok(S.cash)}</b></span><span>필요 현금 <b>{v.cash}</b></span></div>
          <div className="cap">필요 현금 = 집값 + 부대비용 {v.costs} − 대출 {v.loan} · 지금 시세, 수도권 비규제·85㎡ 이하 기준</div>
        </>
      ) : <div className="cap">목표 집값을 적으면 필요 현금과 걸리는 기간을 보여 줘요</div>}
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
        <div className="meta">이 기기에만 저장 · 직장 검색어만 브이월드로 보내요</div>
        <div className="act"><button onClick={() => call("hideSheet")}>✕</button></div>
      </div>
      <div className="sec form" style={{ borderTop: 0 }}>
        <label className="tgl">예산으로 지도 색칠하기<input type="checkbox" id="bon" className="sw" checked={!!S.bon} onChange={(e) => set("bon", e.target.checked)} /></label>
        <label>가구 연봉(만 원)<input type="number" id="inc" value={txt.inc} step={500}
          onChange={(e) => { setTxt({ ...txt, inc: e.target.value }); set("inc", +e.target.value || 0); }} /></label>
        <label>모은 돈(억 원)<input type="number" id="cash" value={txt.cash} step={0.1}
          onChange={(e) => { setTxt({ ...txt, cash: e.target.value }); set("cash", +e.target.value || 0); }} /></label>
        {sw("first", "생애최초 구입")}
        <More t="가구 조건 (정책대출·청약 소득)">
        <label>가구원 수<select id="hm" value={String(S.hm)} onChange={(e) => set("hm", +e.target.value)}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={String(n)}>{n}{n === 6 ? "명 이상" : "명"}</option>)}
        </select></label>
        {sw("dual", "맞벌이")}
        {sw("nw", "신혼(혼인 7년 이내)")}
        {sw("bb", "2년 안에 출산·입양")}
        {sw("k2", "자녀 2명 이상")}
        </More>
        <div className="wk">
          <div className="wkh">직장 위치{S.work && <span><b>{S.work.n}</b><button onClick={() => call("setWork", null)}>지우기</button></span>}</div>
          <WorkSearch />
        </div>
        <button className="btn g findb" onClick={() => call("findSheet")}>조건 겹쳐 찾기</button>
        <MaxBox v={v} />
        <PayBox set={setN} />
        <SaveBox set={setN} />
        <PolBox v={v} />
        <button className="btn g findb rkgo" onClick={() => call("rankSheet", "bud")}>이 예산으로 갈 수 있는 단지 <small>참고용</small></button>
      </div>
    </>
  );
}
