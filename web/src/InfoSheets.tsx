// 임장기·안내·개선 제안·관리자 화면(시트 안)
// - 제안은 운영자 구글 앱스 스크립트로 보냄. 이름·연락처 같은 개인정보 칸은 없음
// - 관리자: 로그인하면 앱스 스크립트가 주는 2시간짜리 서명 토큰만 이 창의 sessionStorage("ynTok")에 두고 비밀번호는 보관하지 않음.
//   토큰을 주지 않는 옛 스크립트면(배포 과도기) 예전처럼 아이디·비밀번호를 이 창의 sessionStorage("ynId"·"ynPw")에만 둠. 다른 곳에 저장·기록하지 않음
import { useEffect, useRef, useState } from "react";
import { call } from "./bridge";
import { FB, FBON, fbPost } from "./feedback";
import { clientId } from "./map/visit";
import { MemoList } from "./Memo";

const Close = () => <button onClick={() => call("hideSheet")}>✕</button>;
const alertBox = (t: string) => call("alertBox", t);

const POSTS: [string, string, string][] = [
  ["2022.11.05 루원, 검로푸, 검단", "https://blog.naver.com/sdgunno11/222921205899", "인천 서구"],
  ["2022.12.17 부천/부평 임장기", "https://blog.naver.com/sdgunno11/222958436589", "부천시·부평구"],
  ["부동산 어플 비교: 호갱노노와 네이버페이 부동산 쓰는 순서", "https://blog.naver.com/sdgunno11/224522508470", "앱 사용법"],
];

export function BlogSheet() {
  return (
    <>
      <div className="sh"><h2>영끌노노 임장기</h2><div className="meta">내 임장 메모와 블로그 임장기</div><div className="act"><Close /></div></div>
      <MemoList />
      <div className="sec"><h4>블로그 임장기</h4><div className="list">
        {POSTS.map((p) => (
          <div key={p[1]} onClick={() => window.open(p[1], "_blank", "noopener,noreferrer")}><span>{p[0]}</span><span style={{ color: "#888", fontSize: 12 }}>{p[2]}</span></div>
        ))}
      </div></div>
    </>
  );
}

export function InfoSheet() {
  const [vs, setVs] = useState("");
  useEffect(() => {
    if (!FBON) return;
    fetch(FB).then((r) => r.json()).then((o) => {
      setVs(`누적 방문 ${o.total.toLocaleString()}회 · 오늘 ${o.today.toLocaleString()}회 (브라우저당 하루 1회로 셈)${localStorage.ynAdmin === "1" ? " · 이 브라우저는 관리자라 안 셈" : ""}`);
    }).catch(() => {});
  }, []);
  const note = document.querySelector(".note")?.innerHTML ?? "";
  return (
    <>
      <div className="sh"><h2>안내</h2><div className="act"><Close /></div></div>
      <div className="sec" style={{ borderTop: 0 }}>
        <button className="ideab" onClick={() => call("ideaSheet")}>개선 제안·오류 신고 보내기</button>
        <div id="vstat" className="src" style={{ marginTop: 8 }}>{vs}</div>
      </div>
      <div className="sec" style={{ fontSize: 13, lineHeight: 1.65 }} dangerouslySetInnerHTML={{ __html: note }} />
    </>
  );
}

const KINDS = ["기능 제안", "오류 신고", "자료가 틀려요", "기타"];
const box = { width: "100%", boxSizing: "border-box", border: "var(--bw) solid var(--ink)", borderRadius: 12, padding: 10, font: "inherit", fontSize: 14 } as const;

