// 지도 오른쪽 버튼(레이어·내 위치·급지 흐름·매물 숨김)과 펼침 판
// - 필터 판: 검색칸 오른쪽 버튼(SearchBox)이 연다(pop "filter")
// - 레이어 판: 오른쪽 '레이어' 버튼이 연다. 안에서 지도(색깔 기준)·주변·정책·숨김을 나눠 봄(pop "map"·"near"·"policy"·"hide")
// 화면 배치 CSS(#sheet.full~.fab 등)가 형제 관계를 쓰므로 #app 안에 portal로 붙인다
import { createPortal } from "react-dom";
import { useState, type ReactNode } from "react";
import { call, useYN, usePop, type Pair, type YN } from "./bridge";
import { Icon } from "./viz";
import { useFlowOn } from "./FlowHost";
import { flowToggle } from "./map/flowMode";
import { mapSize } from "./map/state";

/** 레이어 판 안의 나눔 */
const LTABS: Pair[] = [["map", "지도"], ["near", "주변"], ["policy", "정책"], ["hide", "숨김"]];
const LAYS: [string, string, string][] = [
  ["price", "시세", "실거래 중위가"], ["grade", "급지", "1급지 = 강남 3구·용산"], ["job", "일자리", "일자리 자족도"], ["edu", "학군", "천 명당 학원"],
  ["green", "녹지", "녹지 비율"], ["life", "생활시설", "10만 명당 문화시설"], ["inc", "주민소득", "주민 평균 급여"],
];
/** 배경지도 종류(app.ts setBase) */
const BASE: Pair[] = [["vw", "기본"], ["osm", "새 도로"], ["sat", "위성"]];
export const isLay = (k: string | null) => !!k && LTABS.some(([v]) => v === k);

function Seg({ items, cur, on }: { items: Pair[]; cur: string; on: (v: string) => void }) {
  return (
    <div className="seg">
      {items.map(([v, t]) => (
        <button key={v} className={v === cur ? "on" : ""} onClick={() => on(v)}>{t}</button>
      ))}
    </div>
  );
}
function Opt({ on, tip, children, onClick }: { on: boolean; tip?: string; children: ReactNode; onClick: () => void }) {
  return <div className={`opt ${on ? "on" : ""}`} title={tip ?? ""} onClick={onClick}>{children}</div>;
}

export function active(S: any): Record<string, boolean> {
  return {
    map: S.layer !== "price",
    filter: S.lead || S.size !== "84" || S.age !== "0" || S.nmin > 0 || S.hh > 0 || S.cm > 0 || S.fit || S.pmin > 0 || S.pmax < 40,
    near: S.poi.size > 0 || S.zone || S.aca || S.apl || S.sub || S.job || S.near.e || S.near.m || S.near.h,
    policy: S.pol.reg || S.pol.per || S.dev,
    hide: Object.values(S.hide).some(Boolean),
  };
}

function PriceRange({ yn }: { yn: YN }) {
  const S = yn.S;
  const [, setT] = useState(0);
  const set = (which: 0 | 1, v: number) => {
    let a = which === 0 ? v : S.pmin, b = which === 1 ? v : S.pmax;
    if (a > b) { if (which === 0) a = b; else b = a; }
    S.pmin = a; S.pmax = b; setT((x) => x + 1);
  };
  const done = () => { call("redraw"); call("railState"); };
  return (
    <>
      <h5>최근 실거래가 <em>{yn.prTxt()}</em></h5>
      <div className="dual">
        <div className="tr"><i style={{ left: `${(S.pmin / 40) * 100}%`, right: `${100 - (S.pmax / 40) * 100}%` }} /></div>
        <input type="range" min={0} max={40} step={0.5} value={S.pmin} onChange={(e) => set(0, +e.target.value)} onPointerUp={done} onKeyUp={done} onTouchEnd={done} />
        <input type="range" min={0} max={40} step={0.5} value={S.pmax} onChange={(e) => set(1, +e.target.value)} onPointerUp={done} onKeyUp={done} onTouchEnd={done} />
      </div>
      <div className="seg" style={{ justifyContent: "space-between", fontSize: 11, color: "#9ca3af" }}>
        <span>0</span><span>10억</span><span>20억</span><span>30억</span><span>최대</span>
      </div>
    </>
  );
}

