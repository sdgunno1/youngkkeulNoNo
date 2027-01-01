// 구·시 시트, 큰 회사 시트, 지역 지표 표
// 값은 지도 코드(openLeaf·openJob)가 만들고, 여기서는 배치와 버튼만 맡는다
import { call } from "./bridge";
import { Head } from "./ui";
import { Dot, More } from "./viz";

const top0 = { borderTop: 0 } as const;
const Html = ({ h }: { h: string }) => <span dangerouslySetInnerHTML={{ __html: h }} />;

/** 지역 지표(KOSIS). note: 이 구·시가 아닌 곳의 값일 때 설명(예 '수원시 전체 값', '옛 중구 기준') · asOf: 모은 날 · yr: [항목, 기준 연도] */
export interface Ind { main: { v: string; t: number }[]; detail: Record<string, [string, string][]>; blog?: { u: string; t: string }; note?: string; asOf?: string; yr?: [string, string][] }
const IND_N = ["일자리 자족도", "천 명당 학원", "녹지 비율", "10만 명당 문화시설", "주민 평균 급여"], TIER = ["상위", "중간", "하위"];
export function Indicators({ r }: { r: Ind | null }) {
  if (!r) return <div className="src">KOSIS 지표 없음</div>;
  return (
    <>
      {r.note && <div className="cap" style={{ margin: "0 0 6px" }}>이 지표는 {r.note}이에요</div>}
      <div className="ind">
        {r.main.map((c, i) => [
          <div key={"n" + i}>{IND_N[i]}</div>,
          <div key={"v" + i}><b>{c.v}</b><span className={`tier t${c.t}`}>{TIER[c.t]}</span></div>,
        ])}
      </div>
      <details>
        <summary>관심사별 자세히</summary>
        {Object.entries(r.detail).map(([k, rows]) => (
          <div key={k} style={{ marginTop: 6 }}><b>{k}</b>
            <table><tbody>{rows.map((x, n) => <tr key={n}><td>{x[0]}</td><td>{x[1]}</td></tr>)}</tbody></table>
          </div>
        ))}
      </details>
      {(r.asOf || (r.yr && r.yr.length > 0)) && (
        <div className="src" style={{ marginTop: 6 }}>
          통계청 KOSIS{r.asOf ? ` ${r.asOf}에 모은 값(자동 갱신 아님)` : ""} · 상위·중간·하위는 수도권 안 비교
          {r.yr && r.yr.length > 0 && <> · 기준 연도: {r.yr.map(([k, y]) => `${k} ${y}`).join(", ")}</>}
        </div>
      )}
      {r.blog && <a className="btn o" href={r.blog.u} target="_blank" rel="noopener noreferrer">블로그 임장기: {r.blog.t}</a>}
    </>
  );
}

export interface Leaf {
  i: number; t: string; meta: string; sizes: { t: string; v: string; n: number }[];
  bud: { fc: string; max: string; msg: string } | null; flow: string;
  top: { gi: number; nm: string; umd: string; p: string }[];
  dev: { k: "town" | "rail"; i: number; ic: string; n: string; sub: string; d: string }[];
  ind: Ind | null; src: string; gosi?: string;
}
const gray = { color: "#888" };
export function LeafSheet({ d }: { d: Leaf }) {
  return (
    <>
      <Head t={d.t} m={<Html h={d.meta} />} />
      <div className="sec" style={top0}>
        <div className="kv">
          {d.sizes.map((x) => (
            <div key={x.t}><div className="sm">{x.t} 중위</div><div className="big" style={{ fontSize: 19 }}>{x.v}</div><div className="sm">{x.n}건</div></div>
          ))}
        </div>
        {d.bud && <div className="budg" style={{ marginTop: 10 }}><div className="hl" style={{ margin: 0 }}><span className="hlt">내 최대 집값 {d.bud.max}</span>{d.bud.msg && <Dot s={d.bud.fc === "in" ? "ok" : d.bud.fc === "near" ? "warn" : "bad"} t={d.bud.msg} />}</div></div>}
      </div>
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: d.flow }} />
      <div className="sec"><h4>거래 많은 단지</h4>
        <div className="list">
          {d.top.map((x) => (
            <div key={x.gi} onClick={() => call("goApt", x.gi, d.i)}><span>{x.nm} <small style={gray}>{x.umd}</small></span><span>{x.p}</span></div>
          ))}
        </div>
      </div>
      <div className="sec"><h4>주변 개발호재 <span className="tag">철도 노선은 실제 위치</span></h4>
        {d.dev.length ? (
          <>
            <div className="list">
              {d.dev.map((x) => (
                <div key={x.k + x.i} onClick={() => call(x.k === "town" ? "openTown" : "openRail", x.i)}>
                  <span><em className="kd">{x.ic}</em>{x.n} <small style={gray}>{x.sub}</small></span><span>약 {x.d}km</span>
                </div>
              ))}
            </div>
            <div className="cap">직선거리 · 택지 단계는 국토교통부 택지정보{d.gosi ? `(${d.gosi.replace("-", ".")} 고시까지 반영)` : ""}, 철도는 노선 위치만</div>
          </>
        ) : <div className="cap">5km 안 개발호재 없음</div>}
      </div>
      <div className="sec"><h4>지역 지표</h4><Indicators r={d.ind} /></div>
      <div className="sec src">출처: 국토교통부 실거래가 상세({d.src}, 해제 거래 제외) · 통계청 KOSIS</div>
    </>
  );
}

