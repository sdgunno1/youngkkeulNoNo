// 내 청약 정보: 한 번 적으면 이 기기(localStorage "ynApl")에만 저장하고, 가점·특별공급 가능성·'내게 맞는 공고' 판정에 쓴다
// 계산은 map/apl.ts(순수 함수). 서버로 보내지 않는다
import { useState } from "react";
import { HBar, More } from "./viz";
import { ME0, score, specials, SIDOS, SP_IDX, INC, type AplMe, type Sp, type St } from "./map/apl";

const KEY = "ynApl";
export function loadMe(): AplMe {
  try { return { ...ME0, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...ME0 }; }
}
/** 내 청약 정보 상태(바꾸면 바로 저장) */
export function useAplMe(): [AplMe, (p: Partial<AplMe>) => void] {
  const [m, setM] = useState<AplMe>(loadMe);
  const set = (p: Partial<AplMe>) => setM((o) => {
    const n = { ...o, ...p };
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* 저장 못 해도 화면은 동작 */ }
    return n;
  });
  return [m, set];
}

const ST: Record<St, [string, string]> = { ok: ["가능성 있음", "in"], chk: ["조건 확인 필요", "near"], no: ["해당 없음", "na"] };
export const StTag = ({ s }: { s: St }) => <span className={`tag st-${s}`}>{ST[s][0]}</span>;
export const DISC = "참고용 추정 · 자격·순위는 모집공고문과 청약홈에서 확인하세요 · 당첨 보장 아님";

/** 숫자 칸(빈칸 허용) */
function N({ label, v, step = 1, on, sub }: { label: string; v: number; step?: number; on: (n: number) => void; sub?: string }) {
  const [t, setT] = useState(v ? String(v) : "");
  return (
    <label><span>{label}{sub && <small className="lsub">{sub}</small>}</span>
      <input type="number" min={0} step={step} value={t} placeholder="0" onChange={(e) => { setT(e.target.value); on(Math.max(0, +e.target.value || 0)); }} />
    </label>
  );
}
const Sw = ({ label, v, on, sub }: { label: string; v: boolean; on: (b: boolean) => void; sub?: string }) => (
  <label><span>{label}{sub && <small className="lsub">{sub}</small>}</span><input type="checkbox" className="sw" checked={v} onChange={(e) => on(e.target.checked)} /></label>
);

function SpList({ L, cnt }: { L: Sp[]; cnt?: number[] | null }) {
  return (
    <div className="splist">
      {L.map((s) => (
        <div key={s.k} className={`spi ${s.st}`}>
          <div><b>{s.n}</b> <StTag s={s.st} />{cnt && <span className="sm"> · 이 공고 {cnt[SP_IDX[s.k]] || 0}세대</span>}</div>
          <small title={s.law}>{s.why}</small>
        </div>
      ))}
    </div>
  );
}

/** 가점 표 */
function ScoreBox({ m }: { m: AplMe }) {
  const s = score(m);
  return (
    <div className="maxbox aplsc lean">
      <div className="hl"><span className="hlt">내 청약 가점 <small className="sm">민영 가점제</small></span><span className="hlv"><b>{s.total}</b> / 84점</span></div>
      <HBar t="무주택기간" sub={s.hy == null ? (s.homeOwner ? "지금 집 있음" : "만 30세 전·미혼") : `약 ${Math.floor(s.hy)}년`} v={s.hp} max={32} lab={`${s.hp} / 32`} c="v1" />
      <HBar t="부양가족" sub={`${s.dn}명(본인 제외)`} v={s.dp} max={35} lab={`${s.dp} / 35`} c="v1" />
      <HBar t="청약통장" sub={s.sp ? `본인 ${s.ap} + 배우자 ${s.sp}` : m.acct > 0 ? "" : "가입 안 함"} v={s.acc} max={17} lab={`${s.acc} / 17`} c="v1" />
      {s.homeOwner && <div className="cap">집이 있으면 가점제가 아니라 추첨제로만 들어가요(별표1 비고1)</div>}
      <More t="계산 기준">
        <div className="src">만 나이·햇수로 어림해 경계에서 1~2점 다를 수 있어요. 무주택기간은 나와 배우자 기준, 부모·조부모는 내가 세대주이고 3년 이상 같은 등본일 때만, 30세 이상 자녀는 1년 이상 같은 등본일 때만 부양가족이에요. 미성년 때 든 통장은 최대 5년(2023년 이전분 2년)만 인정돼요.</div>
      </More>
    </div>
  );
}

