// 내 예산(시트 안): 입력칸은 S에 바로 반영하고 이 기기(localStorage "ynBud")에만 저장
// 최대 집값·정책대출 계산은 map/budget.ts(budView)가 하고, 여기서는 배치만 맡는다
import { useEffect, useRef, useState } from "react";
import { call, useYN } from "./bridge";
import { budget, budView, budSaved, finOf, lim, payView, saveView, LTYPES, type Budget, type BudView } from "./map/budget";
import { pc, val } from "./map/policy";
import { eok } from "./map/util";
import { Dot, HBar, Legend, More, SegBar, type Part } from "./viz";
import { Basis } from "./Basis";
import { ResetBtn } from "./ui";
import type { State } from "./map/state";
export interface WorkRow { n: string; sub?: string; lat: number; lng: number; /** 고를 수 없는 이유(수도권 밖이고 1.5km 안에 역 없음) */ off?: string }

const ek = (v: number) => eok(Math.max(0, v));
/** 가구원 수 고르기 끝(9인 이상은 청약 소득 기준이 1인마다 늘어 숫자로 고름) */
const HM_MAX = 12;

/** 최대 집값: 지역별 (모은 돈 + 대출) 막대, 어느 한도에 걸리는지 막대.
 *  값은 지도 색칠·내 조건으로 찾기·조건 겹쳐 찾기와 같은 budMax(finOf) — 매달 갚을 돈을 적었으면 세금·중개 등을 모은 돈에서 먼저 뺀 값(막대 끝 주황) */
