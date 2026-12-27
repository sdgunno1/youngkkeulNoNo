// 단지 상세(시트 안): 면적 탭, 최근 실거래가, 그래프, 요약 카드, 주변 칩, 내 예산, 거래 내역
// 숫자 계산은 기존 코드(openApt)가 하고, 여기서는 배치와 버튼 동작만 맡는다
// 첫 화면은 핵심만(가격·그래프·요약 카드·주변 칩·필요한 돈 한 줄), 나머지는 '더 보기' 한 번에 펼침(시트가 열려 있는 동안 기억)
import { useEffect, useRef, useState } from "react";
import { call } from "./bridge";
import { Indicators, type Ind } from "./LeafSheets";
import { CostBox, CostLine, type CostIn } from "./CostBox";
import { MemoBox } from "./Memo";
import { JeonseBox, type JeoIn } from "./JeonseBox";
import { Dot, Icon } from "./viz";
import { useScrollHint } from "./scrollHint";
import { shareApt } from "./share";

/** 내 예산 대비: 대표가 막대 + 내 최대 집값 표시선 */
function BudGauge({ b, big }: { b: NonNullable<Apt["bud"]>; big: string }) {
  const top = Math.max(b.pr, b.mx, 0.01) * 1.12, w = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  const s = b.fc === "in" ? "ok" : b.fc === "near" ? "warn" : "bad";
  return (
    <div className="budg">
      <div className="hl"><span className="hlt">내 예산과 비교</span>{b.fc === "in" ? <Dot s="ok" t="예산 안" /> : <Dot s={s} t={`${b.gap} 부족`} />}</div>
      <div className="gauge" role="img" aria-label={`대표가 ${big}, 내 최대 집값 ${b.max}`}>
        <s className={s} style={{ width: w(b.pr) }} title={`대표가 ${big}`} />
        <u style={{ left: w(b.mx) }} title={`내 최대 집값 ${b.max}`} />
      </div>
      <div className="glab"><span>대표가 <b>{big}</b></span><span>내 최대(세로선) <b>{b.max}</b>{b.strict ? " · 월 상환 반영" : ""}</span></div>
    </div>
  );
}

