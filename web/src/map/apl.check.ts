// apl.ts 자가 점검: 주택공급에 관한 규칙 별표1·특별공급 조항으로 손계산한 값과 비교
// 실행: (web/) npx esbuild src/map/apl.check.ts --bundle --platform=node --log-level=warning | node
import { ME0, homelessYears, homelessPts, depPts, acctPts, spAcctPts, score, specials, match, sidoOf, spIncome, spJudge, type AplMe, type AplData } from "./apl";
let bad = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const me = (p: Partial<AplMe>): AplMe => ({ ...ME0, ...p });
const st = (m: AplMe, k: string, cap: boolean | null = null) => specials(m, cap).find((s) => s.k === k)!.st;

// 별표1 무주택기간 점수표: 1년 미만 2, 1~2년 4, 7~8년 16, 14~15년 30, 15년 이상 32
eq("무주택 0.5년", homelessPts(0.5), 2);
eq("무주택 1년", homelessPts(1), 4);
eq("무주택 7.9년", homelessPts(7.9), 16);
eq("무주택 14년", homelessPts(14), 30);
eq("무주택 15년", homelessPts(15), 32);
eq("무주택 25년(상한)", homelessPts(25), 32);
eq("유주택·30세 미만 미혼 0점", homelessPts(null), 0);
// 무주택기간 기산: 만 30세부터, 30세 전 혼인은 혼인신고일부터, 처분 이력 있으면 처분 후부터
eq("35세 미혼 → 5년", homelessYears(me({ age: 35 })), 5);
eq("28세 미혼 → 0점 대상", homelessYears(me({ age: 28 })), null);
eq("28세 혼인 3년 → 3년", homelessYears(me({ age: 28, married: true, myr: 3 })), 3);
eq("33세 혼인 6년(27세 혼인) → 6년", homelessYears(me({ age: 33, married: true, myr: 6 })), 6);
eq("40세 혼인 2년(38세 혼인) → 10년", homelessYears(me({ age: 40, married: true, myr: 2 })), 10);
eq("40세, 4년 전 처분 → 4년", homelessYears(me({ age: 40, own: "past", sold: 4 })), 4);
eq("지금 집 있음 → 0점 대상", homelessYears(me({ age: 40, own: "now" })), null);
// 부양가족: 0명 5점, 1명마다 5점, 6명 이상 35점
eq("부양 0명", depPts(0), 5);
eq("부양 3명", depPts(3), 20);
eq("부양 6명", depPts(6), 35);
eq("부양 8명(상한)", depPts(8), 35);
// 통장: 6개월 미만 1, 6개월~1년 2, 1~2년 3, 9~10년 11, 14~15년 16, 15년 이상 17
eq("통장 0.3년", acctPts(0.3), 1);
eq("통장 0.5년", acctPts(0.5), 2);
eq("통장 1년", acctPts(1), 3);
eq("통장 9.5년", acctPts(9.5), 11);
eq("통장 14년", acctPts(14), 16);
eq("통장 15년", acctPts(15), 17);
eq("통장 없음", acctPts(0), 0);
// 배우자 통장(청약홈 예시): 12개월 → 6개월분 2점, 24개월 → 12개월분 3점, 30개월 → 3점(상한), 6개월 → 3개월분 1점
eq("배우자 1년", spAcctPts(1), 2);
eq("배우자 2년", spAcctPts(2), 3);
eq("배우자 2.5년", spAcctPts(2.5), 3);
eq("배우자 0.5년", spAcctPts(0.5), 1);
// 합계 예: 38세 혼인 5년(33세 혼인) 무주택 → 8년 18점, 배우자+자녀2 = 3명 20점, 통장 10년 12점 + 배우자 3년(1.5년분 3점) = 15점 → 53점
let s = score(me({ age: 38, married: true, myr: 5, minors: 2, acct: 10, spAcct: 3 }));
eq("예시1 무주택 8년", [s.hy, s.hp], [8, 18]);
eq("예시1 부양 3명", [s.dn, s.dp], [3, 20]);
eq("예시1 통장 12+3", [s.ap, s.sp, s.acc], [12, 3, 15]);
eq("예시1 합계", s.total, 53);
// 만점: 무주택 15년+, 부양 6명, 통장 15년 → 32+35+17 = 84, 배우자 점수 더해도 17 상한
s = score(me({ age: 50, married: true, myr: 20, minors: 3, adults: 0, par: 2, head: true, acct: 16, spAcct: 10 }));
eq("만점 84", [s.hp, s.dp, s.acc, s.total], [32, 35, 17, 84]);
// 세대주가 아니면 직계존속은 부양가족 아님
eq("세대주 아님 → 부모 제외", score(me({ age: 35, par: 2, head: false })).dn, 0);
// 특별공급
const nw = me({ age: 32, married: true, myr: 3, acct: 2, tax5: true });
eq("신혼 3년·무주택 → 가능", st(nw, "nw"), "ok");
eq("신혼 8년 → 해당 없음", st({ ...nw, myr: 8 }, "nw"), "no");
eq("유주택 신혼 → 해당 없음", st({ ...nw, own: "now" }, "nw"), "no");
eq("생애최초(혼인·소득세 5년) → 가능", st(nw, "lf"), "ok");
eq("생애최초 소득세 5년 아님 → 해당 없음", st({ ...nw, tax5: false }, "lf"), "no");
eq("생애최초 예전 집 있음 → 해당 없음", st({ ...nw, own: "past", sold: 2 }, "lf"), "no");
eq("생애최초 미혼·무자녀 → 확인 필요", st(me({ age: 30, acct: 3, tax5: true }), "lf"), "chk");
eq("통장 8개월·공고 모름 → 생애최초 확인 필요", st({ ...nw, acct: 0.7 }, "lf"), "chk");
eq("통장 8개월·수도권 → 생애최초 해당 없음", st({ ...nw, acct: 0.7 }, "lf", true), "no");
eq("통장 8개월·지방 → 생애최초 가능", st({ ...nw, acct: 0.7 }, "lf", false), "ok");
eq("신생아 없음 → 해당 없음", st(nw, "bb"), "no");
eq("신생아(임신 포함) → 가능", st({ ...nw, baby: true }, "bb"), "ok");
eq("다자녀 미성년 1명 → 해당 없음", st({ ...nw, minors: 1 }, "mc"), "no");
eq("다자녀 미성년 2명 → 가능", st({ ...nw, minors: 2 }, "mc"), "ok");
eq("노부모 65세·세대주 → 가능", st({ ...nw, par: 1, par65: true }, "op"), "ok");
eq("노부모 세대주 아님 → 해당 없음", st({ ...nw, par: 1, par65: true, head: false }, "op"), "no");
eq("청년 32세 혼인 → 해당 없음", st(nw, "yg"), "no");
eq("청년 29세 미혼 무주택 → 가능", st(me({ age: 29, acct: 1 }), "yg"), "ok");
eq("청년 40세 → 해당 없음", st(me({ age: 40, acct: 1 }), "yg"), "no");
// 공고 걸러 보기
const d: AplData = { pub: false, sp: [100, 50, 10, 8, 6, 5, 2, 9, 0, 0, 0], amt: [50000, 70000], sido: "경기", end: false };
eq("신혼 물량 있음 → 맞음", match(nw, d).why, ["신혼부부 10", "생애최초 8", "일반 1순위"]);
eq("마감 → 아님", match(nw, { ...d, end: true }).ok, false);
eq("통장 없음 → 아님", match(me({ age: 35 }), d).out, "청약통장 없음");
eq("통장 8개월·수도권·특공 없음 → 아님", match(me({ age: 35, acct: 0.7 }), d).ok, false);
eq("통장 8개월·지방 → 일반 1순위", match(me({ age: 35, acct: 0.7 }), { ...d, sido: "경남" }).why, ["일반 1순위"]);
eq("예산 4억 < 최저 5억 → 아님", match(nw, d, { bud: { cap: 4, loc: 4 } }).out, "분양가가 예산 밖");
eq("예산 6억 → 맞음", match(nw, d, { bud: { cap: 6, loc: 6 } }).ok, true);
eq("서울 사는 사람·경기 공고 → 수도권이라 맞음", match({ ...nw, sido: "서울" }, d, { area: true }).ok, true);
eq("부산 사는 사람·경기 공고 → 지역 밖", match({ ...nw, sido: "부산" }, d, { area: true }).out, "사는 지역 밖");
eq("유주택·국민주택 → 일반 1순위 아님", match(me({ age: 40, own: "now", acct: 5 }), { ...d, pub: true }).ok, false);
eq("유주택·민영 → 일반 1순위(추첨)", match(me({ age: 40, own: "now", acct: 5 }), d).why, ["일반 1순위"]);
eq("청년은 국민주택만", match(me({ age: 29, acct: 0.7 }), { ...d, sp: [0, 5, 0, 0, 0, 0, 0, 0, 5, 0, 0], sido: "경남" }).why, []);
eq("시도 이름", [sidoOf("서울특별시 강남구"), sidoOf("경상남도 진주시"), sidoOf("세종특별자치시 산울동"), sidoOf("전북특별자치도 전주시"), sidoOf("강원특별자치도 춘천시")], ["서울", "경남", "세종", "전북", "강원"]);

