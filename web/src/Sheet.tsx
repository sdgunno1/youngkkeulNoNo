// 시트 내용(#sbody 안). 기존 코드가 show(html) 또는 showR(종류, 값)을 부르면 곧바로(flushSync) 그린다
// — 기존 코드가 그린 직후 안쪽 입력칸(#workq 등)을 찾기도 해서 동기로 그린다
// 목록에서 들어온 화면이면 맨 위에 '‹ 추천 목록' 같은 뒤로 막대를 붙인다(지도 코드 showR이 _b로 글자·칸 수를 줌).
// 누르면 브라우저 기록으로 돌아가므로(history.go) 휴대폰 뒤로 가기·앞으로 버튼과 같은 길을 쓴다
import { createPortal, flushSync } from "react-dom";
import { useEffect, useState } from "react";
import { call, sheetMem } from "./bridge";
import { AptSheet, type Apt } from "./AptSheet";
import { BudgetSheet } from "./BudgetSheet";
import { FindSheet, type FindRes } from "./FindSheet";
import { RankSheet } from "./RankSheet";
import type { RankPre } from "./rankCore";
import { FavSheet, CmpSheet, type FavItem, type Cmp } from "./FavSheet";
import { AdminSheet, BlogSheet, IdeaSheet, InfoSheet } from "./InfoSheets";
import { JobSheet, LeafSheet, NtSheet, type Job, type Leaf, type NtD } from "./LeafSheets";
import { AplListSheet, AplSheet, RailSheet, TownSheet, type Apl, type AplList, type Rail, type Town } from "./MapSheets";

/** 뒤로 막대: t 돌아갈 화면 이름, n 기록 칸 수(목록에서 상세를 여러 개 옮겨 다녔으면 그만큼 한 번에) */
export interface BackTo { t: string; n: number }
type Content = {
  html?: string; apt?: Apt; bud?: true; fav?: FavItem[]; cmp?: Cmp; blog?: true; info?: true; idea?: true; adm?: true;
  find?: { last: FindRes | null }; rank?: { from?: string; pre?: RankPre }; town?: Town; leaf?: Leaf; job?: Job; nt?: NtD; rail?: Rail; aplList?: AplList; apl?: Apl;
  /** 뒤로 가기로 되살릴 화면 값(useNavState) · 뒤로 막대 */
  _m?: Record<string, unknown> | null; _b?: BackTo | null;
};

const Chev = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
);
function BackBar({ b }: { b: BackTo }) {
  return (
    <div className="sback">
      <button onClick={() => call("navBackN", b.n)} aria-label={`뒤로: ${b.t}`}><Chev /><span>{b.t}</span></button>
    </div>
  );
}

export function Sheet() {
  const [c, setC] = useState<{ d: Content; n: number }>({ d: {}, n: 0 });
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Content>).detail;
      // 새 화면: 기억 값을 비우고, 뒤로 가기로 온 화면이면 그때 값을 처음 그릴 때 쓰게 둠
      sheetMem.cur = {};
      sheetMem.back = d._m ?? null;
      try { flushSync(() => setC((o) => ({ d, n: o.n + 1 }))); } finally { sheetMem.back = null; }
    };
    addEventListener("yn:sheet", on);
    return () => removeEventListener("yn:sheet", on);
  }, []);
  const host = document.getElementById("sbody");
  if (!host) return null;
  const d = c.d;
  // 단지 상세는 같은 부품을 이어 쓰고(펼친 내역 유지), 나머지 화면은 열 때마다 새로 그린다(예전 동작과 같음)
  const body = d.apt ? <AptSheet a={d.apt} />
    : d.bud ? <BudgetSheet key={c.n} />
    : d.find ? <FindSheet key={c.n} d={d.find} />
    : d.rank ? <RankSheet key={c.n} d={d.rank} />
    : d.fav ? <FavSheet key={c.n} list={d.fav} />
    : d.cmp ? <CmpSheet key={c.n} d={d.cmp} />
    : d.blog ? <BlogSheet key={c.n} />
    : d.info ? <InfoSheet key={c.n} />
    : d.idea ? <IdeaSheet key={c.n} />
    : d.adm ? <AdminSheet key={c.n} />
    : d.leaf ? <LeafSheet key={c.n} d={d.leaf} />
    : d.job ? <JobSheet key={c.n} d={d.job} />
    : d.nt ? <NtSheet key={c.n} d={d.nt} />
    : d.town ? <TownSheet key={c.n} d={d.town} />
    : d.rail ? <RailSheet key={c.n} r={d.rail} />
    : d.aplList ? <AplListSheet key={c.n} d={d.aplList} />
    : d.apl ? <AplSheet key={c.n} a={d.apl} />
    : <div key={c.n} style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: d.html ?? "" }} />;
  return createPortal(<>{d._b ? <BackBar b={d._b} /> : null}{body}</>, host);
}
