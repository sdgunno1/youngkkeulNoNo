// AI 대화의 구·시 급지·토지거래허가구역 문답 점검(areaAns.ts). 급지는 docs/data의 값과 grade.ts 규칙, 허가구역은 공식 발표 목록을 여기에 따로 적어 대조
// 실행: (web/) npx esbuild src/map/area.check.ts --bundle --platform=node --log-level=warning | node
import type { Places } from "./ai";
import type { Out } from "./dlg";
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
let sent = 0; (globalThis as { fetch?: unknown }).fetch = () => { sent++; return Promise.reject(new Error("막음")); };
let bad = 0, n = 0;
const ok = (name: string, c: boolean, info = "") => { n++; if (!c) bad++; console.log(`${c ? "OK  " : "FAIL"} ${name}${c ? "" : `: ${info}`}`); };
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
declare const process: { argv: string[]; exitCode?: number };
const core = JSON.parse(require("fs").readFileSync("../docs/data/core.json", "utf-8"));
Promise.all([import("./dlg"), import("./aptName"), import("./grade"), import("./policy"), import("./state")]).then(([G, N, GR, PO, ST]) => {
  const LF = core.LEAF as any[], g = (l: any) => GR.gradeOf(l.c, l.med["84"]), li = (f: string, s = "") => LF.findIndex((l) => l.f === f && (!s || l.s === s));
  const P: Places = { lv: LF.map((l, i) => [i, l.s, l.n, l.f]), rj: LF.map((l) => [l.reg > 0, !(l.m ?? 1), l.napt || 0, g(l), l.med["84"] ?? null]), st: core.TRANSIT.stations.map((s: any) => [s[0], s[1], s[2]]), jb: core.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
  const ix = N.makeIx([[1, "철산한신", li("광명시"), "철산동", 110], [2, "은마", li("강남구"), "대치동", 90], [3, "잠실엘스", li("송파구"), "잠실동", 200]] as any, P.lv);
  const D = "2026-12-27", ind = core.D, hood = { leaf: LF, ind, acad: [], yr: [], start: "202512", end: "202611", migYm: [], sup: "", aca: "", cr: "", sch: null };
  const env = (o: any = {}): any => ({ P, saved: false, bud: { ...ST.BUD0 }, work: null, ix, ask: { d: D, A: null, me: null, apl: null }, hood, ...o });
  const flat = (o: Out): string => o.k === "ask" ? [o.v.t, ...(o.v.rows ?? []).map((r) => `${r.t}: ${r.c.map((c) => `${c.v}${c.s ? ` (${c.s})` : ""}`).join(" ")}`), ...(o.v.p ?? []), o.v.note ?? "", "«" + o.v.btns.map((x) => x.t).join("/") + "»"].join(" | ") : o.k === "txt" ? `[글] ${o.t}` : `[${o.k}]`;
  const say = (q: string, o: any = {}) => { let d = G.DLG0, out: Out | null = null; for (const t of q.split("→").map((x) => x.trim())) { const r = G.step(d, t, env(o)); d = r.d; out = r.out; } return { x: flat(out!), k: out!.k, d }; };
  const args = process.argv.slice(2); if (args.length) { for (const q of args) console.log(`- ${q}\n    ${say(q).x}`); return; }
  const has = (q: string, want: (string | RegExp)[], no: (string | RegExp)[] = [], o: any = {}) => { const { x } = say(q, o), t = (w: string | RegExp) => (typeof w === "string" ? x.includes(w) : w.test(x)); ok(q, want.every(t) && !no.some(t), x); };
  const won = (f: string) => { const v = LF[li(f)].med["84"]; return v; };
  // 급지: 데이터 값과 손으로 적은 기준(12·9·6억, 네 구 고정)으로 다시 계산
  const T4 = ["강남구", "서초구", "송파구", "용산구"], want = (l: any) => (l.s === "서울" && T4.includes(l.f) ? 1 : l.med["84"] == null ? 0 : l.med["84"] >= 120000 ? 2 : l.med["84"] >= 90000 ? 3 : l.med["84"] >= 60000 ? 4 : 5);
  let miss: string[] = [], cnt = 0;
  for (const l of LF) { if (LF.filter((y) => y.f === l.f).length > 1) continue; const x = say(`${l.f} 몇 급지야?`).x, w = want(l); cnt++; if (!(w ? x.startsWith(`${l.f}`) && x.includes(` ${w}급지예요`) : x.includes("급지를 매기지 않았어요"))) miss.push(`${l.f}: ${x.slice(0, 60)}`); }
  ok(`이름이 하나뿐인 구·시 ${cnt}곳의 급지`, cnt > 200 && !miss.length, miss.slice(0, 8).join(" / "));
  const c = (k: number, s = "") => LF.filter((l) => want(l) === k && (!s || l.s === s)).length;
  has("과천은 몇 급지야?", ["과천시는 2급지예요", "84㎡ 실거래 중위가", "공식 등급은 아니에요"]); has("분당 급지 알려줘", ["성남시 분당구는 2급지예요"]); has("성남은 몇 급지야?", ["성남시는 구마다 급지가 달라요", "분당구: 2급지", "중원구: 4급지"]);
  has("과천이랑 분당 급지 비교", ["과천시: 2급지", "분당구: 2급지"]); has("마포랑 노원 급지 비교", ["지역마다 급지가 달라요", "마포구: 2급지", "노원구: 4급지"]); has("강남은 1급지야?", ["강남구는 1급지예요", "가격과 상관없이"]);
  has("서울 급지", ["서울 25곳의 급지예요", "1급지 4곳"]); for (const k of [2, 3, 4, 5]) has(`${k}급지 어디야?`, [`${k}급지는 ${c(k)}곳이에요`]); has("경기 2급지 어디야?", [`경기에서 2급지는 ${c(2, "경기")}곳이에요`]); has("제주 2급지 어디야?", ["제주에는 2급지가 없어요"]); has("포항시 남구 토허제야?", ["포항시 남구는 아파트 토지거래허가구역이 아니에요"]);
  has("1급지 어디야?", ["급지는 구·시를", "강남·서초·송파·용산구가 1급지예요"]); has("급지 기준이 뭐야?", ["급지는 구·시를"]); has("급지가 뭐야?", ["급지는 구·시를"]);
  has("철산한신 몇 급지야?", ["광명시는 4급지예요"]); has("은마 급지", ["강남구는 1급지예요"]); has("과천은 몇 급지야? → 분당은?", ["성남시 분당구는 2급지예요"]); has("과천 급지 → 광명은요?", ["광명시는 4급지예요"]); has("몇 급지야?", ["어느 구·시의 급지를 볼까요?"]); has("몇 급지야? → 마포", ["마포구는 2급지예요"]);
  has("과천 1급지 될까?", ["앞으로 급지가 바뀔지는 답하지 않아요", "과천시는 2급지예요"]); has("과천 예전에 몇 급지였어?", ["급지 흐름"], ["2급지예요"]); has("대치동 몇 급지야?", ["어느 구·시의"]);
  has("1급지 아파트 찾아줘", [], ["급지예요", "급지는 "]); has("2급지 중에 7억 이하", ["[find]"]);
  // 허가구역: 2025-10-15·2026-06-30 발표 목록을 따로 적어 자료 전체와 대조
  const A12 = ["과천시", "광명시", "성남시 분당구", "성남시 수정구", "성남시 중원구", "수원시 영통구", "수원시 장안구", "수원시 팔달구", "안양시 동안구", "용인시 수지구", "의왕시", "하남시"], A3 = ["화성시 동탄구", "용인시 기흥구", "구리시"];
  const end = (l: any) => (l.s === "서울" || (l.s === "경기" && A12.includes(l.f)) ? "2027-06-30" : l.s === "경기" && A3.includes(l.f) ? "2027-12-31" : null), dif = LF.filter((l) => (PO.permitOf(l.s, l.f, D)?.until ?? null) !== end(l)).map((l) => `${l.s} ${l.f}`);
  ok("허가구역 40곳과 기간", !dif.length && LF.filter((l) => PO.permitOf(l.s, l.f, D)).length === 40, dif.join(", "));
  ok("시작 전·끝난 뒤", PO.permitOf("경기", "구리시", "2026-07-04") === null && PO.permitOf("서울", "중구", "2027-07-01")?.end === true && PO.permitOf("서울", "중구", "2027-06-30")?.end === false && PO.permitOf("인천", "중구", D) === null);
  has("과천 토지거래허가구역이야?", ["과천시는 토지거래허가구역이에요(2027.6.30까지)", "연립·다세대", "2년"]); has("동탄 토허구역이야?", ["화성시 동탄구는 토지거래허가구역이에요(2027.12.31까지)", "아파트만"]); has("김포 토허제야?", ["아파트 토지거래허가구역이 아니에요", "확인해 주세요"]);
  has("토지거래허가구역 어디야?", ["서울 전체, 경기 15곳", "서울 25곳", "경기 12곳", "경기 3곳"]); has("토허제가 뭐야?", ["토지거래허가구역은 집을 사기 전에"]); has("서울 토지거래허가구역이야?", ["서울은 모두"]); has("수원 토허제?", ["수원시는 구마다 달라요", "권선구: 아님"]);
  has("철산한신 토허제야?", ["광명시는 토지거래허가구역이에요"]); has("과천 토허제야? → 구리는?", ["구리시는 토지거래허가구역이에요(2027.12.31까지)"]); has("광명 규제지역이야? → 김포는?", ["김포시는 규제지역이 아니에요"]); has("토허제 아닌 곳 찾아줘", [], ["토지거래허가구역이에요"]);
  has("서울 중구 토허제야?", ["(2027.6.30에 끝남, 연장 확인 필요)"], [], { ask: { d: "2027-07-02", A: null, me: null, apl: null } });
  has("과천은 몇 급지야? → 거기 토허제야?", ["토지거래허가구역"]);
  console.log(`${n - bad}/${n} 통과`); ok("바깥으로 보낸 글 없음", sent === 0); if (bad) process.exitCode = 1;
});