function MaxBox({ v }: { v: BudView }) {
  const B: [string, Budget, ReturnType<typeof finOf>][] = [["수도권 비규제", budget(false), finOf(false)], ["규제지역", budget(true), finOf(true)], ["지방", budget(false, true), finOf(false, true)]];
  const top = Math.max(...B.map(([, , f]) => f.max + f.cost), 0.01), strict = window.YN!.S.mpay > 0;
  const b0 = B[0][1], cap = Math.min(b0.byCap, 1e3), pay = strict ? b0.cash + lim(false).payCap : null, lt = Math.max(b0.byInc, b0.byLtv, cap, pay ?? 0, 0.01);
  // 걸린 한도(수도권 비규제): 월 상환을 적었으면 최종 집값에서 본 한도(costs.ts need)
  const by = strict ? payView().by : v.incMin ? "소득(DSR)" : v.ltvMin ? "LTV" : v.capMin ? "대출 상한" : "";
  const hb = (k: string) => ({ c: by === k ? "v1" : "vn", tag: by === k ? "한도" : undefined });
  return (
    <div className="maxbox lean" id="mbox">
      <div className="hl"><span className="hlt">살 수 있는 최대 집값</span><span className="hlv">수도권 비규제<b>{v.max0}</b></span></div>
      {B.map(([t, b, f]) => {
        const parts: Part[] = [{ k: "c", t: "모은 돈", v: f.cash, c: "v3", lab: ek(f.cash) }, { k: "l", t: "대출", v: f.loan, c: "v1", lab: ek(f.loan) }, { k: "x", t: "세금·중개 등", v: f.cost, c: "v2", lab: ek(f.cost) }];
        return (
          <div key={t} className="rowbar">
            <div className="glab" style={{ marginTop: 6 }}><span>{t}{t !== "수도권 비규제" && b.ltv !== b0.ltv ? ` · LTV ${Math.round(b.ltv * 100)}%` : ""}</span><b>{eok(f.max)}</b></div>
            <SegBar parts={parts} total={top} label={`${t} 최대 ${eok(f.max)}`} h={18} />
          </div>
        );
      })}
      <Legend parts={[{ k: "c", t: "모은 돈", v: 1, c: "v3" }, { k: "l", t: "대출", v: 1, c: "v1" }, { k: "x", t: "세금·중개 등", v: strict ? 1 : 0, c: "v2" }]} />
      <div className="hl" style={{ marginTop: 14 }}><span className="hlt">어느 한도에 걸리나</span><span className="hlv">작은 쪽이 최대</span></div>
      <HBar t="연봉(DSR)으로" v={b0.byInc} max={lt} lab={eok(b0.byInc)} {...hb("소득(DSR)")} />
      <HBar t={`LTV ${v.ltvPct}%로`} v={b0.byLtv} max={lt} lab={eok(b0.byLtv)} {...hb("LTV")} />
      <HBar t="수도권 대출 한도로" v={cap} max={lt} lab={eok(cap)} {...hb("대출 상한")} />
      {pay != null && <HBar t="매달 갚을 돈으로" v={pay} max={lt} lab={eok(pay)} {...hb("월 상환")} />}
      <More t="근거">
        <div className="src">DSR {v.dsrPct}: 가정 금리 + 스트레스 금리로 {v.term}년 상환 가정 — 수도권·규제 {v.rM}(+{+v.addM.toFixed(2)}%p) · 지방 {v.rL}(+{+v.addL.toFixed(2)}%p), {v.ltype} · DSR로 대출 {v.dsr} · 수도권·규제 대출 한도: {v.capTxt}(지방 비규제는 한도 없음) · {v.ltvTxt} · 금융위 2025.6.27·10.15 대책, 2026.12.10 스트레스 DSR 기준. {strict ? `매달 갚을 돈을 적어서 세금·중개보수(${val("rural").area}㎡ 이하 가정)·이사 비용을 낸 뒤 값이에요.` : "부대비용은 빼지 않은 값이에요(단지 화면에서 따로 계산)."} 지도 색칠·내 조건으로 찾기·조건 겹쳐 찾기도 이 값을 써요.{v.stressNote ? ` 확인 필요: ${v.stressNote}.` : ""}</div>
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
      <div className="hl" style={{ marginTop: 16 }}><span className="hlt">정책대출로 보면</span><span className="hlv">{window.YN!.S.mpay > 0 ? "세금·중개 전 최대 집값" : "최대 집값"}</span></div>
      <HBar t="은행 대출 기준" v={bank} max={top} lab={eok(bank)} c="vn" />
      {on.map((p) => (
        <HBar key={p.n} t={p.n} v={p.mxN ?? 0} max={top} lab={p.mx!} c="v1" tag={p.up ? "더 큼" : undefined}
          sub={<>대출 {p.ln} · 금리 {p.r0}~{p.r1}%{p.mxL != null ? ` · 지방 비규제(LTV ${pc(p.ltvL!)}) ${eok(p.mxL)}` : ""} · <a href={p.u} target="_blank" rel="noopener noreferrer">조건 원문</a></>} />
      ))}
      {off.map((p) => <div key={p.n} className="cap">{p.n}: 대상 아님({p.why})</div>)}
      <More t="조건">
        <div className="src">
          {on.map((p) => <div key={p.n}>{p.n}: 주택가격 {p.cap}억 이하 · 한도 {p.lim}억 · LTV 수도권·규제 {pc(p.ltv!)}{p.ltvL !== p.ltv ? ` · 그 밖 ${pc(p.ltvL!)}` : ""} · DTI {v.dti}{p.capHit ? " · 주택가격 상한이 한도" : ""}{p.note ? <><br />{p.note}</> : null}</div>)}
          공통: 무주택, {v.netTxt}, 전용 {v.polArea}㎡ 이하 등. 2025.6.27. 이후 계약분 한도(주택도시기금). 소득·만기별 세부 금리와 보금자리론은 넣지 않았어요. 막대는 수도권·규제지역 LTV 기준이에요.
        </div>
      </More>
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
        </>
      ) : null}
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
          <div className="cap">필요 현금 = 집값 + 부대비용 {v.costs} − 대출 {v.loan} · 지금 시세, 수도권 비규제·{val("rural").area}㎡ 이하 기준</div>
        </>
      ) : null}
    </div>
  );
}

