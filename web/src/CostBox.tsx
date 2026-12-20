// 단지 화면의 '진짜 필요한 돈': 집값 + 세금·중개보수 − 대출 = 필요 현금, 월 상환, 모자라면 몇 년 모아야 하는지
// 계산은 map/costs.ts(순수 함수), 대출 한도는 내 예산(map/budget.ts lim)과 같은 기준. 여기 칸에서 바꾼 값은 저장하지 않는다
import { useState } from "react";
import { useYN } from "./bridge";
import { lim } from "./map/budget";
import { need, monthsToSave, ymTxt } from "./map/costs";
import { eok } from "./map/util";

export interface CostIn { p: number; reg: boolean; jb: boolean; area: number | null }

/** 만 원 → "1,169만" (1억 이상은 "1.2억") */
const man = (v: number) => (Math.abs(v) >= 1e4 ? eok(v / 1e4) : `${Math.round(v).toLocaleString()}만`);
const pct = (r: number) => `${+(r * 100).toFixed(2)}%`;

const Row = ({ t, v, s, minus }: { t: string; v: string; s?: string; minus?: boolean }) => (
  <tr><td>{t}{s && <small> {s}</small>}</td><td className={minus ? "neg" : ""}>{v}</td></tr>
);

export function CostBox({ c }: { c: CostIn }) {
  const S = useYN()?.S;
  const [pTxt, setP] = useState(String(+(c.p / 1e4).toFixed(2)));
  const [o85, setO85] = useState(c.area != null && c.area > 85);
  const [rate, setRate] = useState(String(S?.rate ?? 4));
  const [yrs, setYrs] = useState(String(S?.yrs ?? 30));
  const [etc, setEtc] = useState(String(S?.etc ?? 0));
  if (!S) return null;
  const price = Math.max(0, +pTxt || 0) * 1e4, r = Math.max(0, +rate || 0), y = Math.max(1, +yrs || 30);
  const l = lim(c.reg, c.jb, r, y);
  const n = need({ price, first: S.first, over85: o85, etc: Math.max(0, +etc || 0) }, l, S.cash, r, y);
  const k = n.c, m = monthsToSave(n.short, S.save);
  const byTxt = n.by === "LTV" ? `LTV ${Math.round(l.ltv * 100)}%` : n.by === "소득(DSR)" ? "소득(DSR) 한도" : `월 ${S.mpay}만 상환 한도`;
  return (
    <details className="cost" open>
      <summary>💸 진짜 필요한 돈 <span className="sm">추정</span> · 현금 <b>{eok(Math.max(0, n.cash))}</b> · 월 <b>{Math.round(n.pay)}만</b></summary>
      <div className="form cform">
        <label>집값(억 원)<input type="number" step={0.1} value={pTxt} onChange={(e) => setP(e.target.value)} /></label>
        <label>전용 85㎡ 초과<input type="checkbox" className="sw" checked={o85} onChange={(e) => setO85(e.target.checked)} /></label>
      </div>
      <table className="tr cost-t"><tbody>
        <Row t="집값" v={eok(n.price)} />
        <Row t="취득세" s={pct(k.rate)} v={man(k.acq)} />
        {k.firstCut > 0 && <Row t="생애최초 감면" v={`−${man(k.firstCut)}`} minus />}
        <Row t="지방교육세" v={man(k.edu)} />
        <Row t="농어촌특별세" s={o85 ? "" : "85㎡ 이하 비과세"} v={man(k.rural)} />
        <Row t="중개보수" s={`상한 ${pct(k.brokerRate)}${k.brokerCap ? ` · 한도 ${k.brokerCap}만` : ""}`} v={man(k.broker)} />
        <tr><td>이사·기타 <small>직접 입력(만 원)</small></td><td><input className="cin" type="number" step={50} value={etc} onChange={(e) => setEtc(e.target.value)} /></td></tr>
        <Row t="등기비" s="국민주택채권·법무사 보수 등" v="별도" />
        <tr className="sum"><td>집값 + 부대비용</td><td>{eok(n.price + k.total / 1e4)}</td></tr>
        <Row t="대출" s={byTxt} v={`−${eok(n.loan)}`} minus />
        <tr className="sum"><td>필요 현금</td><td><b>{eok(Math.max(0, n.cash))}</b></td></tr>
      </tbody></table>
      <div className={`fit ${n.short <= 0 ? "in" : "out"}`} style={{ marginTop: 8 }}>
        모은 돈 {eok(S.cash)} → {n.short <= 0 ? <b>{eok(-n.short)} 남아요</b> : <b>{eok(n.short)} 모자라요</b>}
        {n.short > 0 && (S.save > 0
          ? <div>매달 {S.save.toLocaleString()}만 원 모으면 약 <b>{ymTxt(m)}</b> 걸려요 <small>(지금 시세 기준, 가격 변동·이자 반영 안 함)</small></div>
          : <div className="sm">내 예산에 '매달 저축액'을 적으면 몇 년 모아야 하는지 보여 줘요</div>)}
      </div>
      <div className="cpay">🏦 월 상환 <b>{Math.round(n.pay).toLocaleString()}만 원</b>
        <span> · 금리 <input className="cin s" type="number" step={0.1} value={rate} onChange={(e) => setRate(e.target.value)} />%</span>
        <span> · <input className="cin s" type="number" step={5} value={yrs} onChange={(e) => setYrs(e.target.value)} />년 원리금균등</span>
      </div>
      <div className="src" style={{ marginTop: 6 }}>
        추정이에요. 가정: 무주택에서 1주택 매수(다주택 중과 없음){S.first ? ", 생애최초 감면(12억 이하·본인 거주·3년 안 매각 시 추징)" : ""}, 지방교육세는 표준세율·감면 전 기준, 중개보수는 법정 상한(협의로 낮출 수 있고 부가세 여부는 중개사무소 확인).
        대출은 내 예산과 같은 은행 기준(DSR 40%·스트레스 7%·30년, LTV){S.mpay > 0 ? `과 월 ${S.mpay}만 원 상환 한도` : ""} 중 작은 값이고 정책대출은 넣지 않았어요. 실제 금액은 신고·심사로 정해져요.
        <br />출처: 지방세법 제11조·제151조, 농어촌특별세법 제4·5조, 지방세특례제한법 제36조의3, 공인중개사법 시행규칙 별표1(국가법령정보센터, 2026-12-20 확인)
      </div>
    </details>
  );
}
