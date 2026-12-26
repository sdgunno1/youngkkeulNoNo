// AI 대화의 전세대출 문답 자가 점검. 정답은 기금포털 4쪽 표를 여기서 따로 옮겨 계산(policy.ts·loanDlg.ts의 계산을 쓰지 않음)
// 실행: (web/) npx esbuild src/map/loan.check.ts --bundle --platform=node --log-level=warning | node
import type { Dlg, Env, Out } from "./dlg";
import type { LFact, LP } from "./loanDlg";
declare const require: (m: string) => { readFileSync: (f: string, e: string) => string };
declare const process: { exitCode?: number };
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
/* eslint-disable @typescript-eslint/no-explicit-any */
const rd = (f: string): any => JSON.parse(require("fs").readFileSync("../docs/data/" + f, "utf-8"));
const C = rd("core.json"), TR = C.TRANSIT;
let bad = 0, n = 0;
const ok = (name: string, c: boolean, got = "") => { n++; if (!c) { bad++; if (bad < 40) console.log(`FAIL ${name}${got ? `\n     ${got.slice(0, 420)}` : ""}`); } };

// ── 따로 계산한 정답(만 원) ──
const ans = (p: LP, f: LFact): number | null => {
  const { dep, metro: m, inc: i, age: a } = f, big = f.nw || f.k2, top = f.nw ? 7500 : f.k2 ? 6000 : 5000;
  let cap = 0, lim = 0, pc = 80, fit = a >= 19;
  if (p === "std") { cap = m ? 30000 : 20000; lim = m ? 12000 : 8000; pc = 70; if (big) { cap = m ? 40000 : 30000; lim = m ? 25000 : 16000; pc = 80; } fit = fit && i <= top; }
  if (p === "yg") { cap = 30000; lim = a < 25 && f.solo ? 12000 : 15000; fit = fit && a <= 34 && i <= top; }
  if (p === "nw") { cap = m ? 40000 : 30000; lim = m ? 25000 : 16000; fit = fit && f.nw && (i <= 7500 || f.ap); }
  if (p === "bb") { cap = m ? 50000 : 40000; lim = 24000; fit = fit && f.bb && i <= (f.dual ? 20000 : 13000); }
  return !fit || (dep != null && dep > cap) ? null : dep == null ? lim : Math.min(lim, (dep * pc - ((dep * pc) % 100)) / 100);
};
const NM: Record<LP, string> = { std: "일반 버팀목", yg: "청년전용", nw: "신혼부부전용", bb: "신생아 특례" }, PS = Object.keys(NM) as LP[];
const num = (t: string) => { const m = t.replace(/최대 |,/g, "").match(/^(?:([\d.]+)억)?\s*(?:(\d+)만)?/)!; return Math.round(+(m[1] ?? 0) * 1e4) + +(m[2] ?? 0); };

