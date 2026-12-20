// 시작점: React 화면을 붙인다. 아직 옮기지 않은 기존 지도 코드는 App이 화면을 붙인 뒤 실행한다.
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./legacy/app.css";
import { App } from "./App";

createRoot(document.getElementById("react-root")!).render(<App />);

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