/** 청약 목록 위: 내 정보 입력 + 가점 + 특별공급 가능성 */
export function MyAplBox({ m, set }: { m: AplMe; set: (p: Partial<AplMe>) => void }) {
  const filled = m.age > 0;
  const [open0] = useState(!filled); // 처음 열 때만 정함(적는 도중 접히지 않게)
  const L = specials(m);
  const okN = L.filter((s) => s.st !== "no").length;
  return (
    <details className="cost aplme" open={open0}>
      <summary>내 청약 가점·특별공급 {filled ? <> · <b>{score(m).total}점</b> · 특공 {okN}개</> : <span className="sm">정보를 적으면 계산해요</span>}</summary>
      <div className="cap">이 기기에만 저장</div>
      <div className="form aform">
        <N label="만 나이" v={m.age} on={(n) => set({ age: n })} />
        <Sw label="혼인 중" v={m.married} on={(b) => set({ married: b })} />
        {m.married && <N label="혼인신고 후 햇수" v={m.myr} on={(n) => set({ myr: n })} />}
        <Sw label="세대주" v={m.head} on={(b) => set({ head: b })} />
        <label>집(나·배우자·같은 등본 가족)
          <select value={m.own} onChange={(e) => set({ own: e.target.value as AplMe["own"] })}>
            <option value="none">가진 적 없음</option>
            <option value="past">예전에 있었음</option>
            <option value="now">지금 있음</option>
          </select>
        </label>
        {m.own === "past" && <N label="집을 판 뒤 햇수" v={m.sold} on={(n) => set({ sold: n })} />}
        <N label="미성년 자녀 수" v={m.minors} on={(n) => set({ minors: n })} />
        <N label="성인 미혼 자녀 수" sub="같은 등본" v={m.adults} on={(n) => set({ adults: n })} />
        <Sw label="2세 미만 자녀" sub="임신·입양 포함" v={m.baby} on={(b) => set({ baby: b })} />
        <N label="함께 산 부모·조부모 수" sub="3년 이상 같은 등본, 배우자 쪽 포함" v={m.par} on={(n) => set({ par: n })} />
        {m.par > 0 && <Sw label="그중 65세 이상 있음" v={m.par65} on={(b) => set({ par65: b })} />}
        <N label="내 청약통장 가입 햇수" step={0.5} v={m.acct} on={(n) => set({ acct: n })} />
        {m.married && <N label="배우자 통장 가입 햇수" step={0.5} v={m.spAcct} on={(n) => set({ spAcct: n })} />}
        <Sw label="소득세 5년 이상 납부" sub="근로·사업소득" v={m.tax5} on={(b) => set({ tax5: b })} />
        <label>사는 곳
          <select value={m.sido} onChange={(e) => set({ sido: e.target.value })}>
            <option value="">선택 안 함</option>
            {SIDOS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      {filled && <>
        <ScoreBox m={m} />
        <div className="hl" style={{ marginTop: 14 }}><span className="hlt">특별공급 가능성</span></div>
        <SpList L={L} />
        <div className="cap">소득·자산: {INC} · 특별공급은 원칙적으로 세대당 평생 1회(제55조, 예외 있음)</div>
      </>}
      <div className="cap">{DISC}</div>
      <More t="근거">
        <div className="src">주택공급에 관한 규칙(2026.11.24. 시행) 별표1·제27·28·35조의2·35조의3·40·41·43·46·48·55조, 청약홈 청약가점계산기·특별공급 안내(2026-12-21 확인). 기관추천(장애인·국가유공자 등)은 추천 기관이 정해서 여기서 판정하지 않아요.</div>
      </More>
    </details>
  );
}

/** 청약 단지 화면: 이 공고에서 내 가점·특공 가능성 */
export function AplMine({ pub, sp, capital }: { pub: boolean; sp: number[] | null; capital: boolean }) {
  const [m] = useAplMe();
  if (!(m.age > 0)) return <div className="cap" style={{ marginTop: 10 }}>청약 목록의 '내 청약 가점'을 적으면 이 공고에서 내 가능성을 보여 줘요</div>;
  const L = specials(m, capital).filter((s) => s.st !== "no" && (s.k !== "yg" || pub) && (!sp || (sp[SP_IDX[s.k]] || 0) > 0));
  const s = score(m);
  return (
    <div style={{ marginTop: 12 }}>
      <h4 style={{ margin: "0 0 6px" }}>내 기준으로 보면</h4>
      <div className="nums">
        <div><small>{pub ? "국민주택 일반공급" : "내 가점"}</small><b>{pub ? "무주택·저축 순" : `${s.total}점`}</b></div>
        <div><small>1순위 통장({capital ? "수도권 1년" : "6개월"})</small><b>{m.acct >= (capital ? 1 : 0.5) ? "채움" : "못 채움"}</b></div>
      </div>
      <div className="cap">{pub ? "국민주택은 3년 이상 무주택 + 저축 총액 순(제27조)" : s.homeOwner ? "집이 있어 추첨제로만 들어가요" : "민영 가점제 기준"} · 투기과열·청약과열은 통장 2년, 공고 확인</div>
      {L.length ? <SpList L={L} cnt={sp} /> : <div className="sm">이 공고에서 내가 가능성 있는 특별공급 물량은 없어요.</div>}
      <div className="cap">{DISC}</div>
    </div>
  );
}