const P: any = { lv: C.LEAF.map((l: any, i: number) => [i, l.s, l.n, l.f]), rj: C.LEAF.map((l: any) => [l.reg > 0, !(l.m ?? 1), l.napt || 0]), st: TR.stations.map((s: any) => [s[0], s[1], s[2]]), jb: C.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
Promise.all([import("./dlg"), import("./aptName"), import("./state"), import("./loanDlg")]).then(([D, N, { BUD0 }, L]) => {
  const ask0 = { d: "2026-12-26", A: rd("apply.json"), me: null, hm: null, dual: null, apl: null };
  const E: Env = { P, saved: false, bud: { ...BUD0 } as any, work: null, ix: N.makeIx(rd("search.json"), P.lv), ask: ask0 };
  const flat = (o: Out): string => (o.k === "ask" ? [o.v.t, ...(o.v.info ?? []), ...(o.v.rows ?? []).map((r) => `${r.t}: ${r.c.map((c) => `${c.v} ${c.s ?? ""}`).join(" | ")}`), ...(o.v.p ?? []), o.v.note ?? "", o.v.src ?? "", "«" + o.v.btns.map((x) => x.t).join("/")].join(" · ") : "t" in o ? String(o.t) : o.k);
  const seen: { x: string; o: Out }[] = []; let sent = 0;
  const go = (d: Dlg, t: string, e: Env = E) => { const s = D.step(d, t, e); if (s.d.lo) seen.push({ x: flat(s.out), o: s.out }); if ((d.lo || s.d.lo) && s.out.k === "ai") sent++; return s; };
  const say = (q: string, e: Env = E) => { let s: { d: Dlg; out: Out } = { d: D.DLG0, out: { k: "reset" } }; for (const t of q.split(" > ")) s = go(s.d, t, e); return { ...s, x: flat(s.out) }; };
  const rowsOf = (o: Out) => (o.k === "ask" ? o.v.rows ?? [] : []);

  // 1) 계산: 경계값을 모두 섞어서
  const B = [true, false]; let miss = 0, tot = 0;
  for (const dep of [null, 1, 9999, 10001, 12345, 17142, 17143, 18750, 20000, 20001, 30000, 30001, 31250, 40000, 40001, 50000, 50001]) for (const metro of B) for (const nw of B) for (const bb of B) for (const k2 of B) for (const inc of [0, 5000, 5001, 6000, 6001, 7500, 7501, 13000, 13001, 20000, 20001]) for (const dual of B) for (const ap of B) for (const age of [18, 19, 24, 25, 34, 35, 60]) for (const solo of B) {
    const f: LFact = { dep, metro, nw, bb, k2, inc, dual, ap, age, solo, each: null };
    for (const p of PS) { tot++; const r = L.loanOf(p, f, "2026-12-26"), w = ans(p, f); if ((r.ok ? r.lim : null) !== w && miss++ < 3) console.log("  ", p, JSON.stringify(f), r, w); }
  }
  ok(`한도 계산 ${tot}가지가 따로 계산한 값과 같음(틀림 ${miss})`, miss === 0);
  ok("맞벌이 신생아: 한 명이 1.3억을 넘으면 안 맞음", !L.loanOf("bb", { dep: 30000, metro: true, nw: false, bb: true, k2: false, inc: 19000, dual: true, ap: false, age: 35, solo: false, each: 13001 }).ok);
  ok("금액 글자: 만 원 아래를 반올림하지 않음", [L.won(12345), L.won(17499.99), L.won(8000), L.won(24000), L.won(20000), L.won(30001), L.won(0)].join("|") === "1억 2,345만|1억 7,499만|8,000만|2.4억|2억|3억 1만|0원", [L.won(12345), L.won(17499.99), L.won(30001)].join("|"));

  // 2) 말로 물은 답이 따로 계산한 표와 같은지(한도 큰 순, 필요한 내 돈 = 보증금 - 한도)
  const F0: LFact = { dep: null, metro: true, nw: false, bb: false, k2: false, inc: 0, dual: false, ap: true, age: 30, solo: false, each: null };
  const table = (q: string, f0: Partial<LFact>) => {
    const r = say(q), f = { ...F0, ...f0 }, w = PS.map((p) => [NM[p], ans(p, f)] as const).filter((x) => x[1] != null) as [string, number][], g = rowsOf(r.out).map((x) => [x.t, num(x.c[0].v), x.c[2] ? num(x.c[2].v) : -1] as const);
    ok(q, !!r.d.lo && !r.d.lo.q && g.length === w.length && w.every(([t, v]) => g.some((y) => y[0] === t && y[1] === v && y[2] === f.dep! - v)) && g.every((y, i) => !i || g[i - 1][1] >= y[1]) && (w.length > 0 || /대상이 아니에요|맞는 상품이 없어요/.test(r.x)), r.x);
  };
  for (const dep of [20000, 20001, 30000, 30001, 40000, 40001, 50000, 50001]) for (const metro of B) {
    const a = `${metro ? "수도권" : "수도권 밖"} 전세 ${dep}만원 전세대출 얼마?`;
    if (dep <= 30000) table(`${a} > 미혼 연봉 4000만원 만 30세`, { dep, metro, inc: 4000 }); else if (dep > (metro ? 50000 : 40000)) table(a, { dep, metro, inc: 4000 }); else table(`${a} > 해당 없어요`, { dep, metro, inc: 4000 });
    if (dep <= 40000) table(`${a} > 결혼 3년차 아이 없고 연봉 4000만원 만 40세`, { dep, metro, inc: 4000, nw: true, age: 40 });
  }
  for (const age of [19, 24, 25, 34, 35]) for (const solo of B) table(`수도권 전세 2억 전세대출 얼마? > 해당 없어요 > 3000만원 > 만 ${age}세${age < 25 ? ` > ${solo ? "네, 혼자예요" : "아니요"}` : ""}`, { dep: 20000, inc: 3000, age, solo });
  for (const inc of [5000, 5001, 6000, 6001, 7500, 7501, 13000, 13001, 20000, 20001]) {
    if (inc > 7500) for (const ap of B) table(`신혼 수도권 전세 4억 전세대출 얼마? > 아니요 > 연봉 ${inc}만원 > ${ap ? "네" : "아니요"}`, { dep: 40000, nw: true, inc, ap }); else table(`신혼 수도권 전세 4억 전세대출 얼마? > 아니요 > 연봉 ${inc}만원`, { dep: 40000, nw: true, inc });
    for (const dual of B) table(`작년에 출산했고 결혼 9년차 수도권 전세 5억 전세대출 얼마? > 연봉 ${inc}만원${inc > 13000 && inc <= 20000 ? ` > ${dual ? "맞벌이예요" : "외벌이예요"}` : ""}`, { dep: 50000, bb: true, inc, dual });
  }

  // 3) 버튼만 눌러도 끝까지 가고, 어디서도 말을 못 알아듣지 않는지. 끝의 표는 고른 값으로 따로 계산한 표와 같음
  let ends = 0, walks = 0;
  const walk = (s: { d: Dlg; out: Out }, path: string[]) => {
    const q = s.d.lo?.q; walks++;
    if (!q || s.out.k !== "ask") { ends++; if (s.d.lo && path.length > 9) ok("되묻기는 8번까지", false, path.join(" > ")); return; }
    const bs = s.out.v.btns; ok(`버튼 2~6개 ${path.join(" > ")}`, bs.length >= 2 && bs.length <= 6);
    for (const x of bs) if ("say" in x && x.say) { const y = go(s.d, x.say); ok(`버튼 ${[...path, x.say].join(" > ")}`, !!y.d.lo && !/잘 못 알아들었/.test(flat(y.out)) && (y.d.lo.q !== q || /^또 해당/.test(flat(y.out))), flat(y.out)); if (y.d.lo && (y.d.lo.q !== q || flat(y.out) !== flat(s.out))) walk(y, [...path, x.say]); }
  };
  walk(say("전세대출 얼마까지 돼?"), ["처음"]); walk(say("예비신혼부부 전세 3억 수도권 전세대출 얼마?"), ["예비"]); for (const p of ["청년 전세대출", "신혼부부 전세대출", "신생아 특례 전세대출", "일반 버팀목"]) walk(say(`${p} 계산해줘`), [p]);
  ok(`버튼 길 ${walks}개, 끝 ${ends}개`, ends > 300);

  // 4) 다른 문답의 말은 가로채지 않음
  for (const q of ["주담대 한도 얼마야", "대출 얼마까지 나와?", "디딤돌 대출 조건", "신생아 특례 대출 얼마까지 돼", "신혼부부 대출 얼마나 나와", "DSR 계산해줘", "내 돈 3억이면 대출 받아서 얼마까지 살 수 있어?", "광명 전세 3억 이하", "전세 3억 이하 역세권 찾아줘", "철산한신 전세 위험해?", "전세 2억 근저당 1억인데 안전해?", "집주인 대출 많은데 전세 들어가도 돼?", "융자 1억 있는 집 전세 2억 돼?", "전세보증보험 돼?", "수도권 전세 3억인데 전세대출 2억 받아서 들어가 공시가격 2억5천 보증보험 돼?", "전세 끼고 사면 얼마 필요해", "전세금 2억 빼서 집 사려고 하는데 대출 얼마 나와?", "전세대출 2억 있는데 집 사면 주담대 얼마 나와?", "전세대출 갚고 집 살 수 있어?", "청약 당첨되면 중도금 대출 얼마나 나와", "내 청약 가점 몇 점이야?", "월세 대출 돼?", "복비 전세 3억 얼마", "전세가율 높은 곳", "깡통전세 확인하는 법"]) ok(`가로채지 않음: ${q}`, !say(q).d.lo, say(q).x);
  for (const [q, k] of [["전세대출 얼마까지 돼? > 광명 7억 이하", "find"], ["전세대출 얼마까지 돼? > 광명 전세 3억 이하", "find"], ["버팀목 되는 광명 전세 3억 이하 찾아줘", "find"]] as const) { const r = say(q); ok(`찾기로 넘김: ${q}`, !r.d.lo && r.out.k === k, r.x); }
  ok("집 찾기로 넘길 때 대출로는 못 거른다고 알림", JSON.stringify(say("버팀목 되는 광명 전세 3억 이하 찾아줘").out).includes("대출이 되는 집인지는 걸러 찾지 못해요"));
  const r0 = say("광명 전세 3억 이하 > 대출은?"); ok("전세로 찾던 중의 '대출은?'은 그 보증금·지역으로", !!r0.d.lo && r0.d.lo.q === "fam", r0.x);
  const f1 = say("광명 전세 3억 이하 > 대출은? > 신축만"); ok("이어서 집을 다시 찾으면 찾던 조건이 남음", f1.out.k === "find" && f1.d.chips.some((c) => c.t === "jmax"), f1.x);

  // 5) 저장한 값: 다시 묻지 않고 썼다고 적음. 다른 사람 이야기에는 쓰지 않음. 유주택
  const sv: Env = { ...E, saved: true, bud: { ...BUD0, inc: 4500, cash: 1 } as any, ask: { ...ask0, me: { age: 31, married: false } as any } }, a5 = say("서울 전세 2억 전세대출 얼마 나와?", sv), o5 = say("엄마가 서울 전세 2억 전세대출 얼마 나와?", sv);
  ok("저장한 소득·나이는 묻지 않고 답에 적음", !!a5.d.lo && !a5.d.lo.q && /연소득 4,500만/.test(a5.x) && /만 31세/.test(a5.x) && /저장한 내 정보/.test(a5.x), a5.x);
  ok("다른 사람 이야기에는 내 저장값을 안 씀", !!o5.d.lo?.q && !/4,500만|31세/.test(o5.x), o5.x);
  ok("유주택은 대상이 아니라고 답함", /무주택 세대만/.test(say("집 한 채 있는데 전세대출 돼?").x) && /무주택 세대만/.test(say("전세대출 얼마까지 돼?", { ...E, ask: { ...ask0, me: { own: "now" } as any } }).x));
  ok("은행 전세대출은 숫자가 없다고 답함", /앱에 숫자가 없어요/.test(say("국민은행 전세대출 한도").x));
  ok("다시 물을 때 소득·나이는 기억하고 보증금은 다시 물음", (() => { const r = say("서울 전세 2억 전세대출 얼마? > 미혼 연봉 4천 30세 > 광명 6억 이하 > 전세대출 얼마 나와?"); return r.d.lo?.q === "dep" && r.d.lo.x.inc === 4000; })());

  // 6) 외부 AI로 나가지 않음: 전세대출 문답을 여는 말, 되묻는 중에 한 어떤 말도(소득·나이·가족·저축)
  const me = ["연봉 4천 28살 미혼이에요", "남편이 5천 제가 4천 벌어요", "작년에 쌍둥이 낳았어요", "모은 돈 1억 있어요", "우리 애가 아파서 걱정이에요", "월급이 줄어서 연봉이 삼천이 안 돼요", "나이가 마흔둘이라 걱정이네", "이혼하고 아이랑 둘이 살아요", "부모님이 1억 보태주신대요 어떡하지", "회사에서 잘렸는데 괜찮을까요", "그냥 답답하네요", "조용한 동네에서 아이 키우고 싶어요"], op = ["전세대출 얼마까지 돼?", "서울 전세 3억 전세대출 얼마?", "서울 전세 3억 전세대출 얼마? > 해당 없어요", "서울 전세 3억 전세대출 얼마? > 미혼 연봉 4천 28살", "청년 전세대출 조건"];
  for (const o of op) for (const m of me) say(`${o} > ${m}`);
  for (const m of me) for (const t of ["인데 전세대출 얼마까지 돼?", " 전세자금대출 될까요", " 버팀목 되나"]) say(m + t);
  // 전세대출 말이 섞였지만 다른 문답으로 넘어간 문장도 나가지 않음
  for (const q of ["전세대출 갚느라 힘든데 연봉 4천으로 조용하고 아이 키우기 좋은 데", "전세대출 2억 남았고 애 둘이라 아늑한 동네로 가고 싶어", "버팀목 받은 집주인이 이상한데 우리 가족 살 만한 분위기 좋은 곳", "이미 받은 전세대출 1억 5천이랑 모은 돈 8천으로 한적한 집"]) { const s = D.step(D.DLG0, q, E); ok(`밖으로 안 나감: ${q}`, s.out.k !== "ai", flat(s.out)); }
  ok("전세대출 문답에서 외부로 나간 말 0", sent === 0, String(sent));

  // 6-2) 두 상품 차이는 모두 보여 줌 · 단독세대라고 말하면 신혼·아이를 다시 묻지 않음 · 내 돈에서 거꾸로는 없다고 알림
  { const g = (q: string) => JSON.stringify(D.step(D.DLG0, q, E).out);
    ok("상품 차이", ["일반 버팀목", "신혼부부전용", "청년전용", "신생아 특례"].every((x) => g("버팀목이랑 신혼부부 전세대출 차이가 뭐야?").includes(x)));
    ok("단독세대", g("24살 단독세대 연봉 3000 서울 전세 1억 6천 전세대출 얼마?").includes("1.2억") && !g("24살 단독세대 연봉 3000 서울 전세 1억 6천 전세대출 얼마?").includes("신혼은 혼인"));
    ok("거꾸로 계산 없음", g("내 돈 1억인데 버팀목 받으면 전세 얼마까지 갈 수 있어?").includes("거꾸로 계산하는 건 아직 없어요")); }

  // 7) 모든 답의 글: 단정·권유 금지, 한도 답에는 심사에서 줄 수 있다는 한 줄, 바깥 주소는 기금포털 4쪽만
  const URLS = ["FP05020101", "FP05020301", "FP05020401", "FP05021401"].map((x) => `https://nhuf.molit.go.kr/FP/FP05/FP0502/${x}.jsp`);
  ok("승인·받을 수 있어요·보장 같은 말 없음", !seen.some((s) => /승인|받을 수 있어요|받으실 수|보장|유리해요|추천해요|하세요/.test(s.x)), seen.find((s) => /승인|받을 수 있어요|받으실 수|보장|유리해요|추천해요|하세요/.test(s.x))?.x);
  ok("undefined·NaN 없음", !seen.some((s) => /undefined|NaN|null/.test(s.x)));
  const lims = seen.filter((s) => s.o.k === "ask" && s.o.v.cols); ok(`한도 답 ${lims.length}개에 '보증 심사에서 줄 수 있어요'와 기준일`, lims.length > 100 && lims.every((s) => /보증 심사에서 줄 수 있어요/.test(s.x) && /2026\.12\.26/.test(s.x) && /3\.45억/.test(s.x)));
  ok("바깥 주소는 기금포털 4쪽만", seen.every((s) => s.o.k !== "ask" || s.o.v.btns.every((x) => !("url" in x) || !x.url || URLS.includes(x.url))));
  console.log(bad ? `전세대출 점검: ${n}개 중 ${bad}개 틀림` : `전세대출 점검 ${n}개 모두 통과`); if (bad) process.exitCode = 1;
});
