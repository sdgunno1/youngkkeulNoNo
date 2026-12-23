// 시작점: 지도 본체(map/)를 불러오고 React 화면을 붙인다.
// 맨 먼저: frame 안에서 열렸는지 확인(맨 위 창이면 화면 숨김을 풂)
import "./framebust";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./legacy/app.css";
import "./styles/lean.css";
import { App } from "./App";
// 지도 본체(ES 모듈). 정적 HTML(#map·#sheet 등)만 쓰고, React 부품은 window.YN·신호로 상태를 받는다
import "./map/app";

createRoot(document.getElementById("react-root")!).render(<App />);

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