/** 직장 검색: 검색은 지도 코드(workFind, 브이월드·전국)가 하고 결과 목록만 여기서 그림. 고를 수 없는 곳은 이유와 함께 흐리게(빼지 않음) */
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
      <input id="workq" placeholder="회사·역·도로명 주소 검색(브이월드)" autoComplete="off" onChange={(e) => onInput(e.target.value)} />
      <div id="workres">
        {rows === "wait" ? <div className="sm">찾는 중…</div>
          : rows == null ? null
          : rows.length ? <>
            {rows.filter((r) => !r.off).map((r, i) => <div key={i} onClick={() => call("setWork", r)}><b>{r.n}</b><small>{r.sub || ""}</small></div>)}
            {rows.some((r) => r.off) && <div className="wnote" role="note">{rows.find((r) => r.off)!.off}</div>}
            {rows.filter((r) => r.off).map((r, i) => <div key={"x" + i} className="off" aria-disabled="true"><b>{r.n}</b><small>{r.sub || ""}</small></div>)}
          </>
          : <div className="sm">찾지 못했어요</div>}
      </div>
    </>
  );
}

type Key = "bon" | "inc" | "cash" | "first" | "hm" | "dual" | "nw" | "bb" | "k2" | "ltype";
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
        <div className="act"><button onClick={() => call("hideSheet")}>✕</button></div>
      </div>
      <div className="sec form" style={{ borderTop: 0 }}>
        {(budSaved() || !!S.work) && <ResetBtn what="연봉·모은 돈·대출 가정·가구 조건·매달 갚을 돈·저축 목표·직장 위치를 처음 값으로 돌리고 지도 예산 색칠을 꺼요(이 기기 저장본도 지워요)" on={() => call("budReset")} />}
        <label className="tgl">예산으로 지도 색칠하기<input type="checkbox" id="bon" className="sw" checked={!!S.bon} onChange={(e) => set("bon", e.target.checked)} /></label>
        <label>가구 연봉(만 원)<input type="number" id="inc" value={txt.inc} step={500}
          onChange={(e) => { setTxt({ ...txt, inc: e.target.value }); set("inc", +e.target.value || 0); }} /></label>
        <label>모은 돈(억 원)<input type="number" id="cash" value={txt.cash} step={0.1}
          onChange={(e) => { setTxt({ ...txt, cash: e.target.value }); set("cash", +e.target.value || 0); }} /></label>
        {sw("first", "생애최초 구입")}
        <More t={`대출 가정 (금리 ${S.rate}% · ${v.ltype})`}>
        <Num id="rate" label="가정 금리(%) · 앱 가정" v={S.rate} step={0.1} on={(n) => setN("rate", n || 4)} />
        <label>금리 유형<select id="ltype" value={S.ltype} onChange={(e) => set("ltype", e.target.value as State["ltype"])}>
          {LTYPES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select></label>
        <div className="cap">DSR은 가정 금리에 스트레스 금리(유형별 비율)를 더해 계산해요 · 월 상환에도 같은 금리를 써요</div>
        </More>
        <More t="가구 조건 (정책대출·청약 소득)">
        <label>가구원 수<select id="hm" value={String(Math.min(HM_MAX, S.hm))} onChange={(e) => set("hm", +e.target.value)}>
          {Array.from({ length: HM_MAX }, (_, i) => i + 1).map((n) => <option key={n} value={String(n)}>{n}{n === HM_MAX ? "명 이상" : "명"}</option>)}
        </select></label>
        {sw("dual", "맞벌이")}
        {sw("nw", `신혼(혼인 ${val("pol").nw.yrs}년 이내)`)}
        {sw("bb", `${val("pol").bb.yrs}년 안에 출산·입양`)}
        {sw("k2", `자녀 ${val("pol").ddd.kids}명 이상`)}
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
        <div className="cap">실제 대출 가능 여부는 은행 심사로 정해져요</div>
        <Basis k={["dsr", "stress", "stressType", "loanCap", "term", "ltv", "pol", "uw"]} />
        <button className="btn g findb rkgo" onClick={() => call("rankSheet", "bud")}>이 예산으로 갈 수 있는 단지 <small>참고용</small></button>
      </div>
    </>
  );
}
