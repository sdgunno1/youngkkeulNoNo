// 단지 상세(시트 안). 숫자 계산은 기존 코드(openApt)가 하고, 여기서는 배치와 버튼 동작만 맡는다
// 첫 화면은 이름·면적·대표가와 네 줄(필요한 돈·시세·교통·학교·더 보기)만(운영자 결정 2027-01-01). 필요한 돈은 처음부터 펼쳐 두고, 줄을 누르면 그 칸 하나만 펼침
import { useEffect, useRef, useState, type ReactNode } from "react";
import { call } from "./bridge";
import { Indicators, type Ind } from "./LeafSheets";
import { CostBox, CostVal, type CostIn } from "./CostBox";
import { MemoBox } from "./Memo";
import { JeonseBox, type JeoIn } from "./JeonseBox";
import { CmpChart } from "./FavSheet";
import type { CmpQ } from "./map/cmpHist";
import { Dot, Icon } from "./viz";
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
  /** 면적 타입과 그 대표가(면적 목록) · pAll 전체 */
  sizes: { k: string; p: string }[]; pAll: string; fa: string; big: string; /** 대표가 아래 한 줄 */ sub: string; /** 대표가를 낸 거래(기간까지) */ rp: string; last: string; med: string; cnt: number; chart: string; /** 3년보다 긴 그래프(h 분기값·n 면적 이름) 또는 못 보이는 까닭 */ hist: { h: CmpQ; n: string } | { why: string } | null;
  peak: { v: string; s: string; t: string } | null; jr: string; jSub: string;
  K: { hh: number; dong: number; ym: string; fl: number; park: number; kind: string } | null;
  /** 출퇴근: cm 분(못 구하면 null), why 못 구한 까닭(단지 근처 역 없음·직장 근처 역 없음·지하철로 안 이어짐) */
  work: { n: string; cm: number | null; why?: string } | null; chips: Chip[];
  bud: { fc: string; max: string; gap: string; strict: boolean; pr: number; mx: number } | null; cost: CostIn | null; jeo: JeoIn; q: string;
  trades: { d: string; r: boolean; x: boolean; a: number; fl: number; p: string }[];
  jeonse: { d: string; a: number; p: string }[];
  region: Ind | null;
}

/** 펼친 칸 안의 한 줄: 이름 · 값 · 덧붙임. onGo가 있으면 눌러서 지도로 */
const KV = ({ t, b, s, onGo, tip }: { t: string; b: ReactNode; s?: string; onGo?: () => void; tip?: string }) => {
  const in_ = <><span>{t}</span><span><b>{b}</b>{s && <small>{s}</small>}</span>{onGo && <Icon n="pin" s={17} />}</>;
  return onGo ? <button className="akv" title={tip} onClick={onGo}>{in_}</button> : <div className="akv">{in_}</div>;
};
type Sec = "cost" | "sise" | "near" | "more";
const NEAR: Record<string, string> = { 초: "초등학교", 역: "지하철", 회사: "일자리", 택지: "택지지구", 철도: "철도 계획" };