// 특별공급 소득 기준(주택공급에 관한 규칙 제35조의3·41·43조, 공공주택 특별법 시행규칙 별표 6·6의5·6의6 원문 손계산)
const SP1 = [10, 60, 10, 10, 10, 10, 5, 3, 7, 0, 0];
const jd = (pub: boolean, nm: string, dual: boolean, pc: number) => spIncome(pub, nm, SP1, dual).rows.map((t) => t[0] + ":" + spJudge(pub, t, pc));
eq("공공 별표6 외벌이 120%", jd(true, "○○지구 공공분양주택", false, 120), ["신혼부부:🟡 일반", "생애최초:🟡 일반", "신생아:🟡 일반", "다자녀:✅ 우선", "노부모:✅ 우선", "청년(본인 소득):✅ 기준 안"]);
eq("공공 별표6 맞벌이 150%", jd(true, "○○지구 공공분양주택", true, 150), ["신혼부부:🎲 남은 물량 추첨", "생애최초:🎲 남은 물량 추첨", "신생아:🟡 일반", "다자녀:🎲 남은 물량 추첨", "노부모:🎲 남은 물량 추첨", "청년(본인 소득):❌ 초과"]);
eq("공공 맞벌이 201% 초과", jd(true, "공공분양", true, 201).slice(0, 3), ["신혼부부:❌ 초과", "생애최초:❌ 초과", "신생아:❌ 초과"]);
eq("공공 외벌이 131%", jd(true, "공공분양", false, 131).slice(0, 3), ["신혼부부:❌ 초과", "생애최초:❌ 초과", "신생아:🟡 일반"]);
eq("지분적립형(별표6의5) 신혼 125% 우선", jd(true, "광교 A17BL 지분적립형 분양주택", false, 125)[0], "신혼부부:✅ 우선");
eq("토지임대부(별표6의6) 법령 표기", spIncome(true, "삼도이동 토지임대부 공공분양주택", SP1, false).law, "공공주택 특별법 시행규칙 별표 6의6 · 2026.11.13. 시행");
eq("민영 외벌이 135%", jd(false, "○○자이", false, 135), ["신혼부부:🟡 일반", "생애최초:🟡 일반", "신생아:🟡 일반", "다자녀:소득기준 없음", "노부모:소득기준 없음"]);
eq("민영 맞벌이 110%·165%", [jd(false, "x", true, 110)[0], jd(false, "x", true, 165)[0]], ["신혼부부:✅ 우선", "신혼부부:❌ 초과(부동산 기준 이하면 추첨)"]);
eq("민영 생애최초·신생아 130% 우선", jd(false, "x", false, 130).slice(1, 3), ["생애최초:✅ 우선", "신생아:✅ 우선"]);
console.log(bad ? `실패 ${bad}건` : "모두 통과");
if (bad) throw new Error(`apl 점검 실패 ${bad}건`);
