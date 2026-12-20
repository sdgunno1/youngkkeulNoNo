// 단지 화면의 '전세 위험 신호'(세입자·매수자 참고용): ① 같은 면적 최근 1년 전세가율(사실만, HUG 안내 기준과 나란히)
// ② HUG 전세보증금반환보증 금액 조건 계산기(보증금·공시가격은 사용자가 직접 입력, 저장 안 함) ③ 공식 안내 체크리스트
// 계산은 map/jeonse.ts, 근거는 research/upgrade/sources-G4.md
import { useState } from "react";
import { jeonseRatio, hugCheck, pubToPrice, STEPS, MIN_N } from "./map/jeonse";
import { eok } from "./map/util";

export interface JeoIn { s: number[]; j: number[]; from: string; to: string; metro: boolean; area: number | null }

const m2e = (v: number) => eok(v / 1e4);
const num = (t: string) => Math.max(0, +t.replace(/,/g, "") || 0);

export function JeonseBox({ c }: { c: JeoIn }) {
  const [dep, setDep] = useState("");
  const [mode, setMode] = useState<"pub" | "price">("pub");
  const [pv, setPv] = useState("");
  const [sen, setSen] = useState("0");
  const r = jeonseRatio(c.s, c.j);
  const pct = r.ratio != null ? Math.round(r.ratio * 100) : null;
  const d = num(dep) * 1e4, pIn = num(pv) * 1e4, s = num(sen) * 1e4;
  const price = mode === "pub" ? pubToPrice(pIn) : pIn;
  const h = d > 0 && price > 0 ? hugCheck({ deposit: d, price, senior: s, metro: c.metro }) : null;
  return (
    <details className="cost jeo">
      <summary>🔑 전세 위험 신호 <span className="sm">참고용</span>{c.area != null && <> · 전세가율 <b>{pct != null ? `${pct}%` : "-"}</b></>}</summary>
      <div className="jsec">
        <b>① 전세가율</b> <small>같은 단지·{c.area != null ? `${c.area}㎡` : "면적"} · {c.from}~{c.to} 계약 실거래</small>
        {c.area == null ? (
          <div className="sm">위에서 면적 탭을 고르면 같은 면적끼리 비교해요.</div>
        ) : (
          <table className="tr cost-t"><tbody>
            <tr><td>매매 중위가 <small>{r.sN}건</small></td><td>{r.sMed != null ? m2e(r.sMed) : "-"}</td></tr>
            <tr><td>전세 보증금 중위 <small>{r.jN}건 (월세 0원)</small></td><td>{r.jMed != null ? m2e(r.jMed) : "-"}</td></tr>
            <tr className="sum"><td>전세가율 <small>전세 중위를 매매 중위로 나눈 값</small></td><td>{r.few ? <small>거래가 적어 판단 어려움</small> : `${pct}%`}</td></tr>
          </tbody></table>
        )}
        {c.area != null && r.few && <div className="sm">매매·전세가 각각 {MIN_N}건 이상일 때만 비율을 보여 줘요.</div>}
        <div className="src">
          HUG 전세사기예방센터 안내: "보증금이 시세의 80%를 넘는다면 그 집은 피하는 게 좋아요"(깡통주택은 집값이 내려가면 보증금을 돌려받기 어려울 수 있음).
          {pct != null && <> 이 면적 최근 1년 중위값 기준은 {pct}%로, 이 안내 기준보다 <b>{r.over ? "높아요" : "높지 않아요"}</b>.</>}
          {" "}단지 평균값이라 내 집(동·층·향)의 실제 시세·보증금과 다를 수 있어요.
        </div>
      </div>
      <div className="jsec">
        <b>② HUG 전세보증금반환보증 금액 조건</b> <small>직접 입력 · 저장 안 함</small>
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
          <label>선순위채권(억 원) <small>등기부 을구 근저당 금액</small><input type="number" step={0.1} min={0} value={sen} onChange={(e) => setSen(e.target.value)} /></label>
        </div>
        <div className="sm">
          {mode === "pub"
            ? <>공시가격은 <a href="https://www.realtyprice.kr" target="_blank" rel="noopener">부동산공시가격 알리미</a>에서 직접 찾아 넣어 주세요. HUG는 아파트 주택가격을 KB시세·부동산테크 시세를 먼저 쓰고, 그다음 순위가 공시가격 × 140%예요.</>
            : <>KB시세·부동산테크 시세 등 HUG가 쓰는 주택가격을 알고 있으면 그대로 넣어 주세요.</>}
        </div>
        {h && (
          <>
            <table className="tr cost-t"><tbody>
              <tr><td>주택가격 {mode === "pub" && <small>공시가격 × 140%</small>}</td><td>{m2e(price)}</td></tr>
              <tr><td>보증한도 <small>주택가격 × 90% − 선순위채권</small></td><td>{h.limit > 0 ? m2e(h.limit) : "0"}</td></tr>
              {h.conds.map((x, k) => <tr key={k}><td>{x.t}</td><td>{x.ok ? "✅" : "❌"}</td></tr>)}
            </tbody></table>
            <div className={`fit ${h.ok ? "in" : "out"}`} style={{ marginTop: 6 }}>
              {h.ok ? "금액 조건은 맞아요" : "금액 조건 중 맞지 않는 것이 있어요"}
              <div className="sm">등기부 갑구 권리침해(압류·가압류 등), 전입신고·확정일자, 임대인 보증금지 여부, 계약기간 1/2 경과 전 신청 등 나머지 조건은 HUG 심사에서 확인해요.</div>
            </div>
          </>
        )}
        <div className="src">근거: <a href="https://www.khug.or.kr/hug/web/ig/dr/igdr000001.jsp" target="_blank" rel="noopener">HUG 전세보증금반환보증 상품개요</a> (2026-12-21 확인). 월세가 있는 계약은 HUG가 전월세전환율로 환산한 보증금을 써서 이 계산과 달라요.</div>
      </div>
      <div className="jsec">
        <b>③ 계약 단계별 확인</b>
        {STEPS.map((g) => (
          <div key={g.g} className="jstep">
            <small className="jg">{g.g}</small>
            <ul>
              {g.items.map((x) => (
                <li key={x.t}><b>{x.t}</b> — {x.d} <a className="jsrc" href={x.url} target="_blank" rel="noopener">{x.src}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="src">참고용이에요. 위험 여부를 판정하거나 안전을 보장하지 않아요. 계약 전 등기부등본과 공식 기관(HUG·주민센터 등)에서 꼭 확인하세요.</div>
    </details>
  );
}
