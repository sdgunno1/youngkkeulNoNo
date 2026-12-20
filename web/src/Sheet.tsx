// 시트 내용(#sbody 안). 기존 코드가 show(html) 또는 showApt(값)을 부르면 곧바로(flushSync) 그린다
// — 기존 코드가 그린 직후 안쪽 입력칸(#inc 등)을 찾기 때문에 동기로 그려야 한다
import { createPortal, flushSync } from "react-dom";
import { useEffect, useState } from "react";
import { AptSheet, type Apt } from "./AptSheet";

type Content = { html?: string; apt?: Apt };

export function Sheet() {
  const [c, setC] = useState<Content>({});
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<Content>).detail; flushSync(() => setC(d)); };
    addEventListener("yn:sheet", on);
    return () => removeEventListener("yn:sheet", on);
  }, []);
  const host = document.getElementById("sbody");
  if (!host) return null;
  return createPortal(c.apt ? <AptSheet a={c.apt} /> : <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: c.html ?? "" }} />, host);
}
