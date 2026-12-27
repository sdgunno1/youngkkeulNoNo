// AI 대화 자가 점검(정해진 말 → 정해진 결과). 기대값은 만들기 전에 정한 것.
// 실행: (web/) npx esbuild src/map/dlg.check.ts --bundle --platform=node --log-level=warning | node
import type { Places } from "./ai";
import type { Chip } from "./rank";
import type { Amt } from "./money";
import type { Btn, Dlg, Env, Out, Step } from "./dlg";
import type { Bud } from "./budget";
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); n++; if (!ok) bad++; console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (기대 ${JSON.stringify(want)})`}`); };
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
const core = JSON.parse(require("fs").readFileSync("../docs/data/core.json", "utf-8"));
const P: Places = { lv: core.LEAF.map((l: any, i: number) => [i, l.s, l.n, l.f]), rj: core.LEAF.map((l: any) => [l.reg > 0, !(l.m ?? 1), l.napt || 0]), st: core.TRANSIT.stations.map((s: any) => [s[0], s[1], s[2]]), jb: core.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
const c1 = (c: Chip): string => c.t === "bud" ? "bud" : c.t === "region" ? `지역:${c.v}` : c.t === "miss" ? `x:${c.v}` : c.t === "cm" ? `cm:${c.n ?? ""}${c.v}` : c.t === "place" ? `곳:${c.n}${c.v}` : `${c.t}:${c.v}`;
const cs = (d: Dlg) => d.chips.map(c1).sort().join(" ");

Promise.all([import("./dlg"), import("./money"), import("./say"), import("./budget"), import("./state"), import("./costs"), import("./dlgMoney")]).then(([D, M, Y, B, { S, BUD0 }, C, DM]) => {
  const base: Bud = { ...BUD0 };
  const env: Env = { P, saved: false, bud: base, work: null };
  const envS: Env = { P, saved: true, bud: { ...base, inc: 7000, cash: 2 }, work: null };
  const sent: string[] = [];
  const bt = (b?: Btn[]) => (b || []).map((x) => ("nav" in x ? x.nav : "말")).join(",");
  const sig = (o: Out, d: Dlg): string => o.k === "find" ? `찾기 ${cs(d)}` : o.k === "money" ? `계산 ${d.goal?.k === "money" ? d.goal.q : ""}` : o.k === "txt" ? (d.ask ? `묻기 ${d.ask.k}` : `안내 ${bt(o.btns)}`) : o.k === "ai" ? "AI" : o.k === "ask" ? `문답 ${o.v.t}` : "초기화";
  /** 말 하나를 끝까지(AI는 '빈 답'으로 흉내). 외부로 나간 글은 sent에 */
  const say = (d: Dlg, t: string, e: Env, ai: unknown = { chips: [], priority: null, unknown: [] }): Step => { let s = D.step(d, t, e); if (s.out.k === "ai") { sent.push(s.out.q); s = D.afterAi(s.d, { ok: true, out: ai }, s.out.q, e); } return s; };
  const talk = (ts: string[], e: Env = env) => { let s: Step = { d: D.DLG0, out: { k: "reset" } }; for (const t of ts) s = say(s.d, t, e); return s; };
  const run = (ts: string[], e: Env = env) => { const s = talk(ts, e); return sig(s.out, s.d); };

  // ── 1. 조사한 질문 31개(저장한 내 예산 없음) ──
  // 단위를 붙인 다른 면적은 드는 면적대로, 그 면적대로 거를 수 없는 말은 앱에 없는 조건
  for (const [t, w] of [["광명 85㎡ 7억 이하", "찾기 pmax:7 size:84 지역:광명시"], ["광명 84.97㎡ 7억 이하", "찾기 pmax:7 size:84 지역:광명시"], ["광명 전용 60 이하 7억 이하", "찾기 pmax:7 size:59 지역:광명시"], ["광명 114타입 15억 이하", "찾기 pmax:15 size:L 지역:광명시"], ["광명 85㎡ 초과 9억 이하", "찾기 pmax:9 지역:광명시"], ["광명 100㎡ 이하 9억 이하", "찾기 pmax:9 지역:광명시"]]) eq(`면적 ${t}`, run([t]), w);
  { const o = talk(["광명 85㎡ 초과 9억 이하"]).out; eq("거를 수 없는 면적은 말해 줌", JSON.stringify(o).includes("85㎡ 초과"), true); }
  const Q: [string, string][] = [
    ["광명 7억 이하 역 가까운 곳", "찾기 pmax:7 stn:0.5 지역:광명시"], ["초등학교 가까운 6억 이하 대단지", "찾기 hh:1000 pmax:6 sch:0.3"], ["연봉 7000 현금 2억으로 살 수 있는 집", "찾기 bud"],
    ["연봉 6천에 1억 5천 모았는데 어디 살 수 있어?", "찾기 bud"], ["직장이 판교인데 40분 안 신축", "찾기 age:5 cm:판교역40"], ["전세가율 낮은 곳", "찾기 jr:60"], ["내 예산으로 살 수 있는 집", "묻기 cash"], ["학군 좋은 동네 알려줘", "찾기 "],
    ["광명 전세 3억 이하 찾아줘", "찾기 jmax:3 지역:광명시"], ["대출 얼마까지 나와?", "묻기 cash"], ["디딤돌 대출 받을 수 있어?", "안내 bud"], ["6억짜리 집 사면 한 달에 얼마 갚아?", "묻기 inc"], ["7억 집 살 때 취득세랑 복비 얼마야?", "계산 cost"], ["3년 뒤 5억 집 사려면 얼마 모아야 해?", "묻기 cash"],
    ["철산래미안자이 어때?", "안내 srch"], ["래미안이랑 자이 중에 어디가 나아?", "안내 fav,srch"], ["이 단지 전세 위험해?", "문답 어느 단지예요? 이름을 말하면 전세가율을 보여 드려요."], ["이 아파트 배정 초등학교 어디야?", "안내 srch"], ["전세 3억인데 보증보험 가입 돼?", "문답 집이 수도권에 있어요?"],
    ["나 청약 가점 몇 점이야?", "문답 만 나이가 어떻게 돼요?"], ["이번 달 수원 청약 뭐 있어?", "문답 청약 자료를 받지 못했어요. 잠시 뒤에 다시 말해 주세요."] /* 여기에는 공고 자료가 없음. 있을 때는 ask.check.ts */, ["신혼부부 특별공급 소득 기준 돼?", "문답 가구 전체 세전 연봉은 얼마예요?"], ["강남역까지 출퇴근 얼마나 걸려?", "안내 말,말"], ["광명 집값 요즘 어때?", "안내 leaf"], ["수원 영통 규제지역이야?", "문답 수원시 영통구는 규제지역이에요(2025.10.16부터)"],
    ["GTX 어디 지나가?", "안내 dev"], ["DSR이 뭐야?", "문답 DSR은 1년 소득에서 모든 대출의 원리금을 갚는 돈이 차지하는 비율이에요."], ["계약할 때 뭐 확인해야 해?", "문답 전세 계약 때 확인할 7가지예요"], ["관심단지 새 거래 있어?", "안내 fav"], ["주차 잘 되는 단지", "안내 "], ["내년에 집값 오를까?", "안내 말"], ["지금 사도 될까?", "안내 말"],
  ];
  sent.length = 0;
  for (const [q, w] of Q) eq(q, run([q]), w);
  eq("31개 질문은 모두 AI 없이 앱이 처리", sent, []);
  let s = talk(["연봉 6천에 1억 5천 모았는데 어디 살 수 있어?"]); eq("연봉·모은 돈 값", [s.d.inc, s.d.cash], [6000, 1.5]);
  s = talk(["학군 좋은 동네 알려줘"]); eq("학군 우선", s.d.pri.edu, 5);

  // ── 2. 돈 표현: [말, 종류:값(만 원)…]. 어느 것도 외부로 나가면 안 됨 ──
  const A = (as: Amt[]) => as.map((a) => `${a.d > 0 ? "+" : a.d < 0 ? "-" : ""}${a.k}:${a.v}${a.gross === false ? ":세후" : a.gross ? ":세전" : ""}`).join(" ");
  const MM: [string, string][] = [
    ["월급 350만원", "minc:350"], ["1억 5천 모았는데", "cash:15000"], ["현금 2억 있어", "cash:20000"], ["연봉 7000", "inc:7000"], ["연봉 6천에 1억5천 모았어", "inc:6000 cash:15000"], ["둘이 합쳐 9천", "inc:9000"], ["연봉은 7천만원이고 모은 돈은 2억이야", "inc:7000 cash:20000"],
    ["모아둔 돈 3억", "cash:30000"], ["일억오천 모았어요", "cash:15000"], ["월급 삼백오십만원", "minc:350"], ["연봉 오천", "inc:5000"], ["연봉 1억", "inc:10000"], ["세후 월급 400", "minc:400:세후"], ["월급 세전 450만원", "minc:450:세전"], ["실수령 380만원", "minc:380:세후"],
    ["한 달에 350 벌어", "minc:350"], ["통장에 8천 있음", "cash:8000"], ["적금 5천이랑 예금 3천 있어", "cash:5000 cash:3000"], ["남편 5천 아내 4천 벌어", "inc:5000 inc:4000"], ["남편 5천 아내 4천 현금 2억", "inc:5000 inc:4000 cash:20000"], ["현금 2억 연봉 6천", "cash:20000 inc:6000"], ["2억 현금 있어", "cash:20000"], ["3억 있는데", "cash:30000"], ["수중에 1.5억", "cash:15000"], ["종잣돈 7,000만원", "cash:7000"], ["자금 1억 2천만 원", "cash:12000"],
    ["신용대출 3천 있어", "debt:3000"], ["빚이 2천만원", "debt:2000"], ["매달 150만원까지 갚을 수 있어", "mpay:150"], ["월 200 정도 상환 가능", "mpay:200"], ["전세금 2억 빼면 있어", "cash:20000"], ["부모님 지원 1억", "cash:10000"], ["퇴직금 4천만원 받았어", "cash:4000"], ["연소득 8500만원", "inc:8500"], ["7천 연봉", "inc:7000"], ["2억 현금", "cash:20000"],
    ["연봉 70000000원", "inc:7000"], ["현금 150000000", "cash:15000"], ["5천만 원 더 있으면?", "+cash:5000"], ["1억 반 모았어", "cash:15000"], ["３억 모았어", "cash:30000"], ["모은돈 2억5천", "cash:25000"], ["연봉 6천~7천", "inc:6000"], ["맞벌이 합산 1억 2천", "inc:12000"], ["현금은 한 3억쯤", "cash:30000"], ["자산 5억", "cash:50000"],
    ["3억", "unk:30000"], ["광명 5억", "unk:50000"], ["예산 3억", "unk:30000"], ["7억 이하", "price:70000"], ["5억짜리 집", "price:50000"], ["광명 5억 정도", "price:50000"], ["6억 아파트", "price:60000"], ["5억~7억 아파트", "price:70000"], ["대출 3억 받으면", "loan:30000"],
  ];
  const HO = /광명|아파트/;
  for (const [t, w] of MM) eq(`돈 읽기 "${t}"`, A(M.readMoney(M.norm(t), { home: HO.test(t) })), w);
  eq("뒤 낱말 다음이 금액이 아니면 그 낱말로 읽음", A(M.readMoney("3억 전세 2년 남았어")), "jeonse:30000");
  eq("금액 뒤 낱말의 첫 글자를 지우지 않음", ["연봉 6천 은마", "현금 2억 의정부 신축", "현금 2억 도곡동"].map((t) => M.readMoney(t).map((a) => t.slice(a.s, a.e))), [["연봉 6천"], ["현금 2억"], ["현금 2억"]]);
  // 외부 전송 글: 원래 글 속 숫자 덩어리·한글 숫자가 하나도 없어야 함(점검용 규칙은 앱 코드와 따로 씀)
  const LEAK = /\d|억|[일이삼사오육칠팔구십백][천백]|천만|백만|만\s*원|연봉|월급|소득|현금|모은|모아둔|저축|통장|적금|예금|빚|대출|자산|자금/;
  sent.length = 0;
  let raw = 0;
  for (const [t] of MM) for (const x of [`${t} 햇살 따뜻한 느낌`, `햇살 따뜻한 느낌 ${t}`, `광명에서 햇살 따뜻한 느낌, ${t}`]) {
    const o = M.safeOut(x); raw++;
    if (o != null && LEAK.test(o)) eq(`외부 전송 글에 돈이 남음 "${x}"`, o, null);
    talk([x]); talk([x, "모은 돈", "2억", "세전", "7천"]); talk([x, "집값", "1억", "세후", "5천만 원"]);
  }
  eq(`돈 표현 ${raw}가지를 대화로 보냈을 때 외부로 나간 글 속 돈`, sent.filter((x) => LEAK.test(x)), []);
  eq("돈을 뺀 나머지는 나감(막기만 한 것이 아님)", [...new Set(sent)].sort(), ["햇살 따뜻한 느낌"]);
  eq("애매한 금액이 있으면 안 보냄", M.safeOut("광명 5억 햇살 따뜻한 느낌"), null);
  eq("은어 금액은 안 보냄", ["두 장 있어 햇살", "두장반 있음 햇살", "큰 거 두 장 햇살", "세 개 모았어 햇살"].map((x) => M.safeOut(x)), [null, null, null, null]);
  eq("방 개수는 은어 금액이 아님", [M.safeOut("방 세 개 햇살"), M.safeOut("시장 가까운 햇살")], ["방 세 개 햇살", "시장 가까운 햇살"]);
  eq("모르는 숫자가 있으면 안 보냄", [M.safeOut("햇살 1234 느낌"), M.safeOut("전화 010-1234-5678")], [null, null]);
  eq("집 조건 숫자는 보냄", M.safeOut("햇살 20년 이내 84㎡ 느낌"), "햇살 20년 이내 84㎡ 느낌");
  eq("집값 조건 글은 보낼 수 있음(금액은 뺌)", M.safeOut("7억 이하 햇살 따뜻한 느낌"), "햇살 따뜻한 느낌");

  // 많은 조합(앞말 × 금액 × 뒷말)을 여러 번 이어 말해도 나간 글에 숫자·금액·내 돈 낱말이 없어야 함
  const pre = ["", "연봉 ", "연봉은 ", "월급이 ", "세후 ", "한 달에 ", "모은 돈 ", "현금은 ", "와이프는 ", "부모님이 ", "전세금 ", "빚이 ", "상여 ", "주식으로 ", "나는 ", "광명 ", "둘이 합쳐서 "];
  const amt = ["350", "350만", "350만원", "3,500만 원", "7천", "칠천", "오천만원", "1억", "1억5천", "1억 2천5백", "일억이천", "2.5억", "3백", "삼백오십", "구천", "35000000원", "2장", "천만원", "5000", "1억 정도", "4천~5천"];
  const suf = ["", "이야", " 있어", "인데", " 벌어", " 받아요", " 모았고", " 정도 돼", " 사이", "쯤 있을걸", "에서 왔다갔다", " 나와"];
  sent.length = 0; let combos = 0;
  for (const p of pre) for (const a of amt) for (const f of suf) { const t = `${p}${a}${f}`; combos++; talk([`${t} 햇살 따뜻한 느낌`, `포근한 느낌 ${t}`]); const o = M.safeOut(`포근한 ${t} 느낌`); if (o) sent.push(o); }
  eq(`조합 ${combos}가지: 외부로 나간 글 ${sent.length}개 속 돈`, [...new Set(sent.filter((x) => LEAK.test(x)))].slice(0, 10), []);

  // ── 3. 예산 / 예산군 ──
  eq("예산 6억 이하 광명", run(["예산 6억 이하 광명"]), "찾기 pmax:6 지역:광명시");
  eq("예산군 아파트 찾아줘", run(["예산군 아파트 찾아줘"]), "찾기 지역:예산군"); eq("충남 예산 2억 이하", run(["충남 예산 2억 이하"]), "찾기 pmax:2 지역:예산군"); eq("예산군 2억 이하 신축", run(["예산군 2억 이하 신축"]), "찾기 age:5 pmax:2 지역:예산군");
  eq("예산 안에서 광명", run(["예산 안에서 광명"], envS), "찾기 bud 지역:광명시"); eq("내 예산에 맞는 수원", run(["내 예산에 맞는 수원"], envS), "찾기 bud 지역:수원시");
  eq("예산에서 살고 싶어 → 되묻기", run(["예산에서 살고 싶어"]), "묻기 bw"); eq("→ 충남 예산군", run(["예산에서 살고 싶어", "충남 예산군"]), "찾기 지역:예산군"); eq("→ 내 예산", run(["예산에서 살고 싶어", "내 예산"], envS), "찾기 bud");

  // ── 4. 거절·정상 질문 ──
  eq("예측·권유 질문", ["집값 전망 어때", "투자 유망한 곳", "언제 사야 해?", "지금 살까 말까", "떨어질까?"].map((x) => run([x])), Array(5).fill("안내 말"));
  eq("회사야", run(["강남이 회사야 40분 안"]).startsWith("안내 말"), false); eq("회사는 판교야", run(["회사는 판교야"]), "찾기 cm:판교역60");
  eq("전망 좋은 광명 아파트", run(["전망 좋은 광명 아파트"]), "찾기 지역:광명시"); eq("사려고 하는데 부천 6억 이하", run(["부천 6억 이하로 사려고 하는데"]), "찾기 pmax:6 지역:부천시");

  // ── 5. 이어지는 대화 ──
  const T: [string, string[], Env, string, (d: Dlg) => unknown, unknown][] = [
    ["연봉만 → 모은 돈 묻고 찾기", ["연봉 7천으로 살 수 있는 집", "2억 원"], env, "찾기 bud", (d) => [d.inc, d.cash], [7000, 2]],
    ["5천만 원 더 있으면", ["연봉 7000 현금 2억 광명", "5천만 원 더 있으면?"], env, "찾기 bud 지역:광명시", (d) => d.cash, 2.5],
    ["역 조건 빼줘", ["광명 7억 이하 역 가까운 곳", "역 조건 빼줘"], env, "찾기 pmax:7 지역:광명시", (d) => d.ask, null],
    ["수원은?", ["광명 7억 이하 역세권", "수원은?"], env, "찾기 pmax:7 stn:0.5 지역:수원시", (d) => d.ask, null],
    ["수원도", ["광명 7억 이하", "수원도"], env, "찾기 pmax:7 지역:광명시 지역:수원시", (d) => d.ask, null],
    ["출퇴근 40분으로", ["직장이 판교인데 신축", "출퇴근 40분으로"], env, "찾기 age:5 cm:판교역40", (d) => d.ask, null],
    ["10분 더 걸려도 돼", ["판교까지 40분", "10분 더 걸려도 돼"], env, "찾기 cm:판교역50", (d) => d.ask, null],
    ["6억으로", ["광명 7억 이하", "6억으로"], env, "찾기 pmax:6 지역:광명시", (d) => d.ask, null],
    ["1억 더 비싸도 돼", ["광명 7억 이하", "1억 더 비싸도 돼"], env, "찾기 pmax:8 지역:광명시", (d) => d.cash, null],
    ["월급 세전", ["월급 350만원 현금 1억 어디 살 수 있어", "세전"], env, "찾기 bud", (d) => [d.inc, d.cash], [4200, 1]],
    ["월급 세후 → 세전 연봉", ["월급 350만원 현금 1억 어디 살 수 있어", "세후"], env, "묻기 inc", (d) => d.inc, null],
    ["월급 세후 → 세전 연봉 → 찾기", ["월급 350만원 현금 1억 어디 살 수 있어", "세후", "5천이요"], env, "찾기 bud", (d) => [d.inc, d.cash], [5000, 1]],
    ["애매한 금액 → 모은 돈", ["광명 3억", "모은 돈"], env, "묻기 inc", (d) => d.cash, 3], ["애매한 금액 → 집값", ["광명 3억", "집값"], env, "찾기 pmax:3 지역:광명시", (d) => d.cash, null],
    ["같은 이름 지역", ["강서구 6억 이하", "부산"], env, "찾기 pmax:6 지역:강서구", (d) => (d.chips.find((c) => c.t === "region") as { li: number[] }).li.map((i) => P.lv[i][1]), ["부산"]],
    ["서울 전체 → 구", ["서울 6억 이하", "노원이요"], env, "찾기 pmax:6 지역:노원구", (d) => d.ask, null],
    ["직장 위치 묻기", ["출퇴근 40분 신축", "강남역이요"], env, "찾기 age:5 cm:강남역40", (d) => d.ask, null],
    ["돈 계산 → 더 있으면", ["연봉 7천 현금 2억 얼마까지 살 수 있어?", "5천만 원 더 있으면?"], env, "계산 max", (d) => d.cash, 2.5],
    ["돈 계산 → 다른 집값", ["6억짜리 집 사면 한 달에 얼마 갚아?", "7천만 원", "7억이면?"], env, "계산 price", (d) => [d.inc, d.goal?.k === "money" && d.goal.p], [7000, 70000]],
    ["돈 계산 → 그 예산으로 찾기", ["내 돈으로 얼마까지 살 수 있어?", "2억", "7천", "광명에서 찾아줘"], env, "찾기 bud 지역:광명시", (d) => [d.inc, d.cash], [7000, 2]],
    ["묻는 중 다른 말", ["내 예산으로 살 수 있는 집", "광명 7억 이하"], env, "찾기 pmax:7 지역:광명시", (d) => d.ask, null],
    ["저장한 내 예산은 묻지 않음", ["내 예산으로 살 수 있는 집"], envS, "찾기 bud", (d) => [d.inc, d.cash], [null, null]],
    ["저장본 있어도 말한 돈이 먼저", ["현금 3억으로 살 수 있는 집"], envS, "찾기 bud", (d) => [D.incOf(d, envS), D.cashOf(d, envS)], [7000, 3]],
    ["모은 돈 없음", ["내 예산으로 살 수 있는 집", "없어", "5천"], env, "찾기 bud", (d) => [d.inc, d.cash], [5000, 0]],
    ["초기화", ["광명 7억 이하 현금 2억 연봉 7천", "처음부터 다시"], env, "초기화", (d) => d, D.DLG0],
  ];
  sent.length = 0;
  for (const [nm, ts, e, w, f, v] of T) { const x = talk(ts, e); eq(`이어서: ${nm}`, [sig(x.out, x.d), f(x.d)], [w, v]); }
  eq("이어서 바꾸는 말은 AI를 안 부름", sent, []);
  const e0 = JSON.stringify(envS); talk(["현금 3억 연봉 9천 광명", "5천만 원 더 있으면?"], envS); eq("저장한 내 예산을 고치지 않음", JSON.stringify(envS), e0);

  // ── 6. AI가 필요한 말 ──
  s = D.step(D.DLG0, "광명 7억 이하 햇살 따뜻한 느낌", env); eq("못 읽은 말만 보냄", s.out, { k: "ai", q: "햇살 따뜻한 느낌" });
  let a = D.afterAi(s.d, { ok: true, out: '{"chips":[{"type":"pmax","value":3},{"type":"region","value":"수원시"}],"priority":null,"unknown":["햇살"]}' }, "햇살 따뜻한 느낌", env);
  eq("AI가 지어낸 가격·지역은 버림", [sig(a.out, a.d), a.out.k === "find" && a.out.info], ["찾기 pmax:7 지역:광명시", ["햇살 조건은 앱 자료로 못 찾아요"]]);
  a = D.afterAi(s.d, { ok: false, why: "limit" }, "햇살 따뜻한 느낌", env); eq("AI가 안 되면 읽은 조건으로 찾고 알림", [sig(a.out, a.d), a.out.k === "find" && a.out.info[0].includes("AI 사용량")], ["찾기 pmax:7 지역:광명시", true]);
  s = D.step(D.DLG0, "햇살 따뜻한 느낌", env); a = D.afterAi(s.d, { ok: false, why: "err" }, "햇살 따뜻한 느낌", env); eq("AI도 안 되고 읽은 것도 없으면 직접 고르기", sig(a.out, a.d), "안내 pick");

  // ── 7. 돈 계산 = 내 예산 화면 ──
  for (const [inc, cash, first, mpay] of [[7000, 2, false, 0], [6000, 1.5, true, 0], [7000, 2, false, 200], [15000, 8, false, 0], [3000, 0, false, 0]] as [number, number, boolean, number][]) {
    const x: Bud = { ...base, inc, cash, first, mpay };
    const got = DM.maxAns(x).rows;
    Object.assign(S, x);
    const v = B.budView();
    eq(`최대 집값 = 내 예산 화면(${inc}·${cash}·${first}·${mpay})`, got[0].slice(1), [v.max0, v.max1, v.max2]);
    eq("  대출 = 내 예산 막대", got[1].slice(1), [B.finOf(false), B.finOf(true), B.finOf(false, true)].map((f) => (f.loan >= 10 ? f.loan.toFixed(1) : f.loan.toFixed(2).replace(/0$/, "")) + "억"));
    const nd = C.need({ price: 60000, first: S.first, over85: false, etc: S.etc }, B.lim(false), S.cash, S.rate, S.yrs), pa = DM.priceAns(60000, x, [DM.KINDS[0]], true).rows;
    eq("  6억 집 월 상환 = 단지 화면 '필요한 돈'", pa[1][1], DM.man(nd.pay));
    Object.assign(S, BUD0);
  }
  eq("취득세·복비 7억", DM.costAns(70000, false).rows.map((r) => r[1]), [DM.man(C.costs({ price: 70000, first: false, over85: false }).acq), DM.man(C.costs({ price: 70000, first: false, over85: false }).edu), DM.man(C.costs({ price: 70000, first: false, over85: false }).broker), DM.man(C.costs({ price: 70000, first: false, over85: false }).total)]);

  // ── 8. 대안: 실제로 센 수, 늘지 않으면 안 보임 ──
  const ch: Chip[] = [{ t: "bud" }, { t: "cm", v: 40 }, { t: "stn", v: 0.5 }];
  const cnt = (c: Chip[], add: number) => (add ? 4 : !c.some((x) => x.t === "stn") ? 9 : !c.some((x) => x.t === "bud") ? 6 : c.some((x) => x.t === "cm" && x.v === 50) ? 1 : 1);
  eq("대안", D.altsOf(ch, 1, 2, cnt).map((x) => [x.t, x.n]), [["모은 돈 5천만 원 더", 4], ["'역 500m 안' 빼기", 9], ["'예산 안' 빼기", 6]]);

  eq("대안: 많이 싼 곳도", D.altsOf([{ t: "bud" }], 2, 2, (c) => (c.some((x) => x.t === "bud" && x.all) ? 8 : 2))[0], { t: "예산보다 많이 싼 곳도", n: 8, chips: [{ t: "bud", all: true }] });
  { const A = "연봉 7천 현금 2억, 잠실역 40분", bc = (ts: string[]) => { const s = talk(ts); return [s.out.k, s.d.chips.find((c) => c.t === "bud") ?? null, s.d.ask?.k ?? null]; };
    eq("더 싼 곳도 보여줘", ["더 싼 곳도 보여줘", "싼 곳도 보여줘", "저렴한 단지도"].map((t) => bc([A, t])), Array(3).fill(["find", { t: "bud", all: true }, null]));
    eq("처음엔 예산에 가까운 곳만", bc([A]), ["find", { t: "bud" }, null]); eq("'더 싼 곳'은 가격을 물음", bc([A, "더 싼 곳 보여줘"])[2], "price"); }

  // ── 9. 곳 이름 바로 옆의 시간(20분 이상)은 출퇴근(2026-12-25). 기대값은 고치기 전에 정함 ──
  const CM: [string, string][] = [
    ["잠실역 40분 안 역세권", "찾기 cm:잠실역40 stn:0.5"], ["역세권 잠실역 40분", "찾기 cm:잠실역40 stn:0.5"], ["여의도 1시간 안 역세권 신축", "찾기 age:5 cm:여의도역60 stn:0.5"], ["연봉 7천 현금 2억, 잠실역 40분 안 역세권", "찾기 bud cm:잠실역40 stn:0.5"], ["역세권 빼고 잠실역 40분 안", "찾기 cm:잠실역40"], ["역세권 강남역 20분", "찾기 cm:강남역20 stn:0.5"], ["강남역 역세권", "찾기 곳:강남역1"], ["강남역 도보 20분 역세권", "찾기 stn:0.5 곳:강남역1.2"],
    ["강남역 40분", "찾기 cm:강남역40"], ["강남역 1시간 안쪽", "찾기 cm:강남역60"], ["강남역 1시간", "찾기 cm:강남역60"], ["강남역에서 40분", "찾기 cm:강남역40"], ["강남역 40분 안쪽 신축", "찾기 age:5 cm:강남역40"], ["강남역 40분 신축", "찾기 age:5 cm:강남역40"],
    ["여의도 30분 광명", "찾기 cm:여의도역30 지역:광명시"], ["강남 1시간", "찾기 cm:강남역60"], ["광명 7억 이하 강남 40분", "찾기 cm:강남역40 pmax:7 지역:광명시"], ["연봉 7천 현금 2억, 강남역 1시간", "찾기 bud cm:강남역60"],
    ["신축 강남역 40분", "찾기 age:5 cm:강남역40"], ["강남역 한 시간", "찾기 cm:강남역60"], ["판교 1시간 반", "찾기 cm:판교역90"], ["강남역 30분 안양", "찾기 cm:강남역30 지역:안양시"], ["구로 디지털단지 40분", "찾기 cm:구로디지털단지역40"], ["강남역 20분", "찾기 cm:강남역20"], ["강남역 40분 판교역 50분", "찾기 cm:강남역40"], ["광명 40분 안 여의도역", "찾기 cm:여의도역40 지역:광명시"], ["광명 판교 40분", "찾기 cm:판교역40 지역:광명시"],
  ];
  sent.length = 0;
  for (const [t, w] of CM) { const x = talk([t]); eq(`출퇴근 "${t}"`, [sig(x.out, x.d), x.out.k === "find" && x.out.info.filter((y) => /못 읽은/.test(y))], [w, []]); }
  eq("출퇴근 말은 AI를 안 부름", sent, []);
  eq("두 번째 직장은 뺐다고 알림", (() => { const x = talk(["강남역 40분 판교역 50분"]); return x.out.k === "find" && x.out.info; })(), ["직장은 한 곳만 넣을 수 있어요. 판교역은 뺐어요"]);
  eq("이어서 '강남역 40분'", run(["직장이 판교인데 신축", "강남역 40분"]), "찾기 age:5 cm:강남역40");
  // 걷는 말·역세권에 바로 붙은 시간·20분 미만·곳이 아닌 말은 앞과 같음(값은 고치기 전에 잰 것)
  const CM0: [string, string][] = [
    ["강남역 10분", "찾기 곳:강남역1"], ["강남역 15분", "찾기 곳:강남역1"], ["강남역 19분", "찾기 곳:강남역1"], ["강남역 도보 10분", "찾기 곳:강남역0.6"], ["강남역 도보 20분", "찾기 곳:강남역1.2"], ["강남역에서 도보 20분", "찾기 곳:강남역1.2"], ["강남역 걸어서 30분", "찾기 stn:1.7 지역:강남구"], ["걸어서 강남역 20분", "찾기 곳:강남역1"], ["도보 20분 강남역", "찾기 곳:강남역1"], ["강남역 역세권 30분", "찾기 곳:강남역1"],
    ["강남역 근처 20분", "찾기 곳:강남역1"], ["송도 1시간", "찾기 지역:연수구"], ["서울 1시간", "묻기 sido"], ["신축 40분", "찾기 age:5"], ["강남역까지 40분 신축", "찾기 age:5 cm:강남역40"], ["판교 출퇴근 40분", "찾기 cm:판교역40"], ["강남역 40분 거리 6억 이하", "찾기 cm:강남역40 pmax:6"], ["판교 1시간 이내", "찾기 cm:판교역60"], ["삼성 다니는데 40분", "찾기 cm:삼성역40"], ["출퇴근 40분 신축", "묻기 work"],
  ];
  for (const [t, w] of CM0) eq(`앞과 같음 "${t}"`, run([t]), w);

  void Y;
  console.log(bad ? `실패 ${bad}건 / ${n}` : `모두 통과 (${n})`);
  if (bad) throw new Error(`dlg 점검 실패 ${bad}건`);
});