export function AptSheet({ a }: { a: Apt }) {
  const K = a.K;
  const [o, setO] = useState<Sec | "">("cost"), [pick, setPick] = useState(false), [first, setFirst] = useState(true);   // 펼친 칸(하나만) · 면적 목록 · 아직 아무것도 안 누름(휴대폰에서 지도가 보이게 시트를 낮게 둠)
  const box = useRef<HTMLDivElement>(null);
  // 다른 단지로 바뀌면 다시 접음(같은 단지에서 면적만 바꾸면 그대로)
  const [cur, setCur] = useState(a.i);
  if (cur !== a.i) { setCur(a.i); setO("cost"); setPick(false); setFirst(true); }
  const headH = (sb: HTMLElement) => (sb.querySelector<HTMLElement>(":scope > .sh")?.offsetHeight ?? 0) + (sb.querySelector<HTMLElement>(":scope > .sback")?.offsetHeight ?? 0);
  // 칸을 펼침. 시트 머리(.sh, 목록에서 왔으면 뒤로 막대 .sback도)가 위에 붙어 있어(sticky) 그 높이만큼 덜 내려 칸 제목이 머리 밑에 가리지 않게
  // jeo: 더 보기 안의 전세 위험 신호까지 펼침. 손으로 눌렀을 때(smooth)는 펼친 내용이 아래로 넘칠 때만 내림
  const toSec = (k: Sec, jeo: boolean, behavior: ScrollBehavior) => { setPick(false); setFirst(false); setO(k); setTimeout(() => {
    const row = box.current?.querySelector<HTMLElement>(`[data-k="${k}"]`), dt = jeo ? box.current?.querySelector<HTMLDetailsElement>("details.jeo") : null, el = dt ?? row, sb = document.getElementById("sbody");
    if (!el || !sb) return;
    if (dt) dt.open = true;
    const put = () => {
      const r = sb.getBoundingClientRect(), by = el.getBoundingClientRect().top - r.top - headH(sb);
      if (behavior === "smooth" && by > 0 && (row?.nextElementSibling?.getBoundingClientRect().bottom ?? 0) <= r.bottom) return;
      sb.scrollTo({ top: sb.scrollTop + by, behavior });
    };
    put();
    // 링크로 처음 온 브라우저는 글꼴을 늦게 받아 줄 높이가 바뀜 → 그사이 스크롤하지 않았으면 한 번 더 맞춤(40px 안: 높이가 바뀔 때 브라우저가 스스로 옮긴 만큼)
    const y = sb.scrollTop;
    if (behavior === "auto") document.fonts?.ready.then(() => { if (Math.abs(sb.scrollTop - y) < 40) put(); });
  }, 30); };
  // 바로 열기 링크: 정해 둔 칸이 보이는 위치로 엶(가격 자료가 없어 필요한 돈을 못 내는 단지는 맨 위 그대로)
  useEffect(() => { if (a.go === "jeonse") toSec("more", true, "auto"); else if (a.go && a.cost) toSec("cost", false, "auto"); }, [a]);
  useEffect(() => {
    // 시트가 닫히면(#sheet 클래스가 비면) 접음
    const sh = document.getElementById("sheet");
    if (!sh) return;
    const mo = new MutationObserver(() => { if (!sh.className) { setO("cost"); setPick(false); setFirst(true); } });
    mo.observe(sh, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  const go = (c: Chip) => (c.go.school ? call("goSchool", c.go.school) : call("goPlace", c.go.la, c.go.lo, c.go.n, c.ic));
  const stn = a.chips.find((c) => c.ic === "역"), edu = a.chips.find((c) => c.ic === "초"), w = a.work;
  const near = w?.cm != null ? `출퇴근 약 ${w.cm}분` : stn ? `역 ${stn.t.split(" ").pop()}` : edu ? edu.t.split("·")[0] : "";
  const choose = (k: string) => { setPick(false); call("openAptI", a.i, k); };
  // 줄 하나(누르면 펼침). 화면 낭독기에는 펼침 상태를 알림
  const row = (k: Sec, t: string, v: ReactNode, body: ReactNode) => (<>
    <button className={k === "more" ? "aln morebtn" : "aln"} data-k={k} aria-expanded={o === k} onClick={() => (o === k ? (setO(""), setFirst(false)) : toSec(k, false, "smooth"))}><span>{t}</span>{v}<i aria-hidden="true" /></button>
    {o === k && <div className={`abx abx-${k}`}>{body}</div>}
  </>);
  return (
    <>
      <div className="sh sh3">
        <h2>{a.name}</h2>
        <div className="meta">
          {[a.umd, a.age && `${a.age}년차`, K && `${K.hh.toLocaleString()}세대`].filter(Boolean).join(" · ")}
          {a.nopos && <> <span className="tag" title="실거래 지번이 아직 없어(신축 등) 지도에 표시하지 않아요">지도 위치 없음</span></>}
        </div>
        {a.per && (
          <details className="perl">
            <summary>토지거래허가구역 · 계약 전에 시·군·구청 허가</summary>
            <div>허가를 받은 뒤에 계약해야 효력이 있고, 산 뒤 2년은 직접 살아야 해요. {a.per.end ? `지정 기간이 ${a.per.until}에 끝났으니 연장됐는지 확인해 주세요.` : `지정 기간은 ${a.per.until}까지예요.`} 대지 지분이 작은 집이나 세입자가 있는 집은 예외가 있을 수 있어 시·군·구청에 확인해 주세요. <a href={a.per.url} target="_blank" rel="noopener noreferrer">출처</a></div>
          </details>
        )}
        <div className="act">
          <button onClick={() => call("toggleFav", a.i)} aria-label={a.fav ? "관심단지에서 빼기" : "관심단지에 넣기"} aria-pressed={a.fav} className={a.fav ? "favon" : ""}><Icon n="star" s={21} fill={a.fav} /></button>
          <button onClick={() => call("hideSheet")} aria-label="닫기">✕</button>
        </div>
      </div>
      <div className={first ? "sec aptv first" : "sec aptv"} ref={box}>
        {a.news && <NewsBox v={a.news} />}
        {a.sizes.length > 0 && <button className="tybtn" aria-expanded={pick} aria-label="면적 고르기" onClick={() => { setPick(!pick); setFirst(false); }}>{a.fa === "all" ? "전체 면적" : `전용 ${a.fa}㎡`}<i aria-hidden="true" /></button>}
        {pick ? (
          <div className="tylist">
            {a.sizes.map(({ k, p }) => <button key={k} className={k === a.fa ? "on" : ""} aria-pressed={k === a.fa} onClick={() => choose(k)}><span>{k}㎡</span><b>{p}</b></button>)}
            <button className={a.fa === "all" ? "on" : ""} aria-pressed={a.fa === "all"} onClick={() => choose("all")}><span>전체 면적</span><b>{a.pAll}</b></button>
          </div>
        ) : (<>
          <div className="kv"><div><div className="big">{a.big}</div><div className="sm">{[a.sub, a.peak?.t].filter(Boolean).join(" · ")}</div></div></div>
          {a.cost && row("cost", "필요한 돈", <CostVal c={a.cost} />, <>
            <CostBox key={`${a.i}-${a.fa}`} c={a.cost} />
            {a.bud && <BudGauge b={a.bud} big={a.big} />}
          </>)}
          {row("sise", "시세", <b>1년 {a.cnt}건</b>, <>
            {a.hist && "h" in a.hist ? <CmpChart key={`${a.i}-${a.hist.h.b}`} h={a.hist.h} names={[a.hist.n]} colors={["#4c5be0"]} now3={a.chart} />
              : <><div dangerouslySetInnerHTML={{ __html: a.chart }} />{a.hist && <div className="src">{a.hist.why}</div>}</>}
            {a.rp && <KV t="대표가" b={a.big} s={a.rp} />}
            {a.last && <KV t="마지막 거래" b={a.last} />}
            {a.peak && <KV t="3년 최고가 대비" b={a.peak.v} s={`${a.peak.s} · 마지막 거래 기준`} />}
            {a.cnt > 0 && <KV t="1년 중위" b={a.med} s={`${a.cnt}건`} />}
            <KV t="전세가율" b={a.jr} s={a.jSub} />
            {a.lead && <div className="leadl">👑 {a.lead}</div>}
          </>)}
          {(a.chips.length > 0 || w) && row("near", "교통·학교", near && <b>{near}</b>, <>
            {w && <KV t={`출퇴근(${w.n})`} b={w.cm != null ? `약 ${w.cm}분` : "-"} s={w.cm != null ? "지하철 기준 추정" : w.why || "근처에 역이 없어요"} />}
            {a.chips.map((c, k) => <KV key={k} t={NEAR[c.ic] ?? c.ic} b={c.t} tip={c.tip} onGo={() => go(c)} />)}
            <div className="src">누르면 지도에서 보여요 · 거리는 직선{a.approx ? " · 이 단지 위치는 동·지번 대표점 근사" : ""}</div>
          </>)}
          {row("more", "더 보기", null, <>
            <details>
              <summary>단지 정보</summary>
              <table className="tr"><tbody>
                <tr><td>지역</td><td><span dangerouslySetInnerHTML={{ __html: a.grade }} /> {a.f} {a.umd}{a.reg && <> <span className="tag" title="투기과열지구·조정대상지역 (__REGASOF__ 국토부 발표 기준)">규제</span></>}</td></tr>
                {K && <>
                  <tr><td>세대수</td><td>{K.hh.toLocaleString()}세대 ({K.dong}개동)</td></tr>
                  <tr><td>사용승인</td><td>{K.ym}</td></tr>
                  <tr><td>최고층</td><td>{K.fl}층</td></tr>
                  <tr><td>주차</td><td>{K.park ? `${K.park.toLocaleString()}대 (세대당 ${(K.park / K.hh).toFixed(2)}대)` : "-"}</td></tr>
                  <tr><td>분양 구분</td><td>{K.kind}</td></tr>
                </>}
              </tbody></table>
              <div className="src">{K ? "공동주택관리정보(K-apt), 지번으로 맞춤" : "세대수 등은 공동주택관리정보에 없음"}</div>
            </details>
            <JeonseBox key={`j${a.i}-${a.fa}`} c={a.jeo} />
            <MemoBox k={a.key} name={a.name} f={a.f} umd={a.umd} />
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
            <details><summary>{a.f} 지역 지표</summary><Indicators r={a.region} /></details>
        <details>
          <summary>출처</summary>
          <div className="src">국토교통부 아파트 매매·전월세 실거래가(전세 = 월세 0원) · 공동주택관리정보 · 통계청 KOSIS · 국민연금 사업장 · 택지정보 · © OpenStreetMap contributors (ODbL)
            <br />거리는 직선 · 출퇴근은 역까지 걷기(시속 4.5km) + 지하철 역간 거리 추정(배차 대기 제외, 환승 5분) · 가격 전망 없음</div>
        </details>
            <div className="abtns">
              <a className="btn o" href={`https://search.naver.com/search.naver?query=${a.q}`} target="_blank" rel="noopener noreferrer">매물 보기 (네이버 검색)</a>
              <button className="btn o" onClick={() => shareApt(a)} aria-label="이 단지 공유"><Icon n="share" s={16} /> 공유</button>
            </div>
          </>)}
        </>)}
      </div>
    </>
  );
}
