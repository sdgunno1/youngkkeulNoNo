// rank.ts·ai.ts 자가 점검(정해진 입력 → 정해진 결과). 실행: (web/) npx esbuild src/map/rank.check.ts --bundle --platform=node --log-level=warning | node
import { budLo, mergeChips, mergePri, type Chip, rank, filter, parts, score, lin, notes, plainSum, facts, PRI0, REGION_NA, type RRow, type Opt, type Pri } from "./rank";
import { priGiven, parseChips, checkSum, findRegion, findPlace, nums, type Places } from "./ai";
import { ASKBAN, localChips } from "./say";
import { budgetOf } from "./loan";
import { maxPrice, loanFromPay, need, type Lim } from "./costs";
import { CRIT0, readCrit } from "./find";
let bad = 0;
const eq = (name: string, got: unknown, want: unknown, tol = 1e-9) => {
  const ok = typeof want === "number" && typeof got === "number" ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const row = (i: number, o: Partial<RRow> = {}): RRow => ({
  i, li: 0, name: `단지${i}`, f: "가구", umd: "가동", hh: 500, age: 10, stn: { n: "가", d: 0.3 }, sch: { n: "가초", d: 0.2 }, cm: null, ap: false, cnt: 5,
  lat: 37.5, lng: 127, reg: false, jb: false, b: { "84": { p: 50000, jr: 60 }, "59": { p: 40000, jr: 65 }, L: { p: null, jr: null }, all: { p: 50000, jr: 60 } },
  job: { n: "회사", d: 1 }, aca: { n: "가동", d: 0.5 }, rg: 80, rl: 20, q: "x", ...o,
});
const O = (o: Partial<Opt> = {}): Opt => ({ chips: [], pri: PRI0, size: "84", bm: null, cmOn: false, ...o });

// 직선 점수
eq("lin 좋음 이하 = 1", lin(0.1, 0.3, 2), 1); eq("lin 나쁨 이상 = 0", lin(3, 0.3, 2), 0); eq("lin 가운데", lin(1.15, 0.3, 2), 0.5);
eq("lin 큰 값이 좋음(녹지)", lin(45, 80, 10), 0.5);
// 모든 항목 만점 → 100점
const full = row(1);
eq("만점 단지 100점", score(parts(full, false), PRI0), 100);
// 자료 없음: 역·학교·학원가·사업장 없음 → 0, 구 통계 없음 → 0.5
const none = row(2, { stn: null, sch: null, aca: null, job: null, rg: null, rl: null });
const pn = parts(none, false);
eq("역 없음 0", pn.tr.s, 0); eq("학군 없음 0", pn.edu.s, 0); eq("일자리 없음 0", pn.job.s, 0); eq("녹지 통계 없음 0.5", pn.green.s, REGION_NA);
eq("자료 없음 점수 = (2×0.5+1×0.5)/15×100", score(pn, PRI0), 10);
// 출퇴근 모드: 직장 정했으면 cm으로 일자리 점수
eq("출퇴근 20분 → 1", parts(row(3, { cm: 20 }), true).job.s, 1);
eq("출퇴근 55분 → 0.5", parts(row(3, { cm: 55 }), true).job.s, 0.5);
eq("출퇴근 추정 없음 → 0", parts(row(3, { cm: null }), true).job.s, 0);
// 가중치 0 전부 → 점수 0, 가격 낮은 순
const W0: Pri = { job: 0, tr: 0, edu: 0, green: 0, life: 0 };
const cheap = row(4, { b: { "84": { p: 30000, jr: 50 } } }), pricey = row(5, { b: { "84": { p: 90000, jr: 50 } } });
let R = rank([pricey, cheap], O({ pri: W0 }));
eq("가중치 0 → 점수 0", R.hits.map((h) => h.score), [0, 0]); eq("가중치 0 → 가격 순", R.hits.map((h) => h.r.i), [4, 5]);
// 같은 점수 → 가격 → 이름 → 번호
const t1 = row(10, { name: "나단지" }), t2 = row(11, { name: "가단지" }), t3 = row(12, { name: "가단지" });
R = rank([t1, t3, t2], O());
eq("동점 → 이름 → 번호", R.hits.map((h) => h.r.i), [11, 12, 10]); eq("순위 번호", R.hits.map((h) => h.rank), [1, 2, 3]);
// 우선순위가 바뀌면 순위도 바뀜: A는 역 가깝고 녹지 적음, B는 역 멀고 녹지 많음
const A = row(20, { name: "A", stn: { n: "a", d: 0.3 }, rg: 10 }), B = row(21, { name: "B", stn: { n: "b", d: 2 }, rg: 80 });
eq("교통 우선 → A 먼저", rank([A, B], O({ pri: { job: 0, tr: 5, edu: 0, green: 1, life: 0 } })).hits[0].r.name, "A");
eq("녹지 우선 → B 먼저", rank([A, B], O({ pri: { job: 0, tr: 1, edu: 0, green: 5, life: 0 } })).hits[0].r.name, "B");
// 거르기: 가격 없는 단지는 빠짐, 최대 가격, 지역, 학원가, 전세가율, 장소 거리, find.ts 조건(역·세대수·연차)
const rows = [row(30), row(31, { b: { "84": { p: null, jr: null } } }), row(32, { b: { "84": { p: 80000, jr: 85 } }, li: 1 }), row(33, { aca: null, hh: 200, age: 30, stn: { n: "x", d: 1.2 } })];
eq("가격 없는 단지 빠짐", filter(rows, O()).map((x) => x.r.i), [30, 33, 32]);
eq("최대 7억", filter(rows, O({ chips: [{ t: "pmax", v: 7 }] })).map((x) => x.r.i), [30, 33]);
eq("지역 li=1", filter(rows, O({ chips: [{ t: "region", v: "나구", li: [1] }] })).map((x) => x.r.i), [32]);
eq("학원가 1km(없으면 빠짐)", filter(rows, O({ chips: [{ t: "aca", v: 1 }] })).map((x) => x.r.i), [30, 32]);
eq("전세가율 70% 이하", filter(rows, O({ chips: [{ t: "jr", v: 70 }] })).map((x) => x.r.i), [30, 33]);
eq("역 500m", filter(rows, O({ chips: [{ t: "stn", v: 0.5 }] })).map((x) => x.r.i), [30, 32]);
eq("세대수 300+", filter(rows, O({ chips: [{ t: "hh", v: 300 }] })).map((x) => x.r.i), [30, 32]);
eq("연식 20년", filter(rows, O({ chips: [{ t: "age", v: 20 }] })).map((x) => x.r.i), [30, 32]);
eq("장소 1km 안(0.009도 ≈ 1km)", filter([row(40), row(41, { lat: 37.52 })], O({ chips: [{ t: "place", v: 1, n: "p", lat: 37.505, lng: 127 }] })).map((x) => x.r.i), [40]);
eq("면적 칩 59 → 59 가격", rank([row(42)], O({ chips: [{ t: "size", v: "59" }] })).hits[0].p, 40000);
// 예산: bm(최대 집값 억) 5 → 5억 안, 5.4억 근접, 6억 초과. 예산 칩은 '안'만 남김
const bm = () => 5;
const br = [row(50, { b: { "84": { p: 50000, jr: 1 } } }), row(51, { b: { "84": { p: 54000, jr: 1 } } }), row(52, { b: { "84": { p: 60000, jr: 1 } } })];
eq("예산 판정", rank(br, O({ bm })).hits.map((h) => h.fit), ["in", "near", "out"]);
eq("예산 칩 → 안만", filter(br, O({ bm, chips: [{ t: "bud" }] })).map((x) => x.r.i), [50]);
eq("예산 꺼짐이면 예산 칩 무시", filter(br, O({ chips: [{ t: "bud" }] })).length, 3);
// 예산은 지역 종류마다 최대 집값이 다름(budMax(reg, jb)): 비규제 5.43 · 규제 3.25 · 지방 6.09억
const bmR = (r: boolean, j: boolean) => (r ? 3.25 : j ? 6.09 : 5.43);
const rr = [row(53, { b: { "84": { p: 54000, jr: 1 } } }), row(54, { reg: true, b: { "84": { p: 54000, jr: 1 } } }), row(55, { jb: true, b: { "84": { p: 60000, jr: 1 } } }),
  row(56, { reg: true, b: { "84": { p: 32000, jr: 1 } } }), row(57, { b: { "84": { p: 56000, jr: 1 } } })];
eq("지역 종류별 예산 판정", rank(rr, O({ bm: bmR })).hits.sort((a, b) => a.r.i - b.r.i).map((h) => h.fit), ["in", "out", "in", "in", "near"]);
eq("예산 칩: 지역 종류별 최대 이하만", filter(rr, O({ bm: bmR, chips: [{ t: "bud" }] })).map((x) => x.r.i).sort(), [53, 55, 56]);
eq("예산 칩만 있고 0곳이면 '예산 안'을 빼라고 알려 줌", rank([row(58, { reg: true, b: { "84": { p: 90000, jr: 1 } } })], O({ bm: bmR, chips: [{ t: "bud" }] })).relax?.c, { t: "bud" });
// 예산과 크게 차이 나게 싼 단지는 추천하지 않음(최대 집값의 80%부터). '많이 싼 곳도'(all)를 고르면 모두
const lr = [25100, 39900, 40000, 47200, 50000, 50100].map((p, k) => row(70 + k, { b: { "84": { p, jr: 1 } } })), ids = (cs: any[], b = bm) => filter(lr, O({ bm: b, chips: cs })).map((x) => x.r.i).sort();
eq("예산 5억 → 4억~5억만", ids([{ t: "bud" }]), [72, 73, 74]);
eq("많이 싼 곳도 → 5억 이하 모두", ids([{ t: "bud", all: true }]), [70, 71, 72, 73, 74]);
eq("말한 최대 가격이 예산보다 낮으면 그 값의 80%부터", ids([{ t: "bud" }, { t: "pmax", v: 4.5 }]), [71, 72]);
eq("예산 조건 없이 가격만 말하면 아래쪽은 그대로", ids([{ t: "pmax", v: 5 }]), [70, 71, 72, 73, 74]);
eq("아래쪽 값은 80% 아래로 내려가지 않음", [budLo(5.63, [{ t: "bud" }]), budLo(5, [{ t: "bud" }]), budLo(5, [{ t: "bud", all: true }]), budLo(5, [])], [4.51, 4, 0, 0]);
{ const R = rank(lr.slice(0, 2), O({ bm, chips: [{ t: "bud" }] })); eq("싼 곳뿐이면 '많이 싼 곳도'를 권함", [R.pass, R.relax], [0, { c: { t: "bud" }, n: 2, lo: true }]); }
// 내 예산 운영자 사례(연봉 7000만·모은 돈 2억·월 200만·30년·4% 변동, 2026-12-24 규칙): 대출 규칙만 본 최대와 세금·중개·월 상환까지 본 최종(budget.ts budMax와 같은 식)
const BD = "2026-12-24", BX = { inc: 7000, cash: 2, first: false, rate: 4, ltype: "var" as const };
const blim = (reg: boolean, jb: boolean, mpay: number): Lim => { const b = budgetOf(BX, reg, jb, BD); return { ltv: b.ltv, loanCap: b.dsr, payCap: mpay > 0 ? loanFromPay(mpay, 4, 30) : Infinity, caps: b.caps ?? undefined }; };
const bfin = (reg: boolean, jb: boolean, mpay: number) => maxPrice(2, blim(reg, jb, mpay), false, false, 0);
eq("대출 규칙만 본 최대(수도권 비규제) 약 5.51억", Math.round(budgetOf(BX, false, false, BD).max * 100) / 100, 5.51);
eq("월 200만: 최종 최대 수도권 비규제·규제·지방", [bfin(false, false, 200), bfin(true, false, 200), bfin(false, true, 200)].map((v) => Math.round(v * 100) / 100), [5.43, 3.25, 6.09]);
eq("월 200만·수도권 비규제는 소득(DSR)이 한도", need({ price: bfin(false, false, 200) * 1e4, first: false, over85: false, etc: 0 }, blim(false, false, 200), 2, 4, 30).by, "소득(DSR)");
eq("월 200만·지방은 월 상환이 한도", need({ price: bfin(false, true, 200) * 1e4, first: false, over85: false, etc: 0 }, blim(false, true, 200), 2, 4, 30).by, "월 상환");
eq("월 100만이면 수도권 비규제도 월 상환이 한도(더 작은 쪽)", need({ price: bfin(false, false, 100) * 1e4, first: false, over85: false, etc: 0 }, blim(false, false, 100), 2, 4, 30).by, "월 상환");
eq("월 상환이 더 작으면 최종 최대도 작아짐", bfin(false, false, 100) < bfin(false, false, 200), true);
// 초기화: 조건 겹쳐 찾기 저장본을 지우면 처음 조건(모두 상관없음)
eq("조건 겹쳐 찾기 초기화 = 처음 조건", readCrit(null), CRIT0);
eq("출퇴근 칩은 출퇴근 값이 있을 때만", filter([row(53, { cm: 70 })], O({ chips: [{ t: "cm", v: 60 }] })).length, 1);
eq("출퇴근 60분 → 70분 빠짐", filter([row(53, { cm: 70 })], O({ cmOn: true, chips: [{ t: "cm", v: 60 }] })).length, 0);
// 모두 걸러짐 → 하나 빼면 가장 많이 나오는 칩
R = rank(rows, O({ chips: [{ t: "pmax", v: 1 }, { t: "stn", v: 0.5 }] }));
eq("모두 걸러짐 0곳", R.hits.length, 0); eq("풀 조건 = 최대 가격", R.relax && R.relax.c.t, "pmax"); eq("풀면 2곳", R.relax && R.relax.n, 2);
eq("자료 없음(빈 목록)", rank([], O()).hits.length, 0); eq("빈 목록 relax 없음", rank([], O({ chips: [{ t: "pmax", v: 1 }] })).relax, null);
eq("10곳까지", rank(Array.from({ length: 15 }, (_, k) => row(100 + k)), O()).hits.length, 10);
// 맞는 점·아쉬운 점
const nt = notes(parts(row(60, { stn: { n: "a", d: 1.9 }, rg: 80 }), false), PRI0);
eq("맞는 점 2개(일자리·학군)", nt.good, ["회사 1.0km", "초등 200m · 학원가 500m"]); eq("아쉬운 점 = 역", nt.bad, "역 1.9km");
// 요약·사실
R = rank([full], O());
eq("정해진 요약", plainSum(R), "조건에 맞는 1곳 중 우선순위 점수가 높은 1곳이에요. 1위 단지1: 회사 1.0km, 역 300m.");
const F = facts(R, [{ t: "pmax", v: 5 }]);
eq("사실 첫 줄", F[0], "조건: 5억 이하");

// ── ai.ts ──
const P: Places = {
  lv: [[0, "서울", "강서구", "강서구"], [1, "부산", "강서구", "강서구"], [2, "경기", "장안구", "수원시 장안구"], [3, "경기", "영통구", "수원시 영통구"], [4, "서울", "강남구", "강남구"]],
  st: [["판교", 37.39, 127.11], ["강남", 37.49, 127.02]],
  jb: [["삼성전자(주)", 37.25, 127.05], ["삼성전자(주)", 37.21, 127.07], ["네이버(주)", 37.35, 127.1]],
};
eq("구 이름 하나", findRegion("강남구", P), { v: "강남구", li: [4] });
eq("끝말 없이", findRegion("강남", P), { v: "강남구", li: [4] });
eq("시·도 다른 같은 이름 → 못 찾음", findRegion("강서구", P), null);
eq("시·도를 붙이면 찾음", findRegion("부산 강서구", P), { v: "강서구", li: [1] });
eq("시 → 구 여러 곳", findRegion("수원시", P), { v: "수원시", li: [2, 3] });
eq("없는 곳", findRegion("판타지구", P), null);
// 광주: 그냥 '광주'는 옛 광주광역시(전남광주 5개 구), 경기 광주시는 '경기 광주'·'광주시'일 때만. 정식 시·도 이름도 받음
const PG: Places = {
  lv: [[10, "경기", "광주시", "광주시"], [11, "전남광주", "동구", "동구"], [12, "전남광주", "서구", "서구"], [13, "전남광주", "남구", "남구"], [14, "전남광주", "북구", "북구"],
    [15, "전남광주", "광산구", "광산구"], [16, "전남광주", "목포시", "목포시"], [17, "경남", "의창구", "창원시 의창구"], [18, "경남", "성산구", "창원시 성산구"], [19, "충북", "흥덕구", "청주시 흥덕구"]],
  st: [], jb: [],
};
const GJ5 = { v: "광주(5개 구)", li: [11, 12, 13, 14, 15] };
eq("광주 → 광주 5개 구", findRegion("광주", PG), GJ5);
eq("광주광역시 → 광주 5개 구", findRegion("광주광역시", PG), GJ5);
eq("전남 광주 → 광주 5개 구", findRegion("전남 광주", PG), GJ5);
eq("경기 광주 → 경기 광주시", findRegion("경기 광주", PG), { v: "광주시", li: [10] });
eq("경기도 광주시 → 경기 광주시", findRegion("경기도 광주시", PG), { v: "광주시", li: [10] });
eq("광주시 → 경기 광주시", findRegion("광주시", PG), { v: "광주시", li: [10] });
eq("광주 북구 → 전남광주 북구", findRegion("광주 북구", PG), { v: "북구", li: [14] });
eq("전라남도 목포시", findRegion("전라남도 목포시", PG), { v: "목포시", li: [16] });
eq("경상남도 창원시", findRegion("경상남도 창원시", PG), { v: "창원시", li: [17, 18] });
eq("충청북도 청주", findRegion("충청북도 청주", PG), { v: "청주시 흥덕구", li: [19] });
eq("말 속 '경기 광주'", localChips("경기 광주 30분 거리 신축", PG).filter((c) => c.t === "region"), [{ t: "region", v: "광주시", li: [10] }]);
eq("말 속 '경기도 광주'", localChips("경기도 광주에서 출퇴근", PG).filter((c) => c.t === "region"), [{ t: "region", v: "광주시", li: [10] }]);
eq("말 속 '광주'", localChips("광주에서 역세권", PG).filter((c) => c.t === "region"), [{ t: "region", ...GJ5 }]);
eq("말 속 '광주 북구'", localChips("광주 북구 신축", PG).filter((c) => c.t === "region"), [{ t: "region", v: "북구", li: [14] }]);
eq("역 이름", findPlace("판교역", P), { n: "판교역", lat: 37.39, lng: 127.11 });
eq("사업장 한 곳", findPlace("네이버", P), { n: "네이버", lat: 37.35, lng: 127.1 });
eq("사업장 여러 곳 → 못 찾음", findPlace("삼성전자", P), null);
eq("비슷한 이름은 안 받음", findPlace("판교테크노밸리", P), null);
let pc = parseChips('{"chips":[{"type":"cm","value":40,"place":"판교"},{"type":"sch","value":0.3},{"type":"pmax","value":5}],"priority":{"job":5,"tr":3,"edu":4,"green":1,"life":1},"unknown":[]}', P);
eq("판교 출퇴근 40분 칩", pc && pc.chips, [{ t: "cm", v: 40, n: "판교역", lat: 37.39, lng: 127.11 }, { t: "sch", v: 0.3 }, { t: "pmax", v: 5 }]);
eq("우선순위", pc && pc.pri, { job: 5, tr: 3, edu: 4, green: 1, life: 1 });
pc = parseChips('```json\n{"chips":[{"type":"region","value":"강서구"},{"type":"stn","value":0.5},{"type":"age","value":5},{"type":"jr","value":60}]}\n```', P);
eq("여러 시·도 지역은 고르라고", pc && pc.chips, [{ t: "miss", v: "강서구(서울·부산 중 고르기)" }, { t: "stn", v: 0.5 }, { t: "age", v: 5 }, { t: "jr", v: 60 }]);
pc = parseChips('{"chips":[{"type":"pmax","value":500},{"type":"stn","value":"0.5"},{"type":"hack","value":1},{"type":"pmax","value":4},{"type":"pmax","value":6},{"type":"size","value":"84"}],"priority":{"job":9}}', P);
eq("범위 밖·글자 숫자·없는 종류·중복은 버림", pc && pc.chips, [{ t: "pmax", v: 4 }, { t: "size", v: "84" }]); eq("버린 개수", pc && pc.dropped, 4); eq("틀린 우선순위 무시", pc && pc.pri, null);
eq("우선순위 일부만 → 나머지 1", parseChips('{"chips":[],"priority":{"green":5}}', P)!.pri, { job: 1, tr: 1, edu: 1, green: 5, life: 1 });
eq("우선순위 글자 값 → 무시", parseChips('{"chips":[],"priority":{"green":"5"}}', P)!.pri, null);
eq("JSON 아님 → null", parseChips("시를 써 드릴게요", P), null);
eq("chips 없음 → null", parseChips('{"poem":"..."}', P), null);
eq("빈 칩", parseChips('{"chips":[]}', P), { chips: [], pri: null, dropped: 0 });
eq("unknown 금지어는 버림", parseChips('{"chips":[],"unknown":["오를 곳","한강뷰"]}', P)!.chips, [{ t: "miss", v: "한강뷰" }]);
// 요약 검사
const FF = ["조건에 맞는 단지 12곳 중 상위 10곳", "1위 가단지: 점수 87.5점, 역 600m"];
eq("숫자 추출", nums("1,234곳과 0.5km"), ["1234", "0.5"]);
eq("사실 숫자만 → 통과", checkSum('{"summary":"조건에 맞는 12곳 중 1위는 가단지로 역 600m예요."}', FF), "조건에 맞는 12곳 중 1위는 가단지로 역 600m예요.");
eq("없는 숫자 → 버림", checkSum('{"summary":"가단지는 역 500m로 가까워요."}', FF), null);
eq("금지어 → 버림", checkSum('{"summary":"가단지는 앞으로 오를 가능성이 있어요."}', FF), null);
eq("추천 → 버림", checkSum('{"summary":"가단지를 추천합니다."}', FF), null);
eq("JSON 깨짐 → 버림", checkSum('{"summary":"가단지', FF), null);
eq("링크 → 버림", checkSum('{"summary":"자세한 건 https://x.y 에서 보세요"}', FF), null);

// 채팅: 칩 합치기·우선순위 일부만 바꾸기·예측 질문 거르기
const rg = (v: string, i: number): Chip => ({ t: "region", v, li: [i] });
const ra = rg("가구", 1), rb = rg("나구", 2), rc = rg("다구", 3), rd = rg("라구", 4);
eq("같은 종류는 바꿈", mergeChips([{ t: "pmax", v: 5 }, ra], [{ t: "pmax", v: 7 }]), [{ t: "pmax", v: 7 }, ra]);
eq("지역은 더함·같은 지역은 한 번", mergeChips([ra], [rb, ra]), [ra, rb]);
eq("지역 3곳 넘으면 처음 것 뺌", mergeChips([ra, rb, rc], [rd]), [rb, rc, rd]);
eq("찾지 못한 조건은 안 더함", mergeChips([{ t: "miss", v: "x" }], [{ t: "miss", v: "y" }, { t: "stn", v: 0.5 }]), [{ t: "stn", v: 0.5 }]);
eq("말한 우선순위만 바꿈", mergePri(PRI0, { job: 1, tr: 1, edu: 5, green: 1, life: 1 }, priGiven('{"chips":[],"priority":{"edu":5}}')), { job: 5, tr: 4, edu: 5, green: 2, life: 1 });
eq("우선순위 없으면 그대로", mergePri(PRI0, null, []), PRI0);
eq("예측 질문 거름", ["어디가 오를까", "투자 추천해줘", "부천 역세권 신축", "초등학교 가까운 6억 이하"].map((x) => ASKBAN.test(x)), [true, true, false, false]);

// 내 예산 초기화 값(state.ts BUD0). state.ts는 처음 불릴 때 localStorage를 읽어서, 빈 저장소를 붙인 뒤 불러 봄
(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
import("./state").then(({ BUD0, BUD_KEYS, S }) => {
  eq("내 예산 초기화 값 = 저장하는 칸 전부", Object.keys(BUD0).sort(), [...BUD_KEYS].sort());
  eq("초기화하면 지도 색칠 끔·월 상환 0", [BUD0.bon, BUD0.mpay], [false, 0]);
  eq("저장본이 없으면 처음 값, 직장 없음", [BUD_KEYS.map((k) => S[k]), S.work], [BUD_KEYS.map((k) => BUD0[k]), null]);
  console.log(bad ? `실패 ${bad}건` : "모두 통과");
  if (bad) throw new Error(`rank 점검 실패 ${bad}건`);
});
