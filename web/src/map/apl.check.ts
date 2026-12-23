// apl.ts 자가 점검: 주택공급에 관한 규칙 별표1·특별공급 조항으로 손계산한 값과 비교
// 실행: (web/) npx esbuild src/map/apl.check.ts --bundle --platform=node --log-level=warning | node
import { ME0, homelessYears, homelessPts, depPts, acctPts, spAcctPts, score, specials, match, spIncome, spJudge, rank1, noticeOf, leafOf, depNeed, depCond, areaOf, areaTxt, homeArea, dependents, depRuleTxt, depRuleNext, type AplMe, type AplData, type Notice } from "./apl";
import { sidoOf, SIDOS } from "./sido";
let bad = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const me = (p: Partial<AplMe>): AplMe => ({ ...ME0, ...p });
const st = (m: AplMe, k: string, n: Notice | null = null) => specials(m, n).find((s) => s.k === k)!.st;
/** 판정용 공고(기본: 경남 민영 비규제 84㎡) */
const N = (p: Partial<Notice> = {}): Notice => ({ pub: false, zone: "loc", sido: "경남", ann: "2026-12-20", areas: [84.97], ...p });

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
eq("세대주 모름 → 부모 제외(세대주일 때만 인정)", score(me({ age: 35, par: 2 })).dn, 0);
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
eq("통장 8개월·수도권 → 생애최초 해당 없음", st({ ...nw, acct: 0.7 }, "lf", N({ zone: "cap", sido: "경기" })), "no");
eq("통장 8개월·지방·예치금 300만 → 생애최초 가능", st({ ...nw, acct: 0.7, dep: 300 }, "lf", N()), "ok");
eq("통장 8개월·지방·예치금 모름 → 생애최초 확인 필요", st({ ...nw, acct: 0.7 }, "lf", N()), "chk");
eq("신생아 없음 → 해당 없음", st(nw, "bb"), "no");
eq("신생아(임신 포함) → 가능", st({ ...nw, baby: true }, "bb"), "ok");
eq("다자녀 미성년 1명 → 해당 없음", st({ ...nw, minors: 1 }, "mc"), "no");
eq("다자녀 미성년 2명 → 가능", st({ ...nw, minors: 2 }, "mc"), "ok");
eq("노부모 65세·세대주 → 가능", st({ ...nw, par: 1, par65: true, head: true }, "op"), "ok");
eq("노부모 65세·세대주 모름 → 확인 필요", st({ ...nw, par: 1, par65: true }, "op"), "chk");
eq("노부모 세대주 아님 → 해당 없음", st({ ...nw, par: 1, par65: true, head: false }, "op"), "no");
eq("청년 32세 혼인 → 해당 없음", st(nw, "yg"), "no");
eq("청년 29세 미혼 무주택 → 가능", st(me({ age: 29, acct: 1 }), "yg"), "ok");
eq("청년 40세 → 해당 없음", st(me({ age: 40, acct: 1 }), "yg"), "no");
// 공고 걸러 보기
const d: AplData = { pub: false, sp: [100, 50, 10, 8, 6, 5, 2, 9, 0, 0, 0], amt: [50000, 70000], sido: "경기", end: false };
const nwD = { ...nw, dep: 300 };
eq("신혼 물량 있음 → 맞음", match(nwD, d).why, ["신혼부부 10", "생애최초 8", "일반 1순위"]);
eq("예치금 모름 → (확인 필요) 표시", match(nw, d).why, ["신혼부부 10(확인 필요)", "생애최초 8(확인 필요)", "일반 1순위(확인 필요)"]);
eq("마감 → 아님", match(nw, { ...d, end: true }).ok, false);
eq("통장 없음 → 아님", match(me({ age: 35 }), d).out, "청약통장 없음");
eq("통장 8개월·수도권·특공 없음 → 아님", match(me({ age: 35, acct: 0.7 }), d).ok, false);
eq("통장 8개월·지방 → 일반 1순위", match(me({ age: 35, acct: 0.7, dep: 300 }), { ...d, sido: "경남" }).why, ["일반 1순위"]);
eq("예산 4억 < 최저 5억 → 아님", match(nw, d, { bud: { cap: 4, loc: 4 } }).out, "분양가가 예산 밖");
eq("예산 6억 → 맞음", match(nw, d, { bud: { cap: 6, loc: 6 } }).ok, true);
eq("서울 사는 사람·경기 공고 → 수도권이라 맞음", match({ ...nw, sido: "서울" }, d, { area: true }).ok, true);
eq("부산 사는 사람·경기 공고 → 지역 밖", match({ ...nw, sido: "부산" }, d, { area: true }).out, "사는 지역 밖");
eq("유주택·국민주택 → 일반 1순위 아님", match(me({ age: 40, own: "now", acct: 5 }), { ...d, pub: true }).ok, false);
eq("유주택·민영 → 일반 1순위(추첨)", match(me({ age: 40, own: "now", acct: 5, dep: 300 }), d).why, ["일반 1순위"]);
eq("청년은 국민주택만", match(me({ age: 29, acct: 0.7 }), { ...d, sp: [0, 5, 0, 0, 0, 0, 0, 0, 5, 0, 0], sido: "경남" }).why, []);
eq("시도 이름", [sidoOf("서울특별시 강남구"), sidoOf("경상남도 진주시"), sidoOf("세종특별자치시 산울동"), sidoOf("전북특별자치도 전주시"), sidoOf("강원특별자치도 춘천시")], ["서울", "경남", "세종", "전북", "강원"]);
// 광주·전남은 전남광주통합특별시로 하나(build.py SIDO_OF와 같음). 옛 주소·옛 저장값('광주'·'전남')도 같은 곳
eq("전남광주 통합", [sidoOf("전남광주통합특별시 북구 운암동"), sidoOf("광주광역시 광산구"), sidoOf("전라남도 순천시"), sidoOf("광주"), sidoOf("전남"), sidoOf("전남광주")], ["전남광주", "전남광주", "전남광주", "전남광주", "전남광주", "전남광주"]);
eq("짧은 시·도 이름은 그대로", ["서울", "경기", "인천", "부산", "대구", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "경북", "경남", "제주"].map(sidoOf), ["서울", "경기", "인천", "부산", "대구", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "경북", "경남", "제주"]);
eq("광주 사는 사람·전남광주 공고 → 같은 지역", match({ ...nw, sido: sidoOf("광주") }, { ...d, sido: sidoOf("전남광주통합특별시 서구") }, { area: true }).ok, true);
eq("전남 사는 사람·광주 공고 → 같은 지역", match({ ...nw, sido: sidoOf("전남") }, { ...d, sido: sidoOf("광주광역시 북구") }, { area: true }).ok, true);
eq("옛 광주 저장값 그대로·전남광주 공고 → 같은 지역", match({ ...nw, sido: "광주" }, { ...d, sido: "전남광주" }, { area: true }).ok, true);
eq("사는 곳 목록은 옛 광주·전남을 따로 둠(해당지역·예치금 구분용)", ["광주", "전남"].map((s) => SIDOS.includes(s)), [true, true]);
eq("목록의 모든 이름이 sidoOf로 공고 시·도 이름과 맞음", SIDOS.map(sidoOf).filter((s) => !s).length, 0);

