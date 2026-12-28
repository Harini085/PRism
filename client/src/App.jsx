import React, {useEffect, useState} from "react";
import {BrowserRouter, NavLink, Routes, Route, Link, Navigate, useLocation} from "react-router-dom";
import {LayoutDashboard, ScanSearch, History as HistoryIcon, Settings, PanelLeftClose, PanelLeftOpen, LockKeyhole, Github, Sun, Moon, X} from "lucide-react";
import Dashboard from "./pages/Dashboard";
import NewAnalysis from "./pages/NewAnalysis";
import History from "./pages/History";
import Report from "./pages/Report";
import {getAccessKey, setAccessKey} from "./services/api";

const navigation = [
  ["/", "Overview", LayoutDashboard],
  ["/new", "New analysis", ScanSearch],
  ["/history", "History", HistoryIcon]
];

function PrismMark() {
  return <span className="prism-mark" aria-hidden="true"><i/><i/><i/></span>;
}

function Shell() {
  const [expanded, setExpanded] = useState(false);
  const [settings, setSettings] = useState(false);
  const [key, setKey] = useState(getAccessKey());
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("prism-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  const location = useLocation();
  const currentPage = navigation.find(([path]) => path === location.pathname)?.[1] || "Analysis report";
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#090d20" : "#f3f4fb");
    try { localStorage.setItem("prism-theme", theme); } catch {}
  }, [theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  useEffect(() => {
    if (!settings && !expanded) return;
    const handle = e => { if (e.key === "Escape") {setSettings(false);setExpanded(false);} };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [settings, expanded]);
  const openSettings = () => {setKey(getAccessKey()); setSettings(true); setExpanded(false);};
  const navigate = () => { if (window.innerWidth <= 760) setExpanded(false); };
  return <div className={"app-shell" + (expanded ? " sidebar-expanded" : "")}>
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sidebar-brand">
        <Link to="/" className="brand" onClick={navigate} aria-label="PRism home"><PrismMark/><span className="brand-name">PRism</span></Link>
        {expanded && <button className="icon-button collapse-button" onClick={() => setExpanded(false)} aria-label="Collapse sidebar"><PanelLeftClose size={19}/></button>}
      </div>
      <div className="navigation">
        <div className="nav-label">Dashboard</div>
        <nav aria-label="Main navigation">
          {navigation.map(([to, label, Icon]) => <NavLink to={to} end={to === "/"} key={to} title={label} aria-label={label} onClick={navigate} className={({isActive}) => "nav-link" + (isActive || (to === "/history" && location.pathname.startsWith("/reports/")) ? " active" : "")}><Icon size={20} strokeWidth={1.75}/><span>{label}</span></NavLink>)}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <button className="nav-link" onClick={openSettings} title="API access settings" aria-label="API access settings"><Settings size={20} strokeWidth={1.75}/><span>Settings</span></button>
        <button className="nav-link sidebar-toggle" onClick={() => setExpanded(v => !v)} title={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={expanded} aria-label={expanded ? "Collapse navigation" : "Expand navigation"}>{expanded ? <PanelLeftClose size={20}/> : <PanelLeftOpen size={20}/>}<span>Collapse sidebar</span></button>
      </div>
    </aside>
    {expanded && <button className="mobile-overlay" onClick={() => setExpanded(false)} aria-label="Close navigation"/>}
    <main className="main">
      <header className="topbar">
        <div className="topbar-left"><button className="icon-button header-toggle" onClick={() => setExpanded(v => !v)} aria-label={expanded ? "Close sidebar" : "Open sidebar"} aria-expanded={expanded}>{expanded ? <PanelLeftClose size={19}/> : <PanelLeftOpen size={19}/>}</button><span className="header-divider"/><span className="topbar-context">{currentPage}</span></div>
        <div className="topbar-right">
          <span className="top-tag"><Github size={16}/> Public repositories</span>
          <div className="theme-switch" role="group" aria-label="Color theme">
            <button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} title="Light theme" aria-label="Light theme" onClick={() => setTheme("light")}><Sun size={17}/></button>
            <button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} title="Dark theme" aria-label="Dark theme" onClick={() => setTheme("dark")}><Moon size={17}/></button>
          </div>
        </div>
      </header>
      <div className="content" key={location.pathname}>
        <Routes><Route path="/" element={<Dashboard/>}/><Route path="/new" element={<NewAnalysis/>}/><Route path="/history" element={<History/>}/><Route path="/reports/:id" element={<Report/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>
      </div>
    </main>
    {settings && <div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)setSettings(false);}}><form className="modal" role="dialog" aria-modal="true" aria-label="API access" onSubmit={e=>{e.preventDefault();setAccessKey(key.trim());setSettings(false);window.location.reload();}}>
      <div className="modal-heading"><div className="inline-title"><LockKeyhole size={21}/><h2>API access</h2></div><button className="icon-button" type="button" onClick={()=>setSettings(false)} aria-label="Close settings"><X size={20}/></button></div>
      <p>Enter the shared access key configured on your deployed backend. Leave blank for local development if no key is configured.</p><label htmlFor="key">Access key</label><input id="key" className="plain-input" type="password" value={key} autoComplete="off" onChange={e=>setKey(e.target.value)}/>
      <div className="modal-actions"><button className="secondary" type="button" onClick={()=>setSettings(false)}>Cancel</button><button className="primary" type="submit">Save</button></div>
    </form></div>}
  </div>;
}

export default function App(){return <BrowserRouter><Shell/></BrowserRouter>;}
