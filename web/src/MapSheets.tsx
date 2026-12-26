// 지도에서 누르는 개발호재·청약 화면(시트 안): 택지지구, 철도 노선, 청약 목록, 청약 단지
// 값은 기존 코드(openTown·openRail·aplSheet·openApl)가 만들어 넘기고, 여기서는 배치만 맡는다
import { useState } from "react";
import { call } from "./bridge";
import { Head } from "./ui";
import { Dot, More } from "./viz";
import { AplMine, MyAplBox, useAplMe, APL_KEYS } from "./AplMe";
import { Basis } from "./Basis";
import { match, specials, spTable, ZONE_TXT, type Notice, type SpInc, type BudFam } from "./map/apl";
import { sidoOf } from "./map/sido";
import { budMax } from "./map/budget";
import { val } from "./map/policy";
import { eok } from "./map/util";
import { useNavState } from "./navMem";

const top0 = { borderTop: 0 } as const;

/** gosi: 자료에 실린 가장 최근 고시 달(YYYY-MM) · geom: 지구경계 파일 작성일 — 둘 다 빌드가 자료에서 읽음(core.json meta.town) */
export interface Town { n: string; t: string; stage: string; dates: [string, string][]; chg: string; area: string; pop: number; hh: number; loc: string; upd: string; poly: boolean; gosi?: string; geom?: string }
export function TownSheet({ d }: { d: Town }) {
  return (
    <>
      <Head t={d.n} m={<><span className="kd">택지</span>{d.t} · 현재 단계 <b>{d.stage}</b></>} />
      <div className="sec" style={top0}>
        <h4>공식 단계</h4>
        <table className="tr"><tbody>
          {d.dates.map(([s, v], k) => <tr key={k}><td>{s}</td><td>{v || <span className="tag">자료 없음</span>}</td></tr>)}
          {d.chg && <tr><td>최근 계획 변경</td><td>{d.chg}</td></tr>}
        </tbody></table>
        <div className="cap">준공예정은 계획상 날짜(바뀔 수 있음) · 보상·착공·청약 일정은 자료에 없음</div>
      </div>
      <div className="sec">
        <h4>규모</h4>
        <div className="nums">
          <div><small>면적</small><b>{d.area}</b></div>
          <div><small>계획인구</small><b>{d.pop ? d.pop.toLocaleString() + "명" : "-"}</b></div>
          <div><small>건설호수</small><b>{d.hh ? d.hh.toLocaleString() + "호" : "-"}</b></div>
        </div>
        <div className="cap">{d.loc}</div>
        <More t="출처">
          <div className="src">국토교통부·한국국토정보공사 택지정보 지구정보({d.gosi ? `${d.gosi.replace("-", ".")} 고시까지 반영, ` : ""}자료 수정일 {d.upd}) · {d.poly ? `경계: 택지정보 공간자료 지구경계${d.geom ? `(${d.geom})` : ""}` : "경계 자료가 없어 동 중심에 면적만큼 원으로 그린 근사"} · 가격 전망 없음</div>
        </More>
      </div>
    </>
  );
}

export interface Rail { n: string; st: string; open: string; src: string; stations: string }
export function RailSheet({ r }: { r: Rail }) {
  return (
    <>
      <Head t={r.n} m={<><span className="kd">철도</span>지도상 상태 <b>{r.st}</b></>} />
      <div className="sec" style={top0}>
        <table className="tr"><tbody>
          <tr><td>개통 목표</td><td>{r.open ? <><b>{r.open}</b> <a className="src" href={r.src} target="_blank" rel="noopener noreferrer">공식 출처</a></> : <span className="tag">공식 자료 확인 후 표시</span>}</td></tr>
          <tr><td>예정역</td><td>{r.stations || "-"}</td></tr>
        </tbody></table>
        <div className="cap">지도상 상태는 OSM 자원봉사자 입력값이라 공식 단계와 다를 수 있어요 · 가격 전망 없음</div>
        <More t="지도 표시·출처">
          <div className="src">선: 파랑 실선 운행 · 보라 긴 점선 공사 · 자주 짧은 점선 계획. 노선 모양·예정역 위치는 오픈스트리트맵 선로 자료(© OpenStreetMap contributors, ODbL). 근거 계획(국가철도망 구축계획·대도시권 광역교통 시행계획)은 확인 후 연결해요.</div>
        </More>
      </div>
    </>
  );
}