// 특별공급 소득 기준(주택공급에 관한 규칙 제35조의3·41·43조, 공공주택 특별법 시행규칙 별표 6·6의5·6의6 원문 손계산)
const SP1 = [10, 60, 10, 10, 10, 10, 5, 3, 7, 0, 0];
const jd = (pub: boolean, nm: string, dual: boolean, pc: number) => spIncome(pub, nm, SP1, dual).rows.map((t) => t[0] + ":" + spJudge(pub, t, pc));
eq("공공 별표6 외벌이 120%", jd(true, "○○지구 공공분양주택", false, 120), ["신혼부부:일반", "생애최초:일반", "신생아:일반", "다자녀:우선", "노부모:우선", "청년(본인 소득):기준 안"]);
eq("공공 별표6 맞벌이 150%", jd(true, "○○지구 공공분양주택", true, 150), ["신혼부부:남은 물량 추첨", "생애최초:남은 물량 추첨", "신생아:일반", "다자녀:남은 물량 추첨", "노부모:남은 물량 추첨", "청년(본인 소득):초과"]);
eq("공공 맞벌이 201% 초과", jd(true, "공공분양", true, 201).slice(0, 3), ["신혼부부:초과", "생애최초:초과", "신생아:초과"]);
eq("공공 외벌이 131%", jd(true, "공공분양", false, 131).slice(0, 3), ["신혼부부:초과", "생애최초:초과", "신생아:일반"]);
eq("지분적립형(별표6의5) 신혼 125% 우선", jd(true, "광교 A17BL 지분적립형 분양주택", false, 125)[0], "신혼부부:우선");
eq("토지임대부(별표6의6) 법령 표기", spIncome(true, "삼도이동 토지임대부 공공분양주택", SP1, false).law, "공공주택 특별법 시행규칙 별표 6의6 · 2026.11.13. 시행");
eq("민영 외벌이 135%", jd(false, "○○자이", false, 135), ["신혼부부:일반", "생애최초:일반", "신생아:일반", "다자녀:소득기준 없음", "노부모:소득기준 없음"]);
eq("민영 맞벌이 110%·165%", [jd(false, "x", true, 110)[0], jd(false, "x", true, 165)[0]], ["신혼부부:우선", "신혼부부:초과 · 부동산 기준 이하면 추첨"]);
eq("민영 생애최초·신생아 130% 우선", jd(false, "x", false, 130).slice(1, 3), ["생애최초:우선", "신생아:우선"]);

