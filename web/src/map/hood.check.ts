// AI 대화의 동네(구·시) 비교 문답 자가 점검. 정답은 docs/data(core.json·school.json)에서 여기서 따로 계산(hoodDlg.ts의 계산 함수를 쓰지 않음). 자료가 바뀌면 정답도 따라 바뀜
// 실행: (web/) npx esbuild src/map/hood.check.ts --bundle --platform=node --log-level=warning | node
import { schOf, type HoodData } from "./hoodDlg";
import type { Dlg, Env, Out } from "./dlg";
declare const require: (m: string) => { readFileSync: (f: string, e: string) => string };
declare const process: { exitCode?: number };
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
/* eslint-disable @typescript-eslint/no-explicit-any */
const rd = (f: string): any => JSON.parse(require("fs").readFileSync("../docs/data/" + f, "utf-8"));
const C = rd("core.json"), SC = rd("school.json"), TR = C.TRANSIT, LF: any[] = C.LEAF;
let bad = 0, n = 0;
const ok = (name: string, c: boolean, got = "") => { n++; if (!c) { bad++; console.log(`FAIL ${name}${got ? `\n     ${got.slice(0, 400)}` : ""}`); } };

// ── 따로 계산한 정답 ──
const CAP = ["서울", "경기", "인천"];
/** 위로 쏜 선이 경계를 몇 번 지나는지(앱은 옆으로 쏨) */
const inside = (la: number, lo: number, l: any) => (l.poly ?? []).reduce((c: number, r: any) => c + r.filter((p: any, i: number) => { const q = r[(i + 1) % r.length], [a, b] = p[1] < q[1] ? [p, q] : [q, p]; return a[1] <= lo && lo < b[1] && a[0] + ((b[0] - a[0]) * (lo - a[1])) / (b[1] - a[1]) > la; }).length, 0) % 2 === 1;
const ind = (l: any): any => (l.ri >= 0 ? C.D[l.ri] : null), IX: Record<string, (r: any) => string> = { 일자리: (r) => r.main[0].v, 학원: (r) => r.main[1].v, 녹지: (r) => r.main[2].v, 문화시설: (r) => r.main[3].v, "평균 급여": (r) => r.main[4].v, "학급당 학생": (r) => r.detail["학군"].find((x: any) => /전체/.test(x[0]))[1], 노후주택: (r) => r.detail["인구·주택"].find((x: any) => /30년/.test(x[0]))[1], 인구: (r) => r.detail["인구·주택"].find((x: any) => x[0].startsWith("주민등록인구"))[1] };
const f1 = (v: string) => Number(v.replace(/,/g, "").match(/[+-]?\d+(\.\d+)?/)?.[0]);
const last12 = (l: any): number | null => { const a = l.mig.m.slice(l.mig.m.length - 12); let s = 0, k = 0; for (const x of a) if (x !== null) { s += x; k++; } return k ? s : null; };
const full12 = (l: any) => !l.mig.m.slice(-12).includes(null), sup = (l: any) => [2026, 2027, 2028, 2029].map((_y, k) => l.sup?.[String(+C.meta.end.slice(0, 4) + k)] ?? 0).reduce((a: number, x: number) => a + x, 0);
const name = (l: any) => `${l.s === "세종" ? "" : l.s + " "}${l.f}`;

