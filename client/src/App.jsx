import React, {useEffect, useState, useRef} from "react";
import {BrowserRouter, NavLink, Routes, Route, Link, Navigate, useLocation, useNavigate} from "react-router-dom";
import {LayoutDashboard, ScanSearch, History as HistoryIcon, PanelLeftClose, PanelLeftOpen, Github, Sun, Moon, LogOut, UserRound} from "lucide-react";
import Dashboard from "./pages/Dashboard";
import NewAnalysis from "./pages/NewAnalysis";
import History from "./pages/History";
import Report from "./pages/Report";
import Auth from "./pages/Auth";
import Landing from "./pages/Landing";
import {getSession,changeAccount,invalidateWorkspace} from "./services/api";
import {Loading,ErrorBox} from "./components/ui";

const navigation = [
  ["/dashboard", "Overview", LayoutDashboard],
  ["/new", "New analysis", ScanSearch],
  ["/history", "History", HistoryIcon]
];

function PrismMark() {
  return <span className="prism-mark" aria-hidden="true"><i/><i/><i/></span>;
}

function Shell() {
  const [identity,setIdentity]=useState(undefined);
  const [sessionError,setSessionError]=useState("");
  const [authBusy,setAuthBusy]=useState(false);
  const [workspaceVersion,setWorkspaceVersion]=useState(0);
  const channel=useRef(null);
  const transition=useRef(false);
  const epoch=useRef(0);
  const pendingRefresh=useRef(false);
  const router=useNavigate();
  const location=useLocation();
  const isLanding=location.pathname==="/";
  const landingRef=useRef(isLanding);
  landingRef.current=isLanding;
  const user=identity?.user;
  async function refreshSession(reset=false) {
    if(transition.current) {pendingRefresh.current=true;return;}
    const version=++epoch.current;
    if(reset) {
      invalidateWorkspace();
      setIdentity(undefined);
      setWorkspaceVersion(v=>v+1);
    }
    setSessionError("");
    try {
      const result=await getSession(reset);
      if(version===epoch.current) setIdentity(result);
    } catch(e) {
      if(version===epoch.current) {setIdentity(undefined);setSessionError(e.message);}
    }
  }
  useEffect(()=>{
    if(typeof BroadcastChannel==="function") {
      channel.current=new BroadcastChannel("prism-account-changed");
      channel.current.onmessage=()=>{if(landingRef.current){epoch.current++;invalidateWorkspace();setIdentity(undefined);setWorkspaceVersion(v=>v+1);setSessionError("");}else{refreshSession(true);router("/dashboard",{replace:true});}};
    }
    const expired=()=>{if(!landingRef.current){refreshSession(true);router("/dashboard",{replace:true});}};
    window.addEventListener("prism-session-expired",expired);
    const restored=e=>{if(e.persisted && !landingRef.current) refreshSession(true);};
    window.addEventListener("pageshow",restored);
    return ()=>{epoch.current++;channel.current?.close();channel.current=null;window.removeEventListener("prism-session-expired",expired);window.removeEventListener("pageshow",restored);};
  },[]);
  // The public homepage is available immediately, without waking the backend.
  useEffect(()=>{if(!isLanding && !identity) refreshSession();},[isLanding]);
  async function onAuthenticate(action,body) {
    if(transition.current) return;
    transition.current=true;epoch.current++;setAuthBusy(true);setSessionError("");
    try {
      const result=await changeAccount(action,body);
      setIdentity(result);
      setWorkspaceVersion(v=>v+1);
      channel.current?.postMessage("changed");
      if(action==="logout") router("/dashboard",{replace:true});
    } catch(e) {
      if(action==="logout") setSessionError(e.message);
      else throw e;
    } finally {transition.current=false;setAuthBusy(false);if(pendingRefresh.current){pendingRefresh.current=false;refreshSession(true);}}
  }
  const [expanded, setExpanded] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("prism-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  useEffect(() => { try { sessionStorage.removeItem("sentinel-access-key"); } catch {} }, []);
  const currentPage = navigation.find(([path]) => path === location.pathname)?.[1] || (location.pathname==="/login"?"Sign in":location.pathname==="/register"?"Create account":"Analysis report");
  const isAuthPage = ["/login","/register"].includes(location.pathname);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#090d20" : "#f3f4fb");
    try { localStorage.setItem("prism-theme", theme); } catch {}
  }, [theme]);
  useEffect(() => {
    if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0,0);
  }, [location.pathname,location.hash]);
  useEffect(() => {
    if (!expanded) return;
    const handle = e => { if (e.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [expanded]);
  const navigate = () => { if (window.innerWidth <= 760) setExpanded(false); };
  const themeSwitch=<div className="theme-switch" role="group" aria-label="Color theme">
    <button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} title="Light theme" aria-label="Light theme" onClick={() => setTheme("light")}><Sun size={17}/></button>
    <button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} title="Dark theme" aria-label="Dark theme" onClick={() => setTheme("dark")}><Moon size={17}/></button>
  </div>;
  if(isLanding) return <Landing user={user} themeSwitch={themeSwitch}/>;
  return <div className={"app-shell" + (expanded ? " sidebar-expanded" : "") + (isAuthPage?" auth-shell":"")}>
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sidebar-brand">
        <Link to="/" className="brand" onClick={navigate} aria-label="PRism home"><PrismMark/><span className="brand-name">PRism</span></Link>
        {expanded && <button className="icon-button collapse-button" onClick={() => setExpanded(false)} aria-label="Collapse sidebar"><PanelLeftClose size={19}/></button>}
      </div>
      <div className="navigation">
        <div className="nav-label">Dashboard</div>
        <nav aria-label="Main navigation">
          {navigation.map(([to, label, Icon]) => <NavLink to={to} end={to === "/dashboard"} key={to} title={label} aria-label={label} onClick={navigate} className={({isActive}) => "nav-link" + (isActive || (to === "/history" && location.pathname.startsWith("/reports/")) ? " active" : "")}><Icon size={20} strokeWidth={1.75}/><span>{label}</span></NavLink>)}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <button className="nav-link sidebar-toggle" onClick={() => setExpanded(v => !v)} title={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={expanded} aria-label={expanded ? "Collapse navigation" : "Expand navigation"}>{expanded ? <PanelLeftClose size={20}/> : <PanelLeftOpen size={20}/>}<span>Collapse sidebar</span></button>
      </div>
    </aside>
    {expanded && <button className="mobile-overlay" onClick={() => setExpanded(false)} aria-label="Close navigation"/>}
    <main className="main">
      <header className="topbar">
        <div className="topbar-left"><button className="icon-button header-toggle" onClick={() => setExpanded(v => !v)} aria-label={expanded ? "Close sidebar" : "Open sidebar"} aria-expanded={expanded}>{expanded ? <PanelLeftClose size={19}/> : <PanelLeftOpen size={19}/>}</button><span className="header-divider"/><span className="topbar-context">{currentPage}</span></div>
        <div className="topbar-right">
          <span className="top-tag"><Github size={16}/> Public repositories</span>
          {identity && (user?<div className="account-controls"><span className="account-name" title={user.email}><UserRound size={15}/><span>{user.name}</span></span><button className="secondary account-action" disabled={authBusy} onClick={()=>onAuthenticate("logout")}><LogOut size={15}/><span>Sign out</span></button></div>:<div className="account-controls"><span className="guest-label">Guest</span><Link className="secondary account-action" to="/login">Sign in</Link><Link className="primary account-action register-link" to="/register">Register</Link></div>)}
          {themeSwitch}
        </div>
      </header>
      <div className="content" key={location.pathname+":"+workspaceVersion}>
        {sessionError && <ErrorBox error={sessionError} retry={()=>refreshSession(true)}/>}
        {!identity ? (!sessionError && <Loading label="Preparing your workspace…"/>) :
        <Routes><Route path="/login" element={user?<Navigate to="/dashboard" replace/>:<Auth key="login" mode="login" onAuthenticate={onAuthenticate}/>}/><Route path="/register" element={user?<Navigate to="/dashboard" replace/>:<Auth key="register" mode="register" onAuthenticate={onAuthenticate}/>}/><Route path="/dashboard" element={<Dashboard registered={Boolean(user)}/>}/><Route path="/new" element={<NewAnalysis/>}/><Route path="/history" element={<History registered={Boolean(user)}/>}/><Route path="/reports/:id" element={<Report/>}/><Route path="*" element={<Navigate to="/dashboard" replace/>}/></Routes>}
      </div>
    </main>

  </div>;
}

export default function App(){return <BrowserRouter><Shell/></BrowserRouter>;}
