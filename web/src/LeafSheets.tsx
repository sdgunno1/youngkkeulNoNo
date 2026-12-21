// 구·시 시트, 큰 회사 시트, 지도에 표시 시트, 지역 지표 표
// 값은 지도 코드(openLeaf·openJob·laySheet)가 만들고, 여기서는 배치와 버튼만 맡는다
import { call, useYN } from "./bridge";
import { Head } from "./ui";
import { Dot, More } from "./viz";

const top0 = { borderTop: 0 } as const;
const Html = ({ h }: { h: string }) => <span dangerouslySetInnerHTML={{ __html: h }} />;

export interface Ind { main: { v: string; t: number }[]; detail: Record<string, [string, string][]>; blog?: { u: string; t: string } }
const IND_N = ["일자리 자족도", "천 명당 학원", "녹지 비율", "10만 명당 문화시설", "주민 평균 급여"], TIER = ["상위", "중간", "하위"];
export function Indicators({ r }: { r: Ind | null }) {
  if (!r) return <div className="src">KOSIS 지표 없음</div>;
  return (
    <>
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
      {r.blog && <a className="btn o" href={r.blog.u} target="_blank" rel="noopener">블로그 임장기: {r.blog.t}</a>}
    </>
  );
}

export interface Leaf {
  i: number; t: string; meta: string; sizes: { t: string; v: string; n: number }[];
  bud: { fc: string; max: string; msg: string } | null; flow: string;
  top: { gi: number; nm: string; umd: string; p: string }[];
  dev: { k: "town" | "rail"; i: number; ic: string; n: string; sub: string; d: string }[];
  ind: Ind | null; src: string;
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
            <div className="cap">직선거리 · 택지 단계는 국토교통부 택지정보(2026-10 고시), 철도는 노선 위치만</div>
          </>
        ) : <div className="cap">5km 안 개발호재 없음</div>}
      </div>
      <div className="sec"><h4>지역 지표</h4><Indicators r={d.ind} /></div>
      <div className="sec src">출처: 국토교통부 실거래가 상세({d.src}, 해제 거래 제외) · 통계청 KOSIS</div>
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

export interface Lay { layers: { k: string; t: string; sub: string }[] }
export function LayerSheet({ d }: { d: Lay }) {
  const S = useYN()?.S;
  if (!S) return null;
  return (
    <>
      <Head t="지도에 표시" />
      <div className="sec lay" style={top0}><h4>구·시 색깔 기준</h4>
        {d.layers.map((x) => (
          <label key={x.k}><span>{x.t}<small>{x.sub}</small></span>
            <input type="radio" name="ly" className="sw" value={x.k} checked={S.layer === x.k} onChange={() => call("setLayer", x.k)} /></label>
        ))}
      </div>
      <div className="sec lay"><h4>땅 쓰임새</h4>
        <label><span>상업지역(상권)<small>확대하면 분홍으로 · 국토부 용도지역(브이월드)</small></span>
          <input type="checkbox" className="sw" checked={!!S.zone} onChange={(e) => { call("setZoneOn", e.target.checked); call("railState"); }} /></label>
      </div>
      <div className="sec lay"><h4>개발호재</h4>
        <label><span>철도 노선 + 택지지구<small>철도는 OSM, 택지는 국토부 공식 단계 · 크게 확대하면 토지이용계획</small></span>
          <input type="checkbox" className="sw" checked={!!S.dev} onChange={(e) => call("setDev", e.target.checked)} /></label>
        <label>재개발·재건축 정비구역<span className="tag">준비 중</span></label>
      </div>
      <div className="sec lay"><h4>매물</h4>
        <label><span>매물 표시<small>공식 공개 API가 없어 단지 화면에서 검색으로 연결</small></span><span className="tag off">불가</span></label>
      </div>
    </>
  );
}
