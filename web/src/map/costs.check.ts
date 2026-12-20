// costs.ts 자가 점검: 법령 규칙으로 손계산한 값과 비교. 실행: (web/) npx esbuild src/map/costs.check.ts --bundle --platform=node --log-level=warning | node
import { acqRate, brokerFee, costs, perEok, maxPrice, loanAt, monthsToSave, ymTxt, need } from "./costs";
let bad = 0;
const eq = (name: string, got: number | string, want: number | string, tol = 0.01) => {
  const ok = typeof want === "number" ? Math.abs((got as number) - want) <= tol : got === want;
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${got} (기대 ${want})`);
};
// 취득세율(지방세법 제11조①8호)
eq("세율 6억", acqRate(60000), 0.01, 0);
eq("세율 7억 = (7×2/3−3)/100 → 소수 넷째자리", acqRate(70000), 0.0167, 0);
eq("세율 7.5억", acqRate(75000), 0.02, 1e-12);
eq("세율 8억 = (16/3−3)/100=0.02333", acqRate(80000), 0.0233, 0);
eq("세율 9억", acqRate(90000), 0.03, 1e-12);
eq("세율 9억 초과", acqRate(90001), 0.03, 0);
// 5억, 일반, 85㎡ 이하: 취득세 500만, 지방교육세 5억×1%×50%×20%=50만, 농특세 비과세, 중개보수 0.4%=200만
let c = costs({ price: 50000, first: false, over85: false });
eq("5억 취득세", c.acq, 500); eq("5억 지방교육세", c.edu, 50); eq("5억 농특세", c.rural, 0); eq("5억 중개보수", c.broker, 200); eq("5억 합", c.total, 750);
// 10억, 85㎡ 초과: 취득세 3000, 교육세 300, 농특세 10억×2%×10%=200, 중개보수 0.5%=500
c = costs({ price: 100000, first: false, over85: true });
eq("10억 취득세", c.acq, 3000); eq("10억 교육세", c.edu, 300); eq("10억 농특세", c.rural, 200); eq("10억 중개보수", c.broker, 500);
// 생애최초(지특법 36조의3①2호): 5억 → 500−200=300, 1.5억 → 150 전액 면제, 13억 → 감면 없음
eq("생애최초 5억 감면", costs({ price: 50000, first: true, over85: false }).firstCut, 200);
eq("생애최초 1.5억 감면(면제)", costs({ price: 15000, first: true, over85: false }).firstCut, 150);
eq("생애최초 13억 감면 없음", costs({ price: 130000, first: true, over85: false }).firstCut, 0);
eq("생애최초 10억 85㎡ 초과 농특세 = 200 + 감면 200×20%", costs({ price: 100000, first: true, over85: true }).rural, 240);
// 중개보수 별표1 한도액
eq("4,900만 0.6% → 한도 25만", brokerFee(4900).fee, 25);
eq("1.5억 0.5% = 75만(한도 80만 안)", brokerFee(15000).fee, 75);
eq("1.9억 0.5% = 95 → 한도 80만", brokerFee(19000).fee, 80);
eq("12억 0.6%", brokerFee(120000).fee, 720);
eq("15억 0.7%", brokerFee(150000).fee, 1050);
// 원리금균등(앱의 기존 PAY 4%·30년 47.74, 스트레스 7% 66.53과 같아야 함)
eq("1억 4% 30년 월", perEok(4, 30), 47.74);
eq("1억 7% 30년 월", perEok(7, 30), 66.53);
// 역산: 모은 돈 2억, LTV 70%, 대출 한도 넉넉 → 집값 P에서 P + 비용 − 0.7P = 2억
const L = { ltv: 0.7, loanCap: 10, payCap: Infinity };
const m = maxPrice(2, L, false, false);
const left = m + costs({ price: m * 1e4, first: false, over85: false }).total / 1e4 - loanAt(m, L);
eq("역산 최대가에서 필요 현금 = 모은 돈", left, 2, 1e-6);
eq("역산 최대가 < 부대비용 무시한 값 6.67억", m < 2 / 0.3 ? 1 : 0, 1, 0);
const pc = maxPrice(2, { ltv: 0.7, loanCap: 10, payCap: 100 / perEok(4, 30) }, false, false);
eq("월 100만(4%·30년) 대출 2.095억 → 최대가 ≤ 2 + 2.095", pc <= 2 + 100 / perEok(4, 30) ? 1 : 0, 1, 0);
const n = need({ price: 50000, first: false, over85: false }, L, 1.5, 4, 30);
eq("5억 필요 현금 = 5 + 0.075 − 3.5", n.cash, 1.575, 1e-9);
eq("5억 모자란 돈", n.short, 0.075, 1e-9);
eq("0.5억 ÷ 월 100만 = 50개월", monthsToSave(0.5, 100), 50, 0);
eq("50개월 글자", ymTxt(50), "4년 2개월");
console.log(bad ? `실패 ${bad}건` : "모두 통과");
if (bad) throw new Error(`costs 점검 실패 ${bad}건`);
