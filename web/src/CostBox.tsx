// 단지 화면의 '진짜 필요한 돈': 집값 + 세금·중개보수 − 대출 = 필요 현금, 월 상환, 모자라면 몇 년 모아야 하는지
// 계산은 map/costs.ts(순수 함수), 대출 한도는 내 예산(map/budget.ts lim)과 같은 기준. 여기 칸에서 바꾼 값은 저장하지 않는다
// 화면: 핵심 숫자 2개(필요 현금·월 상환) + 막대 2줄(무엇에 드나 / 어떻게 마련하나), 나머지는 '자세히'로 접음
import { useState } from "react";
import { useYN } from "./bridge";
import { budget, lim, LTYPES } from "./map/budget";
import { need, monthsToSave, ymTxt } from "./map/costs";
import { at, val, pc as pcs } from "./map/policy";
import { eok } from "./map/util";
import { Dot, Legend, More, SegBar, type Part } from "./viz";
import { Basis } from "./Basis";

/** p 대표가(만 원), reg 규제지역, jb 지방, area 고른 전용면적(전체면 null), pd 인구감소지역(생애최초 감면 300만 원) */
export interface CostIn { p: number; reg: boolean; jb: boolean; area: number | null; pd?: boolean }

/** 만 원 → "1,169만" (1억 이상은 "1.2억") */
const man = (v: number) => (Math.abs(v) >= 1e4 ? eok(v / 1e4) : `${Math.round(v).toLocaleString()}만`);
/** 억 → 막대 안 짧은 금액 */
const ek = (v: number) => (v >= 1 ? eok(v) : `${Math.round(v * 1e4).toLocaleString()}만`);
const pct = (r: number) => `${+(r * 100).toFixed(2)}%`;

const Row = ({ t, v, s, minus }: { t: string; v: string; s?: string; minus?: boolean }) => (
  <tr><td>{t}{s && <small> {s}</small>}</td><td className={minus ? "neg" : ""}>{v}</td></tr>
);

