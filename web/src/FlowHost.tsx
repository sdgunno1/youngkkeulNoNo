// 급지 흐름 판 자리: 모드가 켜졌을 때만 판(FlowPanel.tsx, 따로 받는 파일)을 불러와 붙임. 못 받으면 짧은 안내와 닫기만
import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { flowExit, flowIsOn } from "./map/flowMode";

/** 모드가 켜져 있나(yn:flow 신호) */
export function useFlowOn(): boolean {
  const [on, setOn] = useState(flowIsOn);
  useEffect(() => {
    const f = (e: Event) => setOn(!!(e as CustomEvent<boolean>).detail);
    addEventListener("yn:flow", f);
    return () => removeEventListener("yn:flow", f);
  }, []);
  return on;
}

const Fail = () => {
  const host = document.getElementById("app");
  return host ? createPortal(
    <div className="flowp fl-fail" role="region" aria-label="급지 흐름">
      <span>급지 흐름을 불러오지 못했어요. 닫았다가 다시 열어 주세요.</span>
      <button onClick={() => flowExit()} aria-label="급지 흐름 닫기">✕</button>
    </div>, host) : null;
};
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.bad ? <Fail /> : this.props.children; }
}

let Panel: ComponentType | null = null;
export function FlowHost() {
  const on = useFlowOn();
  const [, setReady] = useState(!!Panel);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!on || Panel) return;
    setBad(false);
    import("./FlowPanel").then((m) => { Panel = m.default; setReady(true); }, (e) => { console.error(e); setBad(true); });
  }, [on]);
  if (!on) return null;
  if (bad) return <Fail />;
  return Panel ? <Guard><Panel /></Guard> : null;
}