// ── 1순위(제27·28조): 공고 시·군·구가 투기과열·청약과열이면 2년(국민 24회)+세대주+5년 안 당첨 없음(민영은 2주택 이상 세대 아님)
const LF = [{ s: "서울", f: "강남구", reg: 1, m: 1 }, { s: "서울", f: "마포구", reg: 1, m: 1 }, { s: "경기", f: "수원시 권선구", m: 1 }, { s: "경기", f: "화성시 동탄구", reg: 1, m: 1 }, { s: "경기", f: "평택시", m: 1 },
  { s: "전남광주", f: "북구", m: 0 }, { s: "전남광주", f: "순천시", m: 0 }, { s: "세종", f: "세종시", m: 0 }, { s: "경북", f: "예천군", m: 0 }, { s: "인천", f: "계양구", m: 1 }];
const nt = (addr: string, p: { name?: string; pub?: boolean; ann?: string; ty?: string[] } = {}) => noticeOf({ addr, name: p.name ?? "○○", pub: p.pub ?? false, ann: p.ann ?? "2026-12-18", ty: p.ty ?? ["084.9773A"] }, leafOf(addr, LF));
const seoul = nt("서울특별시 강남구 개포동 1"), seoulPub = nt("서울특별시 강남구 개포동 1", { pub: true });
eq("서울 강남구 공고 → 투기과열", seoul.zone, "hot");
const r1m = me({ age: 40, acct: 1.5, head: true, win5: false, dep: 1500, sido: "서울" });
eq("서울 투기과열·통장 1.5년 → 1순위 아님(2년 필요)", rank1(r1m, seoul).st, "no");
eq("서울 투기과열·통장 2년·세대주·당첨 없음·예치금 → 1순위", rank1({ ...r1m, acct: 2 }, seoul).st, "ok");
eq("세대주 모름 → 확인 필요", rank1({ ...r1m, acct: 2, head: null }, seoul).st, "chk");
eq("세대주 아님 → 아님", rank1({ ...r1m, acct: 2, head: false }, seoul).st, "no");
eq("5년 안 당첨 모름 → 확인 필요", rank1({ ...r1m, acct: 2, win5: null }, seoul).st, "chk");
eq("5년 안 당첨 있음 → 아님", rank1({ ...r1m, acct: 2, win5: true }, seoul).st, "no");
eq("민영 2주택 이상 세대 → 아님", rank1({ ...r1m, acct: 2, own: "now", homes: 2 }, seoul).st, "no");
eq("민영 1주택 → 1순위(추첨)", rank1({ ...r1m, acct: 2, own: "now", homes: 1 }, seoul).st, "ok");
eq("민영 유주택·집 수 모름 → 확인 필요", rank1({ ...r1m, acct: 2, own: "now" }, seoul).st, "chk");
eq("서울 예치금 200만 → 아님(85㎡ 이하 300만)", rank1({ ...r1m, acct: 2, dep: 200 }, seoul).st, "no");
eq("국민 투기과열 납입 20회 → 아님(24회)", rank1({ ...r1m, acct: 2, pays: 20 }, seoulPub).st, "no");
eq("국민 투기과열 납입 24회 → 1순위", rank1({ ...r1m, acct: 2, pays: 24 }, seoulPub).st, "ok");
eq("국민 납입 모름 → 확인 필요", rank1({ ...r1m, acct: 2 }, seoulPub).st, "chk");
eq("국민 유주택 → 아님", rank1({ ...r1m, acct: 2, pays: 30, own: "now", homes: 1 }, seoulPub).st, "no");
eq("마포구 2025-10-15 공고(지정 전) → 수도권 비규제", nt("서울특별시 마포구 아현동 1", { ann: "2025-10-15" }).zone, "cap");
eq("마포구 2025-10-16 공고 → 투기과열", nt("서울특별시 마포구 아현동 1", { ann: "2025-10-16" }).zone, "hot");
eq("동탄구 2026-06-30 공고(지정 전) → 수도권", nt("경기도 화성시 동탄구 오산동 1", { ann: "2026-06-30" }).zone, "cap");
eq("동탄구 지정 뒤 → 투기과열", nt("경기도 화성시 동탄구 오산동 1").zone, "hot");
eq("수원 권선구(비규제) → 수도권", nt("경기도 수원시 권선구 금곡동 1").zone, "cap");
eq("부산(규제 목록 없음) → 수도권 밖", nt("부산광역시 해운대구 1").zone, "loc");
const unk = nt("경기도 어딘가시 1");
eq("경기인데 시·군·구 못 찾음 → 규제 여부 확인 필요", unk.zone, null);
eq("규제 모름·통장 1.5년(수도권 1년 채움) → 확인 필요", rank1({ ...r1m, sido: "경기" }, unk).st, "chk");
eq("규제 모름·통장 8개월(수도권 1년 못 채움) → 아님", rank1({ ...r1m, acct: 0.7, sido: "경기" }, unk).st, "no");
eq("규제 모름·투기과열 기준까지 채움 → 1순위", rank1({ ...r1m, acct: 2, sido: "경기" }, unk).st, "ok");
eq("수도권 밖 6개월·시·도지사 연장 안내", rank1(me({ acct: 0.7, dep: 300 }), N()).conds[0].d!.includes("1년까지 늘려 공고할 수 있어"), true);
eq("수도권 밖 6개월 → 1순위", rank1(me({ acct: 0.7, dep: 300 }), N()).st, "ok");
eq("국민 수도권 밖 납입 5회 → 아님(6회)", rank1(me({ acct: 0.7, pays: 5 }), N({ pub: true })).st, "no");
// 특별공급: 노부모·생애최초·신생아는 1순위, 신혼·다자녀·청년은 제48조(6개월 + 국민 6회·민영 예치금)
eq("투기과열·통장 1.5년 → 노부모(1순위 필요) 아님", st({ ...nw, par: 1, par65: true, head: true, win5: false, acct: 1.5, sido: "서울", dep: 300 }, "op", seoul), "no");
eq("투기과열·통장 1.5년 → 신혼(제48조) 가능", st({ ...nw, acct: 1.5, sido: "서울", dep: 300 }, "nw", seoul), "ok");
eq("투기과열·신생아·세대주 모름 → 확인 필요", st({ ...nw, baby: true, acct: 2, sido: "서울", dep: 300, win5: false }, "bb", seoul), "chk");
eq("투기과열·생애최초·5년 안 당첨 → 아님", st({ ...nw, acct: 2, sido: "서울", dep: 300, head: true, win5: true }, "lf", seoul), "no");
eq("국민 생애최초 저축 500만 → 아님(600만)", st({ ...nw, acct: 2, pays: 24, dep: 500 }, "lf", N({ pub: true, zone: "cap", sido: "경기" })), "no");
eq("국민 생애최초 저축 600만 → 가능", st({ ...nw, acct: 2, pays: 24, dep: 600 }, "lf", N({ pub: true, zone: "cap", sido: "경기" })), "ok");
eq("국민 신혼 납입 5회 → 아님(제48조 6회)", st({ ...nw, pays: 5 }, "nw", N({ pub: true })), "no");
// ── 예치금(별표2, 만 원): 사는 곳 등급 × 전용면적
eq("서울 85㎡ 300", depNeed("서울", 84.9), 300);
eq("부산 102㎡ 600", depNeed("부산", 101), 600);
eq("서울 135㎡ 1,000", depNeed("서울", 130), 1000);
eq("부산 모든 면적 1,500", depNeed("부산", 150), 1500);
eq("대구 85㎡ 250", depNeed("대구", 84), 250);
eq("인천 102㎡ 400", depNeed("인천", 100), 400);
eq("대전 135㎡ 700", depNeed("대전", 135), 700);
eq("울산 모든 면적 1,000", depNeed("울산", 140), 1000);
eq("경기 85㎡ 200", depNeed("경기", 59), 200);
eq("충남 102㎡ 300", depNeed("충남", 101), 300);
eq("강원 135㎡ 400", depNeed("강원", 120), 400);
eq("제주 모든 면적 500", depNeed("제주", 140), 500);
eq("옛 광주광역시 → 광역시 250", depNeed("광주", 84), 250);
eq("옛 전라남도 → 그 외 200", depNeed("전남", 84), 200);
eq("세종 → 확인 필요", depNeed("세종", 84), null);
const buk = nt("전남광주통합특별시 북구 운암동 1"), sc = nt("전남광주통합특별시 순천시 해룡면 1");
eq("전남광주 북구 공고 → 옛 광주", [buk.gj, homeArea(buk), buk.zone], ["광주", "옛 광주광역시", "loc"]);
eq("전남광주 순천 공고 → 옛 전남", [sc.gj, homeArea(sc)], ["전남", "옛 전라남도 순천시"]);
eq("북구 공고·옛 광주 거주 250만 → 채움", depCond(me({ sido: "광주", dep: 250 }), buk).st, "ok");
eq("북구 공고·옛 광주 거주 200만 → 못 채움", depCond(me({ sido: "광주", dep: 200 }), buk).st, "no");
eq("순천 공고·옛 전남 거주 200만 → 채움", depCond(me({ sido: "전남", dep: 200 }), sc).st, "ok");
eq("북구 공고·옛 광주 거주 → 해당지역", areaTxt("광주", buk), "해당지역(옛 광주광역시)");
eq("북구 공고·옛 전남 거주 → 기타지역", areaTxt("전남", buk), "기타지역(광주·전남 광역권)");
eq("순천 공고·옛 전남 거주 → 같은 시·군이면 해당지역", areaTxt("전남", sc), "같은 시·군(순천시)이면 해당지역, 아니면 기타지역");
eq("세종 거주 250만 → 확인 필요(등급 모름)", depCond(me({ sido: "세종", dep: 250 }), N()).st, "chk");
eq("세종 거주 300만 → 어느 등급이든 채움", depCond(me({ sido: "세종", dep: 300 }), N()).st, "ok");
eq("세종 거주 150만 → 어느 등급이든 못 채움", depCond(me({ sido: "세종", dep: 150 }), N()).st, "no");
eq("서울 600만·84·101·120㎡ 공고 → 102㎡ 이하까지", depCond(me({ sido: "서울", dep: 600 }), N({ areas: [84, 101, 120] })).d, "102㎡ 이하 주택형까지 · 더 큰 주택형은 예치금 부족");
eq("사는 곳 모름·예치금 모름 → 확인 필요", depCond(me({}), N()).st, "chk");
// ── 사는 지역(제4조): ③ 같은 광역권, ①3호 사는 곳 밖도 대상
const sj = nt("세종특별자치시 산울동 1", { name: "세종 행정중심복합도시 6-3생활권 L1" }), yc = nt("경상북도 예천군 호명읍 1", { name: "경북도청신도시 ○○" });
eq("대전 거주·세종 공고 → 같은 광역권", areaOf("대전", sj), "group");
eq("서울 거주·세종 행복도시 → 예외 지역", [sj.exc, areaOf("서울", sj)], ["행정중심복합도시 예정지역", "exc"]);
eq("대구 거주·경북 공고 → 같은 광역권", areaOf("대구", yc), "group");
eq("서울 거주·경북도청신도시 → 예외 지역", areaOf("서울", yc), "exc");
eq("부산 거주·평택 공고 → 예외(평택시등)", [nt("경기도 평택시 고덕동 1").exc, areaOf("부산", nt("경기도 평택시 고덕동 1"))], ["평택시등", "exc"]);
eq("계양신도시는 예외 아님(도청이전신도시만)", nt("인천광역시 계양구 1", { name: "인천계양신도시 A1" }).exc, null);
eq("제주 거주·경남 공고 → 밖", areaOf("제주", N()), "out");
eq("서울 거주·세종 행복도시 공고 → 지역 필터 통과(공고 확인 표시)", match({ ...nwD, sido: "서울" }, { ...d, sido: "세종", n: sj }, { area: true }).why.slice(-1), ["행정중심복합도시 예정지역(사는 곳 밖 공고 확인)"]);
eq("부산 거주·경남 공고 → 같은 광역권이라 통과", match({ ...nwD, sido: "부산" }, { ...d, sido: "경남", n: N() }, { area: true }).ok, true);
// ── 부양가족: 2027-11-25 공고부터 30세 이상 자녀 3년 + 해외 90일 규칙
const dm = me({ age: 45, married: true, myr: 15, minors: 1, adults: 1, abroad: 1, head: true });
eq("2027-11-24 공고: 해외 체류 규칙 없음 → 3명", dependents(dm, "2027-11-24"), 3);
eq("2027-11-25 공고: 해외 90일 넘은 1명 빠짐 → 2명", dependents(dm, "2027-11-25"), 2);
eq("30세 이상 자녀 기준 1년 → 3년", [depRuleTxt("2027-11-24").startsWith("30세 이상 자녀는 1년"), depRuleTxt("2027-11-25").startsWith("30세 이상 자녀는 3년")], [true, true]);
eq("바뀜 안내: 2027-11-24엔 있음, 2027-11-25부터 없음", [depRuleNext("2027-11-24").startsWith("2027-11-25 공고부터"), depRuleNext("2027-11-25")], [true, ""]);
console.log(bad ? `실패 ${bad}건` : "모두 통과");
if (bad) throw new Error(`apl 점검 실패 ${bad}건`);
