// React 쪽 화면: 검색칸·칩·오른쪽 지도 버튼과 펼침 판·하단 탭·시트·처음 안내·급지 흐름 판(지도 본체는 map/app.ts)
import { useEffect } from "react";
import { RightMenu } from "./RightMenu";
import { TabBar } from "./TabBar";
import { Sheet } from "./Sheet";
import { Chips } from "./Chips";
import { SearchBox } from "./SearchBox";
import { AiChat } from "./AiChat";
import { NavBtns } from "./NavBtns";
import { Onboard } from "./Onboard";
import { FlowHost } from "./FlowHost";
import { listenSchoolPop } from "./SchoolPop";
import { call } from "./bridge";

// 관리자 화면: 화면에 메뉴를 두지 않고 주소 끝 #admin 으로만 연다(열고 나면 주소에서 지움)
function listenAdmin() {
  const chk = () => { if (location.hash === "#admin") { history.replaceState(history.state, "", location.pathname + location.search); call("admSheet"); } };
  chk();
  addEventListener("hashchange", chk);
  return () => removeEventListener("hashchange", chk);
}

export function App() {
  useEffect(listenSchoolPop, []);
  useEffect(listenAdmin, []);
  useEffect(() => { call("linkUi"); }, []); // 블로그 글·공유 링크(#go=…·#apt=…)는 화면이 붙은 뒤 지도 코드가 엶
  return (
    <>
      <SearchBox />
      <Chips />
      <RightMenu />
      <TabBar />
      <Sheet />
      <NavBtns />
      <Onboard />
      <AiChat />
      <FlowHost />
    </>
  );
}
