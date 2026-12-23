// jeonse.ts 자가 점검: HUG 상품개요 예시·손계산과 비교. 실행: (web/) npx esbuild src/map/jeonse.check.ts --bundle --platform=node --log-level=warning | node
import { median, jeonseRatio, hugCheck, pubToPrice, convDeposit, STEPS, MIN_N, HUG_WARN } from "./jeonse";
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown, tol = 1e-9) => {
  n++;
  const ok = typeof want === "number" && typeof got === "number" ? Math.abs(got - want) <= tol : got === want;
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${got} (기대 ${want})`);
};
// 중위값
eq("중위 홀수", median([3, 1, 2]), 2); eq("중위 짝수", median([4, 1, 3, 2]), 2.5); eq("중위 없음", median([]), null);
// 전세가율
let r = jeonseRatio([50000, 60000, 70000], [40000, 42000, 45000]);
eq("가율 = 42000/60000", r.ratio, 0.7); eq("매매 건수", r.sN, 3); eq("전세 건수", r.jN, 3); eq("적음 아님", r.few, false); eq("80% 이하", r.over, false);
r = jeonseRatio([50000, 50000, 50000], [45000, 45000, 45000]);
eq("가율 90%", r.ratio, 0.9); eq("80% 초과", r.over, true);
r = jeonseRatio([50000, 50000, 50000], [40000, 40000, 40000]);
eq("정확히 80%는 초과 아님", r.over, false);
r = jeonseRatio([50000, 60000], [40000, 41000, 42000]);
eq("매매 2건 → 적음", r.few, true); eq("매매 2건 → 비율 없음", r.ratio, null); eq("중위는 그대로", r.sMed, 55000);
r = jeonseRatio([50000, 60000, 70000], []);
eq("전세 0건 → 적음", r.few, true); eq("전세 0건 → 중위 없음", r.jMed, null);
eq("최소 건수 3", MIN_N, 3); eq("HUG 안내 80%", HUG_WARN, 0.8);
// HUG 예시(주택가격 1억 = 10000만)
let h = hugCheck({ deposit: 9500, price: 10000, senior: 0, metro: true });
eq("9,500만 → 불가", h.ok, false); eq("한도 9,000만", h.limit, 9000);
h = hugCheck({ deposit: 9000, price: 10000, senior: 0, metro: true });
eq("9,000만 → 가능", h.ok, true);
h = hugCheck({ deposit: 4000, price: 10000, senior: 5500, metro: true });
eq("4,000만+선순위 5,500만 → 불가", h.ok, false); eq("한도 3,500만", h.limit, 3500);
eq("선순위 55%는 60% 조건 통과(HUG 예시 설명 문구와 달리 불가 이유는 합계 90% 초과)", h.conds[1].ok, true);
h = hugCheck({ deposit: 1000, price: 10000, senior: 6100, metro: true });
eq("선순위 61% → 60% 조건 실패", h.conds[1].ok, false); eq("선순위 61% → 불가", h.ok, false);
h = hugCheck({ deposit: 4000, price: 10000, senior: 5500, metro: true }); eq("합계 9,500 ≤ 9,000 실패", h.conds[0].ok, false);
// 보증금 상한
h = hugCheck({ deposit: 70000, price: 100000, senior: 0, metro: true });
eq("수도권 7억 → 가능", h.ok, true);
h = hugCheck({ deposit: 70001, price: 100000, senior: 0, metro: true });
eq("수도권 7억 초과 → 불가", h.ok, false); eq("상한 조건만 실패", h.conds.map((c) => c.ok).join(), "true,true,false");
h = hugCheck({ deposit: 50001, price: 100000, senior: 0, metro: false });
eq("그 외 5억 초과 → 불가", h.ok, false);
h = hugCheck({ deposit: 0, price: 0, senior: 0, metro: true });
eq("입력 없음 → 가능 아님", h.ok, false);
// 공시가격 140%
eq("공시 3억 → 주택가격 4.2억", pubToPrice(30000), 42000, 1e-6);
h = hugCheck({ deposit: 37800, price: pubToPrice(30000), senior: 0, metro: true });
eq("공시 3억, 보증금 3.78억(=4.2억×90%) → 가능", h.ok, true);
h = hugCheck({ deposit: 37801, price: pubToPrice(30000), senior: 0, metro: true });
eq("공시 3억, 보증금 3.7801억 → 불가", h.ok, false);
// 월세 환산 보증금 = 보증금 + 월세 × 12 ÷ 전월세전환율(HUG: 2026-07-01부터 6.5%, 2027-01-01부터 6.7%)
eq("환산 2026-12-31 6.5%: 1억 + 50만 × 12 ÷ 6.5%", convDeposit(10000, 50, "2026-12-31"), 10000 + 600 / 0.065, 1e-6);
eq("환산 2027-01-01 6.7%: 1억 + 50만 × 12 ÷ 6.7%", convDeposit(10000, 50, "2027-01-01"), 10000 + 600 / 0.067, 1e-6);
eq("월세 없음 → 보증금 그대로", convDeposit(30000, 0), 30000);
h = hugCheck({ deposit: 40000, price: 100000, senior: 0, metro: false, rent: 60, d: "2026-12-31" });
eq("그 외 보증금 4억 + 월세 60만(6.5%) = 5.1077억 > 5억 → 불가", [h.rate, h.ok, h.conds[2].ok].join(), "6.5,false,false");
eq("환산 보증금 값", h.conv, 40000 + 720 / 0.065, 1e-6);
h = hugCheck({ deposit: 40000, price: 100000, senior: 0, metro: false, rent: 50, d: "2027-01-01" });
eq("2027-01-01 4억 + 월세 50만(6.7%) = 4.8955억 ≤ 5억 → 가능", h.ok && h.rate === 6.7, true);
eq("월세 있으면 조건 글에 '월세 환산'", h.conds[2].t.includes("월세 환산"), true);
// 체크리스트: 모든 항목에 출처·공식 주소
const all = STEPS.flatMap((g) => g.items);
eq("체크리스트 7항목", all.length, 7);
eq("모든 항목 공식 출처(khug/law.go.kr)", all.every((s) => /^https:\/\/www\.(khug\.or\.kr|law\.go\.kr)\//.test(s.url) && s.src.length > 0), true);
console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`jeonse 점검 실패 ${bad}건`);