function Panel({ k, yn }: { k: string; yn: YN }) {
  const S = yn.S, n = S.near, p = S.pol, hd = S.hide;
  if (k === "filter")
    return (
      <>
        <button className="findp rkp1" onClick={() => call("rankSheet", "top")}>내 조건으로 찾기 <small>예산·출퇴근·학군으로 순위</small></button>
        <h5>동네 1위 <em>같은 동 ㎡당 실거래가 1위</em></h5><Seg items={[["0", "전체"], ["1", "동네 1위만"]]} cur={S.lead ? "1" : "0"} on={(v) => call("fLead", v)} />
        <h5>면적</h5><Seg items={yn.SIZES} cur={mapSize(S)} on={(v) => call("fSize", v)} />
        <PriceRange yn={yn} />
        <h5>입주</h5><Seg items={yn.AGES} cur={S.age} on={(v) => call("fAge", v)} />
        <h5>세대수</h5><Seg items={[["0", "전체"], ["300", "300+"], ["500", "500+"], ["1000", "1,000+"]]} cur={String(S.hh)} on={(v) => call("fHH", v)} />
        {S.work && (<><h5>출퇴근 <em>{S.work.n.slice(0, 10)}</em></h5>
          <Seg items={[["0", "전체"], ["30", "30분"], ["45", "45분"], ["60", "60분 이내"]]} cur={String(S.cm)} on={(v) => call("fCM", v)} /></>)}
        {S.bon && (<><h5>내 예산</h5><Seg items={[["0", "전체"], ["1", "예산 안만"]]} cur={S.fit ? "1" : "0"} on={(v) => call("fFit", v)} /></>)}
        <button className="findp" onClick={() => call("findSheet")}>조건 겹쳐 찾기(목록으로)</button>
        <div className="pfoot"><button onClick={() => call("fReset")}>초기화</button><button onClick={() => call("closePop")}>닫기</button></div>
      </>
    );
  if (k === "map")
    return (
      <>
        <div className="lcap">지도 종류</div>
        <div className="bseg"><Seg items={BASE} cur={S.base} on={(v) => call("setBase", v)} /></div>
        <div className="lcap">구·시 색깔 기준 <small>(확대 전)</small></div>
        {LAYS.map(([v, t, sub]) => (
          <Opt key={v} on={S.layer === v} tip={sub} onClick={() => call("setLayer", v)}><span>{t}<small className="osub">{sub}</small></span></Opt>
        ))}
        <div className="lcap">매물 <small>공식 공개 API가 없어 단지 화면에서 검색으로 연결</small></div>
      </>
    );
  if (k === "near")
    return (
      <>
        <Opt on={S.sub} onClick={() => call("tg", "sub")}>지하철</Opt>
        <Opt on={S.job} onClick={() => call("tg", "job")}>큰 회사</Opt>
        <Opt on={n.e} tip={`한국교육시설안전원 ${yn.SCH_DT}`} onClick={() => call("tn", "e")}>초등학교 · 통학구역</Opt>
        <Opt on={n.m} onClick={() => call("tn", "m")}>중학교</Opt>
        <Opt on={n.h} onClick={() => call("tn", "h")}>고등학교</Opt>
        <Opt on={S.aca} tip="소상공인시장진흥공단 상가정보, 입시·교과학원 밀집 영역" onClick={() => call("tAca")}>학원가</Opt>
        <Opt on={S.zone} tip="국토부 용도지역 중 상업지역, 확대(14단계~) 시 표시" onClick={() => call("tZone")}>상권(상업지역)</Opt>
        <Opt on={S.apl} tip="청약홈 분양정보, 최근 180일 공고" onClick={() => call("tApl")}>청약·분양</Opt>
        <h5 style={{ margin: "8px 4px 2px" }}>생활시설 <small style={{ fontWeight: 400, color: "#9ca3af" }}>크게 확대 시</small></h5>
        {["cv", "mt", "cf", "ph", "hp"].map((c) => (
          <Opt key={c} on={S.poi.has(c)} tip="소상공인시장진흥공단 상가(상권)정보" onClick={() => call("tPoi", c)}>
            <span><i className={`optsw ${c}`} />{c === "hp" ? "병원·소아과" : yn.PC[c][1]}</span>
          </Opt>
        ))}
      </>
    );
  if (k === "policy")
    return (
      <>
        <Opt on={p.reg} tip="투기과열지구·조정대상지역, __REGASOF__ 국토부 발표 기준" onClick={() => call("tp", "reg")}>규제지역</Opt>
        <Opt on={S.dev} onClick={() => { call("setDev", !S.dev); call("openPop", "policy"); }}>개발호재</Opt>
        <Opt on={p.per} tip="아파트 토지거래허가구역, 국토교통부·경기도 발표 기준" onClick={() => call("tp", "per")}>토지거래허가</Opt>
        {p.per && <div className="opnote">청록 점선 안의 아파트는 계약 전에 시·군·구청 허가를 받아야 해요. 단지를 누르면 기간이 나와요.</div>}
        <div className="opt dis">정비구역 <small>준비 중</small></div>
      </>
    );
  return (
    <>
      <Opt on={hd.out} onClick={() => call("th", "out")}>예산 초과</Opt>
      <Opt on={hd.old} onClick={() => call("th", "old")}>30년 넘은 단지</Opt>
      <Opt on={hd.few} onClick={() => call("th", "few")}>거래 3건 미만</Opt>
      <Opt on={hd.ap} onClick={() => call("th", "ap")}>위치 근사 단지</Opt>
      <Opt on={hd.all} onClick={() => call("th", "all")}>매물 모두</Opt>
    </>
  );
}

