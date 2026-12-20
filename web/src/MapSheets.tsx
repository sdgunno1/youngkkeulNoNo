// 지도에서 누르는 개발호재·청약 화면(시트 안): 택지지구, 철도 노선, 청약 목록, 청약 단지
// 값은 기존 코드(openTown·openRail·aplSheet·openApl)가 만들어 넘기고, 여기서는 배치만 맡는다
import { useState } from "react";
import { call } from "./bridge";
import { Head } from "./ui";
import { AplMine, MyAplBox, useAplMe } from "./AplMe";
import { CAPITAL, match, sidoOf } from "./map/apl";
import { budMax } from "./map/budget";
import { eok } from "./map/util";

const top0 = { borderTop: 0 } as const;

export interface Town { n: string; t: string; stage: string; dates: [string, string][]; chg: string; area: string; pop: number; hh: number; loc: string; upd: string; poly: boolean }
export function TownSheet({ d }: { d: Town }) {
  return (
    <>
      <Head t={`🏗️ ${d.n}`} m={<>{d.t} 택지 · 현재 단계: <b>{d.stage}</b></>} />
      <div className="sec" style={top0}>
        <h4>공식 단계</h4>
        <table className="tr"><tbody>
          {d.dates.map(([s, v], k) => <tr key={k}><td>{s}</td><td>{v || <span className="tag">자료 없음</span>}</td></tr>)}
          {d.chg && <tr><td>최근 계획 변경</td><td>{d.chg}</td></tr>}
        </tbody></table>
        <div className="src" style={{ marginTop: 6 }}>준공예정은 계획상 날짜라 바뀔 수 있어요. 토지보상·착공·청약 일정은 이 자료에 없어요.</div>
      </div>
      <div className="sec">
        <h4>규모</h4>
        <table className="tr"><tbody>
          <tr><td>면적</td><td>{d.area}</td></tr>
          <tr><td>계획인구</td><td>{d.pop ? d.pop.toLocaleString() + "명" : "-"}</td></tr>
          <tr><td>건설호수</td><td>{d.hh ? d.hh.toLocaleString() + "호" : "-"}</td></tr>
          <tr><td>위치</td><td style={{ textAlign: "left" }}>{d.loc}</td></tr>
        </tbody></table>
      </div>
      <div className="sec src">
        출처: 국토교통부·한국국토정보공사 택지정보 지구정보(2026-10 고시 기준, 자료 수정일 {d.upd}). 가격 전망은 제공하지 않아요.<br />
        {d.poly ? "지도 위 경계: 택지정보 공간자료 지구경계(2026-11-26)." : "이 지구는 경계 자료가 없어 동 중심에 면적만큼 원으로 그린 근사예요."}
      </div>
    </>
  );
}

export interface Rail { n: string; st: string; open: string; src: string; stations: string }
export function RailSheet({ r }: { r: Rail }) {
  return (
    <>
      <Head t={`🚆 ${r.n}`} m={`철도 · 지도상 상태: ${r.st}`} />
      <div className="sec" style={top0}>
        <table className="tr"><tbody>
          <tr><td>노선 모양</td><td>오픈스트리트맵 선로 자료(실제 위치)</td></tr>
          <tr><td>지도상 상태</td><td>{r.st} <span className="src">(파랑 실선 운행 · 보라 긴 점선 공사 · 자주 짧은 점선 계획)</span></td></tr>
          <tr><td>개통 목표</td><td>{r.open ? <><b>{r.open}</b> <a className="src" href={r.src} target="_blank" rel="noopener">공식 출처</a></> : <span className="tag">공식 자료 확인 후 표시</span>}</td></tr>
          <tr><td>예정역</td><td>{r.stations || "-"} <span className="src">(오픈스트리트맵 위치)</span></td></tr>
          <tr><td>근거 계획</td><td>국가철도망 구축계획 · 대도시권 광역교통 시행계획 (확인 후 연결)</td></tr>
        </tbody></table>
        <div className="fit na" style={{ marginTop: 10, fontSize: 12 }}>지도상 상태는 오픈스트리트맵 자원봉사자가 입력한 값이라 공식 단계와 다를 수 있어요. 가격 전망은 쓰지 않아요.</div>
        <div className="src" style={{ marginTop: 6 }}>노선 자료 © OpenStreetMap contributors (ODbL)</div>
      </div>
    </>
  );
}

