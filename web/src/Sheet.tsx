// 시트 내용(#sbody 안). 기존 코드가 show(html) 또는 showR(종류, 값)을 부르면 곧바로(flushSync) 그린다
// — 기존 코드가 그린 직후 안쪽 입력칸(#workq 등)을 찾기도 해서 동기로 그린다
import { createPortal, flushSync } from "react-dom";
import { useEffect, useState } from "react";
import { AptSheet, type Apt } from "./AptSheet";
import { BudgetSheet } from "./BudgetSheet";
import { FindSheet, type FindRes } from "./FindSheet";
import { RankSheet } from "./RankSheet";
import type { RankPre } from "./rankCore";
import { FavSheet, CmpSheet, type FavItem, type Cmp } from "./FavSheet";
import { AdminSheet, BlogSheet, IdeaSheet, InfoSheet } from "./InfoSheets";
import { JobSheet, LayerSheet, LeafSheet, type Job, type Lay, type Leaf } from "./LeafSheets";
import { AplListSheet, AplSheet, RailSheet, TownSheet, type Apl, type AplList, type Rail, type Town } from "./MapSheets";

type Content = {
  html?: string; apt?: Apt; bud?: true; fav?: FavItem[]; cmp?: Cmp; blog?: true; info?: true; idea?: true; adm?: true;
  find?: { last: FindRes | null }; rank?: { from?: string; pre?: RankPre }; town?: Town; leaf?: Leaf; job?: Job; lay?: Lay; rail?: Rail; aplList?: AplList; apl?: Apl;
};

export function Sheet() {
  const [c, setC] = useState<{ d: Content; n: number }>({ d: {}, n: 0 });
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Content>).detail;
      flushSync(() => setC((o) => ({ d, n: o.n + 1 })));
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
    : d.lay ? <LayerSheet key={c.n} d={d.lay} />
    : d.town ? <TownSheet key={c.n} d={d.town} />
    : d.rail ? <RailSheet key={c.n} r={d.rail} />
    : d.aplList ? <AplListSheet key={c.n} d={d.aplList} />
    : d.apl ? <AplSheet key={c.n} a={d.apl} />
    : <div key={c.n} style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: d.html ?? "" }} />;
  return createPortal(body, host);
}
