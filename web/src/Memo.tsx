// 임장 메모·체크리스트(단지 화면) + 내 메모 목록·파일로 내보내기/가져오기(임장기 탭)
// 이 기기 localStorage "ynMemo"에만 저장. 서버로 보내지 않고, 사진은 받지 않는다. 글은 모두 React가 글자로 그린다(HTML로 넣지 않음)
import { useEffect, useRef, useState } from "react";
import { call } from "./bridge";
import { Icon } from "./viz";
import { CK, CKV, clean, merge, readAll, toFile, type Memo, type Memos } from "./map/memo";
import { unEnt } from "./map/util";

const KEY = "ynMemo";
const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
export const loadMemos = (): Memos => readAll(localStorage.getItem(KEY));
function saveMemos(m: Memos): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, m })); } catch { call("alertBox", "저장 공간이 부족해 저장하지 못했어요"); return false; }
  dispatchEvent(new Event("yn:memo"));
  return true;
}
/** 메모 전체(다른 화면에서 고치면 다시 읽음) */
export function useMemos(): Memos {
  const [m, setM] = useState<Memos>(loadMemos);
  useEffect(() => {
    const on = () => setM(loadMemos());
    addEventListener("yn:memo", on);
    return () => removeEventListener("yn:memo", on);
  }, []);
  return m;
}
const Stars = ({ r }: { r: number }) => (
  <span className="mstar" role="img" aria-label={`${r}점`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= r ? "on" : ""}><Icon n="star" s={12} fill /></i>)}</span>
);

/** 단지 화면의 임장 메모 */
export function MemoBox({ k, name, f, umd }: { k: string; name: string; f: string; umd: string }) {
  const all = useMemos();
  const saved = all[k];
  const blank: Memo = { name, f, umd, r: 0, c: {}, t: "", vd: "", d: "" };
  const [m, setM] = useState<Memo>(saved ?? blank);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setM(loadMemos()[k] ?? blank); setDirty(false); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  // 앞 값에서 이어 고친다(빠르게 연달아 눌러도 앞 선택이 사라지지 않게)
  const up = (f: (o: Memo) => Partial<Memo>) => { setM((o) => ({ ...o, ...f(o) })); setDirty(true); };
  const save = () => {
    const cur = loadMemos(), c = clean({ ...m, name, f, umd, d: today() });
    if (c) cur[k] = c; else delete cur[k];
    if (saveMemos(cur)) { setDirty(false); call("alertBox", c ? "메모를 이 기기에 저장했어요" : "빈 메모라 지웠어요"); }
  };
  const del = () => {
    if (!confirm("이 단지의 임장 메모를 지울까요?")) return;
    const cur = loadMemos(); delete cur[k];
    if (saveMemos(cur)) { setM(blank); setDirty(false); }
  };
  return (
    <details className="memo" open={!!saved}>
      <summary>임장 메모 {saved ? <><Stars r={saved.r} /> <small>{saved.d.slice(5).replace("-", ".")} 저장</small></> : <small>이 기기에만 저장</small>}</summary>
      <div className="mform">
        <label>다녀온 날<input type="date" value={m.vd} onChange={(e) => { const vd = e.target.value; up(() => ({ vd })); }} /></label>
        <div className="mrate">내 별점
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className={n <= m.r ? "on" : ""} aria-label={`${n}점`} onClick={() => up((o) => ({ r: o.r === n ? 0 : n }))}><Icon n="star" s={22} fill /></button>
          ))}
        </div>
        <table className="mck"><tbody>
          {CK.map(([ck, t]) => (
            <tr key={ck}><td>{t}</td><td>
              {[1, 2, 3].map((v) => (
                <button key={v} className={m.c[ck] === v ? `on v${v}` : ""} onClick={() => up((o) => { const c = { ...o.c }; if (c[ck] === v) delete c[ck]; else c[ck] = v; return { c }; })}>{CKV[v]}</button>
              ))}
            </td></tr>
          ))}
        </tbody></table>
        <textarea rows={4} maxLength={2000} value={m.t} placeholder="본 것·다시 확인할 것 (이름·전화번호는 적지 마세요)" onChange={(e) => { const t = e.target.value; up(() => ({ t })); }} />
        <div className="mact">
          <button className="btn g" disabled={!dirty} onClick={save}>{dirty ? "저장" : "저장됨"}</button>
          {saved && <button className="btn o" onClick={del}>지우기</button>}
        </div>
        <div className="cap">이 브라우저에만 저장 · 기록을 지우면 사라지니 임장기 탭에서 파일로 백업하세요</div>
      </div>
    </details>
  );
}

/** 임장기 탭: 내 메모 목록 + 파일로 내보내기/가져오기 */
export function MemoList() {
  const all = useMemos();
  const fileIn = useRef<HTMLInputElement>(null);
  const keys = Object.keys(all).sort((a, b) => (all[b].d || "").localeCompare(all[a].d || ""));
  const exp = () => {
    const blob = new Blob([toFile(all, today())], { type: "application/json" });
    const u = URL.createObjectURL(blob), el = document.createElement("a");
    el.href = u; el.download = `youngkkeul-memo-${today().replace(/-/g, "")}.json`;
    document.body.appendChild(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  const imp = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1_000_000) { call("alertBox", "파일이 너무 커요(1MB 이하)"); return; }
    f.text().then((t) => {
      const r = merge(loadMemos(), t);
      if (!r) { call("alertBox", "영끌노노 메모 파일이 아니에요"); return; }
      if (saveMemos(r.out)) call("alertBox", `가져옴: 새 ${r.added} · 바꿈 ${r.updated} · 이 기기 것이 더 최근이라 둠 ${r.kept}${r.bad ? ` · 건너뜀 ${r.bad}` : ""}`);
    }).catch(() => call("alertBox", "파일을 읽지 못했어요"));
    if (fileIn.current) fileIn.current.value = "";
  };
  return (
    <div className="sec" style={{ borderTop: 0 }}>
      <div className="hl"><span className="hlt">내 임장 메모</span><span className="hlv"><b>{keys.length}</b>곳</span></div>
      {keys.length ? (
        <div className="list mlist">
          {keys.map((k) => {
            const m = all[k], bad = Object.values(m.c).filter((v) => v === 3).length;
            return (
              <div key={k} onClick={() => call("goKey", k)}>
                <span>{unEnt(m.name)} <small style={{ color: "#888" }}>{m.f} {m.umd}</small>
                  {m.t && <small className="mt">{m.t.length > 60 ? m.t.slice(0, 60) + "…" : m.t}</small>}</span>
                <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>{m.r ? <Stars r={m.r} /> : "-"}<small className="mt mr">{[m.vd ? m.vd.slice(2).replace(/-/g, ".") + " 방문" : "", bad ? `아쉬움 ${bad}` : ""].filter(Boolean).join(" · ")}</small></span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cap">단지 화면의 '임장 메모'에 적으면 여기 모여요</div>
      )}
      <div className="mact">
        <button className="btn o" disabled={!keys.length} onClick={exp}>파일로 내보내기</button>
        <button className="btn o" onClick={() => fileIn.current?.click()}>파일에서 가져오기</button>
        <input ref={fileIn} type="file" accept="application/json,.json" style={{ display: "none" }} onChange={(e) => imp(e.target.files?.[0])} />
      </div>
      <div className="cap">이 기기에만 저장 · 다른 기기에서 가져오면 더 최근 메모가 남아요</div>
    </div>
  );
}
