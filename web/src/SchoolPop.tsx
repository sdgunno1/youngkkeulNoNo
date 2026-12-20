// 학교 진학 실적 말풍선(지도 위 Leaflet 팝업 안)
// 기존 코드가 빈 div를 만들어 "yn:schpop" 신호로 넘기면, 그 div에 React를 곧바로(flushSync) 그린 뒤 팝업을 연다
// — 팝업 크기를 열 때 재므로 내용이 먼저 그려져 있어야 한다
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";

export interface School { nm: string; lv: "e" | "m" | "h"; ty: string; sp: string; cr: number[] | null; yr: string | number }

const pc = (x: number, g: number) => (g ? ((x / g) * 100).toFixed(1) + "%" : "-");
function Row({ t, x, g, c }: { t: string; x: number; g: number; c: string }) {
  return (
    <div className="crw">
      <span>{t}</span>
      <b style={{ ["--w" as string]: `${g ? Math.min(100, (x / g) * 100) : 0}%`, ["--c" as string]: c }}><i /></b>
      <em>{x.toLocaleString()}명 · {pc(x, g)}</em>
    </div>
  );
}

export function SchoolPop({ s }: { s: School }) {
  const fd = s.ty === "사" ? "사립" : s.ty === "국" ? "국립" : "공립", cr = s.cr;
  let b;
  if (cr && s.lv === "m") {
    const [g, sci, fl, ja, ge, tk, art, mei, jg] = cr, top = sci + fl + ja;
    b = (
      <>
        <div className="crh">졸업 {g.toLocaleString()}명 · <b>과학고·외고·국제고·자사고 {pc(top, g)}</b></div>
        <Row t="과학고" x={sci} g={g} c="#e8590c" /><Row t="외고·국제고" x={fl} g={g} c="#f08c00" /><Row t="자사고" x={ja} g={g} c="#d6336c" />
        <Row t="일반고" x={ge} g={g} c="#4c6ef5" /><Row t="특성화고" x={tk} g={g} c="#868e96" />
        {art + mei + jg ? <Row t="예·체·마이스터·자공고" x={art + mei + jg} g={g} c="#adb5bd" /> : null}
      </>
    );
  } else if (cr && s.lv === "h") {
    const [g, u4, u2, ab, job] = cr;
    b = (
      <>
        <div className="crh">졸업 {g.toLocaleString()}명 · <b>4년제 대학 {pc(u4, g)}</b></div>
        <Row t="4년제 대학" x={u4} g={g} c="#4c6ef5" /><Row t="전문대학" x={u2} g={g} c="#15aabf" />
        <Row t="국외 진학" x={ab} g={g} c="#7048e8" /><Row t="취업" x={job} g={g} c="#868e96" />
        <div className="crn">나머지는 '기타'(재수·진로 미정 등)로 공시돼요.</div>
      </>
    );
  } else b = <div className="crn">{s.lv === "e" ? "초등학교는 진학 실적 공시가 없어요." : "이 학교의 졸업생 진로 공시를 찾지 못했어요."}</div>;
  return (
    <>
      <div className="crt">{s.nm} <small>{fd}{s.sp ? " · " + s.sp : ""}</small></div>
      {b}
      <div className="crs">출처: 교육부 학교알리미 {s.yr}년 공시(졸업생 진로 현황)</div>
    </>
  );
}

let root: Root | null = null;
/** 신호를 받아 팝업 div에 그린다. 지난 팝업의 React는 정리 */
export function listenSchoolPop() {
  const on = (e: Event) => {
    const { el, d } = (e as CustomEvent<{ el: HTMLElement; d: School }>).detail;
    // 지난 팝업은 사라지는 동안(페이드) 내용이 보여야 하므로 조금 뒤에 정리
    const old = root;
    if (old) setTimeout(() => old.unmount(), 600);
    root = createRoot(el);
    flushSync(() => root!.render(<SchoolPop s={d} />));
  };
  addEventListener("yn:schpop", on);
  return () => removeEventListener("yn:schpop", on);
}
