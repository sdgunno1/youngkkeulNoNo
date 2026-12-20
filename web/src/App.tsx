// React 쪽 화면. 기존 화면을 부품 단위로 하나씩 이곳으로 옮겨 온다.
import { useEffect } from "react";
import { RightMenu } from "./RightMenu";
import { TabBar } from "./TabBar";
import { Sheet } from "./Sheet";
import { Chips } from "./Chips";
import { SearchBox } from "./SearchBox";
import { listenSchoolPop } from "./SchoolPop";
import legacy from "./legacy/app.js?raw";

let started = false;
export function App() {
  // 기존 지도 코드는 React 부품이 화면에 붙은 뒤 한 번만 실행(일반 스크립트로)
  useEffect(listenSchoolPop, []);
  useEffect(() => {
    if (started) return;
    started = true;
    const s = document.createElement("script");
    s.textContent = legacy;
    document.body.appendChild(s);
  }, []);
  return (
    <>
      <SearchBox />
      <Chips />
      <RightMenu />
      <TabBar />
      <Sheet />
    </>
  );
}
