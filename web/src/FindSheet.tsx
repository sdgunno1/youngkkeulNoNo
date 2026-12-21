// 조건 겹쳐 찾기(시트): 지금 지도 화면 안 단지를 예산·출퇴근·역·배정 초등학교·세대수·연차로 함께 거른다
// 값은 지도 코드(findRun)가 앱 자료로 만들고, 거르기는 map/find.ts. 조건은 이 기기 localStorage "ynFind"에만 저장
import { useEffect, useState } from "react";
import { call, useYN, type Pair } from "./bridge";
import { Head } from "./ui";
import { More } from "./viz";
import { pick, readCrit, walkMin, type Crit, type Row } from "./map/find";
import { eokM, dist } from "./map/util";

export interface FindRes { rows: Row[]; area: string; size: string; bon: boolean; work: string; at: number }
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
  const [res, setRes] = useState<Res>(d.last);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const run = () => {
    setBusy(true);
    Promise.resolve(call("findRun") as Promise<Res>).then((r) => { setRes(r); setBusy(false); setMore(false); })
      .catch(() => { setRes({ err: "자료를 불러오지 못했어요" }); setBusy(false); });
  };
  useEffect(() => { if (!d.last) run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Crit>) => setC((o) => {
    const n = { ...o, ...p };
    try { localStorage.setItem("ynFind", JSON.stringify(n)); } catch { /* 저장 못 해도 동작 */ }
    return n;
  });
  const S = yn?.S;
  const ok = res && "rows" in res ? res : null;
  const hit = ok ? pick(ok.rows, { ...c, bud: c.bud && ok.bon, cm: ok.work ? c.cm : 0 }) : [];
  const shown = more ? hit : hit.slice(0, SHOW);
  const numOpt = (v: number) => String(v);
  return (
    <>
      <Head t="조건 겹쳐 찾기" m="지금 지도 화면 안에서 모두 맞는 단지" extra={<button onClick={() => call("budSheet")} aria-label="내 예산">←</button>} />
      <div className="sec find" style={{ borderTop: 0 }}>
        <h5>내 예산 <em>{S?.bon ? "" : "내 예산을 켜면 쓸 수 있어요"}</em></h5>
        <Seg items={[["0", "상관없음"], ["1", "예산 안만"]]} cur={c.bud ? "1" : "0"} dis={!S?.bon} on={(v) => set({ bud: v === "1" })} />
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
      </div>
      <div className="sec find">
        <div className="fhead">
          {busy ? <b>찾는 중…</b> : ok ? <b>{hit.length.toLocaleString()}곳 <small>/ {ok.rows.length.toLocaleString()}곳 중 · {ok.area} · {ok.size} 최근 실거래</small></b> : res && "err" in res ? <b className="ferr">{res.err}</b> : null}
          <button className="btn o" disabled={busy} onClick={run}>이 지도 화면에서 다시 찾기</button>
        </div>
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