export function CostBox({ c }: { c: CostIn }) {
  const S = useYN()?.S;
  const [pTxt, setP] = useState(String(+(c.p / 1e4).toFixed(2)));
  const [o85, setO85] = useState(c.area != null && c.area > val("rural").area);
  const [rate, setRate] = useState(String(S?.rate ?? 4));
  const [yrs, setYrs] = useState(String(S?.yrs ?? 30));
  const [etc, setEtc] = useState(String(S?.etc ?? 0));
  if (!S) return null;
  const price = Math.max(0, +pTxt || 0) * 1e4, r = Math.max(0, +rate || 0), y = Math.max(1, +yrs || 30);
  const l = lim(c.reg, c.jb, r, y), b = budget(c.reg, c.jb, r);
  const n = need({ price, first: S.first, over85: o85, etc: Math.max(0, +etc || 0), pd: c.pd }, l, S.cash, r, y);
  const k = n.c, m = monthsToSave(n.short, S.save);
  const byTxt = n.by === "LTV" ? `LTV ${Math.round(l.ltv * 100)}%` : n.by === "소득(DSR)" ? "소득(DSR) 한도" : n.by === "대출 상한" ? "수도권·규제 대출 한도" : `월 ${S.mpay}만 상환 한도`;
  const F = at("first"), Ru = val("rural"), lt = (LTYPES.find(([x]) => x === S.ltype) ?? LTYPES[0])[1];
  const extra = k.total / 1e4, total = n.price + extra, cash = Math.max(0, n.cash);
  const used = Math.min(S.cash, cash), short = Math.max(0, n.short);
  const what: Part[] = [
    { k: "p", t: "집값", v: n.price, c: "vn", lab: ek(n.price) },
    { k: "x", t: "세금·중개 등", v: extra, c: "v2", lab: ek(extra) },
  ];
  const how: Part[] = [
    { k: "l", t: "대출", v: n.loan, c: "v1", lab: ek(n.loan) },
    { k: "c", t: "모은 돈", v: used, c: "v3", lab: ek(used) },
    { k: "s", t: "부족", v: short, c: "vbad", lab: ek(short) },
  ];
  return (
    <div className="cost-b">
      <div className="hl"><span className="hlt">필요한 돈 <small className="sm">추정</small></span>
        {n.short <= 0 ? <Dot s="ok" t={`${eok(-n.short)} 남아요`} /> : <Dot s="bad" t={`${eok(n.short)} 부족`} />}</div>
      <div className="nums">
        <div><small>필요 현금</small><b>{eok(cash)}</b></div>
        <div><small>월 상환</small><b>{Math.round(n.pay).toLocaleString()}만</b></div>
        {n.short > 0 && S.save > 0 && <div><small>월 {S.save.toLocaleString()}만 저축 시</small><b>{ymTxt(m)}</b></div>}
      </div>
      <div className="cap" style={{ marginTop: 8 }}>무엇에 드나 · 합계 {eok(total)}</div>
      <SegBar parts={what} total={total} label="무엇에 드나" />
      <div className="cap">어떻게 마련하나</div>
      <SegBar parts={how} total={total} label="어떻게 마련하나" />
      <Legend parts={[...what, ...how]} total={total} />
      <div className="cap">참고용 추정 · 실제 금액은 은행 심사·세금 신고에서 정해져요</div>
      <More t="조건 바꾸기">
        <div className="form cform">
          <label>집값(억 원)<input type="number" step={0.1} value={pTxt} onChange={(e) => setP(e.target.value)} /></label>
          <label>전용 {val("rural").area}㎡ 초과<input type="checkbox" className="sw" checked={o85} onChange={(e) => setO85(e.target.checked)} /></label>
          <label>대출 금리(%) <small>앱 가정</small><input type="number" step={0.1} value={rate} onChange={(e) => setRate(e.target.value)} /></label>
          <label>대출 기간(년, 원리금균등)<input type="number" step={5} value={yrs} onChange={(e) => setYrs(e.target.value)} /></label>
          <label>이사·기타(만 원)<input type="number" step={50} value={etc} onChange={(e) => setEtc(e.target.value)} /></label>
        </div>
      </More>
      <More t="계산 자세히">
        <table className="tr cost-t"><tbody>
          <Row t="집값" v={eok(n.price)} />
          <Row t="취득세" s={pct(k.rate)} v={man(k.acq)} />
          {k.firstCut > 0 && <Row t="생애최초 감면" s={c.pd ? "인구감소지역" : undefined} v={`−${man(k.firstCut)}`} minus />}
          <Row t="지방교육세" v={man(k.edu)} />
          <Row t="농어촌특별세" s={o85 ? "" : `${Ru.area}㎡ 이하 비과세`} v={man(k.rural)} />
          <Row t="중개보수" s={`상한 ${pct(k.brokerRate)}${k.brokerCap ? ` · 한도 ${k.brokerCap}만` : ""}`} v={man(k.broker)} />
          {k.etc > 0 && <Row t="이사·기타" v={man(k.etc)} />}
          <Row t="등기비" s="채권·법무사 보수 등" v="별도" />
          <tr className="sum"><td>집값 + 부대비용</td><td>{eok(total)}</td></tr>
          <Row t="대출" s={byTxt} v={`−${eok(n.loan)}`} minus />
          <tr className="sum"><td>필요 현금</td><td><b>{eok(cash)}</b></td></tr>
          <Row t="모은 돈" v={eok(S.cash)} />
        </tbody></table>
        {n.short > 0 && S.save <= 0 && <div className="cap">내 예산에 '매달 저축액'을 적으면 몇 년 걸리는지 보여 줘요</div>}
        {n.short > 0 && S.save > 0 && <div className="cap">기간은 지금 시세 기준이에요(가격 변동·이자 반영 안 함)</div>}
      </More>
      <More t="근거">
        <div className="src">
          무주택 → 1주택 매수 가정(다주택 중과 없음){S.first ? (F ? `, 생애최초 감면(${F.value.max / 1e4}억 이하·본인 거주, ${F.value.amt}만 원 공제·인구감소지역 ${F.value.amtPd}만 원${c.pd ? " — 이 단지 지역 해당" : ""}, 3년 안 매각·임대 시 추징, ${F.until}까지 취득분)` : ", 생애최초 감면은 기한이 지나 넣지 않음") : ""}. 지방교육세 표준세율{F?.verify && S.first ? `(${F.verify})` : ""}, 중개보수는 법정 상한(협의 가능, 부가세 별도 여부는 중개사무소 확인).
          대출은 내 예산과 같은 기준(DSR {pcs(val("dsr"))}, 가정 금리 {r}% + 스트레스 {+b.add.toFixed(2)}%p({b.metro ? "수도권·규제" : "지방"}·{lt}) = {+b.rate.toFixed(2)}%·{val("term")}년, LTV{b.caps ? ", 집값 구간별 대출 한도" : ""}){S.mpay > 0 ? `과 월 ${S.mpay}만 원 상환 한도` : ""} 중 작은 값, 정책대출 제외.
        </div>
      </More>
      <Basis k={["acq", "edu", "rural", "first", "pd", "broker", "dsr", "stress", "stressType", "loanCap", "ltv"]} />
    </div>
  );
}

/** 단지 화면 첫 화면용 한 줄 요약: "필요한 돈: 3.62억 부족 · 월 144만" (내 예산 화면의 금리·기간·기타 비용 그대로, 칸에서 바꾼 값은 반영 안 함) */
export function CostLine({ c, onMore }: { c: CostIn; onMore: () => void }) {
  const S = useYN()?.S;
  if (!S) return null;
  const r = S.rate ?? 4, y = S.yrs || 30;
  const n = need({ price: c.p, first: S.first, over85: c.area != null && c.area > val("rural").area, etc: S.etc || 0, pd: c.pd }, lim(c.reg, c.jb, r, y), S.cash, r, y);
  return (
    <button className="costl" onClick={onMore} aria-label="필요한 돈 자세히 보기">
      <span className="hlt">필요한 돈</span>
      {n.short <= 0 ? <Dot s="ok" t={`${eok(-n.short)} 남아요`} /> : <Dot s="bad" t={`${eok(n.short)} 부족`} />}
      <span className="cl-m">· 월 {Math.round(n.pay).toLocaleString()}만</span>
      <i aria-hidden="true">›</i>
    </button>
  );
}
