// 단지 상세(시트 안): 면적 탭, 최근 실거래가, 그래프, 요약 카드, 주변 칩, 내 예산, 거래 내역
// 숫자 계산은 기존 코드(openApt)가 하고, 여기서는 배치와 버튼 동작만 맡는다
import { call } from "./bridge";
import { Indicators, type Ind } from "./LeafSheets";
import { CostBox, type CostIn } from "./CostBox";
import { MemoBox } from "./Memo";
import { JeonseBox, type JeoIn } from "./JeonseBox";

/** 관심단지 새 소식(지난 확인 이후 새로 반영된 실거래) */
export interface NewsV { n: number; cx: number; since: string; items: { d: string; a: number; fl: number; p: string; dp: string }[] }
export function NewsBox({ v }: { v: NewsV }) {
  return (
    <div className="news">
      <div><b>🔔 새 거래 {v.n}건</b><small> 지난 확인({v.since}) 뒤 새로 반영된 실거래{v.cx ? ` · 해제로 바뀐 거래 ${v.cx}건` : ""}</small></div>
      {v.items.length > 0 && (
        <table className="tr"><tbody>
          {v.items.map((t, k) => <tr key={k}><td>{t.d}</td><td>{t.a}㎡</td><td>{t.fl}층</td><td><b>{t.p}</b>{t.dp && <small> {t.dp}</small>}</td></tr>)}
        </tbody></table>
      )}
      {v.n > v.items.length && <small>최근 {v.items.length}건만 보여요</small>}
    </div>
  );
}

export interface Chip { ic: string; t: string; tip: string; go: { school?: string; la?: number; lo?: number; n?: string } }
export interface Apt {
  i: number; key: string; news: NewsV | null; name: string; grade: string; f: string; umd: string; age: number | null; reg: boolean; approx: boolean; fav: boolean;
  sizes: string[]; fa: string; big: string; lastSub: string; med: string; cnt: number; chart: string;
  peak: { v: string; s: string } | null; jr: string; jSub: string;
  K: { hh: number; dong: number; ym: string; fl: number; park: number; kind: string } | null;
  work: { n: string; cm: number | null } | null; chips: Chip[];
  bud: { fc: string; max: string; gap: string; strict: boolean } | null; cost: CostIn | null; jeo: JeoIn; q: string;
  trades: { d: string; r: boolean; x: boolean; a: number; fl: number; p: string }[];
  jeonse: { d: string; a: number; p: string }[];
  region: Ind | null;
}

const Fact = ({ t, b, s }: { t: string; b: string; s: string }) => (
  <div><small>{t}</small><b>{b}</b><small>{s}</small></div>
);