export interface AplRow { i: number; k: string; t: string; name: string; addr: string; hh: number; date: string; pub: boolean; sp: number[] | null; amt: number[] }
export interface AplList { asOf: string; rows: AplRow[] }
export function AplListSheet({ d }: { d: AplList }) {
  const [m, set] = useAplMe();
  const [on, setOn] = useState(() => localStorage.getItem("ynAplF") === "1");
  const [budOn, setBud] = useState(false);
  const [area, setArea] = useState(false);
  const tgl = (b: boolean) => { setOn(b); try { localStorage.setItem("ynAplF", b ? "1" : "0"); } catch { /* 무시 */ } };
  const filled = m.age > 0;
  const bud = budOn ? { cap: budMax(false), loc: budMax(false, true) } : null;
  const rows = d.rows.map((r) => {
    const sido = sidoOf(r.addr);
    return { r, x: filled ? match(m, { pub: r.pub, sp: r.sp, amt: r.amt, sido, end: r.k === "end" || r.k === "ann" }, { bud, area }) : null };
  });
  const shown = on && filled ? rows.filter((o) => o.x!.ok) : rows;
  return (
    <>
      <Head t="청약·분양" m={`최근 180일 모집공고 · 전국 ${d.rows.length}곳 (청약홈 ${d.asOf} 받음)`} />
      <div className="sec" style={top0}>
        <MyAplBox m={m} set={set} />
        <label className="tgl" style={{ marginTop: 10 }}>내게 맞는 공고만<input type="checkbox" className="sw" checked={on} onChange={(e) => tgl(e.target.checked)} /></label>
        {on && !filled && <div className="fit near" style={{ fontSize: 12 }}>위 '내 청약 가점·특별공급'에 만 나이부터 적어 주세요. 그 전에는 모든 공고를 보여 줘요.</div>}
        {on && filled && <>
          <div className="aplf">
            <button className={`chip${budOn ? " on" : ""}`} onClick={() => setBud(!budOn)}>{budOn ? "✓ " : ""}예산 안만</button>
            <button className={`chip${area ? " on" : ""}`} onClick={() => setArea(!area)} disabled={!m.sido}>{area ? "✓ " : ""}사는 지역만{m.sido ? "" : "(사는 곳 선택)"}</button>
            <span className="sm">{shown.length}곳</span>
          </div>
          <div className="src" style={{ margin: "4px 0 2px" }}>
            거른 기준: 접수 마감 뺌 · 내가 가능성 있는 특별공급 물량이 있거나 일반공급 1순위 통장 기간(수도권 1년·그 밖 6개월)을 채운 공고
            {budOn ? ` · 가장 싼 주택형 분양가 ≤ 내 예산 화면의 최대 집값(수도권 ${eok(bud!.cap)}·지방 ${eok(bud!.loc)}, 비규제 기준. 분양가는 계약금·중도금으로 나눠 내니 자금 계획은 공고문 확인)` : ""}
            {area ? " · 사는 시·도(수도권은 서울·경기·인천 함께, 세종은 전국)" : ""}.
            <br />자료에 없어 거르지 못한 것: 해당 지역 거주 기간 요건, 예치금, 투기과열·청약과열 여부(1순위 2년), 주택형별 특공 배정, 소득·자산 기준, 가점 커트라인. 공고문에서 확인하세요.
          </div>
        </>}
      </div>
      <div className="sec list" style={top0}>
        {shown.length === 0 && <div className="sm" style={{ cursor: "default" }}>조건에 맞는 공고가 없어요. 칩을 끄거나 내 정보를 확인해 보세요.</div>}
        {shown.map(({ r, x }) => (
          <div key={r.i} onClick={() => call("aplGo", r.i)}>
            <span><span className={`tag apl-t ${r.k}`}>{r.t}</span> {r.name}<small style={{ display: "block", color: "#888", marginTop: 2 }}>{r.addr} · {r.hh.toLocaleString()}세대{r.pub ? " · 국민" : ""}</small>
              {x && x.why.length > 0 && r.k !== "end" && <small className="mywhy">내 기준: {x.why.join(" · ")}{x.ok ? "" : ` (${x.out})`}</small>}
            </span>
            <span style={{ whiteSpace: "nowrap", color: "#888", fontSize: 12 }}>{r.date}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export interface SpBox { gen: number; sp: number; amt: string; pc: number; hm: number; dual: boolean; pub: boolean; rows: [string, number, string][]; ins: number; law: string; rent: boolean }
export interface Apl {
  name: string; k: string; t: string; kind: string; kind2: string; hh: number; cap: boolean; addr: string;
  ann: string; rcpt: string; win: string; move: string; sp: SpBox | null; approx: boolean; url: string; asOf: string;
  pub: boolean; spRaw: number[] | null; amt: number[];
}
function Supply({ s }: { s: SpBox }) {
  return (
    <div style={{ marginTop: 12 }}>
      <h4 style={{ margin: "0 0 6px" }}>공급 세대수</h4>
      <div className="sm2">일반 {s.gen}세대 · 특별공급 {s.sp}세대{s.amt}</div>
      <table className="tr"><tbody>
        <tr><th>특별공급</th><th>세대</th><th>내 소득 {s.pc}% ({s.hm}인{s.dual ? "·맞벌이" : ""})</th></tr>
        {s.rows.map(([n, c, v]) => <tr key={n}><td>{n}</td><td>{c}세대</td><td>{v}</td></tr>)}
        {s.ins ? <tr><td>기관추천</td><td>{s.ins}세대</td><td>추천기관 선정</td></tr> : null}
      </tbody></table>
      {s.ins ? (
        <div className="fit na" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.6 }}>
          <b>중소기업 다니면 기관추천도 보세요.</b> 기관추천 물량 일부를 지방중소벤처기업청이 중소기업 근로자에게 추천해요. 예: 경기지방중소벤처기업청 공고(2026.12.17.) — 중소기업 재직 합산 5년 이상 또는 같은 회사 3년 이상, 고용보험 가입, 무주택세대구성원. 단지마다 추천 공고가 따로 나요.{" "}
          <a href="https://mss.go.kr/site/gyeonggi/ex/bbs/View.do?cbIdx=323&bcIdx=1073402&parentSeq=1073402" target="_blank">공고 예시</a>
        </div>
      ) : null}
      <div className="src">내 소득 % = 내 예산의 가구 연봉 ÷ 12 ÷ 2025년도 도시근로자 {s.hm}인 가구 월평균소득(청약홈 게시 기준). {s.pub ? "공공분양" : "민영주택"} 기준({s.law}, 2026-12-21 확인)으로 판정했어요. 맞벌이 = 본인·배우자 모두 소득. {s.pub ? <>2023.3.28. 이후 낳은 자녀가 있으면 기준이 10~20%p 올라가요. 민간이 짓는 국민주택은 기준이 달라요(신혼 140%·맞벌이 160%, 생애최초·신생아 130%).{s.rent ? " 분양전환 임대는 2인 가구 기준 등이 또 달라요." : ""} </> : "기준을 넘어도 부동산가액이 기준 이하면 남은 물량 추첨에 신청할 수 있어요. "}자산·청약통장·무주택 기간 등 다른 조건과 정확한 소득 기준은 모집공고로 확인하세요.</div>
    </div>
  );
}
export function AplSheet({ a }: { a: Apl }) {
  return (
    <>
      <Head t={a.name} m={<><span className={`tag apl-t ${a.k}`}>{a.t}</span> {a.kind}{a.kind2 ? " · " + a.kind2 : ""} · {a.hh.toLocaleString()}세대{a.cap ? " · 분양가상한제" : ""}</>} />
      <div className="sec" style={top0}>
        <table className="tr"><tbody>
          <tr><td>공급 위치</td><td>{a.addr}</td></tr>
          <tr><td>모집공고일</td><td>{a.ann}</td></tr>
          <tr><td>청약 접수</td><td>{a.rcpt}</td></tr>
          <tr><td>당첨자 발표</td><td>{a.win}</td></tr>
          <tr><td>입주 예정</td><td>{a.move}</td></tr>
        </tbody></table>
        {a.sp && <Supply s={a.sp} />}
        <AplMine pub={a.pub} sp={a.spRaw} capital={CAPITAL.has(sidoOf(a.addr))} />
        {a.approx && <div className="fit na" style={{ marginTop: 10, fontSize: 12 }}>주소가 '○○동 일원'처럼 넓게 적혀 있어 지도 위치는 동 중심 근사예요.</div>}
        <a className="btn g" style={{ background: "#7048e8" }} href={/^https?:\/\//.test(a.url) ? a.url : undefined} target="_blank" rel="noopener">청약홈에서 모집공고 보기</a>
        <div className="src" style={{ marginTop: 8 }}>출처: 한국부동산원 청약홈 분양정보(공공데이터포털, {a.asOf} 받음). 일정·자격은 반드시 모집공고 원문으로 확인하세요.</div>
      </div>
    </>
  );
}
