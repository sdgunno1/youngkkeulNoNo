// 시작점: React 화면을 붙이고, 아직 옮기지 않은 기존 지도 코드(legacy/app.js)를 일반 스크립트로 실행
// 기존 코드는 화면 HTML 안의 onclick 등에서 전역 함수를 부르므로, 모듈이 아닌 일반 스크립트로 넣어야 그대로 동작함
import { createRoot } from "react-dom/client";
import "./legacy/app.css";
import legacy from "./legacy/app.js?raw";
import { App } from "./App";

createRoot(document.getElementById("react-root")!).render(<App />);

const s = document.createElement("script");
s.textContent = legacy;
document.body.appendChild(s);

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