/** n: 공고 판정 정보(map/apl.ts noticeOf — 규제 여부·면적·옛 광주/전남) */
export interface AplRow { i: number; k: string; t: string; name: string; addr: string; hh: number; date: string; pub: boolean; sp: number[] | null; amt: number[]; n: Notice }
/** grp: 지도에서 같은 자리 묶음 표를 눌러 연 목록(그 자리 공고만) · h: AI 대화에서 찾은 목록의 제목(찾은 그대로 보이게 '내게 맞는 공고만'은 꺼 둠) · me: 내 청약 칸을 펼쳐 둠 */
export interface AplList { asOf: string; rows: AplRow[]; grp?: boolean; h?: string; me?: boolean }
export function AplListSheet({ d }: { d: AplList }) {
  const [m, set] = useAplMe();
  const [on, setOn] = useNavState("mine", () => !d.h && localStorage.getItem("ynAplF") === "1");
  // '예산 안만'·'사는 지역만' 칩: 공고에 갔다가 뒤로 오면 그대로(navMem.ts)
  const [budOn, setBud] = useNavState("budOn", false);
  const [area, setArea] = useNavState("area", false);
  const tgl = (b: boolean) => { setOn(b); try { localStorage.setItem("ynAplF", b ? "1" : "0"); } catch { /* 무시 */ } };
  const filled = m.age > 0;
  const bud = budOn ? { cap: budMax(false), loc: budMax(false, true) } : null;
  // 사는 곳 저장값(옛 '광주'·'전남')은 그대로 넘김: 예치금 등급은 옛 구분, 같은 지역 비교는 match 안에서 sidoOf로 맞춤
  const rows = d.rows.map((r) => ({ r, x: filled ? match(m, { pub: r.pub, sp: r.sp, amt: r.amt, sido: r.n.sido, end: r.k === "end" || r.k === "ann", n: r.n }, { bud, area }) : null }));
  const R = val("rank1"), per = (mo: number) => (mo % 12 ? `${mo}개월` : `${mo / 12}년`);
  const shown = on && filled ? rows.filter((o) => o.x!.ok) : rows;
  return (
    <>
      <Head t={d.h ?? "청약·분양"} m={d.h ? `공고 ${d.rows.length}곳 · 청약홈 ${d.asOf}` : d.grp ? `지도 같은 자리 공고 ${d.rows.length}곳 · 청약홈 ${d.asOf}` : `최근 180일 공고 ${d.rows.length}곳 · 청약홈 ${d.asOf}`} />
      <div className="sec" style={top0}>
        <MyAplBox m={m} set={set} fold={!!d.h} open={d.me} />
        <label className="tgl" style={{ marginTop: 10 }}>내게 맞는 공고만<input type="checkbox" className="sw" checked={on} onChange={(e) => tgl(e.target.checked)} /></label>
        {on && !filled && <div className="cap">위 '내 청약 가점'에 만 나이부터 적어 주세요(그 전에는 모두 보여 줘요)</div>}
        {on && filled && (m.dep == null || m.head == null || m.win5 == null || m.pays == null) && <div className="cap">'(확인 필요)': 통장에 넣은 돈·납입 횟수·세대주·최근 5년 안 당첨 중 안 적은 칸이 있어요. 적으면 판정해요</div>}
        {on && filled && <>
          <div className="aplf">
            <button className={`chip${budOn ? " on" : ""}`} onClick={() => setBud(!budOn)} aria-pressed={budOn}>예산 안만</button>
            <button className={`chip${area ? " on" : ""}`} onClick={() => setArea(!area)} disabled={!m.sido} aria-pressed={area}>사는 지역만{m.sido ? "" : "(사는 곳 선택)"}</button>
            <span className="sm">{shown.length}곳</span>
          </div>
          <More t="거른 기준">
          <div className="src">
            접수 마감 뺌 · 내가 가능성 있는 특별공급 물량이 있거나 일반공급 1순위(수도권 {per(R.cap.mo)}·그 밖 {per(R.loc.mo)}, {ZONE_TXT.hot} {per(R.hot.mo)}+세대주+5년 안 당첨 없음, 민영은 예치금)를 채운 공고. 모르는 칸이 있으면 '(확인 필요)'
            {budOn ? ` · 가장 싼 주택형 분양가 ≤ 내 예산 화면의 최대 집값(수도권 ${eok(bud!.cap)}·지방 ${eok(bud!.loc)}, 비규제 기준. 분양가는 계약금·중도금으로 나눠 내니 자금 계획은 공고문 확인)` : ""}
            {area ? " · 사는 시·도와 같은 광역권(제4조③: 수도권, 대전·세종·충남, 광주·전남, 대구·경북, 부산·울산·경남 등) 또는 행정중심복합도시·혁신도시·산업단지처럼 사는 곳 밖도 받는 지역(제4조①3호, 공고 확인)" : ""}.
            <br />거르지 못한 것: 거주 기간 우선(예: 수도권 투기과열 {val("region").resHot}년), 시·도지사의 1순위 기간 연장 공고, 위축지역(목록 확인 못 함), 주택형별 특공 배정, 소득·자산 기준, 가점 커트라인. 공고문에서 확인하세요.
          </div>
          </More>
        </>}
        <Basis k={APL_KEYS} />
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

/** pc 화면 %(apl.ts pcShow), pcx 반올림 전 %(판정용), rows 세대가 있는 유형의 소득 기준, fam 내 예산 가구 조건(저장한 적 없으면 null) */
export interface SpBox { gen: number; sp: number; amt: string; pc: number; pcx: number; hm: number; uw: number; dual: boolean; pub: boolean; rows: SpInc[]; fam: BudFam | null; ins: number; law: string; rent: boolean }
export interface Apl {
  name: string; k: string; t: string; kind: string; kind2: string; hh: number; cap: boolean; addr: string;
  ann: string; rcpt: string; win: string; move: string; sp: SpBox | null; approx: boolean; url: string; asOf: string;
  pub: boolean; spRaw: number[] | null; amt: number[]; n: Notice;
}
/** 특별공급 표: 소득 구간 + 내가 아는 자격(apl.ts spTable). 해당 없음·조건은 점 아래 작은 글 */
function Supply({ s, sido, n }: { s: SpBox; sido: string; n: Notice }) {
  const [m] = useAplMe();
  const rows = spTable(s.pub, s.rows, s.pcx, m.age > 0 ? specials(m, n) : null, s.fam);
  const T = val("spIncPriv").nw;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="hl"><span className="hlt">공급 세대수</span><span className="hlv">일반 <b>{s.gen}</b> · 특공 <b>{s.sp}</b></span></div>
      {s.amt && <div className="cap">{s.amt.replace(/^ · /, "")}</div>}
      <table className="tr spt"><tbody>
        <tr><th>특별공급</th><th>세대</th><th>내 소득 {s.pc}% ({s.hm}인{s.dual ? "·맞벌이" : ""})</th></tr>
        {rows.map((r) => <tr key={r.k}><td>{r.n}</td><td>{r.c}세대</td><td><Dot s={r.d} t={r.t} />{r.s && <small className="spw">{r.s}</small>}</td></tr>)}
        {s.ins ? <tr><td>기관추천</td><td>{s.ins}세대</td><td>추천기관 선정</td></tr> : null}
      </tbody></table>
      {s.ins ? (
        <More t="중소기업 다니면 기관추천도 보세요">
          {sido === "경기" ? (
            <div className="src">기관추천 물량 일부를 지방중소벤처기업청이 중소기업 근로자에게 추천해요. 예: 경기지방중소벤처기업청 공고(2026.12.17.) — 중소기업 재직 합산 5년 이상 또는 같은 회사 3년 이상, 고용보험 가입, 무주택세대구성원. 단지마다 추천 공고가 따로 나요.{" "}
            <a href="https://mss.go.kr/site/gyeonggi/ex/bbs/View.do?cbIdx=323&bcIdx=1073402&parentSeq=1073402" target="_blank" rel="noopener noreferrer">공고 예시</a></div>
          ) : (
            <div className="src">기관추천 물량 일부를 지방중소벤처기업청이 중소기업 근로자에게 추천해요. 자격(재직 기간·고용보험·무주택 등)과 신청 일정은 단지마다 그 지역 중소벤처기업청이 따로 내는 추천 공고로 확인하세요.</div>
          )}
        </More>
      ) : null}
      <div className="cap">소득 기준은 공고문으로 꼭 확인하세요</div>
      <More t="소득 % 계산·근거">
      <div className="src">내 소득 % = 내 예산의 가구 연봉 ÷ 12 ÷ {val("uw").year}년도 도시근로자 {s.hm}인 가구 월평균소득(청약홈 게시 기준, {s.uw.toLocaleString()}원). {s.pub ? "공공분양" : "민영주택"} 기준({s.law})으로 판정했어요. 맞벌이 = 본인·배우자 모두 소득. {s.pub ? <>2023.3.28. 이후 낳은 자녀가 있으면 기준이 10~20%p 올라가요. 민간이 짓는 국민주택은 기준이 달라요(신혼 140%·맞벌이 160%, 생애최초·신생아 130%).{s.rent ? " 분양전환 임대는 2인 가구 기준 등이 또 달라요." : ""} </> : <>맞벌이 신혼부부는 부부 각자 소득도 우선공급 {T[0][0]}%·일반공급 {T[1]?.[0]}% 이하여야 해요(우선공급에서 넘으면 일반공급). 앱은 부부 합산만 알아 조건으로 적어요. 기준을 넘어도 부동산가액이 기준 이하면 남은 물량 추첨에 신청할 수 있어요. </>}자격은 '내 청약 가점'을 적었으면 그 정보로, 아니면 내 예산 가구 조건(신혼·생애최초 구입·출산·입양·자녀 2명 이상)으로 보고, 모르면 '소득만 보면'으로 적어요. 자산·청약통장·무주택 기간 등 다른 조건과 정확한 소득 기준은 모집공고로 확인하세요.</div>
      </More>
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
        {a.sp && <Supply s={a.sp} sido={sidoOf(a.addr)} n={a.n} />}
        <AplMine n={a.n} sp={a.spRaw} />
        {a.approx && <div className="cap" style={{ marginTop: 10 }}>주소가 넓게 적혀 있어 지도 위치는 동 중심 근사예요</div>}
        <a className="btn g" style={{ background: "#7048e8" }} href={/^https?:\/\//.test(a.url) ? a.url : undefined} target="_blank" rel="noopener noreferrer">청약홈에서 모집공고 보기</a>
        <div className="cap" style={{ marginTop: 8 }}>일정·자격은 모집공고 원문으로 꼭 확인하세요 · 청약홈 분양정보({a.asOf})</div>
        <Basis k={APL_KEYS} d={a.n.ann || undefined} lab="기준일(공고일)" />
      </div>
    </>
  );
}