export function AptSheet({ a }: { a: Apt }) {
  const K = a.K;
  const go = (c: Chip) => (c.go.school ? call("goSchool", c.go.school) : call("goPlace", c.go.la, c.go.lo, c.go.n, c.ic));
  return (
    <>
      <div className="sh">
        <h2>{a.name}</h2>
        <div className="meta">
          <span dangerouslySetInnerHTML={{ __html: a.grade }} /> {a.f} {a.umd} · {a.age ? `${a.age}년차` : ""}
          {a.reg && <> · <span title="투기과열지구·조정대상지역 (__REGASOF__ 국토부 발표 기준)">🔒</span></>}
          {a.approx && <> · <span title="지도 위치는 근사">📍≈</span></>}
        </div>
        <div className="act">
          <button onClick={() => call("toggleFav", a.i)} aria-label="관심단지">{a.fav ? "★" : "☆"}</button>
          <button onClick={() => call("hideSheet")} aria-label="닫기">✕</button>
        </div>
      </div>
      <div className="sec" style={{ borderTop: 0 }}>
        {a.news && <NewsBox v={a.news} />}
        <div className="tabs">
          {a.sizes.map((k) => (
            <button key={k} className={k === a.fa ? "on" : ""} onClick={() => call("openAptI", a.i, k)}>{k}㎡</button>
          ))}
          <button className={a.fa === "all" ? "on" : ""} onClick={() => call("openAptI", a.i, "all")}>전체</button>
        </div>
        <div className="kv">
          <div><div className="big">{a.big}</div><div className="sm">{a.lastSub}</div></div>
          <div className="sm" style={{ paddingBottom: 6 }}>중위 <b>{a.med}</b> · {a.cnt}건</div>
        </div>
        <div dangerouslySetInnerHTML={{ __html: a.chart }} />
        <div className="facts">
          {a.peak && <Fact t="3년 최고가 대비" b={a.peak.v} s={a.peak.s} />}
          <Fact t="전세가율" b={a.jr} s={a.jSub} />
          {K ? <Fact t="단지 규모" b={`${K.hh.toLocaleString()}세대`} s={`${K.dong}개동 · 최고 ${K.fl}층${K.park ? ` · 주차 ${(K.park / K.hh).toFixed(1)}대/세대` : ""}`} />
             : <Fact t="단지 규모" b="-" s="공동주택관리정보에 없음" />}
          {a.work && <Fact t={`출퇴근(${a.work.n})`} b={a.work.cm != null ? `약 ${a.work.cm}분` : "-"} s={a.work.cm != null ? "지하철 기준 추정" : "근처에 역이 없어요"} />}
        </div>
        <div className="icrow">
          {a.chips.map((c, k) => (
            <span key={k} className="ic" title={c.tip} onClick={() => go(c)}>{c.ic} {c.t}</span>
          ))}
        </div>
      </div>
      <div className="sec">
        {a.bud && (
          <>
            <div className={`fit ${a.bud.fc}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>💰 내 예산 <b>{a.bud.max}</b>{a.bud.strict && <small> (월 상환·부대비용 반영)</small>}</span><b>{a.bud.fc === "in" ? "✅ 가능" : `❌ ${a.bud.gap} 부족`}</b>
            </div>
          </>
        )}
        {a.cost && <CostBox key={`${a.i}-${a.fa}`} c={a.cost} />}
        <JeonseBox key={`j${a.i}-${a.fa}`} c={a.jeo} />
        <MemoBox k={a.key} name={a.name} f={a.f} umd={a.umd} />
        <a className="btn g" href={`https://search.naver.com/search.naver?query=${a.q}`} target="_blank" rel="noopener">🏠 매물 보기 (네이버)</a>
      </div>
      <div className="sec">
        <details>
          <summary>📋 실거래 내역</summary>
          <table className="tr"><tbody>
            <tr><th>계약일</th><th>㎡</th><th>층</th><th>가격</th></tr>
            {a.trades.map((t, k) => (
              <tr key={k} className={t.x ? "cx" : ""}><td>{t.d}{t.r && <> <span className="tag ex">직거래</span></>}</td><td>{t.a}</td><td>{t.fl}</td><td>{t.p}</td></tr>
            ))}
          </tbody></table>
          <div className="src">직거래는 중개 없이 당사자끼리 신고한 거래라 시세와 다를 수 있어요.</div>
        </details>
        {a.jeonse.length > 0 && (
          <details>
            <summary>🔑 전세 실거래 (1년)</summary>
            <table className="tr"><tbody>
              <tr><th>계약일</th><th>㎡</th><th>보증금</th></tr>
              {a.jeonse.map((t, k) => <tr key={k}><td>{t.d}</td><td>{t.a}</td><td>{t.p}</td></tr>)}
            </tbody></table>
          </details>
        )}
        {K && (
          <details>
            <summary>🏢 단지 정보</summary>
            <table className="tr"><tbody>
              <tr><td>세대수</td><td>{K.hh.toLocaleString()}세대 ({K.dong}개동)</td></tr>
              <tr><td>사용승인</td><td>{K.ym}</td></tr>
              <tr><td>최고층</td><td>{K.fl}층</td></tr>
              <tr><td>주차</td><td>{K.park ? `${K.park.toLocaleString()}대 (세대당 ${(K.park / K.hh).toFixed(2)}대)` : "-"}</td></tr>
              <tr><td>분양 구분</td><td>{K.kind}</td></tr>
            </tbody></table>
            <div className="src">국토교통부 공동주택관리정보(K-apt). 지번으로 실거래 단지와 맞췄어요.</div>
          </details>
        )}
        <details><summary>📊 {a.f} 지역 지표</summary><Indicators r={a.region} /></details>
        <details>
          <summary>ℹ️ 출처</summary>
          <div className="src">국토교통부 아파트 매매·전월세 실거래가(✕ = 해제된 거래, 전세 = 월세 0원) · 공동주택관리정보 · 통계청 KOSIS · 국민연금 사업장 · 택지정보 · © OpenStreetMap contributors (ODbL). 거리는 직선, 대출은 30년 원리금균등 추정, 출퇴근은 역까지 걷기(시속 4.5km) + 지하철 역간 거리로 낸 추정(배차 대기 제외, 환승 5분). 가격 전망 없음.</div>
        </details>
      </div>
    </>
  );
}