/** 거래 신고가 없어 가격을 못 보여 주는 단지(새 아파트·임대) */
export interface NtD { n: string; kind: string; meta: string; addr: string; use: string; hh: number; dong: number; top: number; park: number; heat: string; isNew: boolean; q: string }
export function NtSheet({ d }: { d: NtD }) {
  const rent = d.kind === "임대", rows: [string, string][] = [["주소", d.addr], ["준공", d.use], ["세대수", d.hh ? d.hh.toLocaleString() + "세대" : ""], ["동수", d.dong ? d.dong + "개 동" : ""], ["최고층", d.top ? d.top + "층" : ""], ["주차", d.park ? d.park.toLocaleString() + "대" + (d.hh ? ` (세대당 ${(d.park / d.hh).toFixed(1)}대)` : "") : ""], ["난방", d.heat]];
  return (
    <>
      <Head t={d.n} m={<><span className="kd">{rent ? "임대 단지" : "거래 없음"}</span>{d.meta}</>} />
      <div className="sec" style={top0}>
        <p className="ntp">{rent ? "임대 아파트라 매매 가격이 없어요." : d.isNew ? "새 아파트라 아직 신고된 매매가 없어요. 첫 매매가 신고되면 가격이 나와요." : "최근 3년 안에 신고된 매매가 없어요."}</p>
        <table className="tr ntt"><tbody>{rows.filter((r) => r[1]).map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td></tr>)}</tbody></table>
        {!rent && <div className="abtns"><a className="btn o" href={`https://search.naver.com/search.naver?query=${d.q}`} target="_blank" rel="noopener noreferrer">매물 보기 (네이버 검색)</a></div>}
      </div>
      <div className="sec src">출처: 공동주택관리정보(K-apt) · 국토교통부 아파트 매매 실거래가 · 위치와 건물 모양은 브이월드</div>
    </>
  );
}
export interface Job { n: string; meta: string; cnt: number; ym: string; loc: string; f: string; ind: Ind | null }
export function JobSheet({ d }: { d: Job }) {
  return (
    <>
      <Head t={d.n} m={<><span className="kd">회사</span>{d.meta}</>} />
      <div className="sec" style={top0}>
        <div className="kv"><div><div className="sm">국민연금 가입자 수</div><div className="big">{d.cnt.toLocaleString()}명</div><div className="sm">{d.ym} 기준</div></div></div>
        <div className="cap">본사에 모아 신고하기도 해서 이 위치 근무 인원과 다를 수 있어요 · 위치: {d.loc}</div>
      </div>
      <div className="sec"><h4>{d.f} 지역 지표</h4><Indicators r={d.ind} /></div>
      <div className="sec src">출처: 국민연금공단 가입 사업장 내역({d.ym}) · 법인, 가입자 1,000명 이상만</div>
    </>
  );
}
