import { useEffect, useState } from "react";
import Browser from "./modules/Browser";
import Search from "./modules/Search";
import Canvas from "./modules/Canvas";
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Agent from "./modules/Agent";
import "./App.css";

const TABS = ["Browser", "Search", "Canvas", "Notes", "Code", "Agent"] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  const [tab, setTab] = useState<Tab>("Search");
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key >= "1" && e.key <= "6") {
        e.preventDefault();
        setTab(TABS[Number(e.key) - 1]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="app">
      <header className="tabs">
        <span className="brand">TOPOS</span>
        {TABS.map((t, i) => (
          <button key={t} className={tab === t ? "tab active" : "tab"} onClick={() => setTab(t)}>
            <span className="tab-key">{i + 1}</span>{t}
          </button>
        ))}
      </header>
      <main className="content">
        {tab === "Browser" && <Browser />}
        {tab === "Search" && <Search />}
        {tab === "Canvas" && <Canvas />}
        {tab === "Notes" && <Notes />}
        {tab === "Code" && <Code />}
        {tab === "Agent" && <Agent />}
      </main>
    </div>
  );
}