// 작은 그래프·표시 부품(그림 문자 없이 CSS·SVG만): 나눠 쌓은 막대, 범례, 게이지, 상태 점, '자세히' 접기, 선 아이콘
// 색은 styles/lean.css의 --v-* 값(데이터 시각화 기본 팔레트, 밝은 화면 기준 검사 통과)
import type { ReactNode } from "react";

export interface Part { k: string; t: string; v: number; c: string; lab?: string }

/** 한 막대를 여러 부분으로 나눈 그림. 폭은 값 비례, 0인 부분은 그리지 않음. 칸이 넉넉할 때만 안에 금액을 씀 */
export function SegBar({ parts, total, label, h = 22 }: { parts: Part[]; total?: number; label: string; h?: number }) {
  const sum = total ?? parts.reduce((s, p) => s + Math.max(0, p.v), 0);
  const P = parts.filter((p) => p.v > 0);
  const aria = `${label}: ${P.map((p) => `${p.t} ${p.lab ?? ""}`.trim()).join(", ")}`;
  return (
    <div className="gbar" role="img" aria-label={aria} style={{ height: h }}>
      {P.map((p) => {
        const w = sum > 0 ? (p.v / sum) * 100 : 0;
        const fits = fitsIn(p, sum);
        return (
          <span key={p.k} className={`gseg ${p.c}`} style={{ flexBasis: `${w}%` }} title={`${p.t} ${p.lab ?? ""}`.trim()}>
            {fits ? p.lab : null}
          </span>
        );
      })}
    </div>
  );
}

/** 막대 폭 약 340px 기준으로 글자(약 7px/자 + 여백)가 칸 안에 들어가는지 */
export const fitsIn = (p: Part, total: number) => p.lab != null && total > 0 && (p.v / total) * 340 >= p.lab.length * 7 + 12;

/** 범례: 색 칸 + 이름(글자는 글자색, 색은 칸에만). total을 주면 막대 안에 금액이 안 들어간 부분만 금액을 붙임 */
export function Legend({ parts, total }: { parts: Part[]; total?: number }) {
  return (
    <div className="gleg">
      {parts.filter((p) => p.v > 0).map((p) => (
        <span key={p.k}><i className={p.c} />{p.t}{p.lab && (total == null || !fitsIn(p, total)) && <b>{p.lab}</b>}</span>
      ))}
    </div>
  );
}

/** 가로 막대 한 줄(값 비례, 끝에 값 하나). on = 강조 */
export function HBar({ t, v, max, lab, c = "v1", tag, sub }: { t: ReactNode; v: number; max: number; lab: string; c?: string; tag?: string; sub?: ReactNode }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0;
  return (
    <div className="hbar">
      <div className="hbt">{t}{tag && <em className="badge">{tag}</em>}{sub && <small>{sub}</small>}</div>
      <div className="hbr" role="img" aria-label={`${typeof t === "string" ? t : ""} ${lab}`}>
        <span className="hbtrack"><span className={`hbf ${c}`} style={{ width: `${w}%` }} title={lab} /></span>
        <b>{lab}</b>
      </div>
    </div>
  );
}

/** 상태 점 + 글자(색만으로 알리지 않음) */
export const Dot = ({ s, t }: { s: "ok" | "warn" | "bad" | "na"; t: string }) => <span className={`st ${s}`}><i />{t}</span>;

/** 접어 둔 '자세히' */
export const More = ({ t = "자세히", children, open }: { t?: ReactNode; children: ReactNode; open?: boolean }) => (
  <details className="more" open={open}><summary>{t}</summary><div className="morein">{children}</div></details>
);

/** 블록 제목 줄: 이름 + 핵심 숫자 */
export const Hl = ({ t, children }: { t: ReactNode; children?: ReactNode }) => (
  <div className="hl"><span className="hlt">{t}</span><span className="hlv">{children}</span></div>
);

/** 선 아이콘(24×24, 글자색을 따름) */
const IC: Record<string, ReactNode> = {
  map: <path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13m6-10.5V19.5" />,
  won: <><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18M16 14.5h2" /></>,
  star: <path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8L12 3.8Z" />,
  note: <><path d="M6 3.5h9l3 3V20.5H6z" /><path d="M9 10h6M9 13.5h6M9 17h4" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.1" /></>,
  eye: <><path d="M2.8 12S6.3 5.8 12 5.8 21.2 12 21.2 12 17.7 18.2 12 18.2 2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.7" /></>,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 10.5v5.5M13.7 10.5v5.5" />,
  eyeoff: <path d="M4 4l16 16M9.6 6.1A9 9 0 0 1 12 5.8c5.7 0 9.2 6.2 9.2 6.2a16 16 0 0 1-2.8 3.4M6.2 7.6A16 16 0 0 0 2.8 12s3.5 6.2 9.2 6.2a9 9 0 0 0 4-.9M10 10.2a2.7 2.7 0 0 0 3.8 3.8" />,
  layer: <path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Zm-8.5 8L12 16.5 20.5 12M3.5 15.5 12 20l8.5-4.5" />,
  work: <><rect x="3.5" y="7.5" width="17" height="12" rx="2" /><path d="M9 7.5V5h6v2.5M3.5 12.5h17" /></>,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></>,
  chat: <path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z" />,
  /** AI로 찾기: 둥근 말풍선 + 점 세 개(제안 버튼의 네모 말풍선과 구별) */
  ask: <><path d="M12 4.5c4.7 0 8.5 3 8.5 6.8S16.7 18 12 18c-.9 0-1.8-.1-2.6-.3L5 19.8l1.2-3.5C4.5 15 3.5 13.3 3.5 11.3 3.5 7.5 7.3 4.5 12 4.5Z" /><path d="M8.3 11.3h.01M12 11.3h.01M15.7 11.3h.01" strokeWidth={2.6} /></>,
  share: <><path d="M12 14.5V3.8M8.3 7.3 12 3.6l3.7 3.7" /><path d="M8 10.5H6v9.5h12v-9.5h-2" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  sliders: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  /** 급지 흐름: 육각 칸 안의 육각 칸 */
  hex: <><path d="M12 3.5 19.4 7.75v8.5L12 20.5l-7.4-4.25v-8.5Z" /><path d="M12 8.5l3 1.75v3.5L12 15.5l-3-1.75v-3.5Z" /></>,
};
export const Icon = ({ n, s = 20, fill }: { n: keyof typeof IC | string; s?: number; fill?: boolean }) => (
  <svg className="ico" width={s} height={s} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{IC[n]}</svg>
);
