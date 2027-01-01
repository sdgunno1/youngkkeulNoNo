// AI 대화의 관심단지 이어 보기 자가 점검. 기대값은 만들기 전에 정한 것(app/ops_20261226/ai_fav_spec.md, ai_fav_test/oracle_20261226.txt)
// 이름은 진짜 search.json, 값은 2026-12-26 자료에서 옮긴 고정 자료(docs/data가 매주 바뀌어도 기대값이 같음)
// 실행: (web/) npx esbuild src/map/fav.check.ts --bundle --platform=node --log-level=warning | node
import type { Places } from "./ai";
import type { AptRef } from "./aptName";
import type { Dlg, Env, Out, Step } from "./dlg";
import type { FavF, FavFact, FavRef } from "./favDlg";
import type { Snap, Tr } from "./news";
import type { Chip } from "./rank";
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
let net = 0;
(globalThis as { fetch?: unknown }).fetch = () => { net++; return Promise.reject(new Error("막음")); };
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); n++; if (!ok) bad++; console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (기대 ${JSON.stringify(want)})`}`); };
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
const rd = (f: string) => JSON.parse(require("fs").readFileSync("../docs/data/" + f, "utf-8"));
const core = rd("core.json");
const P: Places = { lv: core.LEAF.map((l: any, i: number) => [i, l.s, l.n, l.f]), rj: core.LEAF.map((l: any) => [l.reg > 0, !(l.m ?? 1), l.napt || 0]), st: core.TRANSIT.stations.map((s: any) => [s[0], s[1], s[2]]), jb: core.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
const c1 = (c: Chip): string => c.t === "bud" ? "bud" : c.t === "region" ? `지역:${c.v}` : c.t === "miss" ? `x:${c.v}` : c.t === "cm" ? `cm:${c.n ?? ""}${c.v}` : c.t === "place" ? `곳:${c.n}${c.v}` : `${c.t}:${c.v}`;
const cs = (d: Dlg) => d.chips.map(c1).sort().join(" ");
const D0 = "2026-12-26";

Promise.all([import("./dlg"), import("./aptName"), import("./favDlg"), import("./news"), import("./state"), import("./budget"), import("./util")]).then(async ([D, N, F, W, { BUD0 }, B, U]) => {
  const ix = N.makeIx(rd("search.json"), P.lv);
  const ref = (nm: string, u: string): AptRef => ix.es.find((x) => x.r.n === nm && x.r.u === u)!.r;
  const HS = ref("철산한신", "철산동"), EM = ref("은마", "대치동"), GD = ref("고덕그라시움", "고덕동"), PJ = ref("광명푸르지오", "철산동"), LC = ref("철산역롯데캐슬&SKVIEW클래스티지", "철산동"), PK = ref("파크리오", "신천동"), JE = ref("잠실엘스", "잠실동");
  const key = (a: AptRef) => `${core.LEAF[a.li].c}|${a.u}|${a.n.replace(/&/g, "&amp;")}`, fr = (a: AptRef): FavRef => ({ ...a, key: key(a) });
  const FV5 = [HS, EM, GD, PJ, LC].map(fr);
  const env0: Env = { P, saved: false, bud: { ...BUD0 }, work: null, ix }, env: Env = { ...env0, fav: FV5 }, envS: Env = { ...env, saved: true, bud: { ...BUD0, inc: 7000, cash: 2 }, work: "강남역" }, envN: Env = { ...env, ix: null }, envZ: Env = { ...env, fav: [] };
  const vw = (a: AptRef, e: Env = env): Env => ({ ...e, view: a });
  const sent: string[] = [];
  const nm = (k: string) => FV5.find((x) => x.key === k)?.n ?? k;
  const sig = (o: Out, d: Dlg): string => {
    const q = d.ask;
    if (o.k === "fav") {
      const g = o.g, y = g.q, tail = `${g.ex?.length ? " 빼고:" + g.ex.map(nm).join("|") : ""}${g.only?.length ? " @" + g.only.map(nm).join("|") : ""}${g.rn?.n ? " 지역:" + g.rn.n : ""}${g.rn?.x ? " 지역빼고:" + g.rn.x : ""}${(g.lim ?? []).map((l) => ` ${l.f}${l.up ? (l.ex ? ">" : "≥") : l.ex ? "<" : "≤"}${l.v}`).join("")}${g.pr ? ` 값:${g.pr.lo ?? ""}~${g.pr.p ?? ""}${g.pr.own ? (g.pr.own > 0 ? "예산안" : "예산밖") : ""}` : ""}${g.size ? " " + g.size : ""}`;
      return `관심 ${y.k}${y.k === "price" ? (y.up ? " 낮은순" : " 높은순") : y.k === "cmp" ? (y.foc ? " #" + y.foc : "") : y.k === "news" ? (y.no ? " 없는 곳" : "") : y.k === "bud" ? (y.lo ? ` ${y.lo}이상` : "") + (y.p ? ` ${y.p}이하` : "") + (y.own === -1 ? " 넘는 곳" : "") : y.k === "cm" ? `${y.w ? " " + y.w.n : ""}${y.max ? `≤${y.max}` : ""}${y.min ? `≥${y.min}` : ""}` : y.k === "put" ? " " + y.as.map((a) => a.n).join("|") : y.k === "del" ? " " + y.keys.map(nm).join("|") : ""}${tail}`;
    }
    if (o.k === "apt") return `요약 ${o.a.n}@${o.a.u}`;
    if (o.k === "cmp") return `비교 ${o.as.map((a) => a.n).join("|")}${o.foc ? " #" + o.foc : ""}`;
    if (o.k === "txt") return q?.k === "apt" ? `고르기 ${q.ps[q.at].y} ${q.ps[q.at].n}` : q ? `묻기 ${q.k}` : `안내 ${(o.btns || []).map((b) => ("say" in b ? "말" : "put" in b ? "넣기" : "apt" in b ? "상세" : b.nav)).join(",")}`;
    return o.k === "find" ? `찾기 ${cs(d)}` : o.k === "money" ? "계산" : o.k === "ai" ? "AI" : o.k === "ask" ? `문답 ${o.v.t}` : o.k === "jeo" ? "전세위험" : "초기화";
  };
  const say = (d: Dlg, t: string, e: Env): Step => { let s = D.step(d, t, e); if (s.out.k === "ai") { sent.push(`${t} ⇒ ${s.out.q}`); s = D.afterAi(s.d, { ok: true, out: { chips: [], priority: null, unknown: [] } }, s.out.q, e); } return s; };
  const from = (d: Dlg, ts: string[], e: Env = env) => { let s: Step = { d, out: { k: "reset" } }; for (const t of ts) s = say(s.d, t, e); return s; };
  const talk = (ts: string[], e: Env = env) => from(D.DLG0, ts, e);
  const run = (ts: string | string[], e: Env = env) => { const s = talk(Array.isArray(ts) ? ts : [ts], e); return sig(s.out, s.d); };
  const all = (name: string, ts: string[], want: string, e: Env = env) => { for (const t of ts) eq(`${name} "${t}"`, run(t, e), want); };

  // ── 1. 말 읽기 ──
  all("새 거래", ["관심단지 새 거래 있어?", "새로 거래된 거 있어?", "관심단지에 새로 거래된 거 있어?", "새 거래 있어?", "관심단지 소식", "관심단지 새 소식 알려줘", "찜한 단지 거래됐어?", "내 관심단지 최근에 팔린 거 있어?", "관심단지 실거래 새로 올라온 거 있어?", "담아둔 단지 새 거래", "관심단지 뭐 달라진 거 있어?", "관심 단지 신고된 거래 있나", "즐겨찾기 새 거래", "관심단지 새거래 알려줘"], "관심 news");
  all("그 단지만", ["관심단지 중에 철산한신 새 거래 있어?", "철산한신 새 거래 있어?", "철산한신 새로 거래된 거 있어?"], "관심 news @철산한신");
  all("목록", ["관심단지 보여줘", "관심단지 어때?", "관심단지", "내 관심단지 뭐 있어?", "찜한 거 보여줘", "담아둔 단지 보여줘", "관심단지 목록", "관심단지 시세 알려줘", "관심단지 얼마야?", "관심단지 몇 개야?", "관심단지 다 보여줘", "관심 아파트 알려줘", "저장한 단지 보여줘", "관심단지 요약해줘"], "관심 list");
  all("싼 순", ["관심단지 중에 제일 싼 거", "관심단지 싼 순으로 보여줘", "관심단지 중에 어디가 제일 싸?", "관심단지 가장 저렴한 곳", "관심단지 가격순", "관심단지 중 싼 거 순서대로"], "관심 price 낮은순");
  all("비싼 순", ["관심단지 중에 제일 비싼 거", "관심단지 비싼 순"], "관심 price 높은순");
  eq("면적을 함께 말함", [run("관심단지 59㎡ 제일 싼 거"), run("관심단지 대형으로 보여줘")], ["관심 price 낮은순 59", "관심 list L"]);
  all("비교", ["관심단지 비교해줘", "관심단지끼리 비교", "찜한 단지 비교", "담은 단지 다 비교해줘"], "관심 cmp");
  eq("항목으로 비교", ["관심단지 전세가율 비교", "관심단지 중에 세대수 제일 많은 곳", "관심단지 중에 학교 제일 가까운 거", "관심단지 중에 역 제일 가까운 거", "관심단지 중에 제일 신축인 거", "관심단지 사려면 얼마 필요해?"].map((t) => run(t, envS)), ["관심 cmp #jr", "관심 cmp #hh", "관심 cmp #sch", "관심 cmp #stn", "관심 cmp #age", "관심 cmp #money"]);
  all("예산(저장)", ["관심단지 중에 내 예산에 맞는 거", "관심단지 중에 살 수 있는 거 있어?", "내 돈으로 살 수 있는 관심단지", "관심단지 중에 예산 안에 드는 곳"], "관심 bud", envS);
  eq("예산(모름)은 되물음", [run("관심단지 중에 내 예산에 맞는 거"), run(["관심단지 중에 내 예산에 맞는 거", "2억"]), run(["관심단지 중에 내 예산에 맞는 거", "2억", "7천만 원"])], ["묻기 cash", "묻기 inc", "관심 bud"]);
  { const s = talk(["관심단지 중에 연봉 7천 현금 2억으로 살 수 있는 거"]); eq("말한 돈으로", [sig(s.out, s.d), s.d.inc, s.d.cash], ["관심 bud", 7000, 2]); }
  eq("말한 가격 이하", [run("관심단지 중에 10억 이하"), run("관심단지 중에 12억 이하인 거 있어?")], ["관심 bud 100000이하", "관심 bud 120000이하"]);
  { const s = talk(["관심단지 중에 5억으로 살 수 있는 거"]), a = say(s.d, "집값", env), b = say(s.d, "모은 돈", env); eq("뜻을 모르는 돈", [sig(s.out, s.d), sig(a.out, a.d), sig(b.out, b.d), b.d.cash], ["묻기 amt", "관심 bud 50000이하", "묻기 inc", 5]); }
  all("강남역", ["관심단지 중에 강남역 제일 가까운 거", "관심단지 강남역까지 얼마나 걸려?", "강남역 가까운 관심단지", "관심단지 중에 강남역에서 가까운 순서"], "관심 cm 강남역");
  eq("출퇴근", [run("관심단지에서 판교까지 얼마나 걸려?"), run("관심단지 중에 여의도역 40분 안에 가는 곳"), run("직장 가까운 관심단지", envS), run("관심단지 출퇴근 얼마나 걸려?", envS), run("관심단지 출퇴근 짧은 순"), run(["관심단지 출퇴근 짧은 순", "강남역"])], ["관심 cm 판교역", "관심 cm 여의도역≤40", "관심 cm", "관심 cm", "묻기 cw", "관심 cm 강남역"]);
  all("담은 뒤 차이", ["담았을 때보다 얼마나 바뀌었어?", "담은 날보다 얼마나 올랐어?", "관심단지 얼마나 올랐어?", "관심단지 가격 변화", "관심단지 오른 거 있어?", "담은 뒤로 떨어진 곳 있어?", "관심단지 담았을 때보다 얼마나 내렸어?", "찜한 뒤로 얼마나 변했어?"], "관심 since");
  eq("그 단지의 차이", run("철산한신 담았을 때보다 얼마나 올랐어?"), "관심 since @철산한신");
  eq("지역으로 좁힘", [run("광명에 있는 관심단지 보여줘"), run("관심단지 중에 광명 제일 싼 거")], ["관심 list 지역:광명시", "관심 price 낮은순 지역:광명시"]);

  // ── 2. 담기 · 빼기 · 되돌리기 ──
  all("담기", ["파크리오 관심단지에 담아줘", "파크리오 담아줘", "관심단지에 파크리오 추가해줘", "파크리오 찜해줘", "파크리오 관심단지로 등록", "파크리오아파트 관심단지에 넣어줘", "파크리오 즐겨찾기 추가", "관심단지에 파크리오 담아", "파크리오담아줘"], "관심 put 파크리오");
  eq("보고 있는 단지", [run("이 단지 관심단지에 담아줘", vw(PK)), run("담아줘", vw(PK)), run("관심단지에 담아줘", vw(PK)), run("이거 찜해줘", vw(PK)), run(["파크리오 어때", "담아줘"]), run(["파크리오 어때", "이 단지 관심단지에 넣어줘"])], Array(6).fill("관심 put 파크리오"));
  eq("번호로", [run(["파크리오랑 잠실엘스 비교", "2번 담아줘"]), run(["파크리오랑 잠실엘스 비교", "둘 다 담아줘"]), run("파크리오랑 잠실엘스 담아줘")], ["관심 put 잠실엘스", "관심 put 파크리오|잠실엘스", "관심 put 파크리오|잠실엘스"]);
  eq("이미 담은 것도 그대로 넘김(화면이 이미 있다고 답함)", run("철산 한신 담아줘"), "관심 put 철산한신");
  eq("이름에 &", [run("철산역롯데캐슬&SKVIEW클래스티지 관심단지에 담아줘"), run("부평캐슬&더샵퍼스트 담아줘"), run("관심단지에서 철산역롯데캐슬&SKVIEW클래스티지 빼줘"), run("철산역 롯데캐슬 관심단지에서 빼줘")], ["관심 put 철산역롯데캐슬&SKVIEW클래스티지", "관심 put 부평캐슬&더샵퍼스트", "관심 del 철산역롯데캐슬&SKVIEW클래스티지", "관심 del 철산역롯데캐슬&SKVIEW클래스티지"]);
  eq("이름이 여럿이면 되물음", [run("헬리오시티 관심단지에 담아줘"), run(["헬리오시티 관심단지에 담아줘", "가락동"]), run(["헬리오시티 담아줘", "1번"]), run("마래푸 담아줘"), run("파크리오랑 헬리오시티 담아줘"), run(["파크리오랑 헬리오시티 담아줘", "가락동"])], ["고르기 same 헬리오시티", "관심 put 헬리오시티", "관심 put 헬리오시티", "고르기 like 마래푸", "고르기 same 헬리오시티", "관심 put 파크리오|헬리오시티"]);
  eq("못 찾은 이름", [run("뷁뷁뷁 담아줘"), run("철산한싱 관심단지에 담아줘")], ["안내 srch", "고르기 like 철산한싱"]);
  eq("무엇인지 모름", [run("관심단지에 담아줘"), run(["관심단지에 담아줘", "파크리오"]), run(["관심단지에 담아줘", "파크리오요"])], ["안내 srch", "관심 put 파크리오", "관심 put 파크리오"]);
  all("빼기", ["은마 관심단지에서 빼줘", "관심단지에서 은마 삭제", "은마 찜 해제", "대치 은마 관심단지에서 제외해줘", "은마 관심단지 취소", "관심단지에서 은마 지워줘", "은마 찜 빼줘", "은마 관심단지 목록에서 빼줘"], "관심 del 은마");
  { const s = talk(["은마 빼줘"]); eq("관심단지라고 하지 않으면 물어봄", [sig(s.out, s.d), s.out.k === "txt" && s.out.t, ...["응", "네", "빼줘", "네 빼주세요"].map((t) => { const y = say(s.d, t, env); return sig(y.out, y.d); }), ...["아니", "아니요 그냥 둬"].map((t) => { const y = say(s.d, t, env); return y.out.k === "txt" && y.out.t; })], ["안내 말", "은마를 관심단지에서 뺄까요?", ...Array(4).fill("관심 del 은마"), ...Array(2).fill("네, 그대로 둘게요.")]); }
  eq("보고 있는 단지 빼기", [run("관심단지에서 빼줘", vw(EM)), run("이 단지 관심단지에서 빼줘", vw(EM))], Array(2).fill("관심 del 은마"));
  eq("어느 것을 뺄지 모름", [run("관심단지에서 빼줘"), run("관심단지에서 빼줘", { ...env, fav: FV5.slice(0, 3) }), run("관심단지 다 지워줘"), run("파크리오 관심단지에서 빼줘")], ["안내 fav", "안내 말,말,말", "안내 fav", "안내 fav"]);
  eq("비교 중의 빼기는 비교에서", run(["철산한신, 은마, 광명푸르지오 비교", "대치동", "은마 빼줘"]), "비교 철산한신|광명푸르지오");
  eq("담았는지 물음", [run("철산한신 관심단지에 있어?"), run("파크리오 담았어?")], ["안내 말,말", "안내 말"]);
  { const tq = (t: string) => { const s = talk([t]); return s.out.k === "txt" ? s.out.t : sig(s.out, s.d); };
    eq("이름을 넣어 물음", ["관심단지에 철산한신 있어?", "관심단지에 은마도 있나?", "관심단지에 파크리오 있어?", "내 관심단지에 은마 들어 있지?"].map(tq), ["네, 철산한신은 관심단지에 있어요.", "네, 은마는 관심단지에 있어요.", "파크리오는 관심단지에 없어요.", "네, 은마는 관심단지에 있어요."]);
    eq("하지 말라는 말", ["은마 관심단지에서 빼지 마", "은마 관심단지에서 삭제하지 마세요", "파크리오 관심단지에 넣지 마", "파크리오 관심단지에 담지 말아줘"].map(tq), ["네, 그대로 둘게요.", "네, 그대로 둘게요.", "네, 담지 않을게요.", "네, 담지 않을게요."]);
    eq("할지 물음", ["은마 관심단지에서 뺄까?", "은마 관심단지에서 지울까?", "파크리오 관심단지에 넣을까 말까", "파크리오 관심단지에 담을까?", "은마 관심단지에 넣을까?"].map(tq), ["은마를 관심단지에서 뺄까요?", "은마를 관심단지에서 뺄까요?", "파크리오를 관심단지에 담을까요?", "파크리오를 관심단지에 담을까요?", "은마는 이미 관심단지에 있어요."]); }
  eq("그 물음에 응이라고 함", [run(["파크리오 관심단지에 담을까?", "응"]), run(["은마 관심단지에서 뺄까?", "응 빼줘"])], ["관심 put 파크리오", "관심 del 은마"]);
  eq("보던 단지에서 찜", [...["찜", "찜!", "찜할래", "이거 찜"].map((t) => run(["파크리오 어때", t])), run("찜", vw(PK)), run("찜")], [...Array(5).fill("관심 put 파크리오"), "관심 list"]);
  const un = (on: boolean, a: AptRef) => ({ on, xs: [{ key: key(a), i: a.i, li: a.li, n: a.n, at: 0 }] });
  const dU = (on: boolean, a: AptRef): Dlg => ({ ...D.DLG0, fv: { un: un(on, a), now: true } });
  const aft = (d: Dlg, ts: string[], e: Env = env) => { const s = from(d, ts, e); return sig(s.out, s.d); };
  eq("되돌리기", [aft(dU(true, PK), ["되돌리기"]), aft(dU(true, PK), ["취소"]), aft(dU(false, EM), ["되돌려줘"]), aft(dU(false, EM), ["다시 담아줘"]), aft(dU(true, PK), ["방금 담은 거 취소해줘"]), aft(dU(true, PK), ["다시 빼줘"])], Array(6).fill("관심 undo"));
  eq("다른 말을 한 뒤 취소는 되돌리기가 아님", [aft(dU(true, PK), ["철산한신 어때", "취소"]) === "관심 undo", aft(dU(true, PK), ["철산한신 어때", "되돌리기"])], [false, "관심 undo"]);
  eq("되돌릴 것이 없음", run("관심단지 되돌리기"), "안내 fav");
  { const s = from(dU(true, PK), ["얼마야?"], vw(PK)); eq("담은 뒤 하던 이야기는 그대로", sig(s.out, s.d), "요약 파크리오@신천동"); }

  // ── 3. 이어 말하기 ──
  const L0 = (() => { const s = talk(["관심단지 보여줘"]); return { ...s.d, ap: { ...s.d.ap, list: [HS, EM, GD, PJ, LC] } } as Dlg; })();
  const nx = (t: string | string[], e: Env = env) => { const s = from(L0, Array.isArray(t) ? t : [t], e); return sig(s.out, s.d); };
  eq("목록 뒤에", ["제일 싼 건?", "비교해줘", "새 거래는?", "강남역 가까운 건?", "담았을 때보다는?", "59㎡로 보면?", "제일 비싼 건?", "다시 보여줘"].map((t) => nx(t)), ["관심 price 낮은순", "관심 cmp", "관심 news", "관심 cm 강남역", "관심 since", "관심 list 59", "관심 price 높은순", "관심 list"]);
  eq("목록 뒤 예산", [nx("내 예산에 맞는 건?", envS), nx("살 수 있는 건?", envS)], Array(2).fill("관심 bud"));
  eq("출퇴근 이어서", [nx(["강남역 가까운 건?", "판교역은?"]), nx(["강남역 가까운 건?", "그럼 여의도는?"])], ["관심 cm 판교역", "관심 cm 여의도역"]);
  { const s = from(L0, ["내 예산에 맞는 건?", "5천만 원 더 있으면?"], envS), z = from(L0, ["내 예산에 맞는 건?", "연봉 9천이면?"], envS); eq("돈을 바꿔 이어서", [sig(s.out, s.d), s.d.cash, sig(z.out, z.d), z.d.inc], ["관심 bud", 2.5, "관심 bud", 9000]); }
  eq("목록의 단지로", [nx("1번 어때?"), nx("2번 자세히"), nx("은마 어때?"), nx("1번이랑 3번 비교"), nx("광명푸르지오는?")], ["요약 철산한신@철산동", "요약 은마@대치동", "요약 은마@대치동", "비교 철산한신|고덕그라시움", "요약 광명푸르지오@철산동"]);
  eq("목록에서 담고 빼기", [nx("2번 빼줘"), nx("은마 빼줘"), nx("파크리오도 담아줘"), nx("파크리오도 넣어줘")], ["안내 말,말", "안내 말,말", "관심 put 파크리오", "관심 put 파크리오"]);
  { const s = from(L0, ["2번 빼줘"]), b = s.out.k === "txt" ? s.out.btns!.map((x) => ("say" in x ? [x.t, (() => { const y = say(s.d, x.say, env); return sig(y.out, y.d); })()] : [x.t])) : []; eq("지울지 빼고 볼지 고름", [s.out.k === "txt" && s.out.t, b, nx(["2번 빼줘", "응"]), nx("관심단지에서 은마 빼줘"), nx("관심단지 중에 은마 빼줘")], ["은마를 관심단지에서 뺄까요?", [["관심단지에서 빼기", "관심 del 은마"], ["은마 빼고 보기", "관심 list 빼고:은마"]], "관심 del 은마", "관심 del 은마", "안내 말,말"]); }
  eq("몇 곳 빼고 비교", [nx("은마 빼고 비교해줘"), run("관심단지에서 은마 빼고 비교")], Array(2).fill("관심 cmp 빼고:은마"));
  eq("새 이야기로 넘어감", [nx("광명 7억 이하 찾아줘"), nx("내 돈으로 얼마까지 살 수 있어?", envS), nx("전세 계약할 때 뭐 확인해야 해?") === run("전세 계약할 때 뭐 확인해야 해?", env0)], ["찾기 pmax:7 지역:광명시", "계산", true]);

  // ── 4. 답하지 않는 것 · 다른 이야기 ──
  all("권유·전망은 답하지 않음", ["관심단지 중에 뭐가 제일 좋아?", "관심단지 중에 어디 사야 돼?", "관심단지 오를까?", "관심단지 중에 추천해줘", "관심단지 중에 어디가 나아?", "관심단지 전망 어때?"], "안내 말,말,말,말");
  eq("관심단지 말고", run("관심단지 말고 광명 6억 이하 찾아줘"), "찾기 pmax:6 지역:광명시");
  eq("관심단지 가운데 한 곳", [run("관심단지 중에 철산한신 어때?"), run("관심단지 철산한신이랑 은마 비교해줘")], ["요약 철산한신@철산동", "비교 철산한신|은마"]);
  for (const t of ["강남에 관심 있는데 7억 이하", "찜질방 있는 아파트", "청담아이파크 어때", "봉담아이파크 어때?", "해담은아파트 어때", "내 예산으로 찾아줘", "광명 신축 찾아줘", "이번 달 청약 뭐 있어?", "비교에 광명푸르지오 넣어줘", "취소", "고마워", "철산한신 어때?", "광명 새 거래 있어?", "헬리오시티 새 거래 있어?"]) { const k = sent.length, x = run(t), m = sent.splice(k), y = run(t, env0), m0 = sent.splice(k); eq(`관심단지 말이 아님(답과 나가는 말이 전과 같음) "${t}"`, [x, m], [y, m0]); }
  eq("쓰는 법", [run("관심단지는 어떻게 담아?"), run("관심단지 ㅁㄴㅇㄹ")], ["안내 srch", "안내 말,말,말,말"]);
  { const F1: Env = { ...env, fav: FV5.slice(0, 1) }, F3: Env = { ...env, fav: FV5.slice(0, 3) }, near = run("관심단지 은마 근처 신축 찾아줘"), s3 = talk(["관심단지 근처 신축 찾아줘"], F3), s5 = talk(["관심단지 근처 신축 찾아줘"]);
    eq("관심단지 근처", [near, run("관심단지 근처 신축 찾아줘", F1), s3.out.k === "txt" && [s3.out.t, s3.out.btns!.map((b) => b.t)], run(["관심단지 근처 신축 찾아줘", "은마"], F3), run(["관심단지 근처 신축 찾아줘", "은마"]), s5.out.k === "txt" && [s5.out.t, s5.out.btns!.length], run(["관심단지 근처 신축 찾아줘", "됐어"])], ["찾기 age:5 지역:강남구", "찾기 age:5 지역:광명시", ["어느 단지 근처를 찾을까요?", ["철산한신", "은마", "고덕그라시움"]], near, near, ["어느 단지 근처를 찾을까요? 이름으로 말해도 돼요.", 4], "안내 "]);
    eq("그 버튼", s3.out.k === "txt" && ((b) => { const y = say(s3.d, (b as { say: string }).say, F3); return sig(y.out, y.d); })(s3.out.btns![1]), near); }
  all("하나도 없음", ["관심단지 새 거래 있어?", "관심단지 보여줘", "관심단지 비교해줘", "관심단지 중에 내 예산에 맞는 거", "관심단지 중에 강남역 제일 가까운 거", "담았을 때보다 얼마나 바뀌었어?", "은마 관심단지에서 빼줘"], "안내 srch", envZ);
  { const s = talk(["관심단지 보여줘"], envZ); eq("하나도 없음 글", s.out.k === "txt" && s.out.t, "아직 담은 단지가 없어요."); }
  eq("하나도 없어도 담기", run("파크리오 담아줘", envZ), "관심 put 파크리오");
  eq("화면이 관심단지를 안 넘기면 예전 답", [run("관심단지 새 거래 있어?", env0), run("찜한 단지 보여줘", env0)], ["안내 fav", "안내 fav"]);

  // ── 5. 이름 자료(search.json)를 받는 말 ──
  eq("관심단지만 묻는 말에는 받지 않음", ["관심단지 새 거래 있어?", "새로 거래된 거 있어?", "관심단지 보여줘", "관심단지 중에 제일 싼 거", "관심단지 비교해줘", "관심단지 중에 강남역 제일 가까운 거", "담았을 때보다 얼마나 바뀌었어?", "은마 관심단지에서 빼줘", "철산한신 새 거래 있어?"].map((t) => D.needsIx(D.DLG0, t, envN)), Array(9).fill(false));
  eq("이름을 담는 말에는 받음", ["파크리오 관심단지에 담아줘", "파크리오 담아줘", "관심단지에 파크리오 넣어줘", "관심단지 중에 파크리오 어때?"].map((t) => D.needsIx(D.DLG0, t, envN)), Array(4).fill(true));
  eq("번호·보는 단지는 이름 자료 없이", [D.needsIx(D.DLG0, "이 단지 담아줘", vw(PK, envN)), run("이 단지 담아줘", vw(PK, envN)), run("은마 관심단지에서 빼줘", envN), run("철산한신 새 거래 있어?", envN)], [false, "관심 put 파크리오", "관심 del 은마", "관심 news @철산한신"]);

  // ── 6. 답 모양(고정 자료) ──
  const t1 = (day: string, a: number, p: number, fl: number, x = false): Tr => ({ day, a, p, fl, x });
  const HT = [t1("2026.11.20", 89.45, 105000, 21), t1("2026.11.17", 89.45, 103000, 13), t1("2026.11.14", 89.45, 107300, 17), t1("2026.11.09", 89.45, 97500, 3)], ET = [t1("2026.11.23", 76.79, 295500, 2), t1("2026.10.27", 76.79, 312000, 3), t1("2026.10.12", 84.43, 347000, 2)];
  const GT = [t1("2026.11.24", 84.05, 250000, 9)], PT = [t1("2026.11.27", 84.76, 113850, 7), t1("2026.11.04", 84.76, 110800, 4), t1("2026.10.29", 84.76, 108700, 18), t1("2026.09.01", 84.76, 108000, 5)], CT = [t1("2026.11.30", 84.98, 172000, 11)];
  const T0 = "2026-12-10", old = (ts: Tr[], k: number, t = T0): Snap => W.snap(ts.slice(k), t);
  const mk = (a: AptRef, rep: FavFact["rep"], ts: Tr[], sn: Snap | null, o: Partial<FavFact> = {}): FavFact => ({ ...fr(a), reg: true, jb: false, rep, last: ts[0]?.day ?? null, lt: ts[0] ? { p: ts[0].p, a: ts[0].a, fl: ts[0].fl, r: false } : null, news: W.diff(ts, sn), first: !sn, at: null, cm: null, why: "", ...o });
  const FS: FavFact[] = [
    mk(HS, { "84": [105100, 89.45], L: [107167, 129.66], all: [105100, 89.45] }, HT, old(HT, 2)), mk(EM, { "84": [348667, 84.43], all: [348667, 84.43] }, ET, old(ET, 1)),
    mk(GD, { "84": [252167, 84.05], "59": [215500, 59.78], L: [294500, 113.19], all: [252167, 84.05] }, GT, old(GT, 0)), mk(PJ, { "84": [111117, 84.76], "59": [93333, 59.99], L: [113000, 129.3], all: [111117, 84.76] }, PT, old(PT, 3)),
    mk(LC, { "84": [172000, 84.98], "59": [147833, 59.98], all: [172000, 84.98] }, CT, null),
  ];
  const ff = (fs: FavFact[], o: Partial<FavF> = {}): FavF => ({ fs, gone: [], fail: 0, work: null, ...o }), x7 = { ...BUD0, inc: 7000, cash: 2 }, o0 = { size: "84", x: null, today: D0 };
  const ans = (q: Parameters<typeof F.favAns>[0]["q"], f: FavF, o: { size?: string; x?: unknown; today?: string } = {}, g: object = {}) => F.favAns({ q, ...g }, f, { ...o0, ...o } as Parameters<typeof F.favAns>[2]);
  const view = (r: ReturnType<typeof F.favAns>) => ("v" in r ? r.v : null)!, cards = (r: ReturnType<typeof F.favAns>) => (view(r).cards ?? []).map((c) => [c.n, c.p, c.s]);
  {
    const r = ans({ k: "news" }, ff(FS));
    eq("새 거래 제목", view(r).t, "12.10 뒤로 새 거래가 있는 관심단지 3곳");
    eq("새 거래 카드(최근 계약일 순)", cards(r), [["광명푸르지오", "새 거래 3건", "최근 11.4억(직전 거래보다 +3,050만) · 84.76㎡ · 11.27"], ["은마", "새 거래 1건", `최근 ${U.eokM(295500)}(직전 거래보다 −1.65억) · 76.79㎡ · 11.23`], ["철산한신", "새 거래 2건", "최근 10.5억(직전 거래보다 +2,000만) · 89.45㎡ · 11.20"]]);
    eq("새 거래 없는 곳 · 처음 본 곳", view(r).note, "고덕그라시움은 새 거래가 없어요. 철산역롯데캐슬&SKVIEW클래스티지는 지금부터 기록해요");
    eq("번호가 가리킬 순서", "list" in r && r.list.map((a) => a.n), ["광명푸르지오", "은마", "철산한신"]);
    const z = ans({ k: "news" }, ff([FS[2]])), z2 = ans({ k: "news" }, ff([mk(HS, FS[0].rep, HT, old(HT, 0, "2026-12-20")), FS[2]])), z3 = ans({ k: "news" }, ff([FS[4]]));
    eq("새 거래 없음", [view(z).t, view(z2).t, view(z3).t, view(z).cards ?? null], ["12.10 뒤로 새 거래가 없어요", "지난번 본 뒤로 새 거래가 없어요", "처음 본 단지라 지금부터 기록해요", null]);
    // 해제된 거래 · 직전 거래 없음 · 본 날이 다름
    const cx = [t1("2026.11.20", 89.45, 105000, 21), t1("2026.11.14", 89.45, 107300, 17, true)], c0 = [t1("2026.11.14", 89.45, 107300, 17)];
    const c = ans({ k: "news" }, ff([mk(HS, FS[0].rep, cx, W.snap(c0, "2026-12-01")), mk(PJ, FS[3].rep, PT, old(PT, 1))]));
    eq("해제 · 직전 거래 없음 · 본 날이 다름", [view(c).t, cards(c), (view(c).cards ?? []).map((y) => y.why)], ["새 거래가 있는 관심단지 2곳", [["광명푸르지오", "새 거래 1건", "최근 11.4억(직전 거래보다 +3,050만) · 84.76㎡ · 11.27"], ["철산한신", "새 거래 1건", "최근 10.5억 · 89.45㎡ · 11.20"]], ["12.10 뒤", "12.1 뒤 · 해제 1건"]]);
    const o1 = ans({ k: "news" }, ff([mk(HS, FS[0].rep, [cx[1]], W.snap(c0, T0))]));
    eq("해제만 있음", [view(o1).t, view(o1).note], ["12.10 뒤로 새 거래가 없어요", "철산한신은 본 거래 1건이 해제됐어요"]);
  }
  {
    const r = ans({ k: "list" }, ff(FS));
    eq("목록", [view(r).t, cards(r)], ["관심단지 5곳", [["철산한신", "10.5억", "89.45㎡ · 최근 거래 11.20 · 새 거래 2건"], ["은마", "34.9억", "84.43㎡ · 최근 거래 11.23 · 새 거래 1건"], ["고덕그라시움", "25.2억", "84.05㎡ · 최근 거래 11.24"], ["광명푸르지오", "11.1억", "84.76㎡ · 최근 거래 11.27 · 새 거래 3건"], ["철산역롯데캐슬&SKVIEW클래스티지", "17.2억", "84.98㎡ · 최근 거래 11.30"]]]);
    eq("그 면적이 없으면 다른 면적의 값과 면적", cards(ans({ k: "list" }, ff(FS), {}, { size: "59" })).map((c) => [c[1], c[2].split(" · ")[0]]), [["10.5억", "89.45㎡"], ["34.9억", "84.43㎡"], ["21.6억", "59.78㎡"], ["9.33억", "59.99㎡"], ["14.8억", "59.98㎡"]]);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...FS[i % 5], i: 1000 + i, key: "k" + i }));
    eq("많으면 10곳까지", [view(ans({ k: "list" }, ff(many))).cards!.length, view(ans({ k: "list" }, ff(many))).btns.some((b) => b.t === "전체 13곳 보기")], [10, true]);
    eq("자료를 못 받은 곳 · 지금 자료에 없는 곳", view(ans({ k: "list" }, ff(FS.slice(0, 2), { fail: 2, gone: ["옛날아파트"] }))).info, ["2곳은 자료를 불러오지 못했어요", "옛날아파트는 지금 자료에 없어요"]);
  }
  {
    const r = ans({ k: "price", up: true }, ff(FS)), h = ans({ k: "price", up: false }, ff(FS)), s = ans({ k: "price", up: true }, ff(FS), {}, { size: "59" });
    eq("싼 순", [view(r).t, cards(r).map((c) => c[0] + " " + c[1])], ["84㎡형 대표가가 낮은 순이에요", ["철산한신 10.5억", "광명푸르지오 11.1억", "철산역롯데캐슬&SKVIEW클래스티지 17.2억", "고덕그라시움 25.2억", "은마 34.9억"]]);
    eq("비싼 순", [view(h).t, cards(h)[0][0], cards(h)[4][0]], ["84㎡형 대표가가 높은 순이에요", "은마", "철산한신"]);
    eq("그 면적 거래가 없는 곳은 순서에 넣지 않음", [cards(s).map((c) => c[0]), view(s).note], [["광명푸르지오", "철산역롯데캐슬&SKVIEW클래스티지", "고덕그라시움"], "59㎡형 거래가 없는 곳: 철산한신 10.5억(89.45㎡) · 은마 34.9억(84.43㎡)"]);
    eq("더 낫다는 말이 없음", [r, h, s].every((y) => !/추천|좋|나아|유리|이득|사세요/.test(JSON.stringify(view(y)))), true);
  }
  {
    const r = ans({ k: "bud" }, ff(FS), { x: x7 }), m = B.budMax(true, false, x7);
    eq("예산 안이 0곳", [view(r).t, view(r).p, view(r).cards ?? null], [`최대 집값 ${U.eok(m)}(규제지역) 안에 드는 관심단지가 없어요`, [`가장 가까운 곳은 철산한신(10.5억 · 89.45㎡)이고 ${U.eok(10.51 - m)} 넘어요`], null]);
    eq("최대 집값(정답 3.33억)", U.eok(m), "3.33억");
    const big = { ...BUD0, inc: 20000, cash: 8 }, m2 = B.budMax(true, false, big), y = ans({ k: "bud" }, ff(FS), { x: big }), fit = FS.filter((f) => f.rep["84"]![0] / 1e4 <= m2).sort((a, b) => a.rep["84"]![0] - b.rep["84"]![0]);
    eq("예산 안", [view(y).t, cards(y).map((c) => [c[0], c[1]]), view(y).note?.startsWith(`나머지 ${5 - fit.length}곳은 예산을 넘어요`)], [`최대 집값 ${U.eok(m2)}(규제지역) 안에 드는 관심단지 ${fit.length}곳`, fit.map((f) => [f.n, U.eokM(f.rep["84"]![0])]), true]);
    const p = ans({ k: "bud", p: 115000 }, ff(FS)), p0 = ans({ k: "bud", p: 50000 }, ff(FS));
    eq("말한 가격 이하", [view(p).t, cards(p).map((c) => c[0]), view(p0).t, view(p0).p], ["11.5억 이하인 관심단지 2곳", ["철산한신", "광명푸르지오"], "5억 이하인 관심단지가 없어요", ["가장 가까운 곳은 철산한신(10.5억 · 89.45㎡)이고 5.51억 넘어요"]]);
    eq("작은 면적이면 드는 곳이 있음", view(ans({ k: "bud", p: 100000 }, ff(FS))).btns.find((b) => b.t.startsWith("59㎡형")), { t: "59㎡형으로는 1곳", say: "59㎡로 보면?" });
    const mix = [{ ...FS[0], reg: true }, { ...FS[3], reg: false }];
    eq("지역 종류가 섞이면 둘 다", view(ans({ k: "bud" }, ff(mix), { x: x7 })).t, `최대 집값(규제지역 ${U.eok(m)} · 수도권 비규제 ${U.eok(B.budMax(false, false, x7))}) 안에 드는 관심단지가 없어요`);
  }
  {
    const cm = [40, 30, 45, 40, null], f = FS.map((y, k) => ({ ...y, cm: cm[k], why: cm[k] == null ? "근처에 역 없음" : "" })), gn = { n: "강남역", lat: 37.49, lng: 127.02 };
    const r = ans({ k: "cm", w: gn }, ff(f, { work: "강남역" })), l = ans({ k: "cm", w: gn, max: 40 }, ff(f, { work: "강남역" })), z = ans({ k: "cm", w: gn, max: 20 }, ff(f, { work: "강남역" }));
    eq("출퇴근 짧은 순", [view(r).t, cards(r).map((c) => [c[0], c[1], c[2]]), view(r).note], ["강남역 출퇴근이 짧은 순이에요", [["은마", "약 30분", "34.9억 · 84.43㎡"], ["철산한신", "약 40분", "10.5억 · 89.45㎡"], ["광명푸르지오", "약 40분", "11.1억 · 84.76㎡"], ["고덕그라시움", "약 45분", "25.2억 · 84.05㎡"]], "철산역롯데캐슬&SKVIEW클래스티지는 근처에 역이 없어 뺐어요. 지하철 추정이에요"]);
    eq("몇 분 안", [view(l).t, cards(l).length, view(z).t, view(z).p], ["강남역 40분 안에 드는 관심단지 3곳", 3, "강남역 20분 안에 드는 관심단지가 없어요", ["가장 가까운 곳은 은마, 약 30분이에요"]]);
  }
  {
    const at = (t: string, p: [number, number], o?: 1) => ({ t, ...(o ? { o } : {}), p: { "84": p, all: p } });
    const f: FavFact[] = [{ ...FS[0], at: at("2026-12-10", [103000, 89.45]) }, { ...FS[1], at: at("2026-12-10", [360667, 84.43]) }, { ...FS[2], at: at("2026-12-26", [252167, 84.05], 1) }, { ...FS[3], at: at("2026-12-01", [111117, 84.76]) }, { ...FS[4], at: null }];
    const r = ans({ k: "since" }, ff(f));
    eq("담은 뒤 차이", [view(r).t, cards(r)], ["담은 뒤로 대표가가 바뀐 관심단지 2곳", [["은마", "−1.2억", "12.10 36.1억 → 지금 34.9억 · 84.43㎡"], ["철산한신", "+2,100만", "12.10 10.3억 → 지금 10.5억 · 89.45㎡"]]]);
    eq("그대로인 곳 · 이번에 적기 시작한 곳", view(r).note, "광명푸르지오는 그대로예요. 고덕그라시움은 12.26부터 기록했어요. 철산역롯데캐슬&SKVIEW클래스티지는 담은 날 값이 없어요");
    const one = ans({ k: "since" }, ff(FS.map((y) => ({ ...y, at: at("2026-12-26", y.rep["84"]!, 1) }))));
    eq("모두 오늘부터", [view(one).t, view(one).p], ["12.26부터 기록했어요", ["대표가가 바뀌면 얼마나 달라졌는지 여기서 보여 드려요"]]);
    const same = ans({ k: "since" }, ff([{ ...FS[0], at: at("2026-12-10", [105100, 89.45]) }]));
    eq("바뀐 곳이 없음", view(same).t, "담은 뒤로 대표가가 바뀐 곳이 없어요");
    const df = ans({ k: "since" }, ff([{ ...FS[0], at: at("2026-12-10", [100000, 84.5]) }]));
    eq("면적 타입이 바뀌면 둘 다 적음", cards(df)[0], ["철산한신", "+5,100만", "12.10 10.0억(84.5㎡) → 지금 10.5억(89.45㎡)"]);
  }
  {
    const r5 = ans({ k: "cmp" }, ff(FS)), r3 = ans({ k: "cmp", foc: "jr" }, ff(FS.slice(0, 3))), r1 = ans({ k: "cmp" }, ff(FS.slice(0, 1))), rx = ans({ k: "cmp" }, ff(FS), {}, { ex: [FS[1].key] });
    eq("고르기에 나온 곳을 기억함", "v" in r5 ? r5.list.map((a) => a.n) : null, FS.map((f) => f.n));
    eq("비교 5곳이면 고르기", [view(r5).t, view(r5).pick?.map((a) => a.n), view(r5).note], ["비교할 단지를 골라 주세요", FS.map((f) => f.n), "2~4곳까지 비교해요"]);
    eq("비교 2~4곳은 바로", ["cmp" in r3 && r3.cmp.map((a) => a.n), "cmp" in r3 && r3.foc, "cmp" in rx && rx.cmp.map((a) => a.n)], [["철산한신", "은마", "고덕그라시움"], "jr", ["철산한신", "고덕그라시움", "광명푸르지오", "철산역롯데캐슬&SKVIEW클래스티지"]]);
    eq("비교 1곳: 다른 단지를 물어봄", "one" in r1 && r1.one.n, "철산한신");
  }
  eq("답마다 버튼 4개 이하", ([{ k: "news" }, { k: "list" }, { k: "price", up: true }, { k: "bud" }, { k: "cm", w: null }, { k: "since" }] as const).map((q) => view(ans(q as never, ff(FS), { x: x7 })).btns.length <= 4), Array(6).fill(true));

  // ── 7. 화면이 값을 받아 답하는 길(favRun): 담기·빼기·되돌리기 글과 기억 ──
  const calls: string[] = [], fake = (o: Record<string, unknown>) => (nm1: string, ...a: unknown[]) => { calls.push(nm1); const v = o[nm1]; return typeof v === "function" ? (v as (...x: unknown[]) => unknown)(...a) : v; };
  const go = async (s: Step, o: Record<string, unknown>, e: Env = env) => (s.out.k === "fav" ? F.favRun(s.out, s.d, e, "84", fake(o), D.cmpApts) : s);
  const txt = (s: Step) => (s.out.k === "txt" ? [s.out.t, s.out.btns?.map((b) => b.t), s.out.info ?? []] : s.out.k);
  {
    const u = un(true, PK), a = await go(talk(["파크리오 담아줘"]), { favPut: async () => ({ was: [], un: u, saved: true }) });
    eq("담음", [txt(a), a.d.fv?.now, a.d.fv?.un === u, a.d.ap.cur?.n], [["파크리오를 관심단지에 담았어요.", ["되돌리기", "관심단지 열기"], []], true, true, "파크리오"]);
    const b = await go(talk(["철산한신 담아줘"]), { favPut: async () => ({ was: ["철산한신"], un: null, saved: true }) });
    eq("이미 담음", [txt(b), b.d.fv?.now ?? false], [["철산한신은 이미 관심단지에 있어요.", ["관심단지 열기"], []], false]);
    const c = await go(talk(["파크리오랑 철산한신 담아줘"]), { favPut: async () => ({ was: ["철산한신"], un: u, saved: false }) });
    eq("하나는 이미 있음 · 저장 못 함", txt(c), ["파크리오를 관심단지에 담았어요. 철산한신은 이미 있어요.", ["되돌리기", "관심단지 열기"], ["이 기기에 저장하지 못했어요. 새로 고치면 사라져요"]]);
    const d1 = await go(talk(["은마 관심단지에서 빼줘"]), { favDel: async (ks: string[]) => ({ was: [], un: { on: false, xs: ks.map((k) => ({ key: k, i: EM.i, li: EM.li, n: "은마", at: 1 })) }, saved: true }) });
    eq("뺌", txt(d1), ["은마를 관심단지에서 뺐어요.", ["되돌리기"], []]);
    let got: unknown = null;
    const e1 = await go(say(d1.d, "되돌리기", env), { favBack: async (y: unknown) => { got = y; return { n: 1, saved: true }; } });
    eq("뺀 것 되돌리기", [txt(e1), (got as { xs: { key: string; at: number }[] }).xs[0], e1.d.fv?.un ?? null], [["은마를 다시 담았어요.", ["관심단지 열기"], []], { key: FV5[1].key, i: EM.i, li: EM.li, n: "은마", at: 1 }, null]);
    const f1 = await go(say(a.d, "취소", env), { favBack: async () => ({ n: 1, saved: true }) });
    eq("담은 것 되돌리기", txt(f1), ["파크리오를 다시 뺐어요.", ["관심단지 열기"], []]);
    const f2 = await go(say(a.d, "되돌리기", env), { favBack: async () => ({ n: 0, saved: true }) });
    eq("그사이 별을 다시 눌렀음", txt(f2), ["이미 되돌려져 있어요.", ["관심단지 열기"], []]);
    const g1 = await go(talk(["파크리오 담아줘"]), { favPut: async () => ({ err: "단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요" }) }), g2 = await go(talk(["관심단지 보여줘"]), { favFacts: () => Promise.reject(new Error("x")) }), g3 = await go(talk(["관심단지 보여줘"]), { favFacts: async () => ff([], { fail: 5 }) });
    eq("자료를 못 받음", [txt(g1), txt(g2), txt(g3)], [["단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요", [], []], ["단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요", [], []], ["단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요", [], []]]);
    const h1 = await go(talk(["관심단지 비교해줘"]), { favFacts: async () => ff(FS.slice(0, 3)) }), h2 = await go(talk(["관심단지 비교해줘"]), { favFacts: async () => ff(FS) });
    eq("비교로 이어짐", [sig(h1.out, h1.d), h1.d.ap.set.map((y) => y.n), h2.out.k === "ask" && h2.out.v.pick?.length], ["비교 철산한신|은마|고덕그라시움", ["철산한신", "은마", "고덕그라시움"], 5]);
    const j = await go(talk(["관심단지 새 거래 있어?"]), { favFacts: async () => ff(FS) }), j2 = say(j.d, "1번 어때?", env);
    eq("답한 순서로 번호를 말함", sig(j2.out, j2.d), "요약 광명푸르지오@철산동");
    const c4 = D.cmpApts(h2.d, [HS, EM, GD, PJ], env);
    eq("골라서 비교", sig(c4.out, c4.d), "비교 철산한신|은마|고덕그라시움|광명푸르지오");
    const su = D.sumApt(j.d, LC, env); eq("카드를 누르면 요약", sig(su.out, su.d), "요약 철산역롯데캐슬&SKVIEW클래스티지@철산동");
    eq("본 기록을 고치는 함수는 부르지 않음", calls.filter((c2) => !["favFacts", "favPut", "favDel", "favBack"].includes(c2)), []);
  }

  // ── 8. 담은 날 값(ynFavP) 읽기 ──
  eq("ynFavP 읽기", [F.readFavP(null), F.readFavP("{잘못"), F.readFavP("[1]"), F.readFavP(JSON.stringify({ a: { t: "2026-12-26", o: 1, p: { "84": [105100, 89.45], all: [1, "x"], z: [1, 2] } }, b: { t: 3 }, c: null, d: { t: "2026-12-26", p: {} } }))], [{}, {}, {}, { a: { t: "2026-12-26", o: 1, p: { "84": [105100, 89.45] } }, d: { t: "2026-12-26", p: {} } }]);

  // ── 8-2. 더 자연스러운 말(둘째 묶음) ──
  const g0 = (t: string, e: Env = env) => { const s = talk([t], e); return s.out.k === "fav" ? s.out : null; }, inf = (t: string, e: Env = env) => g0(t, e)?.info ?? "관심단지 답이 아님";
  for (const t of ["관심 단지 뭐가 있지", "관심단지에 새 거래가 떴어?", "관심단지 중에 제일 오래된 아파트", "관심단지 중에 새 아파트", "관심단지 최근 실거래가", "관심단지 전세가율 어때?", "관심단지 중에 세대수 많은 순", "관심단지 역세권 있어?", "관심단지 주차 잘 되는 곳", "관심단지 중에 10억대 있어?", "관심단지 중에 회사에서 가까운 데"]) eq(`읽은 말을 못 읽었다고 하지 않음 "${t}"`, inf(t, envS), []);
  all("마지막 거래", ["관심단지 최근 실거래가", "관심단지 최근 거래 알려줘", "관심단지 이번 달 거래", "관심단지 마지막 거래 언제야?", "관심단지 얼마에 팔렸어?"], "관심 last");
  all("새 거래는 그대로", ["관심단지에 새 거래가 떴어?", "관심단지 최근에 거래된 거 있어?"], "관심 news");
  all("내 예산으로 살 만한 거", ["관심단지 중에 우리 예산으로 살 만한 거", "관심단지 중에 내 돈으로 살만한 곳"], "관심 bud", envS);
  eq("그냥 살 만한 거는 답하지 않음", run("관심단지 중에 살 만한 거", envS), "안내 말,말,말,말");
  eq("값의 범위", ["10억에서 12억 사이", "11억 이상 20억 이하", "10억 넘는 거", "10억대 있어?", "10~12억"].map((t) => run("관심단지 중에 " + t)), ["관심 bud 100000이상 120000이하", "관심 bud 110000이상 200000이하", "관심 bud 100000이상", "관심 bud 100000이상 109999이하", "관심 bud 100000이상 120000이하"]);
  eq("항목의 순서", ["세대수 많은 순", "제일 오래된 아파트", "새 아파트", "전세가율 높은 곳", "전세가율 낮은 곳", "학교 가까운 곳"].map((t) => { const q = g0("관심단지 중에 " + t)?.g.q; return q?.k === "cmp" ? [q.foc, q.up] : q?.k ?? null; }), [["hh", false], ["age", false], "lim", ["jr", false], ["jr", true], ["sch", true]]);
  const F3: Env = { ...env, fav: FV5.slice(0, 3) }, F1: Env = { ...env, fav: FV5.slice(0, 1) };
  eq("전세 위험: 4곳까지는 나란히, 5곳부터 전세가율", [run("관심단지 전세 위험해?", F3), run("관심단지 전세 위험해?", F1), run("관심단지 전세 위험해?"), run("관심단지 중에 전세 안전한 데 있어?"), run("관심단지 중에 전세 위험한 곳은?", F3)], ["전세위험", "전세위험", "관심 cmp #jr", "관심 cmp #jr", "전세위험"]);
  eq("위험하다고 판정하지 않는다고 밝힘", inf("관심단지 전세 위험해?"), ["위험한지는 답하지 않아요. 전세가율을 보여 드려요"]);
  eq("담은 단지들의 지역으로 답함", [run("관심단지 규제지역이야?"), run("관심단지 규제지역이야?", F1)], ["문답 광명시·강남구·강동구는 모두 규제지역이에요", "문답 광명시는 규제지역이에요(2025.10.16부터)"]);
  {
    const l = ans({ k: "last" }, ff(FS)), p = ans({ k: "bud", p: 120000 }, ff(FS)), a = ans({ k: "bud", lo: 100000, p: 120000 }, ff(FS)), b = ans({ k: "bud", lo: 100000 }, ff(FS)), c = ans({ k: "bud", lo: 100000, p: 109999 }, ff(FS)), z = ans({ k: "bud", lo: 120000, p: 150000 }, ff(FS));
    eq("마지막 거래 순", [view(l).t, cards(l)], ["마지막 거래가 최근인 순이에요", [["철산역롯데캐슬&SKVIEW클래스티지", "17.2억", "84.98㎡ · 11층 · 11.30"], ["광명푸르지오", "11.4억", "84.76㎡ · 7층 · 11.27"], ["고덕그라시움", "25.0억", "84.05㎡ · 9층 · 11.24"], ["은마", "29.6억", "76.79㎡ · 2층 · 11.23"], ["철산한신", "10.5억", "89.45㎡ · 21층 · 11.20"]]]);
    eq("말한 가격은 예산이라고 하지 않음", view(p).note, "나머지 3곳은 12억을 넘어요");
    eq("범위 답", [a, b, c, z].map((y) => [view(y).t, cards(y).length]), [["10억~12억인 관심단지 2곳", 2], ["10억 이상인 관심단지 5곳", 5], ["10억대인 관심단지 1곳", 1], ["12억~15억인 관심단지가 없어요", 0]]);
    eq("가격순의 아랫줄은 면적과 동네(다른 면적의 거래일을 섞지 않음)", cards(ans({ k: "price", up: true }, ff(FS)))[0][2], "89.45㎡ · 광명시 철산동");
    const i5 = ans({ k: "cmp", foc: "hh", up: false }, ff(FS)), i1 = ans({ k: "cmp", foc: "hh" }, ff(FS.slice(0, 1))), i3 = ans({ k: "cmp", foc: "hh" }, ff(FS.slice(0, 3)));
    eq("항목 하나: 5곳부터 순서로, 2~4곳은 비교표", ["item" in i5 && [i5.item.length, i5.foc, i5.up], "item" in i1 && i1.item.length, "cmp" in i3 && [i3.cmp.length, i3.foc]], [[5, "hh", false], 1, [3, "hh"]]);
    const fc = (a1: AptRef, o: object) => ({ ...a1, reg: true, jb: false, pd: false, fa: "84", area: 84.5, p: 100000, rep: "", last: null, jr: null, jt: "", jmd: null, hh: null, park: null, age: null, ap: false, stn: null, es: [], esN: 0, sch: null, cm: null, why: "", ...o });
    const G = { k: null, want: "84", work: null, fs: [fc(HS, { hh: 1568, age: 35, jr: 46, jt: "전세 중위 4.2억 · 64건" }), fc(EM, { hh: 4424, age: 48, p: 348667 }), fc(GD, { age: 8, jr: 35, jt: "전세 중위 8.81억 · 40건" }), fc(PJ, { hh: 1264, age: 20 }), fc(LC, { hh: 1313, age: 5 })] } as unknown as Parameters<typeof F.favItem>[2];
    const h5 = F.favItem("hh", false, G, o0), y5 = F.favItem("age", true, G, o0), j5 = F.favItem("jr", undefined, G, o0), k5 = F.favItem("park", undefined, G, o0);
    eq("세대수 많은 순", [view(h5).t, cards(h5), view(h5).note, "list" in h5 && h5.list.map((y) => y.n)], ["세대수가 많은 순이에요", [["은마", "4,424세대", "34.9억 · 84.5㎡"], ["철산한신", "1,568세대", "10.0억 · 84.5㎡"], ["철산역롯데캐슬&SKVIEW클래스티지", "1,313세대", "10.0억 · 84.5㎡"], ["광명푸르지오", "1,264세대", "10.0억 · 84.5㎡"]], "고덕그라시움은 자료가 없어요", ["은마", "철산한신", "철산역롯데캐슬&SKVIEW클래스티지", "광명푸르지오"]]);
    eq("새 아파트 · 전세가율 · 자료 없음", [view(y5).t, cards(y5)[0][0], view(j5).t, cards(j5).map((y) => [y[0], y[1]]), view(j5).note, view(k5).t, view(k5).cards ?? null], ["연차가 적은 순이에요", "철산역롯데캐슬&SKVIEW클래스티지", "전세가율이 낮은 순이에요", [["고덕그라시움", "35%"], ["철산한신", "46%"]], "은마·광명푸르지오·철산역롯데캐슬&SKVIEW클래스티지는 거래가 적어 뺐어요", "세대당 주차 자료가 없어요", null]);
    const m5 = F.favItem("money", undefined, G, { ...o0, x: x7 } as Parameters<typeof F.favItem>[3]);
    eq("필요한 돈은 가정을 밝히고 내 예산 저장을 권할 수 있음", [view(m5).t, cards(m5).length, /금리 .+%.*원리금균등.*참고용/.test(view(m5).note ?? ""), view(m5).mon], ["필요 현금이 적은 순이에요", 5, true, true]);
    const r5 = await go(talk(["관심단지 중에 세대수 많은 순"]), { favFacts: async () => ff(FS), aptFacts: async () => G }), r6 = await go(talk(["관심단지 중에 세대수 많은 순"]), { favFacts: async () => ff(FS), aptFacts: async () => ({ err: "x" }) });
    eq("화면까지", [r5.out.k === "ask" && r5.out.v.t, r5.d.ap.list.map((y) => y.n), txt(r6)], ["세대수가 많은 순이에요", ["은마", "철산한신", "철산역롯데캐슬&SKVIEW클래스티지", "광명푸르지오"], ["단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요", [], []]]);
  }

  // ── 8-3. 이어 말하기(셋째 묶음) ──
  {
    const r = await go(talk(["관심단지 중에 12억 이하"]), { favFacts: async () => ff(FS) }), n2 = (t: string) => { const s = say(r.d, t, env); return sig(s.out, s.d); };
    eq("걸러 낸 두 곳", r.d.ap.list.map((y) => y.n), ["철산한신", "광명푸르지오"]);
    eq("그중에 · 여기서는 보여 준 곳들 안에서", [n2("그중에 제일 비싼 건?"), n2("여기서 제일 싼 건?"), n2("그 중에 새 거래 있는 데는?")], ["관심 price 높은순 @철산한신|광명푸르지오", "관심 price 낮은순 @철산한신|광명푸르지오", "관심 news @철산한신|광명푸르지오"]);
    eq("걸러 낸 뒤의 비교는 그 곳들", [n2("비교해줘"), n2("둘이 비교해줘")], Array(2).fill("비교 철산한신|광명푸르지오"));
    const bt = r.out.k === "ask" ? r.out.v.btns.find((b) => b.t === "비교하기") : null;
    eq("비교하기 버튼도 그 곳들", bt && "say" in bt ? n2(bt.say) : null, "비교 철산한신|광명푸르지오");
  }
  eq("다 보여 준 뒤의 그중에", nx("그중에 제일 비싼 건?"), "관심 price 높은순");
  eq("지역만 남기기", [nx("광명에 있는 것만"), nx("서울만 보여줘"), nx(["제일 싼 건?", "서울 것만"]), nx(["광명에 있는 것만", "전체 보여줘"])], ["관심 list 지역:광명시", "관심 list 지역:서울", "관심 price 낮은순 지역:서울", "관심 list"]);
  eq("찾아 달라면 집 찾기", nx("광명에 있는 아파트 찾아줘"), "찾기 지역:광명시");
  eq("취소는 빼 달라는 말이 아님", [nx("취소"), nx("됐어")], ["안내 ", "안내 "]);
  eq("되돌릴 것이 없을 때", [run("되돌리기"), run("되돌려줘"), run("방금 거 되돌려줘")], Array(3).fill("안내 fav"));
  eq("관심단지로 돌아감", [nx(["은마 어때?", "관심단지로 돌아가"]), nx(["은마 어때?", "다시 관심단지"])], Array(2).fill("관심 list"));

  // ── 8-4. 이어 말하기(넷째 묶음) ──
  {
    const b = await go(talk(["철산한신 담아줘"]), { favPut: async () => ({ was: ["철산한신"], un: null, saved: true }) }), n3 = (t: string, d: Dlg = b.d, e: Env = env) => { const s = say(d, t, e); return sig(s.out, s.d); };
    eq("이미 담겨 있다고 한 뒤의 빼줘", [n3("빼줘"), n3("그럼 빼줘"), n3("이거 빼줘")], Array(3).fill("관심 del 철산한신"));
    const c = await go(from(D.DLG0, ["철산한신이랑 광명푸르지오 비교해줘", "둘 다 담아줘"]), { favPut: async () => ({ was: ["철산한신", "광명푸르지오"], un: null, saved: true }) });
    eq("비교하던 곳을 담은 뒤의 번호는 물어봄", [n3("2번 빼줘", c.d), n3("2번 관심단지에서 빼줘", c.d)], ["안내 말", "관심 del 광명푸르지오"]);
    eq("다른 이야기를 한 뒤에는 비교에서 뺌", n3("은마 빼줘", from(D.DLG0, ["철산한신, 은마, 광명푸르지오 비교", "대치동"]).d), "비교 철산한신|광명푸르지오");
    const q = talk(["철산한신 어때?", "빼줘"]);
    eq("보던 단지는 물어보고 뺌", [sig(q.out, q.d), q.out.k === "txt" && q.out.t], ["안내 말", "철산한신을 관심단지에서 뺄까요?"]);
    eq("그 버튼", q.out.k === "txt" && q.out.btns ? n3((q.out.btns[0] as { say: string }).say, q.d) : null, "관심 del 철산한신");
    const q2 = talk(["파크리오 어때?", "빼줘"]); eq("담지 않은 단지를 보던 중이면 없다고 함", q2.out.k === "txt" && [q2.out.t, sig(q2.out, q2.d)], ["파크리오는 관심단지에 없어요.", "안내 말"]);
    eq("담았는지 물은 뒤", [run(["은마 관심단지에 있어?", "빼줘"]), run(["파크리오 관심단지에 있어?", "담아줘"])], ["관심 del 은마", "관심 put 파크리오"]);
    eq("집을 찾던 중의 빼줘는 예전과 같음", sig(...((s1) => [s1.out, s1.d] as const)(D.step(talk(["광명 7억 이하 역 가까운 곳"]).d, "신축 빼줘", env))), sig(...((s1) => [s1.out, s1.d] as const)(D.step(talk(["광명 7억 이하 역 가까운 곳"], env0).d, "신축 빼줘", env0))));
  }
  for (const [t, ts] of [["관심단지로 돌아가", ["은마 어때?"]], ["내 관심단지 지금 어떤 상황이야?", []]] as [string, string[]][]) { const s = from(L0, [...ts, t]); eq(`읽은 말을 못 읽었다고 하지 않음 "${t}"`, [sig(s.out, s.d), s.out.k === "fav" && s.out.info], ["관심 list", []]); }
  eq("언제 담았는지", [run("관심단지 언제 담았어?"), nx("언제 담았지?")], Array(2).fill("관심 since"));
  { const s = ans({ k: "last" }, ff([mk(HS, FS[0].rep, [t1("2026.07.09", 89.45, 105000, 3)], null)])); eq("계약일은 두 자리(11.04)로 적어 값과 헷갈리지 않게", cards(s)[0][2], "89.45㎡ · 3층 · 07.09"); }

  // ── 8-5. 이름 앞이 지역인 단지 · 한 곳만 담음 · 자료에 없는 곳(다섯째 묶음) ──
  eq("지역으로도 읽히는 이름", [run("광명푸르지오 담아줘", envZ), run(["관심단지에 담아줘", "광명푸르지오"], envZ), run("잠실엘스 담아줘", envZ), run("관심단지에 잠실엘스 넣어줘"), run("광명 담아줘", envZ)], ["관심 put 광명푸르지오", "관심 put 광명푸르지오", "관심 put 잠실엘스", "관심 put 잠실엘스", "안내 srch"]);
  eq("그 이름 자료를 받음", [D.needsIx(D.DLG0, "광명푸르지오 담아줘", { ...envZ, ix: null }), D.needsIx(D.DLG0, "관심단지에 잠실엘스 넣어줘", envN)], [true, true]);
  {
    const f1 = ff([{ ...FS[0], cm: 50 }], { work: "강남역" }), gn = { n: "강남역", lat: 37.49, lng: 127.02 };
    eq("한 곳이면 순서라고 하지 않음", [view(ans({ k: "price", up: true }, f1)).t, view(ans({ k: "cm", w: gn }, f1)).t, view(ans({ k: "last" }, f1)).t], ["84㎡형 대표가예요", "강남역까지 출퇴근 시간이에요", "마지막 거래예요"]);
    eq("한 곳이면 순서·비교 버튼이 없음", (["price", "cm", "last", "list", "bud"] as const).flatMap((k) => view(ans({ k, ...(k === "price" ? { up: true } : k === "bud" ? { p: 50000 } : { w: gn }) } as never, f1)).btns.filter((b) => /가격순|비교/.test(b.t))), []);
    const z = ans({ k: "list" }, ff([], { gone: ["옛날아파트"] }));
    eq("담은 곳이 모두 자료에 없음", [view(z).t, view(z).info ?? null, view(z).btns.map((b) => b.t)], ["옛날아파트는 지금 자료에 없어요", null, ["관심단지 열기"]]);
  }

  // ── 8-6. 시키지 않은 담기·빼기는 하지 않음(여섯째 묶음) ──
  {
    const act1 = (t: string | string[], e: Env = env, d: Dlg = D.DLG0) => { const s = from(d, Array.isArray(t) ? t : [t], e), g = sig(s.out, s.d); return /^관심 (del|put|undo)/.test(g) ? g : "안 함"; };
    for (const t of ["철산한신만 남기고 다 빼줘", "관심단지에서 철산한신만 남기고 다 빼줘", "철산한신 지우고 은마 대치동 넣어줘", "관심단지에서 철산한신 빼고 파크리오 넣어줘", "고덕아르테온 넣고 고덕그라시움 빼줘", "은마 거래 취소된 거 있어?", "관심단지 은마 거래 취소된 거 있어?", "은마 계약 해제된 거 있어?", "관심단지 해제 거래 있어?", "은마 관심단지에서 빼지 마", "은마 관심단지에서 삭제하지 마", "은마 관심단지에서 빼면 어떻게 돼?", "은마 관심단지에서 뺄까?", "은마 관심단지에서 삭제할까?", "은마 계약 취소", "은마 재건축 해제"]) eq(`빼지 않음 "${t}"`, act1(t), "안 함");
    for (const t of ["내 예산 지워줘", "조건 다 지워줘", "역 조건 빼줘", "대화 지워줘", "직장 빼줘"]) eq(`보던 단지를 빼지 않음 "${t}"`, act1(t, vw(EM), L0), "안 함");
    for (const t of ["파크리오 관심단지에 담을까?", "파크리오 관심단지에 넣을까 말까", "관심단지에 파크리오 담아두면 뭐가 좋아?", "관심단지 어디에 저장돼?", "관심단지 추가할까?", "파크리오 담지 마", "이 단지 관심단지에 담아도 돼?"]) eq(`담지 않음 "${t}"`, act1(t, vw(PK)), "안 함");
    eq("집 조건 빼기는 예전과 같음", run(["광명 7억 이하 역 가까운 곳", "철산한신 어때?", "역 조건 빼줘"]), run(["광명 7억 이하 역 가까운 곳", "철산한신 어때?", "역 조건 빼줘"], env0));
    eq("남기고 · 한꺼번에 담고 빼기", ["관심단지에서 철산한신만 남기고 다 빼줘", "관심단지에서 철산한신 빼고 파크리오 넣어줘"].map((t) => { const s = talk([t]); return s.out.k === "txt" && s.out.t; }), ["뺄 단지 이름을 말해 주세요. 관심단지 화면에서 골라도 돼요.", "담기와 빼기는 하나씩 말해 주세요."]);
    eq("몇 곳 빼고 보기", [nx("은마 빼고 보여줘"), run("관심단지에서 은마 빼고 싼 순으로"), run("관심단지 은마 빼고 보여줘")], ["관심 list 빼고:은마", "관심 price 낮은순 빼고:은마", "관심 list 빼고:은마"]);
  }

  // ── 8-7. 다르게 부르는 말 · 조건으로 묻기(일곱째 묶음) ──
  all("관심단지를 다르게 부름", ["관심있는 단지 보여줘", "관심 가는 아파트 보여줘", "북마크한 아파트", "내가 찍어둔 단지", "저장한 집", "별표한 아파트 보여줘", "하트 누른 단지", "내가 골라둔 아파트", "담아 둔 집"], "관심 list");
  eq("모아 둔 돈은 관심단지가 아님", ["모아둔 거 2억", "모아 둔 돈 2억으로 광명", "저장한 예산으로 찾아줘", "골라줘"].map((t) => run(t) === run(t, env0)), Array(4).fill(true));
  { const c = sent.filter((x) => /^골라줘 ⇒/.test(x)).length; if (c) for (let k = sent.length - 1; k >= 0; k--) if (/^(골라줘|모아둔 거 2억|모아 둔 돈 2억으로 광명|저장한 예산으로 찾아줘) ⇒/.test(sent[k])) sent.splice(k, 1); }
  eq("보던 단지가 담겨 있는지", [run(["철산한신 어때?", "관심단지에 있어?"]), run(["파크리오 어때?", "관심단지에 있어?"]), run(["철산한신 어때?", "관심단지에 있어?", "빼도 돼?"]), run("관심단지에 있어?")], ["안내 말,말", "안내 말", "안내 말", "관심 list"]);
  { const s = talk(["철산한신 어때?", "관심단지에 있어?", "빼도 돼?"]); eq("빼도 되냐는 말은 버튼으로", s.out.k === "txt" && s.out.t, "철산한신을 관심단지에서 뺄까요?"); }
  eq("아니라며 되돌림", [aft(dU(true, PK), ["아니다 빼줘"]), aft(dU(false, EM), ["아냐 다시 담아줘"])], Array(2).fill("관심 undo"));
  { const nw = (t: string) => { const s = from(L0, ["새 거래는?", t]); return [sig(s.out, s.d), s.out.k === "fav" ? s.out.info : []]; };
    eq("새 거래를 보다가 한 곳의 오르내림", [nw("은마는 왜 떨어졌어?"), nw("은마는 얼마나 떨어졌어?")], [["관심 news @은마", ["이유는 앱 자료로 알 수 없어요"]], ["관심 news @은마", []]]); }
  eq("조건으로 물으면 그 조건에 드는 곳", ["초품아 있어?", "10년 이내 아파트", "신축 있어?", "대단지", "역세권", "구축"].map((t) => run("관심단지 중에 " + t)), ["관심 lim sch≤0.3", "관심 lim age≤10", "관심 lim age≤5", "관심 lim hh≥1000", "관심 lim stn≤0.5", "관심 cmp #age"]);
  eq("제일·순은 순서", ["제일 신축", "신축 순으로", "세대수 많은 순"].map((t) => run("관심단지 중에 " + t)), ["관심 cmp #age", "관심 cmp #age", "관심 cmp #hh"]);
  eq("수도권 · 지방", [run("관심단지 중에 수도권에 있는 거"), run("관심단지 중에 지방에 있는 거")], ["관심 list 지역:수도권", "관심 list 지역:지방"]);

  // ── 8-8. 묻던 말에 이어서(여덟째 묶음) ──
  {
    const tx = (d: Dlg, ts: string[], e: Env = env) => { const s = from(d, ts, e); return s.out.k === "txt" ? s.out.t : sig(s.out, s.d); };
    const LP = { ...L0, goal: { k: "fav", q: { k: "cmp" } } } as Dlg; // 고르기(5곳)를 보여 준 뒤. 고르기에 나온 단지는 이름·번호로도 부를 수 있음
    eq("고르기에서 글로 말함", ["은마랑 철산한신", "은마랑 철산한신 비교해줘", "2번이랑 3번"].map((t) => aft(LP, [t])), ["비교 은마|철산한신", "비교 은마|철산한신", "비교 은마|고덕그라시움"]);
    eq("내 돈을 계산한 뒤", ["관심단지 중에 되는 거 있어?", "관심단지 중에는?", "관심단지 중에 있어?", "관심단지 보여줘", "관심단지 새 거래 있어?", "관심단지 뭐 있어?", "관심단지 비교해줘"].map((t) => run(["내 돈으로 얼마까지 살 수 있어?", t], envS)), ["관심 bud", "관심 bud", "관심 bud", "관심 list", "관심 news", "관심 list", "관심 cmp"]);
    eq("담을 이름을 묻다가 그만", ["됐어", "취소", "아니 됐어"].map((t) => tx(D.DLG0, ["관심단지에 담아줘", t])), Array(3).fill("네, 그만할게요. 또 궁금하면 말해 주세요."));
    eq("목록 뒤의 자세히", ["자세히", "더 자세히 보여줘", "상세 정보"].map((t) => tx(L0, [t])), Array(3).fill("어느 단지를 볼까요? 카드를 누르거나 번호로 말해 주세요."));
    eq("한 곳만 보였으면 그 단지", aft({ ...L0, ap: { ...L0.ap, list: [PJ] } }, ["자세히"]), "요약 광명푸르지오@철산동");
    all("전체", ["관심단지 전체는?", "관심단지 전체", "관심단지 전체 다"], "관심 list");
    eq("잘못 친 관심단지", ["관심단쥐 보여줘", "과심단지 새 거래", "관심딘지 제일 싼 거"].map((t) => run(t)), ["관심 list", "관심 news", "관심 price 낮은순"]);
    eq("알림은 보내지 못함", ["관심단지 알림 켜줘", "관심단지에 새 거래 뜨면 알려줘", "새 거래 나오면 알려줘"].map((t) => tx(D.DLG0, [t])), Array(3).fill("알림은 보내지 못해요. 새 거래가 생기면 관심단지 탭에 숫자로 보여 드려요."));
    { const s = talk(["관심단지 중에 우리 애 학교 다니기 좋은 데"]); eq("아는 말은 못 읽었다고 하지 않음", [sig(s.out, s.d), s.out.k === "fav" ? s.out.info : null], ["관심 cmp #sch", []]); }
    eq("집을 찾던 중의 이름 빼기는 물어봄", [tx(D.DLG0, ["광명 7억 이하 역 가까운 곳", "철산한신 빼줘"]), run("철산한신 빼줘"), run(["광명 7억 이하 역 가까운 곳", "철산한신 관심단지에서 빼줘"])], ["철산한신을 관심단지에서 뺄까요?", "안내 말", "관심 del 철산한신"]);
    eq("고르기를 보던 중의 빼는 말은 비교에서", ["은마는 빼고", "은마 빼줘", "2번 빼고 비교해줘", "은마랑 철산한신 빼줘", "관심단지에서 은마 빼줘"].map((t) => aft(LP, [t])), ["관심 cmp 빼고:은마", "관심 cmp 빼고:은마", "관심 cmp 빼고:은마", "관심 cmp 빼고:은마|철산한신", "관심 del 은마"]);
    { const C3 = from(D.DLG0, ["철산한신, 은마, 광명푸르지오 비교", "대치동"]).d; eq("비교표를 보던 중의 빼는 말", ["은마 빼줘", "비교에서 은마 빼줘", "관심단지 비교에서 은마 빼줘", "은마 관심단지에서 빼줘"].map((t) => aft(C3, [t])), ["비교 철산한신|광명푸르지오", "비교 철산한신|광명푸르지오", "비교 철산한신|광명푸르지오", "관심 del 은마"]); }
    eq("비교에서 빼 달라는 말", [run("관심단지 비교에서 은마 빼줘"), run("관심단지 비교할 때 은마는 빼줘"), tx(D.DLG0, ["관심단지 비교에서 빼줘"]), run(["관심단지 비교에서 빼줘", "은마"])], ["관심 cmp 빼고:은마", "관심 cmp 빼고:은마", "비교에서 뺄 단지 이름을 말해 주세요.", "관심 cmp 빼고:은마"]);
  }

  // ── 8-9. 빼는 말과 방향이 있는 조건(아홉째 묶음): 답에 나온 단지가 말한 조건과 맞는지 ──
  // 고정 값(대표가 · 연차 · 세대 · 전세가율 · 역 · 배정 초등 · 강남역까지)
  //  한 철산한신 광명 철산동 10.5억 35년 1,568 46% 851m 200m 41분 · 은 은마 강남 대치동 34.9억 48년 4,424 22% 395m 450m 28분 · 고 고덕그라시움 강동 고덕동 25.2억 8년 4,932 35% 393m 250m 52분
  //  푸 광명푸르지오 광명 철산동 11.1억 20년 1,264 48% 450m 350m 43분 · 롯 롯데캐슬 광명 철산동 17.2억 5년 1,313 51% 398m 150m 37분
  {
    const LT = "한은고푸롯", FC = FS.map((f, k) => ({ ...f, cm: [41, 28, 52, 43, 37][k], why: "" }));
    const f2 = (a1: AptRef, p: number, age: number, hh: number, jr: number, stn: number, sch: number) => ({ ...a1, reg: true, jb: false, pd: false, fa: "84", area: 84.5, p, rep: "", last: null, jr, jt: "", jmd: null, hh, park: null, age, ap: false, stn: { n: "역", d: stn }, es: ["초"], esN: 1, sch, cm: null, why: "" });
    const G2 = { k: null, want: "84", work: null, fs: [f2(HS, 105100, 35, 1568, 46, 0.851, 0.2), f2(EM, 348667, 48, 4424, 22, 0.395, 0.45), f2(GD, 252167, 8, 4932, 35, 0.393, 0.25), f2(PJ, 111117, 20, 1264, 48, 0.45, 0.35), f2(LC, 172000, 5, 1313, 51, 0.398, 0.15)] };
    const fakes = { favFacts: async () => ff(FC, { work: "강남역" }), aptFacts: async (as: AptRef[]) => ({ ...G2, fs: G2.fs.filter((f) => as.some((a) => a.i === f.i)) }) };
    const L1 = (i: number) => LT[FV5.findIndex((f) => f.i === i)] ?? "?", srt = (x: string) => (/^[한은고푸롯]+$/.test(x) ? [...LT].filter((c) => x.includes(c)).join("") : x);
    const ans1 = async (ts: string | string[], e: Env = env, d: Dlg = D.DLG0) => { let s: Step = { d, out: { k: "reset" } }; for (const t of Array.isArray(ts) ? ts : [ts]) s = await go(say(s.d, t, e), fakes, e); return s; };
    /** 답에 나온 단지들(보여 준 순서). 물어보면 '되물음', 남는 곳이 없으면 '없음' */
    const led = (o: Out) => (o.k === "cmp" ? o.as.map((a) => L1(a.i)).join("") : o.k === "ask" ? (o.v.pick ?? o.v.cards ?? []).map((c) => L1(c.i)).join("") || "없음" : o.k === "txt" ? "되물음" : o.k);
    const EB: Env = { ...env, saved: true, bud: { ...BUD0, inc: 20000, cash: 8 } };
    eq("예산 값(최대 집값 13.3억)", U.eok(B.budMax(true, false, EB.bud)), "13.3억");
    const XT: [string, string, (Env | null)?][] = [
      // 가격
      ["관심단지 중 20억 넘는 거 빼고 보여줘", "한푸롯"], ["관심단지 중에 20억 넘는 건 제외하고 보여줘", "한푸롯"], ["관심단지에서 20억 이상은 빼고 비교해줘", "한푸롯"], ["관심단지 중 20억 초과 빼고", "한푸롯"], ["관심단지 중에 20억 넘는 거 말고", "한푸롯"], ["20억 넘는 거 말고 관심단지 보여줘", "한푸롯"], ["관심단지 중에 20억 넘는 건 빼줘", "한푸롯"], ["관심단지 중에 20억 넘는 거 아닌 거", "한푸롯"], ["관심단지 중 20억보다 비싼 거 빼고", "한푸롯"], ["관심단지 중에 20억 넘으면 안 돼", "한푸롯"],
      ["관심단지 중 20억 이하 말고", "은고"], ["관심단지 중에 20억 이하 빼고 보여줘", "은고"], ["관심단지 중에 20억 이하는 제외해줘", "은고"], ["관심단지 중에 20억 미만 제외", "은고"], ["관심단지 중에 20억 안 되는 거 빼고", "은고"], ["관심단지 중에 20억 이하 아닌 거", "은고"],
      ["관심단지 중에 12억 넘는 거 빼고 제일 싼 거", "한푸"], ["관심단지 중에 15억 이상 제외하고 새 거래 있어?", "한푸"], ["관심단지 중에 20억 넘는 거 빼고 제일 비싼 거", "한푸롯"], ["관심단지 20억 이상 빼고 강남역 가까운 순", "한푸롯"],
      // 지역
      ["관심단지 중에 강남 아닌 거", "한고푸롯"], ["관심단지 중에 강남 아닌 곳만 보여줘", "한고푸롯"], ["관심단지에서 강남은 빼고 보여줘", "한고푸롯"], ["강남 말고 관심단지 보여줘", "한고푸롯"], ["관심단지 강남구 제외하고", "한고푸롯"], ["관심단지 강남 제외", "한고푸롯"], ["관심단지 중에 강남에 있는 건 빼고", "한고푸롯"], ["관심단지 중에 강남 쪽은 빼줘", "한고푸롯"], ["관심단지 중에 강남은 싫어", "한고푸롯"],
      ["관심단지 중에 광명 빼고", "은고"], ["관심단지 중 광명이랑 강남 빼고", "고"], ["관심단지 중 광명, 강남 말고", "고"], ["관심단지 중에 서울 말고", "한푸롯"], ["관심단지 서울 아닌 곳", "한푸롯"], ["관심단지 중에 경기도 빼고", "은고"], ["관심단지 중에 수도권 아닌 거", "없음"], ["관심단지 중에 지방 말고", "한은고푸롯"], ["관심단지 중에 철산동 빼고", "은고"], ["관심단지 중에 대치동 말고", "한고푸롯"], ["관심단지 중에 강남구 대치동 빼고", "한고푸롯"], ["관심단지 중에 부산 빼고", "한은고푸롯"],
      ["관심단지 중에 서울인데 강남 아닌 거", "고"], ["관심단지 중에 강남 말고 서울", "고"], ["관심단지 중에 강남 말고 광명", "한푸롯"], ["관심단지 강남 빼고 비교해줘", "한고푸롯"], ["관심단지 강남 빼고 제일 비싼 거", "한고푸롯"], ["관심단지 강남 제외하고 새 거래 있어?", "한푸"],
      // 연차
      ["관심단지 중에 10년 넘은 거 빼고", "고롯"], ["관심단지 중에 10년 넘은 거 말고", "고롯"], ["관심단지 중에 10년 이상 된 거 제외", "고롯"], ["관심단지 중에 25년 초과 빼고", "고푸롯"], ["관심단지 중에 30년 넘으면 안 돼", "고푸롯"], ["관심단지 중에 10년 이내 말고", "한은푸"], ["관심단지 중에 10년 이하 제외하고 보여줘", "한은푸"], ["관심단지 중에 10년 미만 빼고", "한은푸"], ["관심단지 중에 10년 안 된 거 빼고", "한은푸"],
      ["관심단지 중에 신축 말고", "한은고푸"], ["관심단지 중에 신축 아닌 거", "한은고푸"], ["관심단지에서 신축 빼고 보여줘", "한은고푸"], ["관심단지 중에 신축 아파트는 제외", "한은고푸"], ["관심단지 중에 준신축 말고", "한은푸"], ["관심단지 중에 신축 빼고 제일 싼 거", "한은고푸"],
      // 세대수 · 전세가율 · 역 · 학교
      ["관심단지 중에 1500세대 넘는 거 빼고", "푸롯"], ["관심단지 중에 1500세대 이상 말고", "푸롯"], ["관심단지 중에 1500세대 이하 빼고", "한은고"], ["관심단지 중에 1500세대 안 되는 거 제외", "한은고"], ["관심단지 중에 대단지 말고", "없음"],
      ["관심단지 중에 전세가율 40% 넘는 거 빼고", "은고"], ["관심단지 중에 전세가율 40% 이하 말고", "한푸롯"], ["관심단지 중에 전세가율 40% 미만 제외", "한푸롯"],
      ["관심단지 중에 역세권 아닌 거", "한"], ["관심단지 중에 역세권 빼고", "한"], ["관심단지 중에 역에서 500m 넘는 거 빼고", "은고푸롯"], ["관심단지 중에 초품아 빼고", "은푸"], ["관심단지 중에 초등학교 400m 넘는 데 빼고", "한고푸롯"],
      // 출퇴근
      ["관심단지 중에 강남역 40분 넘는 데 빼고", "은롯"], ["관심단지 중에 강남역에서 40분 넘는 곳 제외하고", "은롯"], ["관심단지 중에 강남역까지 40분 넘는 거 말고", "은롯"], ["관심단지 중에 강남역 40분 이상 걸리는 데 빼고", "은롯"], ["관심단지 중에 강남역 40분 이내 말고", "한고푸"], ["관심단지 중에 강남역 40분 안에 가는 데 빼고", "한고푸"],
      // 내 예산
      ["관심단지 중에 예산 넘는 거 빼고", "한푸", EB], ["관심단지 중에 내 예산 초과하는 건 제외하고", "한푸", EB], ["관심단지 중에 예산에 안 맞는 거 빼고", "한푸", EB], ["관심단지 중에 못 사는 거 빼고", "한푸", EB], ["관심단지 중에 살 수 없는 거 빼고", "한푸", EB], ["관심단지 중에 내 돈으로 못 사는 거 말고", "한푸", EB], ["관심단지 중에 예산에 맞는 거 빼고", "은고롯", EB], ["관심단지 중에 살 수 있는 거 말고", "은고롯", EB], ["관심단지 중에 예산 안에 드는 거 제외", "은고롯", EB], ["관심단지 중에 예산 넘는 거 빼고 새 거래 있어?", "한푸", EB],
      // 이름
      ["은마 말고 관심단지 보여줘", "한고푸롯"], ["관심단지 중에 은마 아닌 거", "한고푸롯"], ["은마랑 철산한신 빼고 관심단지 비교해줘", "고푸롯"], ["관심단지 은마 제외하고 제일 싼 거", "한고푸롯"], ["관심단지 은마 빼고 철산한신이랑 고덕그라시움 비교해줘", "한고"], ["관심단지에서 은마만 빼고 보여줘", "한고푸롯"], ["관심단지 비교에서 은마 빼줘", "한고푸롯"], ["관심단지 은마는 빼고 새 거래 있어?", "한푸"],
      // 두 가지를 함께
      ["관심단지 중에 강남 빼고 20억 이하", "한푸롯"], ["관심단지 중에 강남 말고 10년 이내", "고롯"], ["관심단지 중에 광명인데 신축 아닌 거", "한푸"], ["관심단지 중에 은마 빼고 20억 넘는 거", "고"], ["관심단지 중에 20억 넘는 거 빼고 10년 이내", "롯"], ["관심단지 중에 강남이랑 은마 빼고", "한고푸롯"], ["관심단지 중에 신축 빼고 새 거래 있어?", "한은푸"],
      // 새 거래
      ["관심단지 중에 새 거래 없는 거 빼고", "한은푸"], ["관심단지 중에 새 거래 있는 거 빼고", "고"], ["관심단지 중에 새 거래 없는 단지", "고"], ["관심단지 새 거래 말고 목록 보여줘", "한은고푸롯"],
      // 무엇을 뺄지 모르거나 앱 자료로 못 거르는 말은 답하지 않고 물어봄
      ...["관심단지 중에 구축 빼고", "관심단지 중에 오래된 거 말고", "관심단지 중에 비싼 거 빼고", "관심단지 중에 제일 비싼 거 빼고", "관심단지 중에 10억대 빼고", "관심단지 중에 10억에서 20억 사이 빼고", "관심단지 중에 1층 빼고", "관심단지 중에 재건축 빼고", "관심단지 중에 대형 빼고", "관심단지 84 말고", "관심단지 중에 언덕 있는 데 빼고", "관심단지 중에 시끄러운 데 말고", "관심단지에서 제일 비싼 거 빼줘", "관심단지 중에 소형 제외", "관심단지 중에 이상한 거 빼고"].map((t) => [t, "되물음"] as [string, string]),
    ];
    for (const [t, w, e] of XT) eq(`빼는 말 "${t}"`, srt(led((await ans1(t, e ?? env)).out)), w);
    const DT: [string, string, (Env | null)?][] = [
      ["10년 이상인 관심단지", "한은푸"], ["10년 넘은 관심단지", "한은푸"], ["관심단지 중에 20년 넘은 거", "한은"], ["관심단지 중에 20년 이상", "한은푸"], ["관심단지 중에 10년 안 된 거", "고롯"], ["관심단지 중에 10년 이내", "고롯"], ["관심단지 중에 2015년 이후", "고롯"], ["관심단지 중에 2015년 이전", "한은푸"],
      ["관심단지 중에 1500세대 넘는 거", "한은고"], ["관심단지 중에 1500세대 이하", "푸롯"], ["관심단지 중에 1500세대 안 되는 거", "푸롯"], ["관심단지 중에 전세가율 40% 넘는 거", "한푸롯"], ["관심단지 중에 전세가율 40% 이하", "은고"], ["관심단지 중에 역에서 500m 넘는 거", "한"], ["관심단지 중에 역에서 500m 안", "은고푸롯"],
      ["관심단지 중에 강남역 40분 넘는 데", "한고푸"], ["관심단지 중에 강남역 40분 이상 걸리는 데", "한고푸"], ["관심단지 중에 강남역까지 40분 이내", "은롯"], ["관심단지 중에 20억 넘는 거", "은고"], ["관심단지 중에 20억보다 비싼 거", "은고"], ["관심단지 중에 20억보다 싼 거", "한푸롯"], ["관심단지 중에 20억 안 되는 거", "한푸롯"],
      ["관심단지 중에 예산 넘는 거 보여줘", "은고롯", EB], ["관심단지 중에 예산에 안 맞는 거", "은고롯", EB], ["관심단지 중에 내 돈으로 못 사는 거", "은고롯", EB], ["관심단지 중에 살 수 없는 곳", "은고롯", EB], ["관심단지 중에 예산에 맞는 거", "한푸", EB],
      ["관심단지 중에 신축", "롯"], ["관심단지 중에 준신축", "고롯"], ["관심단지 중에 대단지", "한은고푸롯"], ["관심단지 중에 역세권", "은고푸롯"], ["관심단지 중에 초품아", "한고롯"], ["관심단지 20억 이하인데 역세권", "푸롯"], ["관심단지 중에 신축이면서 역세권", "롯"], ["관심단지 중에 철산동에 있는 거", "한푸롯"], ["관심단지 중에 강남구 대치동", "은"],
    ];
    for (const [t, w, e] of DT) eq(`방향이 있는 조건 "${t}"`, srt(led((await ans1(t, e ?? env)).out)), w);
    // 조건 × 말끝: 반대로 답하거나 다른 곳을 보여 주는 것이 하나도 없어야 함(이름만 말하고 '빼줘'·'제외해줘'면 지울지 물어보거나 지움)
    {
      const C0: [string, string][] = [
        ["20억 넘는 거", "한푸롯"], ["20억 초과인 거", "한푸롯"], ["20억 이상인 거", "한푸롯"], ["20억 이하인 거", "은고"], ["20억 안 되는 거", "은고"], ["20억보다 싼 거", "은고"], ["20억보다 비싼 거", "한푸롯"], ["12억 미만", "은고롯"],
        ["강남", "한고푸롯"], ["강남구", "한고푸롯"], ["강남에 있는 거", "한고푸롯"], ["강남 쪽", "한고푸롯"], ["강남 아파트", "한고푸롯"], ["광명", "은고"], ["광명시에 있는 거", "은고"], ["서울", "한푸롯"], ["경기도", "은고"], ["철산동", "은고"], ["대치동 거", "한고푸롯"], ["강남이랑 광명", "고"], ["강남하고 강동", "한푸롯"], ["수도권", "없음"], ["지방", "한은고푸롯"],
        ["10년 넘은 거", "고롯"], ["10년 이상 된 거", "고롯"], ["10년 안 된 거", "한은푸"], ["10년 이내", "한은푸"], ["30년 초과", "고푸롯"], ["신축", "한은고푸"], ["신축 아파트", "한은고푸"], ["준신축", "한은푸"],
        ["강남역 40분 넘는 데", "은롯"], ["강남역까지 40분 넘는 거", "은롯"], ["강남역 40분 이내", "한고푸"], ["강남역에서 40분 안에 가는 데", "한고푸"], ["강남역 40분 이상 걸리는 데", "은롯"],
        ["1500세대 넘는 거", "푸롯"], ["1500세대 이하", "한은고"], ["대단지", "없음"], ["전세가율 40% 넘는 거", "은고"], ["전세가율 40% 이하인 거", "한푸롯"], ["역세권", "한"], ["초품아", "은푸"], ["역에서 500m 넘는 데", "은고푸롯"],
        ["은마", "한고푸롯"], ["은마아파트", "한고푸롯"], ["은마랑 철산한신", "고푸롯"], ["은마, 고덕그라시움", "한푸롯"], ["대치 은마", "한고푸롯"], ["강남이랑 고덕그라시움", "한푸롯"],
      ], C1: [string, string][] = [["예산 넘는 거", "한푸"], ["내 예산 초과하는 거", "한푸"], ["예산에 안 맞는 거", "한푸"], ["예산 밖인 거", "한푸"], ["못 사는 거", "한푸"], ["내 돈으로 못 사는 거", "한푸"], ["예산에 맞는 거", "은고롯"], ["예산 안에 드는 거", "은고롯"], ["내가 살 수 있는 거", "은고롯"], ["감당 안 되는 거", "한푸"]];
      const eun = (x: string) => x + (/[가-힣]$/.test(x) && (x.charCodeAt(x.length - 1) - 0xac00) % 28 > 0 ? "은" : "는"), X: ((c: string) => string)[] = [(c) => `${c} 빼고`, (c) => `${eun(c)} 빼고 알려줘`, (c) => `${c} 제외하고 보여줘`, (c) => `${eun(c)} 제외해줘`, (c) => `${c} 말고`, (c) => `${c} 말고 뭐 있어?`, (c) => `${eun(c)} 빼줘`, (c) => `${c} 뺀 나머지`, (c) => `${eun(c)} 싫어`, (c) => `${eun(c)} 안 돼`, (c) => `${eun(c)} 걸러줘`, (c) => `${c} 빼면 뭐가 남아?`, (c) => `${c} 아닌 것만 보여줘`, (c) => `${eun(c)} 됐고 나머지`, (c) => `${c} 말고 제일 싼 거`, (c) => `${eun(c)} 빼고 새 거래 있어?`];
      const bad: string[] = [], n0 = sent.length;
      let cnt = 0, asked = 0;
      for (const [cs, e2] of [[C0, env], [C1, EB]] as [[string, string][], Env][]) for (const [c, w] of cs) for (const x of X) {
        const t = "관심단지 중에 " + x(c), o = (await ans1(t, e2)).out, g = srt(led(o)), want = !/새 거래/.test(t) ? w : [...w].filter((y) => "한은푸".includes(y)).join("") || "없음";
        cnt++;
        if (g === want) continue;
        if (g === "되물음" && /은마/.test(c) && !/강남이랑/.test(c) && /(제외해|빼)줘$/.test(t)) { asked++; continue; }
        bad.push(`${t} → ${g}(기대 ${want})`);
      }
      eq(`빼는 말 ${cnt}개: 반대로 답한 것`, [bad, asked, sent.length - n0], [[], 10, 0]);
    }
    // 두 조건을 함께: 기대값은 집합 계산. 읽는 법 — '이랑·하고·도'는 둘 다 뺌 · 쉼표는 같은 종류('…거'끼리·지역끼리)거나 이름이 있으면 둘 다, 아니면 앞의 것 안에서 뒤를 뺌 · 같은 단위의 'A 말고 B'는 고쳐 말한 것이라 B
    {
      const ALL = "한은고푸롯", S = (x: string) => [...ALL].filter((y) => x.includes(y)).join("") || "없음", minus = (a: string, ...no: string[]) => S([...a].filter((y) => !no.some((x) => x.includes(y))).join(""));
      const C: [string, string, string][] = [["20억 넘는 거", "은고", "n"], ["20억 이하", "한푸롯", "n"], ["12억 미만", "한푸", "n"], ["강남", "은", "r"], ["광명", "한푸롯", "r"], ["철산동", "한푸롯", "r"], ["신축", "롯", "k"], ["역세권", "은고푸롯", "k"], ["10년 넘은 거", "한은푸", "n"], ["강남역 40분 넘는 데", "한고푸", "n"], ["1500세대 이하", "푸롯", "n"], ["전세가율 40% 넘는 거", "한푸롯", "n"], ["은마", "은", "m"], ["철산한신", "한", "m"], ["새 거래 없는 거", "고", "w"]];
      const bat = (x: string) => /[가-힣]$/.test(x) && (x.charCodeAt(x.length - 1) - 0xac00) % 28 > 0, nomi = (x: string) => /(거|데)$/.test(x), unit = (x: string) => x.match(/\d\s*(억|년|분|세대|%)/)?.[1] ?? "";
      const F: [string, (a: string, b: string) => string][] = [["둘", (a, b) => `${a}${bat(a) ? "이랑" : "랑"} ${b} 빼고 보여줘`], ["둘", (a, b) => `${a}하고 ${b}${bat(b) ? "은" : "는"} 제외하고 보여줘`], ["둘", (a, b) => `${a}도 빼고 ${b}도 빼고`], ["쉼표", (a, b) => `${a}, ${b} 빼고`], ["안", (a, b) => `${a} 빼고 ${b}만 보여줘`], ["말고", (a, b) => `${a} 말고 ${b}`], ["안", (a, b) => `${b} 중에 ${a} 빼고`]];
      const bad: string[] = [], n0 = sent.length;
      let cnt = 0;
      for (const [a, sa, ka] of C) for (const [b, sb, kb] of C) if (a !== b) for (const [k, f] of F) {
        if (kb === "m" && (k === "안" || k === "말고")) continue;
        const xa = ka === "w" ? "고롯" : sa, xb = kb === "w" ? "고롯" : sb, both = k === "둘" || (k === "쉼표" && (ka === "m" || kb === "m" || (nomi(a) && nomi(b)) || (ka === kb && ka !== "n")));
        const w = both ? minus(ALL, xa, xb) : k === "쉼표" ? minus(sa, xb) : k === "말고" && unit(a) && unit(a) === unit(b) && !nomi(a) ? S(sb) : minus(sb, xa), t = "관심단지 중에 " + f(a, b), o = (await ans1(t)).out, g = srt(led(o));
        cnt++;
        if (g !== w) bad.push(`${t} → ${g}(기대 ${w})`);
      }
      eq(`두 조건 ${cnt}개`, [bad, sent.length - n0], [[], 0]);
      // 이어서 뺌: 보던 물음은 그대로 두고 거르기만 함
      const bad2: string[] = [];
      let c2 = 0;
      for (const [p, all] of [["관심단지 보여줘", ALL], ["관심단지 새 거래 있어?", "한은푸"], ["강남역 가까운 관심단지", ALL], ["관심단지 비교해줘", ALL]]) for (const [a, sa, ka] of C) if (ka !== "w") for (const f of [(x: string) => `${x} 빼고`, (x: string) => `${x}${bat(x) ? "은" : "는"} 제외하고 보여줘`, (x: string) => `${x} 말고`, (x: string) => `${x}${bat(x) ? "은" : "는"} 됐고 나머지`]) {
        const left = minus(all, sa), w = /비교/.test(p) && left.length === 1 ? "되물음" : left, o = (await ans1([p, f(a)])).out, g = srt(led(o)); // 비교하던 중 한 곳만 남으면 비교할 단지를 물어봄
        c2++;
        if (g !== w) bad2.push(`${p} → ${f(a)} → ${g}(기대 ${w})`);
      }
      eq(`이어서 뺌 ${c2}개`, [bad2, sent.length - n0], [[], 0]);
    }
    // 보자는지 빼자는지 알 수 없는 말은 물어봄
    for (const [ts, w, ns] of [[["관심단지 중에 강남은 노답"], "강남은 빼고 볼까요?", ["빼고 보기", "강남만 보기"]], [["관심단지 중에 20억 이하는 힘들겠지"], "20억 이하는 빼고 볼까요?", ["빼고 보기", "20억 이하만 보기"]], [["관심단지 보여줘", "은마는 답이 없네"], "은마는 빼고 볼까요?", ["빼고 보기", "은마 보기"]]] as [string[], string, string[]][]) { const o = (await ans1(ts)).out; eq(`되물음 "${ts.join(" → ")}"`, o.k === "txt" ? [o.t, (o.btns ?? []).map((b) => b.t)] : o.k, [w, ns]); }
    eq("되물은 뒤", [srt(led((await ans1(["관심단지 중에 강남은 노답", "응"])).out)), srt(led((await ans1(["관심단지 중에 강남은 노답", "빼줘"])).out)), srt(led((await ans1(["관심단지 중에 강남은 노답", "아니"])).out)), srt(led((await ans1(["관심단지 중에 강남은 비싸?"])).out))], ["한고푸롯", "한고푸롯", "은", "은"]);
    eq("집값이 아닌 숫자", await Promise.all(["평당 5천 이하", "갭 3억 이하", "관리비 싼 데", "월세 100 이하"].map(async (t) => { const o = (await ans1("관심단지 중에 " + t)).out; return o.k === "txt" ? o.info : o.k; })), ["평당", "갭", "관리비", "월세"].map((x) => [`${x} 조건은 앱 자료로 못 찾아요`]));
    // 담겨 있는지 물음
    eq("담겨 있는지", await Promise.all(["관심단지에 철산한신 있어?", "은마 관심단지야?", "관심단지에 파크리오 있어?", "관심단지에 헬리오시티 있어?"].map(async (t) => { const o = (await ans1(t)).out; return o.k === "txt" ? o.t : o.k; })), ["네, 철산한신은 관심단지에 있어요.", "네, 은마는 관심단지에 있어요.", "파크리오는 관심단지에 없어요.", "헬리오시티는 관심단지에 없어요."]);
    // 순서까지
    for (const [t, w] of [["관심단지 중에 신축 말고 구축", "은한푸고"], ["관심단지 중에 안 비싼 거", "한푸롯고은"], ["관심단지 중에 비싸지 않은 거", "한푸롯고은"], ["관심단지 중에 오래되지 않은 거", "롯고푸한은"], ["관심단지 중에 비싼 거 말고 싼 거", "한푸롯고은"], ["관심단지 중에 강남 빼고 제일 비싼 거", "고롯푸한"], ["관심단지 중에 10년 넘은 거", "푸한은"], ["관심단지 중에 강남역 40분 넘는 데", "한푸고"]] as [string, string][]) eq(`순서 "${t}"`, led((await ans1(t)).out), w);
    // 이어서 한 말
    const LV = L0, GP = { ...L0, goal: { k: "fav", q: { k: "cmp" } } } as Dlg;
    for (const [ts, w, d] of [[["강남은 빼고"], "한고푸롯"], [["강남 말고"], "한고푸롯"], [["신축 말고"], "한은고푸"], [["은마는 빼고"], "한고푸롯"], [["10년 이내만"], "고롯"], [["20억 넘는 거 빼고"], "한푸롯"], [["강남은 빼고", "제일 비싼 건?"], "고롯푸한"], [["은마 빼고 보여줘", "제일 비싼 건?"], "고롯푸한"], [["10년 이내만", "제일 싼 건?"], "롯고"], [["10년 이내만", "전체 보여줘"], "한은고푸롯"], [["은마 빼고 보여줘", "전체 보여줘"], "한은고푸롯"], [["강남은 빼고", "비교해줘"], "한고푸롯"], [["은마 빼고 보여줘", "철산한신도 빼고"], "고푸롯"], [["은마는 빼고"], "한고푸롯", GP], [["은마 빼줘"], "한고푸롯", GP], [["은마랑 철산한신은 빼줘"], "고푸롯", GP]] as [string[], string, Dlg?][]) { const x = led((await ans1(ts, env, d ?? LV)).out); eq(`이어서 "${ts.join(" → ")}"`, w === srt(w) ? srt(x) : x, w); }
    // 글: 무엇을 뺐는지 한 줄로
    const tl = async (t: string | string[], e: Env = env) => { const o = (await ans1(t, e)).out; return o.k === "ask" ? [o.v.t, ...(o.v.info?.length ? [o.v.info] : []), ...(o.v.p ? [o.v.p] : [])] : o.k === "txt" ? [o.t, (o.btns ?? []).map((b) => b.t)] : o.k === "cmp" ? ["비교", o.info] : [o.k]; };
    eq("글: 빼는 말", [await tl("관심단지 중에 강남 아닌 거"), await tl("관심단지 은마랑 철산한신 빼고 보여줘"), await tl("관심단지 중에 수도권 아닌 거"), await tl("관심단지 강남 빼고 제일 싼 거"), await tl("관심단지 강남 빼고 비교해줘"), await tl("관심단지 중에 부산 빼고")], [["관심단지 4곳", ["강남구는 빼고 봤어요"]], ["관심단지 3곳", ["은마·철산한신은 빼고 봤어요"]], ["빼고 나면 남는 관심단지가 없어요", ["수도권은 빼고 봤어요"]], ["84㎡형 대표가가 낮은 순이에요", ["강남구는 빼고 봤어요"]], ["비교", ["강남구는 빼고 봤어요"]], ["관심단지 5곳", ["부산은 빼고 봤어요"]]]);
    eq("글: 조건", [await tl("관심단지 중에 10년 넘은 거"), await tl("관심단지 중에 신축 말고"), await tl("관심단지 중에 1500세대 이하"), await tl("관심단지 중에 역세권"), await tl("관심단지 중에 전세가율 40% 이상"), await tl("관심단지 중에 3년 이내"), await tl("관심단지 중에 광명인데 신축 아닌 거"), await tl("관심단지 중에 신축이면서 역세권"), await tl("관심단지 중에 10년 이내인 데서 제일 싼 거")], [["10년 넘은 관심단지 3곳"], ["5년 넘은 관심단지 4곳"], ["1,500세대 이하인 관심단지 2곳"], ["역에서 500m 안에 있는 관심단지 4곳"], ["전세가율 40% 이상인 관심단지 3곳"], ["3년 이하인 관심단지가 없어요", ["가장 가까운 곳은 철산역롯데캐슬&SKVIEW클래스티지(5년차)예요"]], ["광명시 5년 넘은 관심단지 2곳"], ["5년 이하 · 역에서 500m 안에 있는 관심단지 1곳"], ["84㎡형 대표가가 낮은 순이에요", ["10년 이하인 곳만 봤어요"]]]);
    eq("글: 넘는 쪽", [await tl("관심단지 중에 예산 넘는 거", EB), await tl("관심단지 중에 강남역 40분 넘는 데"), await tl("관심단지 중에 강남역 60분 넘는 데"), await tl("관심단지 중에 새 거래 없는 단지")], [["최대 집값 13.3억(규제지역)을 넘는 관심단지 3곳"], ["강남역 40분 넘는 관심단지 3곳"], ["강남역 60분 넘는 관심단지가 없어요", ["가장 먼 곳은 고덕그라시움, 약 52분이에요"]], [`${new Date().getFullYear() === 2026 ? "" : "26."}12.10 뒤로 새 거래가 없는 관심단지 1곳`]]);
    eq("글: 되물음", [await tl("관심단지 중에 구축 빼고"), await tl("관심단지 중에 비싼 거 빼고"), await tl("관심단지 중에 제일 비싼 거 빼고"), await tl("관심단지 84 말고"), await tl("관심단지 중에 이상한 거 빼고"), await tl("관심단지 중에 재건축 빼고")], [["몇 년 넘은 곳을 뺄까요?", ["10년", "20년", "30년"]], ["얼마 넘는 곳을 뺄까요?", ["10억", "15억", "20억"]], ["뺄 단지 이름을 말해 주세요.", ["전체 보기"]], ["어느 면적으로 볼까요?", ["59㎡", "84㎡", "대형"]], ["무엇을 뺄지 모르겠어요. 단지 이름이나 지역, 가격으로 말해 주세요.", ["전체 보기"]], ["재건축 조건은 앱 자료로 못 찾아요.", ["전체 보기"]]]);
    eq("되물은 것에 답함", [srt(led((await ans1(["관심단지 중에 구축 빼고", "20년"])).out)), srt(led((await ans1(["관심단지 중에 비싼 거 빼고", "20억"])).out)), srt(led((await ans1(["관심단지 중에 제일 비싼 거 빼고", "은마"])).out)), srt(led((await ans1(["관심단지 중에 이상한 거 빼고", "강남"])).out)), (await ans1(["관심단지 중에 구축 빼고", "됐어"])).out.k === "txt"], ["고푸롯", "한푸롯", "한고푸롯", "한고푸롯", true]);
    { const s = await ans1("관심단지 중에 구축 빼고"), b = s.out.k === "txt" ? s.out.btns![1] : null; eq("되물은 버튼", b && "say" in b ? srt(led((await go(say(s.d, b.say, env), fakes)).out)) : null, "고푸롯"); }
    { const nh = { ...fakes, aptFacts: async (as: AptRef[]) => ({ ...G2, fs: G2.fs.map((f) => (f.i === GD.i ? { ...f, age: null } : f)).filter((f) => as.some((a) => a.i === f.i)) }) }, s = await go(talk(["관심단지 중에 10년 넘은 거 빼고"]), nh); eq("연차를 모르는 곳", [led(s.out), s.out.k === "ask" && s.out.v.note], ["롯", "고덕그라시움은 연차 자료가 없어 뺐어요"]); }
    // 관심단지 1곳에서 비교: 다른 단지를 물어봄
    { const F1: Env = { ...env, fav: FV5.slice(0, 1) }, f1 = { favFacts: async () => ff(FC.slice(0, 1)) }, s = await go(talk(["관심단지 비교해줘"], F1), f1, F1), y = say(s.d, "광명푸르지오", F1), z = say(s.d, "됐어", F1); eq("1곳이면 비교할 단지를 물어봄", [s.out.k === "txt" && [s.out.t, (s.out.btns ?? []).map((b) => b.t)], sig(y.out, y.d), z.out.k === "txt" && z.out.t], [["관심단지가 철산한신 1곳이에요. 어느 단지와 비교할까요?", ["단지 검색"]], "비교 철산한신|광명푸르지오", "네, 그만할게요. 또 궁금하면 말해 주세요."]); }
  }

  // ── 9. 외부로 나가는 글 ──
  for (const t of ["관심단지 중에 GTX 가까운 거", "관심단지 청약 넣어도 돼?", "관심단지 전세 계약해도 될까", "관심단지 보증보험 되나", "관심단지 근처 분양 예정 있어?", "관심단지 디딤돌 돼?", "관심단지 청약 가점 낮은 데", "찜한 단지 특공 자격 뭐야", "관심단지 전세사기 많은 동네야?", "관심단지 깡통전세인 곳 알려줘", "관심단지 은마 전세 위험한 동네래", "담아둔 단지 보금자리론 조건이랑 분위기 알려줘", "관심단지 GTX 언제 뚫려 시끄러워?"]) { const k = sent.length; talk([t]); talk(["관심단지 보여줘", t]); eq(`다른 이야기가 섞여도 앱 안에서 "${t}"`, sent.length - k, 0); }
  const more = ["관심단지 조용한 데 있어?", "관심단지 이름이 뭐였지", "찜해둔 데 중에 애 키우기 좋은 곳", "담아둔 아파트 분위기 어때", "관심단지 사진 보여줘", "내가 저장한 단지 중에 반려동물 되는 데", "관심단지 옆에 공원 있어?", "관심단지 메모 보여줘", "관심목록 정리해줘", "관심단지 알림 켜줘", "우리 엄마 관심단지", "관심단지 은마 재건축 언제 돼?", "관심단지 엑셀로 뽑아줘", "즐겨찾기한 데 좀 봐줘", "관심단지 철산한신 은마 고덕그라시움 광명푸르지오 전부 다 자세하게 설명해줘"];
  for (const t of more) { const k = sent.length, s = talk([t]); eq(`못 알아들어도 앱 안에서 "${t}"`, [sent.length - k, s.out.k !== "ai" && s.out.k !== "find"], [0, true]); }
  for (const t of ["그중에 조용한 데는?", "거기 분위기 어때", "층간소음 어때", "아무거나 하나 골라봐", "뭐가 좋을까", "애 키우기 좋은 데는?"]) { const k = sent.length; nx(t); eq(`이어서 한 말도 안 나감 "${t}"`, sent.length - k, 0); }
  for (const ts of [["관심단지 중에 GTX 가까운 거", "그중에 조용한 데는?"], ["관심단지 오를까?", "그중에 조용한 데는?"], ["관심단지 알림 켜줘", "거기 분위기 어때"], ["관심단지에 담아줘", "음 뭐였더라 그거", "취소"], ["관심단지에 담아줘", "아 그 뭐지", "몰라"], ["관심단지 근처 신축 찾아줘", "음 그 뭐더라", "취소"], ["관심단지 중에 구축 빼고", "그냥 조용한 데"], ["은마 빼줘", "글쎄 잘 모르겠네"]]) { const k = sent.length; talk(ts); eq(`되묻거나 안내한 뒤에도 안 나감 "${ts.join(" → ")}"`, sent.length - k, 0); }
  { const tg = (ts: string[]) => { const s = talk(ts); return s.out.k === "txt" ? [s.out.t, (s.out.btns ?? []).map((b) => b.t)] : sig(s.out, s.d); };
    eq("GTX는 거리를 모른다고 함", tg(["관심단지 중에 GTX 가까운 거"]), ["GTX까지 거리는 아직 계산하지 않아요. 노선은 지도에서 볼 수 있어요.", ["개발계획 켜기"]]);
    eq("이름을 못 알아들으면 다시 물어봄", [tg(["관심단지에 담아줘", "음 뭐였더라 그거"])[0], tg(["관심단지에 담아줘", "음 뭐였더라 그거", "취소"])[0], tg(["관심단지에 담아줘", "음 뭐였더라 그거", "파크리오"])], ["어느 단지를 담을까요? 이름을 말해 주세요.", "네, 그만할게요. 또 궁금하면 말해 주세요.", "관심 put 파크리오"]);
    eq("뭐 사는 게 좋냐는 말도 답하지 않음", run("관심단지 중에 뭐 사는 게 좋아?"), "안내 말,말,말,말"); eq("그 글", tg(["관심단지 중에 뭐 사는 게 좋아?"])[0], "어디가 낫다거나 오를지는 답하지 않아요. 무엇을 볼까요?"); }
  eq("요즘 거래가 있었는지는 새 거래로", [run("내가 찜한 단지들 요즘 거래 좀 있었어?"), run("관심단지 이번 달 거래")], ["관심 news", "관심 last"]);
  eq("외부로 나간 글", [sent, net], [[], 0]);

  console.log(bad ? `\n실패 ${bad} / ${n}` : `\n모두 통과 (${n})`);
  if (bad) (globalThis as { process?: { exit(c: number): void } }).process?.exit(1);
});