/** 관심단지 새 소식(지난 확인 이후 새로 반영된 실거래) */
export interface NewsV { n: number; cx: number; since: string; items: { d: string; a: number; fl: number; p: string; dp: string }[] }
export function NewsBox({ v }: { v: NewsV }) {
  return (
    <div className="news">
      <div><b>새 거래 {v.n}건</b><small> {v.since} 확인 뒤{v.cx ? ` · 해제 ${v.cx}건` : ""}</small></div>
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
  /** s 시·도 · go 열면서 바로 보일 칸(바로 열기 링크) */
  i: number; key: string; s: string; go: "cost" | "jeonse" | null; news: NewsV | null; name: string; grade: string; f: string; umd: string; age: number | null; reg: boolean; /** 아파트 토지거래허가구역(아니면 null) */ per: { until: string; end: boolean; apt: boolean; url: string } | null; approx: boolean; nopos?: boolean; lead?: string | null; fav: boolean;
  sizes: string[]; fa: string; big: string; lastSub: string; lastT?: string; med: string; cnt: number; chart: string;
  peak: { v: string; s: string } | null; jr: string; jSub: string;
  K: { hh: number; dong: number; ym: string; fl: number; park: number; kind: string } | null;
  /** 출퇴근: cm 분(못 구하면 null), why 못 구한 까닭(단지 근처 역 없음·직장 근처 역 없음·지하철로 안 이어짐) */
  work: { n: string; cm: number | null; why?: string } | null; chips: Chip[];
  bud: { fc: string; max: string; gap: string; strict: boolean; pr: number; mx: number } | null; cost: CostIn | null; jeo: JeoIn; q: string;
  trades: { d: string; r: boolean; x: boolean; a: number; fl: number; p: string }[];
  jeonse: { d: string; a: number; p: string }[];
  region: Ind | null;
}

const Fact = ({ t, b, s }: { t: string; b: string; s: string }) => (
  <div><small>{t}</small><b>{b}</b><small>{s}</small></div>
);

export function AptSheet({ a }: { a: Apt }) {
  const K = a.K;
  const [more, setMore] = useState(false);
  const costRef = useRef<HTMLDivElement>(null), tabsRef = useRef<HTMLDivElement>(null);
  useScrollHint(tabsRef);   // 면적 탭이 넘치면 '더 있음' 표시
  // 다른 단지로 바뀌면 다시 접음(같은 단지에서 면적 탭만 바꾸면 그대로)
  const [cur, setCur] = useState(a.i);
  if (cur !== a.i) { setCur(a.i); setMore(false); }
  // 필요한 돈(jeo면 전세 위험 신호를 펼쳐) 칸으로 내림. 시트 머리(.sh, 목록에서 왔으면 뒤로 막대 .sback도)가 위에 붙어 있어(sticky) 그 높이만큼 덜 내려 칸 제목이 머리 밑에 가리지 않게
  const toSec = (jeo: boolean, behavior: ScrollBehavior) => { setMore(true); setTimeout(() => {
    const box = costRef.current, dt = jeo ? box?.querySelector<HTMLDetailsElement>("details.jeo") : null, el = dt ?? box, sb = document.getElementById("sbody");
    if (!el || !sb) return;
    if (dt) dt.open = true;
    const put = () => {
      const hd = (sb.querySelector<HTMLElement>(":scope > .sh")?.offsetHeight ?? 0) + (sb.querySelector<HTMLElement>(":scope > .sback")?.offsetHeight ?? 0);
      sb.scrollTo({ top: sb.scrollTop + el.getBoundingClientRect().top - sb.getBoundingClientRect().top - hd, behavior });
    };
    put();
    // 링크로 처음 온 브라우저는 글꼴을 늦게 받아 줄 높이가 바뀜 → 그사이 스크롤하지 않았으면 한 번 더 맞춤(40px 안: 높이가 바뀔 때 브라우저가 스스로 옮긴 만큼)
    const y = sb.scrollTop;
    if (behavior === "auto") document.fonts?.ready.then(() => { if (Math.abs(sb.scrollTop - y) < 40) put(); });
  }, 30); };
  // 바로 열기 링크: 정해 둔 칸이 보이는 위치로 엶(가격 자료가 없어 필요한 돈을 못 내는 단지는 맨 위 그대로)
  useEffect(() => { if (a.go === "jeonse" || (a.go && a.cost)) toSec(a.go === "jeonse", "auto"); }, [a]);
  useEffect(() => {
    // 시트가 닫히면(#sheet 클래스가 비면) 접음
    const sh = document.getElementById("sheet");
    if (!sh) return;
    const mo = new MutationObserver(() => { if (!sh.className) setMore(false); });
    mo.observe(sh, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  const go = (c: Chip) => (c.go.school ? call("goSchool", c.go.school) : call("goPlace", c.go.la, c.go.lo, c.go.n, c.ic));
  return (
    <>
      <div className="sh sh3">
        <h2>{a.name}</h2>
        <div className="meta">
          <span dangerouslySetInnerHTML={{ __html: a.grade }} /> {a.f} {a.umd} · {a.age ? `${a.age}년차` : ""}
          {a.reg && <> <span className="tag" title="투기과열지구·조정대상지역 (__REGASOF__ 국토부 발표 기준)">규제</span></>}
          {a.nopos ? <> <span className="tag" title="실거래 지번이 아직 없어(신축 등) 지도에 표시하지 않아요">지도 위치 없음</span></>
            : a.approx && <> <span className="tag" title="지도 위치는 동·지번 대표점 근사">위치 근사</span></>}
        </div>
        {a.lead && <div className="leadl">👑 {a.lead}</div>}
        {a.per && (
          <details className="perl">
            <summary>토지거래허가구역 · 계약 전에 시·군·구청 허가</summary>
            <div>허가를 받은 뒤에 계약해야 효력이 있고, 산 뒤 2년은 직접 살아야 해요. {a.per.end ? `지정 기간이 ${a.per.until}에 끝났으니 연장됐는지 확인해 주세요.` : `지정 기간은 ${a.per.until}까지예요.`} 대지 지분이 작은 집이나 세입자가 있는 집은 예외가 있을 수 있어 시·군·구청에 확인해 주세요. <a href={a.per.url} target="_blank" rel="noopener noreferrer">출처</a></div>
          </details>
        )}
        <div className="act">
          <button onClick={() => shareApt(a)} aria-label="이 단지 공유"><Icon n="share" s={17} /></button>
          <button onClick={() => call("toggleFav", a.i)} aria-label={a.fav ? "관심단지에서 빼기" : "관심단지에 넣기"} aria-pressed={a.fav} className={a.fav ? "favon" : ""}><Icon n="star" s={17} fill={a.fav} /></button>
          <button onClick={() => call("hideSheet")} aria-label="닫기">✕</button>
        </div>
      </div>
      <div className="sec" style={{ borderTop: 0 }}>
        {a.news && <NewsBox v={a.news} />}
        <div className="tcap">타입별 가격 <small>전용면적</small></div>
        <div className="tabs" ref={tabsRef}>
          {a.sizes.map((k) => (
            <button key={k} className={k === a.fa ? "on" : ""} onClick={() => call("openAptI", a.i, k)}>{k}㎡</button>
          ))}
          <button className={a.fa === "all" ? "on" : ""} onClick={() => call("openAptI", a.i, "all")}>전체</button>
        </div>
        <div className="kv">
          <div><div className="big">{a.big}</div><div className="sm">{a.lastSub}</div>{a.lastT && <div className="sm" style={{ color: "#8a8f9c" }}>{a.lastT}</div>}</div>
          <div className="sm" style={{ paddingBottom: 6 }}>중위 <b>{a.med}</b> · {a.cnt}건</div>
        </div>
        <div dangerouslySetInnerHTML={{ __html: a.chart }} />
        <div className="facts">
          {a.peak && <Fact t="3년 최고가 대비" b={a.peak.v} s={a.peak.s} />}
          <Fact t="전세가율" b={a.jr} s={a.jSub} />
          {K ? <Fact t="단지 규모" b={`${K.hh.toLocaleString()}세대`} s={`${K.dong}개동 · 최고 ${K.fl}층${K.park ? ` · 주차 ${(K.park / K.hh).toFixed(1)}대/세대` : ""}`} />
             : <Fact t="단지 규모" b="-" s="공동주택관리정보에 없음" />}
          {a.work && <Fact t={`출퇴근(${a.work.n})`} b={a.work.cm != null ? `약 ${a.work.cm}분` : "-"} s={a.work.cm != null ? "지하철 기준 추정" : a.work.why || "근처에 역이 없어요"} />}
        </div>
        <div className="icrow">
          {a.chips.map((c, k) => (
            <span key={k} className="ic" title={c.tip} onClick={() => go(c)}><em className="kd">{c.ic}</em>{c.t}</span>
          ))}
        </div>
        {a.cost && <CostLine c={a.cost} onMore={() => toSec(false, "smooth")} />}
        <button className="morebtn" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "접기 ▴" : "더 보기 ▾"}
          {!more && <small>필요한 돈 자세히 · 전세 위험 · 임장 메모 · 매물 · 실거래 내역</small>}</button>
      </div>
      {more && (<>
      <div className="sec" ref={costRef}>
        {a.bud && <BudGauge b={a.bud} big={a.big} />}
        {a.cost && <CostBox key={`${a.i}-${a.fa}`} c={a.cost} />}
        <JeonseBox key={`j${a.i}-${a.fa}`} c={a.jeo} />
        <MemoBox k={a.key} name={a.name} f={a.f} umd={a.umd} />
        <a className="btn g" href={`https://search.naver.com/search.naver?query=${a.q}`} target="_blank" rel="noopener noreferrer">매물 보기 (네이버 검색)</a>
      </div>
      <div className="sec">
        <details>
          <summary>실거래 내역</summary>
          <table className="tr"><tbody>
            <tr><th>계약일</th><th>㎡</th><th>층</th><th>가격</th></tr>
            {a.trades.map((t, k) => (
              <tr key={k} className={t.x ? "cx" : ""}><td>{t.d}{t.r && <> <span className="tag ex">직거래</span></>}</td><td>{t.a}</td><td>{t.fl}</td><td>{t.p}</td></tr>
            ))}
          </tbody></table>
          <div className="src">직거래 = 중개 없이 신고한 거래(시세와 다를 수 있음) · 줄 그은 것 = 해제</div>
        </details>
        {a.jeonse.length > 0 && (
          <details>
            <summary>전세 실거래 (1년)</summary>
            <table className="tr"><tbody>
              <tr><th>계약일</th><th>㎡</th><th>보증금</th></tr>
              {a.jeonse.map((t, k) => <tr key={k}><td>{t.d}</td><td>{t.a}</td><td>{t.p}</td></tr>)}
            </tbody></table>
          </details>
        )}
        {K && (
          <details>
            <summary>단지 정보</summary>
            <table className="tr"><tbody>
              <tr><td>세대수</td><td>{K.hh.toLocaleString()}세대 ({K.dong}개동)</td></tr>
              <tr><td>사용승인</td><td>{K.ym}</td></tr>
              <tr><td>최고층</td><td>{K.fl}층</td></tr>
              <tr><td>주차</td><td>{K.park ? `${K.park.toLocaleString()}대 (세대당 ${(K.park / K.hh).toFixed(2)}대)` : "-"}</td></tr>
              <tr><td>분양 구분</td><td>{K.kind}</td></tr>
            </tbody></table>
            <div className="src">공동주택관리정보(K-apt), 지번으로 맞춤</div>
          </details>
        )}
        <details><summary>{a.f} 지역 지표</summary><Indicators r={a.region} /></details>
        <details>
          <summary>출처</summary>
          <div className="src">국토교통부 아파트 매매·전월세 실거래가(전세 = 월세 0원) · 공동주택관리정보 · 통계청 KOSIS · 국민연금 사업장 · 택지정보 · © OpenStreetMap contributors (ODbL)
            <br />거리는 직선 · 출퇴근은 역까지 걷기(시속 4.5km) + 지하철 역간 거리 추정(배차 대기 제외, 환승 5분) · 가격 전망 없음</div>
        </details>
        <button className="morebtn" aria-expanded onClick={() => setMore(false)}>접기 ▴</button>
      </div>
      </>)}
    </>
  );
}
