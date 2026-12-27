// 내 청약 정보: 한 번 적으면 이 기기(localStorage "ynApl")에만 저장하고, 가점·특별공급 가능성·'내게 맞는 공고' 판정에 쓴다
// 계산은 map/apl.ts(순수 함수). 서버로 보내지 않는다
import { useEffect, useState } from "react";
import { HBar, More } from "./viz";
import { ResetBtn } from "./ui";
import { ME0, score, specials, rank1, areaTxt, depRule, depRuleTxt, depRuleNext, depOut, depOutTxt, ZONE_TXT, SP_IDX, INC, type AplMe, type Notice, type Sp, type St } from "./map/apl";
import { SIDOS, SIDO_LABEL } from "./map/sido";
import { val, todayKST, type PKey } from "./map/policy";

const KEY = "ynApl";
export function loadMe(): AplMe {
  try { return { ...ME0, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...ME0 }; }
}
const KS = Object.keys(ME0) as (keyof AplMe)[];
/** 저장한 내 청약 정보에서 적은 칸만(AI 대화용). 이 화면에서 저장하면 모든 칸이 들어 있으므로, 만 나이를 안 적었으면 처음 값에서 바꾼 칸만 적은 것으로 봄. 적은 적이 없으면 null */
export function savedMe(): Partial<AplMe> | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<AplMe> | null;
    if (!o || typeof o !== "object") return null;
    const ks = KS.filter((k) => k in o), form = ks.length === KS.length && !(o.age! > 0), p = ks.filter((k) => !form || o[k] !== ME0[k]).map((k) => [k, o[k]]);
    return p.length ? (Object.fromEntries(p) as Partial<AplMe>) : null;
  } catch { return null; }
}
/** AI 대화에서 들은 칸만 더해 저장(다른 칸은 그대로 둠). 청약 화면이 열려 있으면 다시 읽게 알림 */
export function saveMe(p: Partial<AplMe>): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || "{}"), ...p })); } catch { return false; }
  dispatchEvent(new Event("yn:aplme"));
  return true;
}
/** 모든 칸이 처음 값(ME0)인지 */
const isMe0 = (m: AplMe) => KS.every((k) => m[k] === ME0[k]);
/** 내 청약 정보 상태(바꾸면 바로 저장, 모두 처음 값이면 저장본을 지움 — 초기화) */
export function useAplMe(): [AplMe, (p: Partial<AplMe>) => void] {
  const [m, setM] = useState<AplMe>(loadMe);
  useEffect(() => { const f = () => setM(loadMe()); addEventListener("yn:aplme", f); return () => removeEventListener("yn:aplme", f); }, []);
  const set = (p: Partial<AplMe>) => setM((o) => {
    const n = { ...o, ...p };
    try { if (isMe0(n)) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* 저장 못 해도 화면은 동작 */ }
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
/** 모를 수 있는 숫자 칸: 빈칸 = 모름(null) */
function On({ label, v, step = 1, on, sub }: { label: string; v: number | null; step?: number; on: (n: number | null) => void; sub?: string }) {
  const [t, setT] = useState(v == null ? "" : String(v));
  return (
    <label><span>{label}{sub && <small className="lsub">{sub}</small>}</span>
      <input type="number" min={0} step={step} value={t} placeholder="모름" onChange={(e) => { setT(e.target.value); on(e.target.value.trim() === "" ? null : Math.max(0, +e.target.value || 0)); }} />
    </label>
  );
}
/** 모름·예·아니오 고르기 */
const Tri = ({ label, v, on, yes, no, sub }: { label: string; v: boolean | null; on: (b: boolean | null) => void; yes: string; no: string; sub?: string }) => (
  <label><span>{label}{sub && <small className="lsub">{sub}</small>}</span>
    <select value={v == null ? "" : v ? "1" : "0"} onChange={(e) => on(e.target.value === "" ? null : e.target.value === "1")}>
      <option value="">모름</option><option value="1">{yes}</option><option value="0">{no}</option>
    </select>
  </label>
);
/** 청약 화면 '기준일 · 출처'에 쓰는 규칙 값 */
export const APL_KEYS: PKey[] = ["score", "dep30", "minorAcct", "rank1", "deposit", "sp48", "firstSave", "spRule", "region", "gjOld", "reg", "wk", "uw", "spIncPriv", "spIncPub"];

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
function ScoreBox({ m, d }: { m: AplMe; d?: string }) {
  const s = score(m, d), X = val("score", d), M = val("minorAcct", d);
  return (
    <div className="maxbox aplsc lean">
      <div className="hl"><span className="hlt">내 청약 가점 <small className="sm">민영 가점제</small></span><span className="hlv"><b>{s.total}</b> / {X.total}점</span></div>
      <HBar t="무주택기간" sub={s.hy == null ? (s.homeOwner ? "지금 집 있음" : "만 30세 전·미혼") : `약 ${Math.floor(s.hy)}년`} v={s.hp} max={X.home} lab={`${s.hp} / ${X.home}`} c="v1" />
      <HBar t="부양가족" sub={`${s.dn}명(본인 제외)`} v={s.dp} max={X.dep} lab={`${s.dp} / ${X.dep}`} c="v1" />
      <HBar t="청약통장" sub={s.sp ? `본인 ${s.ap} + 배우자 ${s.sp}` : m.acct > 0 ? "" : "가입 안 함"} v={s.acc} max={X.acct} lab={`${s.acc} / ${X.acct}`} c="v1" />
      {s.homeOwner && <div className="cap">집이 있으면 가점제가 아니라 추첨제로만 들어가요(별표1 비고1)</div>}
      {m.head == null && m.par > 0 && <div className="cap">세대주인지 고르면 함께 산 부모·조부모를 부양가족에 넣어요(세대주일 때만 인정)</div>}
      <More t="계산 기준">
        <div className="src">만 나이·햇수로 어림해 경계에서 1~2점 다를 수 있어요. 무주택기간은 나와 배우자 기준, 부모·조부모는 내가 세대주이고 3년 이상 같은 등본일 때만, {depRuleTxt(d)} 부양가족이에요. {depOutTxt(d)} 미성년 때 든 통장은 최대 {M.max}년(2023년 이전분 {M.pre}년)만 인정돼요.{depRuleNext(d) && ` 바뀜 — ${depRuleNext(d)}.`}</div>
      </More>
    </div>
  );
}

/** 청약 목록 위: 내 정보 입력 + 가점 + 특별공급 가능성. fold: 접어 둠(AI 대화에서 목록을 보러 왔을 때) · open: 이미 적었어도 펼침(바로 열기 링크) */
export function MyAplBox({ m, set, fold, open }: { m: AplMe; set: (p: Partial<AplMe>) => void; fold?: boolean; open?: boolean }) {
  const filled = m.age > 0, d = todayKST(), S48 = val("sp48", d);
  const [open0] = useState(open || (!filled && !fold)); // 처음 열 때만 정함(적는 도중 접히지 않게)
  const [ver, setVer] = useState(0); // 초기화하거나 AI 대화에서 저장하면 입력칸을 새로 그림(칸마다 적던 글자를 들고 있어서)
  useEffect(() => { const f = () => setVer((n) => n + 1); addEventListener("yn:aplme", f); return () => removeEventListener("yn:aplme", f); }, []);
  const L = specials(m);
  const okN = L.filter((s) => s.st !== "no").length;
  return (
    <details className="cost aplme" open={open0}>
      <summary>내 청약 가점·특별공급 {filled ? <> · <b>{score(m).total}점</b> · 특공 {okN}개</> : <span className="sm">정보를 적으면 계산해요</span>}</summary>
      <div className="cap">이 기기에만 저장</div>
      <div className="form aform" key={ver}>
        <N label="만 나이" v={m.age} on={(n) => set({ age: n })} />
        <Sw label="혼인 중" v={m.married} on={(b) => set({ married: b })} />
        {m.married && <N label="혼인신고 후 햇수" v={m.myr} on={(n) => set({ myr: n })} />}
        <Tri label="세대주" v={m.head} yes="예" no="아니오" on={(b) => set({ head: b })} />
        <label>집(나·배우자·같은 등본 가족)
          <select value={m.own} onChange={(e) => set({ own: e.target.value as AplMe["own"] })}>
            <option value="none">가진 적 없음</option>
            <option value="past">예전에 있었음</option>
            <option value="now">지금 있음</option>
          </select>
        </label>
        {m.own === "past" && <N label="집을 판 뒤 햇수" v={m.sold} on={(n) => set({ sold: n })} />}
        {m.own === "now" && <label><span>세대가 가진 집 수<small className="lsub">투기과열·청약과열 민영 1순위</small></span>
          <select value={m.homes == null ? "" : String(Math.min(2, m.homes))} onChange={(e) => set({ homes: e.target.value === "" ? null : +e.target.value })}>
            <option value="">모름</option><option value="1">1채</option><option value="2">2채 이상</option>
          </select></label>}
        <Tri label="최근 5년 안 당첨" sub="나·같은 등본 세대원 누구라도" v={m.win5} yes="있음" no="없음" on={(b) => set({ win5: b })} />
        <N label="미성년 자녀 수" sub={depOut("kid", d)} v={m.minors} on={(n) => set({ minors: n })} />
        <N label="성인 미혼 자녀 수" sub={["같은 등본", depOut("kid", d)].filter(Boolean).join(", ")} v={m.adults} on={(n) => set({ adults: n })} />
        <Sw label="2세 미만 자녀" sub="임신·입양 포함" v={m.baby} on={(b) => set({ baby: b })} />
        <N label="함께 산 부모·조부모 수" sub={`3년 이상 같은 등본, 배우자 쪽 포함. ${depOut("par", d)}`} v={m.par} on={(n) => set({ par: n })} />
        {m.par > 0 && <Sw label="그중 65세 이상 있음" v={m.par65} on={(b) => set({ par65: b })} />}
        {depRule(d).abroad && <N label="해외 90일 넘게 있었던 부모·자녀 수" sub="최근 3년 안 계속 체류(30세 미만 자녀가 지금 국내면 빼고)" v={m.abroad} on={(n) => set({ abroad: n })} />}
        <N label="내 청약통장 가입 햇수" step={0.5} v={m.acct} on={(n) => set({ acct: n })} />
        <On label="통장에 넣은 돈(만 원)" sub="민영 예치금·국민 저축액, 모르면 비움" step={10} v={m.dep} on={(n) => set({ dep: n })} />
        <On label="납입 횟수" sub={`국민주택 1순위·특공(${S48.pay}회 이상 등), 모르면 비움`} v={m.pays} on={(n) => set({ pays: n })} />
        {m.married && <N label="배우자 통장 가입 햇수" step={0.5} v={m.spAcct} on={(n) => set({ spAcct: n })} />}
        <Sw label="소득세 5년 이상 납부" sub="근로·사업소득" v={m.tax5} on={(b) => set({ tax5: b })} />
        <label>사는 곳
          <select value={m.sido} onChange={(e) => set({ sido: e.target.value })}>
            <option value="">선택 안 함</option>
            {SIDOS.map((s) => <option key={s} value={s}>{SIDO_LABEL[s] ?? s}</option>)}
          </select>
        </label>
      </div>
      {!isMe0(m) && <ResetBtn what="적은 청약 정보(나이·혼인·집·자녀·통장·사는 곳 등)를 모두 지워요(이 기기 저장본도 지워요)" on={() => { set({ ...ME0 }); setVer((n) => n + 1); }} />}
      {filled && <>
        <ScoreBox m={m} d={d} />
        <div className="hl" style={{ marginTop: 14 }}><span className="hlt">특별공급 가능성</span></div>
        <SpList L={L} />
        <div className="cap">소득·자산: {INC} · 특별공급은 원칙적으로 세대당 평생 1회(제55조, 예외 있음)</div>
      </>}
      <div className="cap">{DISC}</div>
      <More t="근거">
        <div className="src">주택공급에 관한 규칙 별표1·2·제4·10·27·28·35조의2·35조의3·40·41·43·46·48·55조, 청약홈 청약가점계산기·특별공급 안내. 기관추천(장애인·국가유공자 등)은 추천 기관이 정해서 여기서 판정하지 않아요. 모르는 칸은 '확인 필요'로 보여요.</div>
      </More>
    </details>
  );
}

const R1T: Record<St, string> = { ok: "채움", chk: "확인 필요", no: "못 채움" };
/** 청약 단지 화면: 이 공고에서 내 1순위·가점·특공 가능성(공고일 기준 규칙) */
export function AplMine({ n, sp }: { n: Notice; sp: number[] | null }) {
  const [m] = useAplMe();
  if (!(m.age > 0)) return <div className="cap" style={{ marginTop: 10 }}>청약 목록의 '내 청약 가점'을 적으면 이 공고에서 내 가능성을 보여 줘요</div>;
  const d = n.ann || todayKST(), pub = n.pub;
  const L = specials(m, n).filter((s) => s.st !== "no" && (s.k !== "yg" || pub) && (!sp || (sp[SP_IDX[s.k]] || 0) > 0));
  const s = score(m, d), r = rank1(m, n);
  return (
    <div style={{ marginTop: 12 }}>
      <h4 style={{ margin: "0 0 6px" }}>내 기준으로 보면</h4>
      <div className="nums">
        <div><small>{pub ? "국민주택 일반공급" : "내 가점"}</small><b>{pub ? "무주택·저축 순" : `${s.total}점`}</b></div>
        <div><small>일반 1순위({n.zone ? ZONE_TXT[n.zone] : "규제 여부 확인 필요"})</small><b>{R1T[r.st]}</b></div>
      </div>
      <table className="tr cost-t r1t"><tbody>
        {r.conds.map((c) => <tr key={c.t}><td>{c.t}{c.d && <small> {c.d}</small>}</td><td><span className={`tag st-${c.st}`}>{R1T[c.st]}</span></td></tr>)}
      </tbody></table>
      {r.note && <div className="cap">{r.note}</div>}
      <div className="cap">지역: {areaTxt(m.sido, n)}</div>
      <div className="cap">{pub ? `국민주택은 ${val("rank1", d).pubHome}년 이상 무주택 + 저축 총액 순(제27조)` : s.homeOwner ? "집이 있어 추첨제로만 들어가요" : "민영 가점제 기준"} · 거주 기간 우선(예: 수도권 투기과열 {val("region", d).resHot}년)은 공고 확인</div>
      {L.length ? <SpList L={L} cnt={sp} /> : <div className="sm">이 공고에서 내가 가능성 있는 특별공급 물량은 없어요.</div>}
      <div className="cap">{DISC}</div>
    </div>
  );
}