export function RightMenu() {
  const yn = useYN();
  const open = usePop();
  const flow = useFlowOn();
  const host = document.getElementById("app");
  if (!host) return null;
  const act = yn ? active(yn.S) : {}, hidA = !!yn?.S.hide.all;
  const lay = isLay(open), layAct = LTABS.some(([k]) => act[k]);
  return createPortal(
    <>
      <div className="fab" id="fab">
        <button id="bLayer" className={[lay && "open", layAct && "act"].filter(Boolean).join(" ")} aria-expanded={lay}
          onClick={() => (lay ? call("closePop") : call("openPop", "map"))}><b><Icon n="layer" s={19} /></b>레이어</button>
        <button id="bMe" onClick={() => call("goMe", false)}><b><Icon n="pin" s={19} /></b>내 위치</button>
        <button id="bFlow" className={flow ? "open" : ""} aria-pressed={flow} onClick={flowToggle}><b><Icon n="hex" s={19} /></b>급지 흐름</button>
        <button id="bHide" className={hidA ? "open" : ""} aria-pressed={hidA} title={hidA ? "매물 다시 보기" : "매물 가격표를 숨기고 지도만 보기"} onClick={() => call("hideApts")}><b><Icon n={hidA ? "eye" : "eyeoff"} s={19} /></b>{hidA ? "매물 보기" : "매물 숨김"}</button>
      </div>
      <div className={open ? `pop show${open === "filter" ? "" : " menu lay"}` : "pop"} id="pop">
        {open && yn && (open === "filter" ? <Panel k="filter" yn={yn} /> : (
          <>
            <div className="lhd"><b>레이어</b><button onClick={() => call("closePop")} aria-label="닫기">✕</button></div>
            <div className="seg ltab">
              {LTABS.map(([v, t]) => (
                <button key={v} className={[v === open && "on", act[v] && "act"].filter(Boolean).join(" ")} onClick={() => call("openPop", v)}>{t}</button>
              ))}
            </div>
            <Panel k={open} yn={yn} />
          </>
        ))}
      </div>
    </>,
    host,
  );
}
