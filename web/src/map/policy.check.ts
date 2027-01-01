// policy.ts·loan.ts 자가 점검: 날짜별 규칙 전환, 공식 표 값, 지도·청약 자료와 규칙 목록이 맞는지
// 실행: (web/) npx esbuild src/map/policy.check.ts --bundle --platform=node --log-level=warning | node
import { P, SRC, at, val, uwOf, typeRatio, stressAdd, capAt, regSince, isPD, basis, todayKST, type PKey } from "./policy";
import { budgetOf, polLoansOf } from "./loan";
import { noticeOf, leafOf, type Leaf } from "./apl";
import { sidoOf } from "./sido";
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown, tol = 1e-9) => {
  n++;
  const ok = got === want || (typeof want === "number" && typeof got === "number" ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want));
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};

// ── 항목 형식: 시행일 오름차순, 공식 출처 https, 확인일
for (const k of Object.keys(P) as PKey[]) {
  const L = P[k] as { eff: string; checked: string; src: { url: string } }[];
  const okOrder = L.every((x, i) => i === 0 || L[i - 1].eff < x.eff), okSrc = L.every((x) => /^https:\/\//.test(x.src.url) && /^\d{4}-\d\d-\d\d$/.test(x.eff) && /^2026-12-2[3467]$/.test(x.checked));
  if (!okOrder || !okSrc) eq(`항목 형식 ${k}`, { okOrder, okSrc }, { okOrder: true, okSrc: true });
}
eq("모든 항목 형식(시행일 순서·https 출처·확인일)", bad, 0);
eq("오늘(한국 시간) 형식", /^\d{4}-\d\d-\d\d$/.test(todayKST()), true);
eq("한국 시간 날짜 전환: UTC 2026-12-31T15:00 = 2027-01-01", todayKST(Date.UTC(2026, 11, 31, 15)), "2027-01-01");

// ── 전세대출(주택도시기금 4종): 기금포털 4쪽(research/jeonse_loan/official.md)에서 손으로 옮긴 값. 만 원
{
  const J = val("jl", "2026-12-26");
  eq("전세대출 연소득: 5천·2자녀 6천·신혼 7.5천", J.inc, [5000, 6000, 7500]);
  eq("일반 버팀목: 보증금 3억/2억, 신혼·2자녀 4억/3억", J.std.cap, [[30000, 20000], [40000, 30000]]);
  eq("일반 버팀목: 한도 1.2억/0.8억, 신혼·2자녀 2.5억/1.6억 · 70%, 80%", [J.std.lim, J.std.pct], [[[12000, 8000], [25000, 16000]], [70, 80]]);
  eq("청년전용: 만 19~34세, 3억, 1.5억, 만 25세 미만 단독 1.2억·60㎡, 80%", [J.yg.age, J.yg.cap, J.yg.lim, J.yg.u25, J.yg.pct], [[19, 34], 30000, 15000, [25, 12000, 60], 80]);
  eq("신혼부부전용: 7년·3개월, 7.5천(신청인 5천), 4억/3억, 2.5억/1.6억, 80%", [J.nw.yrs, J.nw.mon, J.nw.inc, J.nw.ap, J.nw.cap, J.nw.lim, J.nw.pct], [7, 3, 7500, 5000, [40000, 30000], [25000, 16000], 80]);
  eq("신생아 특례: 2년, 1.3억(맞벌이 2억), 5억/4억, 2.4억, 80%", [J.bb.yrs, J.bb.inc, J.bb.cap, J.bb.lim, J.bb.pct], [2, [13000, 20000], [50000, 40000], 24000, 80]);
  eq("금리: 일반 2.5~3.5, 청년 2.2~3.3, 신혼 1.9~3.3, 신생아 1.3~4.3", [J.std.r, J.yg.r, J.nw.r, J.bb.r], [[2.5, 3.5], [2.2, 3.3], [1.9, 3.3], [1.3, 4.3]]);
  eq("순자산 3.45억, 85㎡, 읍·면 100㎡, 성년 19세", [J.net, J.area, J.areaR, J.adult], [34500, 85, 100, 19]);
  eq("출처는 기금포털 4쪽", [SRC.jl, SRC.jlYg, SRC.jlNw, SRC.jlBb].map((x) => x.url.replace("https://nhuf.molit.go.kr/FP/FP05/FP0502/", "")), ["FP05020101.jsp", "FP05020301.jsp", "FP05020401.jsp", "FP05021401.jsp"]);
}
// ── 날짜 전환
eq("HUG 전월세전환율 2026-12-31 = 6.5%", val("hugConv", "2026-12-31"), 6.5);
eq("HUG 전월세전환율 2027-01-01 = 6.7%", val("hugConv", "2027-01-01"), 6.7);
eq("부양가족 30세 이상 자녀 2027-11-24 = 1년·해외 규칙 없음", val("dep30", "2027-11-24"), { yrs: 1, abroad: false });
eq("부양가족 30세 이상 자녀 2027-11-25 = 3년·해외 90일 규칙", val("dep30", "2027-11-25"), { yrs: 3, abroad: true });
eq("생애최초 취득세 감면 2028-12-31 있음", at("first", "2028-12-31")?.value.amt, 200);
eq("생애최초 취득세 감면 2029-01-01 없음(일몰)", at("first", "2029-01-01"), null);
eq("스트레스 2026-12-31: 확인 필요 없음", at("stress", "2026-12-31")!.verify ?? null, null);
eq("스트레스 2027-01-01: 2027 상반기 미고시 → 확인 필요", /미고시/.test(at("stress", "2027-01-01")!.verify ?? ""), true);
eq("스트레스 2027-07-01: 기한 지나 확인 필요", /2027-06-30 뒤 값은 확인 필요/.test(at("stress", "2027-07-01")!.verify ?? ""), true);
eq("대출 한도 2025-07-01 = 집값과 상관없이 6억", capAt(30, "2025-07-01"), 6);

// ── 대출 한도(2025-10-16~): 15억 이하 6억, 15억 초과 25억 이하 4억, 25억 초과 2억
eq("14억 → 6억", capAt(14), 6); eq("15억 → 6억", capAt(15), 6); eq("20억 → 4억", capAt(20), 4); eq("25억 → 4억", capAt(25), 4); eq("30억 → 2억", capAt(30), 2);

// ── 스트레스 DSR(금융위 2026-12-10 표1·표2)
eq("변동형 100%", typeRatio("var", 30, true), 1);
eq("혼합형 5년/30년(17%) 3단계 80%", typeRatio("mix5", 30, true), 0.8);
eq("혼합형 5년/30년 2단계 60%", typeRatio("mix5", 30, false), 0.6);
eq("혼합형 5년/15년(33%) 3단계 60%", typeRatio("mix5", 15, true), 0.6);
eq("주기형 5년/30년 3단계 40%", typeRatio("cyc5", 30, true), 0.4);
eq("주기형 5년/30년 2단계 30%", typeRatio("cyc5", 30, false), 0.3);
eq("주기형 5년/8년(63%) 2단계 10%", typeRatio("cyc5", 8, false), 0.1);
eq("만기까지 고정 0%", typeRatio("fix", 30, true), 0);
eq("수도권 변동형 가산 3.0%p", stressAdd(true, "var", 30), 3);
eq("지방 변동형 가산 1.5 × 50% = 0.75%p", stressAdd(false, "var", 30), 0.75);
eq("수도권 혼합형 가산 3.0 × 80% = 2.4%p", stressAdd(true, "mix5", 30), 2.4, 1e-12);
eq("지방 주기형 가산 1.5 × 50% × 30% = 0.225%p", stressAdd(false, "cyc5", 30), 0.225, 1e-12);

// ── 은행 대출 최대 집값(loan.ts)
const bi = { inc: 6000, cash: 2, first: false, rate: 4, ltype: "var" as const };
let b = budgetOf(bi, false);
eq("수도권 비규제 DSR 금리 = 4 + 3 = 7%", [b.rate, b.add, b.metro], [7, 3, true]);
b = budgetOf(bi, false, true);
eq("지방 DSR 금리 = 4 + 0.75 = 4.75%", [b.rate, b.add, b.metro, b.caps], [4.75, 0.75, false, null]);
eq("지방은 대출 상한 없음", b.byCap, Infinity);
b = budgetOf({ ...bi, ltype: "mix5" }, true);
eq("규제지역 혼합형 = 4 + 2.4 = 6.4%", b.rate, 6.4, 1e-12);
const rich = { inc: 100000, cash: 10, first: false, rate: 4, ltype: "var" as const };
b = budgetOf(rich, false);
eq("모은 돈 10억·연봉 큼 → 15억에서 한도(대출 6억)", [b.max, b.limit, b.loanCap], [15, "대출 상한", 6]);
b = budgetOf({ ...rich, cash: 12 }, false);
eq("모은 돈 12억 → 16억(대출 4억)", [b.max, b.loanCap], [16, 4]);
b = budgetOf({ ...rich, cash: 25 }, false);
eq("모은 돈 25억 → 27억(대출 2억)", [b.max, b.loanCap], [27, 2]);
b = budgetOf({ ...rich, cash: 10 }, false, true);
eq("지방 모은 돈 10억 → LTV 70%로 33.3억", b.max, 10 / 0.3, 1e-9);
b = budgetOf({ ...bi, first: true }, false, true);
eq("지방 생애최초 LTV 80%", b.ltv, 0.8);
eq("규제지역 생애최초 LTV 70%", budgetOf({ ...bi, first: true }, true).ltv, 0.7);
eq("규제지역 LTV 40%", budgetOf(bi, true).ltv, 0.4);

// ── 정책대출 LTV: 디딤돌·신생아 생애최초, 신혼전용은 수도권·규제 밖 80%
const pin = { inc: 5000, cash: 1, first: true, nw: false, k2: false, bb: false, dual: false, hm: 3 };
let p = polLoansOf(pin, 0)[0];
eq("디딤돌 생애최초: 수도권 70% → 3.33억, 밖 80% → 3.4억", [p.ltv, p.ltvL, +p.mxN!.toFixed(4), +p.mxL!.toFixed(4)], [0.7, 0.8, 3.3333, 3.4]);
p = polLoansOf({ ...pin, first: false }, 0)[0];
eq("디딤돌 생애최초 아님 → 밖도 70%", [p.ltvL, p.mxL ?? null], [0.7, null]);
const nwL = polLoansOf({ ...pin, nw: true }, 0).find((x) => x.n.startsWith("신혼"))!;
eq("신혼전용 밖 80%", nwL.ltvL, 0.8);
const bbL = polLoansOf({ ...pin, bb: true }, 0).find((x) => x.n.startsWith("신생아"))!;
eq("신생아 생애최초 밖 80%", bbL.ltvL, 0.8);
p = polLoansOf({ ...pin, hm: 1, cash: 3 }, 0)[0];
eq("1인 가구(단독세대주) 디딤돌: 주택 3억·한도 2억(생애최초)", [p.cap, p.lim, /만 30세/.test(p.note ?? "")], [3, 2, true]);
p = polLoansOf({ ...pin, hm: 1, first: false }, 0)[0];
eq("1인 가구 생애최초 아님 한도 1.5억", p.lim, 1.5);
eq("순자산 기준 2027년도 5.39억", [val("pol").net, val("pol").netYear], [5.39, 2027]);

// ── 도시근로자 월평균소득(2025년도): 7인 10,485,541 · 8인 11,064,819 · 9인 이상 8인 + 579,278 × (N − 8)
eq("1인 = 3인 이하", uwOf(1), 7533763); eq("4인", uwOf(4), 8802202); eq("6인", uwOf(6), 9906263);
eq("7인", uwOf(7), 10485541); eq("8인", uwOf(8), 11064819); eq("9인", uwOf(9), 11644097); eq("10인", uwOf(10), 12223375);

// ── 기준일·출처 줄
const bs = basis(["hug", "hugConv", "hugWarn"], "2026-12-24");
eq("HUG 출처 묶음(같은 주소는 한 번)", [bs.d, bs.src.length > 0, bs.src.length <= 2], ["2026-12-24", true, true]);
eq("2027-01-01 스트레스 확인 필요 줄", basis(["stress"], "2027-01-01").verify.length, 1);

// ── 지도 자료(core.json LEAF)·청약 자료(apply.json)와 규칙 목록이 맞는지
const fs = require("fs");
const core = JSON.parse(fs.readFileSync("../docs/data/core.json", "utf8")) as { meta: { regAsOf?: string }; LEAF: (Leaf & { c: string })[] };
const LEAF = core.LEAF, R = val("reg");
eq("규제 목록 기준일 = 지도 자료 기준일", R.asOf, core.meta.regAsOf ?? R.asOf);
const regLeaf = LEAF.filter((l) => l.reg === 1).map((l) => `${l.s} ${l.f}`).sort();
const regPol = LEAF.filter((l) => regSince(l.s, l.f) != null).map((l) => `${l.s} ${l.f}`).sort();
eq("지도 규제 표시(reg=1) = policy 규제 목록", regLeaf, regPol);
const listed = R.areas.flatMap(([s, f]) => (f === "*" ? [] : f.split("|").map((x) => `${s} ${x}`)));
eq("policy 목록의 시·군·구가 모두 지도 자료에 있음", listed.filter((x) => !LEAF.some((l) => `${l.s} ${l.f}` === x)), []);
eq("서울 25개 구 모두 규제", LEAF.filter((l) => l.s === "서울" && regSince(l.s, l.f) != null).length, 25);
const pd = val("pd");
const pdAll = Object.entries(pd).flatMap(([s, L]) => L.map((f) => `${s} ${f}`));
eq("인구감소지역 92곳(행정안전부, 인구활력+ 3곳 포함)", pdAll.length, 92);
eq("인구감소지역 중 지도 자료에 없는 곳(단지 자료 없음)", pdAll.filter((x) => !LEAF.some((l) => `${l.s} ${l.f}` === x)), ["충북 영동군"]);
eq("인구감소지역 예: 전남광주 영광군·부산 동구·대구 서구", [isPD("전남광주", "영광군"), isPD("부산", "동구"), isPD("대구", "서구"), isPD("서울", "종로구")], [true, true, true, false]);
const apl = JSON.parse(fs.readFileSync("../docs/data/apply.json", "utf8")) as { rows: unknown[][] };
const ns = apl.rows.map((r) => noticeOf({ addr: r[2] as string, name: r[1] as string, pub: r[7] === "국민", ann: (r[9] as string) || "", ty: ((r[16] as { ty?: string[] }) || {}).ty || [] }, leafOf(r[2] as string, LEAF)));
const cnt = (f: (x: (typeof ns)[number]) => boolean) => ns.filter(f).length;
for (const x of ns) if (x.exc) console.log(`  예외 지역 공고: ${x.exc} · ${x.sido} ${x.sgg ?? ""}`);
console.log(`  공고 ${ns.length}건: 투기과열 ${cnt((x) => x.zone === "hot")} · 수도권 ${cnt((x) => x.zone === "cap")} · 그 밖 ${cnt((x) => x.zone === "loc")} · 규제 여부 확인 필요 ${cnt((x) => x.zone == null)} · 예외 지역 ${cnt((x) => !!x.exc)}`);
eq("서울 공고는 모두 투기과열(2025-10-16 뒤 공고)", ns.filter((x) => x.sido === "서울").every((x) => x.zone === "hot" || x.ann < "2025-10-16"), true);
eq("전남광주 공고는 모두 옛 광주/전남 구분됨", ns.filter((x) => x.sido === "전남광주").every((x) => x.gj === "광주" || x.gj === "전남"), true);
eq("모든 공고에 주택형 면적", ns.every((x) => x.areas.length > 0), true);
eq("자료의 시·도 이름이 모두 짧은 이름으로", [...new Set(apl.rows.map((r) => sidoOf(r[2] as string)))].every((s) => s.length <= 4), true);
console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`policy 점검 실패 ${bad}건`);