export function IdeaSheet() {
  const [k, setK] = useState(0);
  const [busy, setBusy] = useState(false);
  const im = useRef<HTMLTextAreaElement>(null), hp = useRef<HTMLInputElement>(null);
  const send = () => {
    const m = im.current!.value.trim();
    if (m.length < 2) return alertBox("내용을 적어 주세요");
    setBusy(true);
    // 함께 보내는 것: 보던 지역 이름(구·시)과 열어 둔 단지 이름만. 지도 좌표(주소창 #위도,경도)는 보내지 않음
    const nm = call("selName") as string, area = call("viewArea") as string;
    const v = [area && "지역 " + area, nm && "단지 " + nm].filter(Boolean).join(" · ");
    fbPost({ t: "idea", k: KINDS[k], m, v, hp: hp.current!.value, c: clientId() })
      .then((o) => { if (!o.ok) throw 0; alertBox("고맙습니다! 잘 받았어요"); call("hideSheet"); })
      .catch(() => { setBusy(false); alertBox("보내지 못했어요. 잠시 뒤 다시 해 주세요"); });
  };
  return (
    <>
      <div className="sh"><h2>개선 제안</h2><div className="meta">불편한 점·틀린 자료·바라는 기능</div><div className="act"><Close /></div></div>
      <div className="sec" style={{ borderTop: 0 }}>
        {FBON ? (
          <>
            <div className="seg" id="ik">
              {KINDS.map((t, i) => <button key={t} className={i === k ? "on" : ""} onClick={() => setK(i)}>{t}</button>)}
            </div>
            <textarea id="im" ref={im} maxLength={1000} rows={6} placeholder="예) 출퇴근에 버스도 넣어 주세요 / 어느 아파트 위치가 실제와 달라요"
              style={{ ...box, marginTop: 10, resize: "vertical" }} />
            <input id="ihp" ref={hp} tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden="true" />
            <div className="cap" style={{ margin: "6px 0 10px" }}>이름·전화번호는 적지 마세요 · 보던 지역 이름(구·시)과 열어 둔 단지 이름만 함께 전달돼요(위치 좌표는 안 보내요) · 답은 블로그에 올려요</div>
            <button className="ideab" id="isend" disabled={busy} onClick={send}>{busy ? "보내는 중…" : "보내기"}</button>
          </>
        ) : (
          <>
            <div className="src">제안 받기 준비 중이에요. 그동안은 블로그 댓글로 알려 주세요.</div>
            <a className="ideab" style={{ display: "block", textAlign: "center", textDecoration: "none" }} href="https://blog.naver.com/sdgunno11" target="_blank" rel="noopener noreferrer">블로그로 가기</a>
          </>
        )}
      </div>
    </>
  );
}

/** visits 한 줄: 날짜, 방문 수, 그중 블로그 글로 온 수, 공유 링크로 온 수(뒤의 둘은 새 앱스 스크립트부터 줌) */
type Adm = { stats: { total: number; today: number }; visits: [string, number, number?, number?][]; ideas: [number, string, string, string, string, string][] };

