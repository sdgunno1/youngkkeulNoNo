// 조건 겹쳐 찾기(시트): 지금 지도 화면 안 단지를 예산·출퇴근·역·배정 초등학교·세대수·연차로 함께 거른다
// 값은 지도 코드(findRun)가 앱 자료로 만들고, 거르기는 map/find.ts. 조건은 이 기기 localStorage "ynFind"에만 저장
import { useEffect, useMemo, useRef, useState } from "react";
import { call, useYN, type Pair } from "./bridge";
import { Head, ResetBtn } from "./ui";
import { More } from "./viz";
import { CRIT0, pick, readCrit, walkMin, type Crit, type Row } from "./map/find";
import { budMax, budSaved } from "./map/budget";
import { eokM, dist } from "./map/util";
import { useNavState } from "./navMem";

/** pk: 지도 화면이 넓어 일부 구·시만 찾았을 때 — of 화면 안 곳 수, n 찾은 곳 수, by 가까운 순 기준(직장 이름, ""면 지도 가운데), cm·bud 고를 때 쓴 조건,
 *  none 예산 안 단지가 있는 곳이 없어 가까운 곳으로 찾음, names 찾은 곳 · li: 구·시 하나를 골라 그곳 전체에서 찾음 */
export interface FindRes {
  rows: Row[]; area: string; size: string; bon: boolean; work: string; at: number;
  pk?: { of: number; n: number; by: string; cm: number; bud: boolean; none: boolean; names: string } | null; li?: number | null;
}
type Res = FindRes | { err: string } | null;

function Seg({ items, cur, on, dis }: { items: Pair[]; cur: string; on: (v: string) => void; dis?: boolean }) {
  return (
    <div className="seg">
      {items.map(([v, t]) => <button key={v} disabled={dis} className={v === cur ? "on" : ""} onClick={() => on(v)}>{t}</button>)}
    </div>
  );
}
const SHOW = 60;