const P: any = { lv: LF.map((l: any, i: number) => [i, l.s, l.n, l.f]), rj: LF.map((l: any) => [l.reg > 0, !(l.m ?? 1), l.napt || 0]), st: TR.stations.map((s: any) => [s[0], s[1], s[2]]), jb: C.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
const hood: HoodData = { leaf: LF, ind: C.D, acad: C.ACAD, yr: C.meta.ind.yr, start: C.meta.start, end: C.meta.end, migYm: C.meta.migYm, sup: C.meta.supAsOf, aca: C.meta.acadAsOf, cr: String(C.meta.careerYr), sch: schOf(SC, LF) };

Promise.all([import("./dlg"), import("./aptName"), import("./state"), import("./hoodDlg")]).then(([D, N, { BUD0 }, H]) => {
  const ix = N.makeIx(rd("search.json"), P.lv);
  const E: Env = { P, saved: false, bud: { ...BUD0 } as any, work: null, ix, hood, ask: { d: "2026-12-26", A: rd("apply.json"), me: null, hm: null, dual: null, apl: null } };
  const flat = (o: Out): string => (o.k === "ask" ? [o.v.t, ...(o.v.info ?? []), ...(o.v.rows ?? []).map((r) => `${r.t}: ${r.c.map((c) => `${c.v} ${c.s ?? ""}`).join(" | ")}`), ...(o.v.p ?? []), o.v.note ?? "", o.v.src ?? "", "«" + o.v.btns.map((x) => x.t).join("/") + "»"].join("\n") : JSON.stringify(o));
  const seen: string[] = [];
  const say = (ts: string[], e: Env = E) => { let s: { d: Dlg; out: Out } = { d: D.DLG0, out: { k: "reset" } }; for (const t of ts) s = D.step(s.d, t, e); const x = flat(s.out); if (s.d.hv) seen.push(x); return { ...s, x }; };
  const rows = (o: Out) => (o.k === "ask" ? o.v.rows ?? [] : []), val = (o: Out, t: string, i = 0) => rows(o).find((r) => r.t === t)?.c[i], has = (ts: string | string[], want: (string | RegExp)[], no: (string | RegExp)[] = []) => { const q = Array.isArray(ts) ? ts : [ts], x = say(q).x, m = want.filter((w) => (typeof w === "string" ? !x.includes(w) : !w.test(x))), y = no.filter((w) => (typeof w === "string" ? x.includes(w) : w.test(x))); ok(q.join(" → "), !m.length && !y.length, `없음 ${m.join(", ")} · 있으면 안 됨 ${y.join(", ")}\n     ${x}`); };
  const eq = (v: string | undefined, x: number | null | undefined, tol: number) => (x == null ? v === "거래 적음" : !!v && Math.abs(f1(v) - x) <= tol + 1e-9);

  // 1) 모든 구·시 요약: 화면과 같은 값
  let miss = 0;
  LF.forEach((l) => {
    const r = say([`${name(l)} 어때?`]), o = r.out, h = r.d.hv, g = (t: string) => val(o, t)?.v, i = ind(l);
    const good = h?.k === "one" && h.p.li.length === 1 && LF[h.p.li[0]] === l && eq(g("84㎡ 중위가"), l.med["84"] && l.med["84"] / 1e4, 0.051) && eq(g("전세 중위"), l.jmed ? l.jmed / 1e4 : null, 0.051) && f1(g("1년 거래")!) === l.nn.all && f1(g("순이동")!) === last12(l) && (sup(l) ? f1(g("입주 예정")!) === sup(l) : g("입주 예정") === "-") && (i ? g("일자리 자족도") === IX.일자리(i) && g("천 명당 학원") === IX.학원(i) : g("일자리 자족도") == null && r.x.includes("수도권만 있어요")) && (l.jmed && l.med["84"] ? r.x.includes(`전세가율 ${Math.round((100 * l.jmed) / l.med["84"])}%`) : true);
    if (!good) miss++; ok(`요약 ${name(l)}`, good, r.x);
    if (i && i.name !== l.n && !(l.s !== "인천" && LF.filter((x) => x.ri === l.ri).length === 1)) ok(`${name(l)}: 어디 값인지 적음`, r.x.includes(l.s === "인천" ? `옛 ${i.name} 값` : `${i.name} 전체 값`), r.x);
  });
  // 2) 수도권 지표 전부(생활·학군)
  LF.filter((l) => l.ri >= 0).forEach((l) => {
    const a = say([`${name(l)} 녹지 어때?`]), z = say([`${name(l)} 학군 어때?`]), i = ind(l);
    ok(`생활 ${name(l)}`, ["녹지", "문화시설", "평균 급여", "노후주택", "인구"].every((t) => f1(val(a.out, t)?.v ?? "") === f1(IX[t](i))), a.x);
    ok(`학군 ${name(l)}`, val(z.out, "천 명당 학원")?.v === IX.학원(i) && f1(val(z.out, "학급당 학생")?.v ?? "") === f1(IX["학급당 학생"](i)) && z.x.includes("학업성취도 자료는 앱에 없어요"), z.x);
  });
  // 3) 특목·자사고 진학: 경계 안 중학교를 여기서 따로 셈
  const MS = SC.filter((x: any) => x[1] === "m" && x[6]), lone = MS.filter((x: any) => !LF.some((l) => inside(x[2], x[3], l))); // lone: 어느 경계에도 안 든 학교(경계 자료가 없는 영도구 등)
  const go = LF.map((l) => { let a = 0, s = 0; for (const x of l.poly?.length ? MS : lone) if (l.poly?.length ? inside(x[2], x[3], l) : x[2] >= l.bb[0] && x[2] <= l.bb[2] && x[3] >= l.bb[1] && x[3] <= l.bb[3]) { a += x[6][0]; s += x[6][1] + x[6][2] + x[6][3]; } return [a, s]; });
  LF.forEach((l, i) => { if (go[i][0]) { const o = say([`${name(l)} 특목고 진학률 얼마야?`]); ok(`진학 ${name(l)}`, eq(val(o.out, "특목 진학")?.v, (go[i][1] / go[i][0]) * 100, 0.051) && o.x.includes(`졸업 ${go[i][0].toLocaleString()}명`), o.x); } });

  // 4) 순서: 값을 여기서 따로 줄 세워 맞는지(같은 값이면 어느 쪽이 먼저여도 됨)
  const SCO: Record<string, (l: any) => boolean> = { 수도권: (l) => CAP.includes(l.s), 서울: (l) => l.s === "서울", 경기: (l) => l.s === "경기", 전국: () => true, 부산: (l) => l.s === "부산" };
  const RK: [string, boolean, (l: any, i: number) => number | null, boolean][] = [["집값 비싼 동네", true, (l) => l.med["84"], false], ["집값 싼 동네", false, (l) => l.med["84"], false], ["전세 싼 동네", false, (l) => l.jmed, false], ["전세가율 높은 동네", true, (l) => (l.jmed && l.med["84"] ? Math.round((100 * l.jmed) / l.med["84"]) : null), false], ["거래 많은 동네", true, (l) => l.nn.all, false], ["순이동 많은 동네", true, (l) => (full12(l) ? last12(l) : null), false], ["입주 예정 많은 동네", true, (l) => sup(l) || null, false],
    ["학원 많은 동네", true, (l) => (l.ri >= 0 ? f1(IX.학원(ind(l))) : null), true], ["일자리 많은 동네", true, (l) => (l.ri >= 0 ? f1(IX.일자리(ind(l))) : null), true], ["녹지 많은 동네", true, (l) => (l.ri >= 0 ? f1(IX.녹지(ind(l))) : null), true], ["학급당 학생 적은 동네", false, (l) => (l.ri >= 0 ? f1(IX["학급당 학생"](ind(l))) : null), true], ["노후주택 적은 동네", false, (l) => (l.ri >= 0 ? f1(IX.노후주택(ind(l))) : null), true], ["주민 급여 높은 동네", true, (l) => (l.ri >= 0 ? f1(IX["평균 급여"](ind(l))) : null), true], ["특목고 진학 많은 동네", true, (_l, i) => (go[i][0] >= 100 ? (go[i][1] / go[i][0]) * 100 : null), false]];
  const rank = (q: string, sc: string, up: boolean, f: (l: any, i: number) => number | null, cap: boolean, extra: (l: any, i: number) => boolean = () => true) => {
    const r = say([q]), h = r.d.hv, m = new Map<string, number>(), mig = /순이동/.test(q);
    LF.forEach((l, i) => { const x = f(l, i); if (x == null || !SCO[sc](l) || !extra(l, i)) return; m.set(cap ? `r${l.ri}` : mig && l.mig.lv === "시" ? `${l.s}${l.mig.n}` : String(i), x); });
    const w = [...m.values()].sort((a, b) => (up ? b - a : a - b)).slice(0, 5), g = h?.k === "rank" ? h.g.map((p) => f(LF[p.li[0]], p.li[0])!) : [], rw = rows(r.out);
    ok(`순서 ${q}`, w.length > 0 && w.length === g.length && w.every((x, i) => Math.abs(x - g[i]) < 1e-6 && rw[i].t.startsWith(`${1 + w.filter((y) => (up ? y > x : y < x)).length}. `)) && r.x.includes(`모두 ${m.size}곳`) && r.x.startsWith(sc) && /순서예요/.test(r.x), `${w.join()} / ${g.join()}\n     ${r.x}`);
  };
  for (const [q, up, f, cap] of RK) for (const sc of cap ? ["수도권", "서울", "경기"] : Object.keys(SCO)) rank(`${sc}에서 ${q}`, sc, up, f, cap);
  // 5) 조건 + 순서, '광명보다 싼 동네'
  for (const [v, k] of [[7, "84"], [5, "59"], [10, "84"]] as [number, string][]) rank(`경기에서 ${k} ${v}억 이하인 동네 중 학원 많은 곳`, "경기", true, (l) => (l.ri >= 0 ? f1(IX.학원(ind(l))) : null), true, (l) => l.med[k] != null && l.med[k] <= v * 1e4);
  rank("서울에서 전세 6억 이하인 동네 중 일자리 많은 곳", "서울", true, (l) => (l.ri >= 0 ? f1(IX.일자리(ind(l))) : null), true, (l) => !!l.jmed && l.jmed <= 6e4);
  const gm = LF.find((l) => l.f === "광명시"), gr = LF.find((l) => l.f === "구리시");
  rank("수도권에서 광명보다 싼 동네", "수도권", true, (l) => l.med["84"], false, (l) => l.med["84"] < gm.med["84"]); rank("서울에서 광명보다 비싼 동네", "서울", false, (l) => l.med["84"], false, (l) => l.med["84"] > gm.med["84"]);
  { const su = LF.flatMap((l, i) => (l.f.startsWith("수원시") ? [i] : [])), a = C.ACAD.filter((x: any) => su.includes(x[5])).sort((x: any, y: any) => y[3] - x[3]).slice(0, 5), r = say(["수원에서 학원 많은 동네"]); ok("수원 동별 학원", rows(r.out).map((x) => f1(x.c[0].v)).join() === a.map((x: any) => x[3]).join() && r.x.includes("입시·보습"), r.x); }

  // 6) 비교: 칸마다 요약과 같은 값
  for (const q of [["광명시", "구리시"], ["강남구", "서초구", "송파구"], ["해운대구", "수영구"], ["성남시 분당구", "용인시 수지구", "과천시", "하남시"]]) { const r = say([q.join(", ") + " 비교"]), li = q.map((x) => LF.find((l) => l.f === x)); ok(`비교 ${q.join("·")}`, r.out.k === "ask" && r.out.v.cols?.length === q.length && rows(r.out).length >= 5 && rows(r.out).length <= 7 && li.every((l, i) => eq(val(r.out, "84㎡ 중위가", i)?.v, l.med["84"] / 1e4, 0.051) && f1(val(r.out, "1년 거래", i)!.v) === l.nn.all && f1(val(r.out, "순이동", i)!.v) === last12(l)), r.x); }
  has("광명이랑 구리 중 어디가 살기 좋아?", ["어디가 낫다고는 답하지 않아요", "광명시·구리시"], [/더 좋/]);
  has(["광명이랑 구리 비교", "그럼 하남은?"], ["광명시·구리시·하남시"]); has(["광명이랑 구리 비교", "하남도", "광명 빼고"], ["구리시·하남시"], ["광명시"]);
  has(["안양 어때?", "그럼 하남은?"], ["하남시 요약"]); has(["안양 어때?", "학원은?", "하남은?"], ["하남시 인구 천 명당 학원"]); has(["광명 학원 많아?", "일자리는?"], ["광명시 일자리 자족도", IX.일자리(ind(gm))], [/^광명시 인구 천/]);
  has(["안양 어때?", "거기 7억 이하 아파트"], [/"k":"find"/]); { const r = say(["안양 어때?", "거기 7억 이하 아파트"]); ok("이어서 찾기 조건", r.d.chips.some((c) => c.t === "region" && c.v === "안양시") && r.d.chips.some((c) => c.t === "pmax" && c.v === 7), JSON.stringify(r.d.chips)); }
  has("학군 좋은 동네", ["무엇으로 볼까요", "학업성취도 자료는 앱에 없어요", "천 명당 학원 수/학급당 학생 수/특목·자사고 진학"]); has("살기 좋은 동네", ["무엇으로 볼까요", "사람마다 달라요"]); has("집값 싼 동네", ["어디에서 찾을까요?", "수도권/서울/경기/전국"]);
  has("중구 어때?", ["여러 곳에 있어요", "서울 중구"]); has(["중구 어때?", "부산"], ["부산 중구 요약"]); has("서울 용산구 중구 비교", ["서울 중구", "용산구"], ["여러 곳"]); has("광주 어때?", ["경기 광주시", "광주광역시"]);
  has("부산진구 학원 많아?", ["앱 자료에 없어요", "수도권만"]); has("치안 좋은 동네", ["앱 자료에 없어요"]); has("부산에서 일자리 많은 동네", ["앱 자료에 없어요", "수도권만"], [/1\. /]);
  // 버튼 말은 이 문답이 다시 읽음(모르는 말을 보내는 버튼이 없음)
  for (const q of [["광명이랑 구리 비교"], ["안양 어때?"], ["학군 좋은 동네"], ["살기 좋은 동네"], ["집값 싼 동네"], ["경기에서 84 7억 이하인 동네 중 학원 많은 곳"], ["전세 5억 이하 동네 중 일자리 많은 곳"], ["경기에서 광명보다 싼 동네"], ["안양보다 싼 동네"], ["학원 많은 동네"], ["수원에서 학원 많은 동네"], ["광주 어때?"], ["인천 서구 어때?"], ["일산 어때?"], ["광명 어때?"], ["광명 학원 많아?"], ["일산이랑 분당 비교"], ["전국에서 집값 비싼 동네"], ["부산 어때?"], ["비수도권에서 거래 많은 동네"]]) { const r = say(q); if (r.out.k !== "ask") { ok(q.join(), false, r.x); continue; } for (const x of r.out.v.btns) if ("say" in x) { const y = D.step(r.d, x.say, E); if (/ 아파트$/.test(x.say)) { ok(`버튼 «${x.t}»`, y.out.k === "find" && y.d.chips.some((c) => c.t === "region"), flat(y.out)); continue; } ok(`버튼 ${q.join()} «${x.t}» ${x.say}`, !!y.d.hv && y.out.k === "ask", flat(y.out)); const z = D.step(D.DLG0, x.say, E); if (!/다음 순서|비교$/.test(x.say) || /, /.test(x.say)) ok(`버튼(처음부터) «${x.t}» ${x.say}`, !!z.d.hv && z.out.k === "ask", flat(z.out)); } }
  // 7) 다른 대화의 말은 가져오지 않음
  for (const q of ["광명 7억 이하 역 가까운 곳", "학원 많은 곳", "학군 좋은 곳", "광명 학원가 근처 아파트", "광명", "광명 전세", "철산한신 어때?", "광명이랑 철산한신 비교", "이 동네 어때?", "내 돈으로 얼마까지 살 수 있어?", "광명 청약 뭐 있어?", "광명 집값 오를까?", "광명 살까 말까", "광명 개발계획", "분위기 좋은 동네 아파트", "7억 이하 신축", "광명보다 싼 아파트", "서울 규제지역이야?", "수도권 7억 이하 아파트", "강남까지 30분 걸리는 동네"]) ok(`가져오지 않음: ${q}`, !say([q]).d.hv, say([q]).x);
  // 7-2) 초등 학급당 학생, 지난 집값 변화(전망은 원래 답)
  has("광명 초등학교 학급당 학생 수는?", ["광명시 초등학교 학급당 학생", ind(gm).detail["학군"].find((x: any) => x[0].includes("초등학교"))[1]]); has("초등 학급당 학생 적은 동네", ["초등학교 학급당 학생이 적은 순서예요"]);
  has("작년에 제일 많이 오른 구", ["순서는 아직 없어요", "급지 흐름"]); has("송파구 많이 올랐어?", ["시세 흐름은 구·시 화면에서", "송파구 시세 보기"]); has("광명 구리 중에 뭐가 더 올랐어?", ["광명시 시세 보기", "구리시 시세 보기"]);
  for (const q of ["앞으로 오를 동네", "집값 떨어질 동네", "광명 오른 아파트 있어?", "오른쪽 동네 보여줘", "관심단지 얼마나 올랐어?"]) ok(`안 가져옴 ${q}`, H.hoodTurn(D.DLG0, q, E) === null);
  // 8) 자료가 없을 때: 학교 자료를 받기 전이면 받아야 한다고 알림, 구·시 자료가 없으면 이 문답을 안 함
  const E0: Env = { ...E, hood: { ...hood, sch: null } }; ok("학교 자료 필요", H.hoodNeed(D.DLG0, "서울에서 특목고 진학 많은 동네", E0) && !H.hoodNeed(D.DLG0, "학원 많은 동네", E0) && !H.hoodNeed(D.DLG0, "광명 7억 이하", E0)); ok("못 받았을 때", /불러오지 못했어요/.test(say(["서울에서 특목고 진학 많은 동네"], E0).x)); ok("자료 없으면 안 함", !say(["광명이랑 구리 비교"], { ...E, hood: null }).d.hv);
  // 9) 답 전체: 판정·전망 말과 깨진 값이 없음
  const B0 = /(더|가장|제일) 좋|살기 좋아요|학군이 좋|유망|오를|추천해|안전|NaN|undefined|null|Infinity/; ok("판정·전망·깨진 값 없음", !seen.some((x) => B0.test(x)), seen.find((x) => B0.test(x)));
  console.log(`동네 문답 점검 ${n}건 · 실패 ${bad}`); if (bad) process.exitCode = 1;
});