export function AdminSheet() {
  const [data, setData] = useState<Adm | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(!sessionStorage.ynTok && !sessionStorage.ynPw);
  const pwEl = useRef<HTMLInputElement>(null), idEl = useRef<HTMLInputElement>(null);
  const forget = () => { delete sessionStorage.ynTok; delete sessionStorage.ynId; delete sessionStorage.ynPw; };
  // 저장해 둔 자격: 토큰이 있으면 토큰만. 없으면(토큰을 주지 않는 옛 스크립트) 예전처럼 아이디·비밀번호
  const cred = (): Record<string, unknown> => (sessionStorage.ynTok ? { tok: sessionStorage.ynTok } : { id: sessionStorage.ynId || "", pw: sessionStorage.ynPw || "" });
  const load = (body: Record<string, unknown>) =>
    fbPost({ t: "admin", a: "list", ...body }).then((o) => {
      if (!o.ok) { forget(); setData(null); setLogin(true); setErr(o.err || "로그인하지 못했어요"); setBusy(false); return; }
      if (typeof o.tok === "string" && o.tok) { sessionStorage.ynTok = o.tok; delete sessionStorage.ynId; delete sessionStorage.ynPw; }
      else if (typeof body.pw === "string") { sessionStorage.ynId = String(body.id || ""); sessionStorage.ynPw = body.pw; }   // 옛 스크립트(토큰 없음): 예전 방식
      try { localStorage.ynAdmin = "1"; } catch (e) { /* 저장 못 해도 계속 */ }
      setData(o); setLogin(false); setBusy(false);
    }).catch(() => { setErr("연결하지 못했어요"); setBusy(false); setLogin(true); });
  useEffect(() => {
    if (sessionStorage.ynTok || sessionStorage.ynPw) load(cred());
    else { const t = setTimeout(() => idEl.current?.focus(), 100); return () => clearTimeout(t); }
  }, []);
  const submit = () => { const id = idEl.current!.value.trim(), pw = pwEl.current!.value; if (!id || !pw) { setErr("아이디와 비밀번호를 넣어 주세요"); return; } setBusy(true); setErr(""); load({ a: "login", id, pw }); };
  const done = (row: number, s: string) => load({ ...cred(), a: "done", row, s });
  const out = () => {
    const tok = sessionStorage.ynTok;
    forget();
    if (tok) fbPost({ t: "admin", a: "logout", tok }).catch(() => {});   // 서버에서도 이 토큰을 끊음(실패해도 이 창에서는 지움)
    setData(null); call("hideSheet"); alertBox("로그아웃했어요");
  };

  if (login || !data)
    return (
      <>
        <div className="sh"><h2>관리자</h2><div className="act"><Close /></div></div>
        <div className="sec" style={{ borderTop: 0 }}>
          {login ? (
            <>
              <input id="aid" ref={idEl} type="text" autoComplete="username" autoCapitalize="off" spellCheck={false} placeholder="관리자 아이디"
                onKeyDown={(e) => { if (e.key === "Enter") pwEl.current?.focus(); }} style={{ ...box, padding: 10, marginBottom: 8 }} />
              <input id="apw" ref={pwEl} type="password" autoComplete="current-password" placeholder="관리자 비밀번호"
                onKeyDown={(e) => { if (e.key === "Enter") submit(); }} style={{ ...box, padding: 10 }} />
              <button className="ideab" id="alog" style={{ marginTop: 10 }} disabled={busy} onClick={submit}>로그인</button>
              <div className="src" id="aerr" style={{ marginTop: 8, color: "#c0392b" }}>{err}</div>
            </>
          ) : <div className="src">불러오는 중…</div>}
        </div>
      </>
    );
  const o = data, mx = Math.max(1, ...o.visits.map((v) => v[1]));
  /** 링크로 온 방문이 있던 날만, 최근 7일치를 작은 글씨 한 줄로 */
  const via = (t: string, k: 2 | 3) => {
    const r = o.visits.filter((v) => v[k]).slice(-7).reverse();
    return r.length > 0 && <div className="cap">{t}: {r.map((v) => `${v[0].slice(5).replace("-", ".")} ${v[k]}회`).join(" · ")}</div>;
  };
  return (
    <>
      <div className="sh">
        <h2>관리자</h2>
        <div className="meta">누적 방문 {o.stats.total.toLocaleString()}회 · 오늘 {o.stats.today.toLocaleString()}회 · 제안 {o.ideas.length}건<br />이 브라우저는 방문 수에서 빠짐</div>
        <div className="act"><button onClick={out} title="로그아웃" aria-label="로그아웃" style={{ width: "auto", padding: "0 10px", borderRadius: 16, fontSize: 12 }}>로그아웃</button><Close /></div>
      </div>
      <div className="sec" style={{ borderTop: 0 }}>
        <h4>날짜별 방문 (최근 60일)</h4>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 70 }}>
          {o.visits.length ? o.visits.map(([d, n, b, h]) => (
            <i key={d} title={`${d} · ${n}회${b ? ` · 블로그 ${b}` : ""}${h ? ` · 공유 ${h}` : ""}`} style={{ flex: 1, background: "#7c4dff", borderRadius: "2px 2px 0 0", height: `${Math.max(2, (n / mx) * 100)}%` }} />
          )) : <span className="src">아직 기록이 없어요</span>}
        </div>
        {via("블로그 글에서", 2)}{via("공유 링크에서", 3)}
      </div>
      <div className="sec">
        <h4>제안 (최근 것부터)</h4>
        {o.ideas.length ? o.ideas.map(([row, t, k, m, v, st]) => {
          const vs = String(v ?? "");
          return (
            <div className="admi" key={row}>
              <div><span className="tag">{k}</span> <small>{t}</small>{st ? <> <b className="st">{st}</b></> : null}</div>
              <p>{m}</p>
              {v ? <small>{vs.startsWith("#") ? <><a href={vs.split(" · ")[0]} onClick={() => setTimeout(() => location.reload(), 50)}>보던 화면</a> {vs.split(" · ")[1] || ""}</> : vs}</small> : null}
              <div className="admb">
                {["반영함", "검토 중", "보류"].map((x) => <button key={x} onClick={() => done(row, x)}>{x}</button>)}
                {st ? <button onClick={() => done(row, "")}>표시 지움</button> : null}
              </div>
            </div>
          );
        }) : <span className="src">아직 제안이 없어요</span>}
      </div>
    </>
  );
}