export function FindSheet({ d }: { d: { last: FindRes | null } }) {
  const yn = useYN();
  const [c, setC] = useState<Crit>(() => readCrit(localStorage.getItem("ynFind")));
  // 결과·'더 보기'는 useNavState: 단지로 갔다가 뒤로 오면 그때 결과 그대로(지도 화면이 바뀌어도 다시 찾지 않음)
  const [res, setRes] = useNavState<Res>("res", d.last);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useNavState("more", false);
  const run = () => {
    setBusy(true);
    Promise.resolve(call("findRun", { cm: c.cm, bud: c.bud, li: at.current }) as Promise<Res>).then((r) => { setRes(r); setBusy(false); setMore(false); })
      .catch(() => { setRes({ err: "자료를 불러오지 못했어요" }); setBusy(false); });
  };
  useEffect(() => { if (!res) run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Crit>) => setC((o) => {
    const n = { ...o, ...p };
    try { localStorage.setItem("ynFind", JSON.stringify(n)); } catch { /* 저장 못 해도 동작 */ }
    return n;
  });
  /** '다른 구·시에서 찾기'로 고른 구·시(없으면 지금 지도 화면) */
  // 뒤로 가기로 돌아왔으면(결과를 되살림) 그때 고른 구·시로 시작 → 조건을 바꿔 다시 찾아도 화면에 보이는 곳에서 찾음
  const at = useRef<number | null>(res && "rows" in res ? res.li ?? null : null);
  const lv = useMemo(() => (yn ? (call("rankPlaces") as { lv: [number, string, string, string][] } | undefined)?.lv ?? [] : []), [yn]);
  const S = yn?.S;
  const ok = res && "rows" in res ? res : null;
  // 예산 판정은 지금 내 예산으로(지도 색칠과 상관없음). 규제지역·지방은 최대 집값이 달라 단지의 reg·jb로 봄(지도 색칠·추천과 같은 budMax)
  const bs = budSaved();
  const fitOf = (r: Row) => { if (r.p == null) return "na"; if (!bs) return ""; const m = budMax(!!r.reg, r.jb), p = r.p / 1e4; return p <= m ? "in" : p <= m * 1.1 ? "near" : "out"; };
  const rows = ok ? ok.rows.map((r) => ({ ...r, fit: fitOf(r) })) : [], cr: Crit = { ...c, bud: c.bud && bs, cm: ok?.work ? c.cm : 0 };
  const hit = ok ? pick(rows, cr) : [];
  // 0곳이면: 조건 하나만 빼면 가장 많이 나오는 것(내 조건으로 찾기와 같은 방식)
  const RX: [keyof Crit, string][] = [["bud", "예산 안만"], ["cm", `출퇴근 ${c.cm}분`], ["stn", `역 ${dist(c.stn)}`], ["sch", `배정 초등학교 ${dist(c.sch)}`], ["hh", `세대수 ${c.hh.toLocaleString()}+`], ["age", `연차 ${c.age}년`], ["exact", "위치가 정확한 단지만"]];
  const relax = ok && !hit.length ? RX.filter(([k]) => cr[k]).map(([k, t]) => ({ k, t, n: pick(rows, { ...cr, [k]: CRIT0[k] }).length })).sort((a, b) => b.n - a.n)[0] : undefined;
  const shown = more ? hit : hit.slice(0, SHOW);
  const numOpt = (v: number) => String(v);
  // 화면이 넓어 일부 구·시만 찾았으면: 그 고르기에 쓴 조건(예산 안만·출퇴근)을 바꾸면 다시 고름.
  // 아래 '이 조건 빼기'는 다시 고르지 않고 지금 찾은 구·시 안에서만 다시 거름(안내한 곳 수와 같게)
  const want = `${c.bud && bs}|${S?.work ? c.cm : 0}`, got = ok?.pk ? `${ok.pk.bud}|${ok.pk.cm}` : want;
  const keep = useRef<string | null>(null);
  useEffect(() => { const k = keep.current; keep.current = null; if (k === want) return; if (!busy && got !== want) run(); }, [want, got, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const sd: Record<string, [number, string, string, string][]> = {};
  lv.forEach((x) => (sd[x[1]] = sd[x[1]] || []).push(x));
  return (
    <>
      <Head t="조건 겹쳐 찾기" m="지금 지도 화면 안에서 모두 맞는 단지" />
      <div className="sec find" style={{ borderTop: 0 }}>
        <h5>내 예산 <em>{bs ? `수도권 ${eokM(budMax(false) * 1e4)} · 규제지역 ${eokM(budMax(true) * 1e4)} · 지방 ${eokM(budMax(false, true) * 1e4)}` : "내 예산을 정하면 쓸 수 있어요"}</em></h5>
        <Seg items={[["0", "상관없음"], ["1", "예산 안만"]]} cur={c.bud && bs ? "1" : "0"} dis={!bs} on={(v) => set({ bud: v === "1" })} />
        <h5>출퇴근 <em>{S?.work ? `${S.work.n.slice(0, 12)} · 지하철 추정` : "내 예산에서 직장을 정하면 쓸 수 있어요"}</em></h5>
        <Seg items={[["0", "상관없음"], ["30", "30분"], ["45", "45분"], ["60", "60분"], ["90", "90분 이내"]]} cur={numOpt(c.cm)} dis={!S?.work} on={(v) => set({ cm: +v })} />
        <h5>지하철역까지 <em>직선거리</em></h5>
        <Seg items={[["0", "상관없음"], ["0.5", "500m"], ["1", "1km"], ["1.5", "1.5km 이내"]]} cur={numOpt(c.stn)} on={(v) => set({ stn: +v })} />
        <h5>배정 초등학교까지 <em>직선거리</em></h5>
        <Seg items={[["0", "상관없음"], ["0.3", "300m"], ["0.5", "500m"], ["1", "1km 이내"]]} cur={numOpt(c.sch)} on={(v) => set({ sch: +v })} />
        <h5>세대수 <em>자료 있는 단지만</em></h5>
        <Seg items={[["0", "상관없음"], ["300", "300+"], ["500", "500+"], ["1000", "1,000+"]]} cur={numOpt(c.hh)} on={(v) => set({ hh: +v })} />
        <h5>연차</h5>
        <Seg items={[["0", "상관없음"], ["5", "5년"], ["10", "10년"], ["20", "20년 이내"]]} cur={numOpt(c.age)} on={(v) => set({ age: +v })} />
        <label className="tgl fx">위치가 정확한 단지만<input type="checkbox" className="sw" checked={c.exact} onChange={(e) => set({ exact: e.target.checked })} /></label>
        <div className="cap">거리는 모두 직선(실제 길은 더 길어요)</div>
        {JSON.stringify(c) !== JSON.stringify(CRIT0) && (
          <ResetBtn t="조건 초기화" what="고른 조건을 모두 '상관없음'으로, 정렬은 가격 낮은 순으로 돌려요"
            on={() => { try { localStorage.removeItem("ynFind"); } catch { /* 없어도 동작 */ } setC(CRIT0); }} />
        )}
      </div>
      <div className="sec find">
        <div className="fhead">
          {busy ? <b>찾는 중…</b> : ok ? <b>{hit.length.toLocaleString()}곳 <small>/ {ok.rows.length.toLocaleString()}곳 중 · {ok.area} · {ok.size} 최근 실거래</small></b> : res && "err" in res ? <b className="ferr">{res.err}</b> : null}
          <button className="btn o" disabled={busy} onClick={() => { at.current = null; run(); }}>이 지도 화면에서 다시 찾기</button>
        </div>
        {relax && relax.n > 0 && !busy && (
          <div className="cap">'{relax.t}' 조건을 빼면 {relax.n.toLocaleString()}곳이 맞아요 <button className="qb hit" onClick={() => { keep.current = relax.k === "bud" ? `false|${S?.work ? c.cm : 0}` : relax.k === "cm" ? `${c.bud && bs}|0` : null; set({ [relax.k]: CRIT0[relax.k] }); }}>이 조건 빼기</button></div>
        )}
        {ok && !busy && (ok.pk || ok.li != null) && (
          <div className="farea">
            {ok.pk && <div className="cap">{ok.pk.none ? `예산 안 단지가 있는 구·시가 없어 ${ok.pk.by || "지도 가운데"}에서 가까운 ${ok.pk.n}곳에서 찾았어요`
              : `지도 화면이 넓어 구·시 ${ok.pk.of}곳 중 ${ok.pk.by || "지도 가운데"}에서 가까운 ${ok.pk.bud ? "예산 안 단지가 있는 " : ""}${ok.pk.n}곳에서 찾았어요`}: {ok.pk.names}</div>}
            <select value="" onChange={(e) => { if (e.target.value) { at.current = +e.target.value; run(); } }} aria-label="다른 구·시에서 찾기">
              <option value="">다른 구·시에서 찾기</option>
              {Object.entries(sd).map(([s, ls]) => <optgroup key={s} label={s}>{ls.map((l) => <option key={l[0]} value={l[0]}>{l[3]}</option>)}</optgroup>)}
            </select>
          </div>
        )}
        {ok && (
          <>
            <div className="seg">
              {([["p", "가격 낮은 순"], ["cnt", "거래 많은 순"], ["stn", "역 가까운 순"]] as Pair[]).map(([v, t]) => (
                <button key={v} className={c.sort === v ? "on" : ""} onClick={() => set({ sort: v as Crit["sort"] })}>{t}</button>
              ))}
            </div>
            <div className="list flist">
              {shown.map((r) => (
                <div key={r.i} onClick={() => call("goApt", r.i, r.li, { map: true })}>
                  <span>{r.name} <small style={{ color: "#888" }}>{r.f} {r.umd}{r.ap ? " · 위치 근사" : ""}</small>
                    <small className="mt">
                      {[r.stn ? `${r.stn.n}역 ${dist(r.stn.d)}` : "", r.sch ? `${r.sch.n} ${dist(r.sch.d)}(도보 ${walkMin(r.sch.d)}분)` : "",
                        r.cm != null ? `출퇴근 약 ${r.cm}분` : "", r.hh ? `${r.hh.toLocaleString()}세대` : "", r.age ? `${r.age}년차` : ""].filter(Boolean).join(" · ")}
                    </small></span>
                  <span className={`fp ${r.fit}`}>{eokM(r.p)}</span>
                </div>
              ))}
            </div>
            {hit.length > SHOW && !more && <button className="btn o" style={{ width: "100%" }} onClick={() => setMore(true)}>{hit.length - SHOW}곳 더 보기</button>}
            <div className="mact">
              <button className="btn g" disabled={!hit.length} onClick={() => { call("findMark", hit.map((r) => r.i)); call("alertBox", `지도에 ${Math.min(300, hit.length)}곳을 보라색 고리로 표시했어요`); }}>지도에 표시</button>
              <button className="btn o" onClick={() => call("findClear")}>표시 지우기</button>
            </div>
          </>
        )}
        <More t="기준·출처"><div className="src">가격: 고른 면적의 최근 매매 실거래(국토교통부). 예산 판정은 내 예산 계산(월 상환을 적었으면 월 상환·부대비용 반영)과 같아요.
          출퇴근: 직장·단지 각 1.5km 안 역까지 걷기 + 지하철 역간 거리로 낸 추정(버스·배차 대기 빠짐). 역: 가까운 지하철역 직선거리.
          배정 초등학교: 통학구역 자료(한국교육시설안전원)의 배정 학교 위치까지 직선거리, 도보 분은 직선×1.3·시속 4.5km 가정. 세대수·연차: 공동주택관리정보·실거래의 건축년도. 값이 없는 단지는 그 조건을 켜면 빠져요. 위치가 근사(동·구 중심)인 단지는 거리도 근사예요.</div></More>
      </div>
    </>
  );
}
