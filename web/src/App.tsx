// React 쪽 화면: 검색칸·칩·오른쪽 메뉴·하단 탭·시트(지도 본체는 map/app.ts)
import { useEffect } from "react";
import { RightMenu } from "./RightMenu";
import { TabBar } from "./TabBar";
import { Sheet } from "./Sheet";
import { Chips } from "./Chips";
import { SearchBox } from "./SearchBox";
import { listenSchoolPop } from "./SchoolPop";

export function App() {
  useEffect(listenSchoolPop, []);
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
