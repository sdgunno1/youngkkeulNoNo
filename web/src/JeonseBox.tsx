// 단지 화면의 '전세 위험 신호'(세입자·매수자 참고용): ① 같은 면적 최근 1년 전세가율(사실만, HUG 안내 기준과 나란히)
// ② HUG 전세보증금반환보증 금액 조건 계산기(보증금·공시가격은 사용자가 직접 입력, 저장 안 함) ③ 공식 안내 체크리스트
// 계산은 map/jeonse.ts, 근거는 research/upgrade/sources-G4.md
// 화면: 전세가율 막대(80% 안내선) 한 줄이 핵심, 계산기·체크리스트는 접어 둠
import { useState } from "react";
import { jeonseRatio, hugCheck, hugRule, pubToPrice, STEPS, MIN_N, HUG_WARN } from "./map/jeonse";
import { at, P, todayKST } from "./map/policy";
import { eok } from "./map/util";
import { Dot, More } from "./viz";
import { Basis } from "./Basis";

export interface JeoIn { s: number[]; j: number[]; from: string; to: string; metro: boolean; area: number | null }

const m2e = (v: number) => eok(v / 1e4);
const num = (t: string) => Math.max(0, +t.replace(/,/g, "") || 0);

export function JeonseBox({ c }: { c: JeoIn }) {
  const [dep, setDep] = useState("");
  const [mode, setMode] = useState<"pub" | "price">("pub");
  const [pv, setPv] = useState("");
  const [sen, setSen] = useState("0");
  const [rent, setRent] = useState("");
  const r = jeonseRatio(c.s, c.j);
  const pct = r.ratio != null ? Math.round(r.ratio * 100) : null;
  const d = num(dep) * 1e4, pIn = num(pv) * 1e4, s = num(sen) * 1e4, mr = num(rent);
  const price = mode === "pub" ? pubToPrice(pIn) : pIn;
  const h = d > 0 && price > 0 ? hugCheck({ deposit: d, price, senior: s, metro: c.metro, rent: mr }) : null;
  const warn = Math.round(HUG_WARN * 100), H = hugRule(), mul = Math.round(H.pubMul * 100), day = todayKST();
  // 전월세전환율: 오늘 신규 신청 기준 + 다음에 바뀌는 값(있으면)
  const cv = at("hugConv", day)!, nx = P.hugConv.find((x) => x.eff > day);
  return (
    <details className="cost jeo">
      <summary>전세 위험 신호{c.area != null && <> · 전세가율 <b>{pct != null ? `${pct}%` : "-"}</b></>}</summary>
      <div className="jsec">
        {c.area == null ? (
          <div className="sm">위에서 면적 탭을 고르면 같은 면적끼리 비교해요.</div>
        ) : r.few || pct == null ? (
          <div className="hl"><span className="hlt">전세가율</span><Dot s="na" t="거래가 적어 판단 어려움" /></div>
        ) : (
          <>
            <div className="hl"><span className="hlt">전세가율 <b style={{ fontSize: 18 }}>{pct}%</b></span>
              {r.over ? <Dot s="bad" t={`HUG 안내 ${warn}% 넘음`} /> : <Dot s="ok" t={`HUG 안내 ${warn}% 이하`} />}</div>
            <div className="gauge" role="img" aria-label={`전세가율 ${pct}%, HUG 안내 기준 ${warn}%`}>
              <s className={r.over ? "bad" : "ok"} style={{ width: `${Math.min(100, pct)}%` }} title={`전세가율 ${pct}%`} />
              <u style={{ left: `${warn}%` }} title={`HUG 안내 ${warn}%`} />
            </div>
            <div className="glab"><span>0%</span><span>세로선 {warn}%</span><span>100%</span></div>
          </>
        )}
        {c.area != null && (
          <div className="cap">
            {c.area}㎡ · {c.from}~{c.to} 중위값 · 매매 {r.sMed != null ? m2e(r.sMed) : "-"}({r.sN}건) · 전세 {r.jMed != null ? m2e(r.jMed) : "-"}({r.jN}건)
            {r.few && ` · 각각 ${MIN_N}건 이상일 때만 비율 표시`}
          </div>
        )}
        <div className="cap">HUG: 보증금이 시세의 {warn}%를 넘으면 피하는 게 좋아요 · 같은 면적의 중위값이라 내 집과 다를 수 있어요</div>
      </div>
      <More t="HUG 보증 금액 조건 계산">
        <div className="form cform">
          <label>전세 보증금(억 원)<input type="number" step={0.1} min={0} value={dep} onChange={(e) => setDep(e.target.value)} /></label>
          <label>
            <span>
              <select value={mode} onChange={(e) => setMode(e.target.value as "pub" | "price")} aria-label="주택가격 기준">
                <option value="pub">공시가격(억 원)</option>
                <option value="price">주택가격 직접(억 원)</option>
              </select>
            </span>
            <input type="number" step={0.1} min={0} value={pv} onChange={(e) => setPv(e.target.value)} />
          </label>
          <label>선순위채권(억 원) <small>등기부 을구 근저당</small><input type="number" step={0.1} min={0} value={sen} onChange={(e) => setSen(e.target.value)} /></label>
          <label>월세(만 원) <small>없으면 비움</small><input type="number" step={5} min={0} value={rent} onChange={(e) => setRent(e.target.value)} /></label>
        </div>
        <div className="cap">
          {mode === "pub"
            ? <>공시가격은 <a href="https://www.realtyprice.kr" target="_blank" rel="noopener noreferrer">부동산공시가격 알리미</a>에서 찾아 넣어요(× {mul}%로 환산, KB시세 등이 우선)</>
            : <>HUG가 쓰는 KB시세·부동산테크 시세를 넣어요</>}
        </div>
        {h && (
          <>
            <div className="hl" style={{ marginTop: 8 }}><span className="hlt">보증한도 {h.limit > 0 ? m2e(h.limit) : "0"}</span>
              {h.ok ? <Dot s="ok" t="금액 조건 맞음" /> : <Dot s="bad" t="안 맞는 조건 있음" />}</div>
            <table className="tr cost-t"><tbody>
              <tr><td>주택가격 {mode === "pub" && <small>공시가격 × {mul}%</small>}</td><td>{m2e(price)}</td></tr>
              {mr > 0 && <tr><td>월세 환산 보증금 <small>보증금 + 월세 × 12 ÷ {h.rate}%</small></td><td>{m2e(h.conv)}</td></tr>}
              {h.conds.map((x, k) => <tr key={k}><td>{x.t}</td><td>{x.ok ? <Dot s="ok" t="맞음" /> : <Dot s="bad" t="아님" />}</td></tr>)}
            </tbody></table>
            <div className="cap">권리침해·전입·확정일자·임대인 보증금지 여부·신청 시기 등은 HUG 심사에서 확인</div>
          </>
        )}
        <div className="src">근거: <a href={cv.src.url} target="_blank" rel="noopener noreferrer">{cv.src.title}</a>({cv.checked} 확인) · 월세가 있으면 보증금 한도(수도권 {H.capMetro / 1e4}억·그 외 {H.capElse / 1e4}억)는 전월세전환율 {cv.value}%(오늘 신규 신청 기준{nx ? `, ${nx.eff}부터 ${nx.value}%` : ""})로 환산한 보증금으로 봐요</div>
      </More>
      <More t="계약 단계별 확인 7가지">
        {STEPS.map((g) => (
          <div key={g.g} className="jstep">
            <small className="jg">{g.g}</small>
            <ul>
              {g.items.map((x) => (
                <li key={x.t}><b>{x.t}</b> — {x.d} <a className="jsrc" href={x.url} target="_blank" rel="noopener noreferrer">{x.src}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </More>
      <div className="cap">참고용 · 위험을 판정하지 않아요. 계약 전 등기부등본과 HUG·주민센터에서 꼭 확인하세요</div>
      <Basis k={["hug", "hugConv", "hugWarn"]} />
    </details>
  );
}
