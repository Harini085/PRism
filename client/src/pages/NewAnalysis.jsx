import React, {useEffect, useState} from "react";
import {ArrowRight, Github, GitPullRequest, GitBranch, ShieldCheck, BrainCircuit, Code2, ChartNoAxesCombined, FlaskConical, Info, Loader2, Search, RefreshCw} from "lucide-react";
import {useNavigate} from "react-router-dom";
import {api} from "../services/api";
import {ErrorBox} from "../components/ui";

function validRepo(value) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname === "github.com" &&
      !url.port && !url.username && !url.password && !url.search && !url.hash &&
      /^\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}\/?$/.test(url.pathname);
  } catch {return false;}
}

export default function NewAnalysis() {
  const [url, setUrl] = useState(""), [number, setNumber] = useState("");
  const [analysisMode, setAnalysisMode] = useState("branch");
  const [branchData, setBranchData] = useState(null), [branch, setBranch] = useState("");
  const [filter, setFilter] = useState(""), [branchLoading, setBranchLoading] = useState(false);
  const [branchError, setBranchError] = useState(""), [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(false), [error, setError] = useState(""), [running, setRunning] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    setBranchData(null); setBranch(""); setFilter(""); setBranchError(""); setBranchLoading(false);
    if (analysisMode !== "branch" || !validRepo(url)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setBranchLoading(true);
      try {
        const data = await api("/branches", {
          method:"POST", body:JSON.stringify({repositoryUrl:url.trim()}), signal:controller.signal
        });
        if (!controller.signal.aborted) {
          setBranchData(data); setBranch(data.defaultBranch);
        }
      } catch (err) {
        if (!controller.signal.aborted) setBranchError(err.message);
      } finally {
        if (!controller.signal.aborted) setBranchLoading(false);
      }
    }, 600);
    return () => {clearTimeout(timer); controller.abort();};
  }, [url, analysisMode, retry]);

  function changeUrl(value) {
    setUrl(value); setBranchData(null); setBranch(""); setError("");
  }
  async function run(demo = false) {
    setError(""); setLoading(true); setRunning(demo ? "demo" : analysisMode);
    try {
      const payload = demo ? {demo:true} : analysisMode === "branch"
        ? {analysisMode, repositoryUrl:url.trim(), branch}
        : {analysisMode, repositoryUrl:url.trim(), pullRequestNumber:Number(number)};
      const report = await api("/analyze", {method:"POST", body:JSON.stringify(payload)});
      nav("/reports/" + report._id);
    } catch (err) {setError(err.message);} finally {setLoading(false);}
  }

  const branches = branchData?.branches || [];
  const shown = branches.filter(name => name === branch || name.toLowerCase().includes(filter.toLowerCase()));
  const enabled = validRepo(url) && (analysisMode === "pr"
    ? Number.isSafeInteger(Number(number)) && Number(number) > 0 && Number(number) <= 1000000000
    : Boolean(branchData && branch && !branchLoading));

  return <>
    <div className="page-heading"><div><h1>New analysis</h1><p>Analyze a public GitHub branch or pull request.</p></div></div>
    <div className="analysis-grid">
      <section className="panel form-panel">
        <div className="panel-heading"><div className="inline-title"><div className="metric-icon violet"><Github size={23}/></div><div><h2>Repository details</h2><p>Public GitHub repositories only</p></div></div></div>
        <form className="analysis-form" onSubmit={e=>{e.preventDefault(); if(enabled) run();}}>
          <label htmlFor="repo">Repository URL</label>
          <div className="input-wrap"><Github size={19}/><input id="repo" type="url" placeholder="https://github.com/owner/repository" value={url} onChange={e=>changeUrl(e.target.value)} required disabled={loading}/></div>
          <label>Analysis mode</label>
          <div className="analysis-mode-switch" role="group" aria-label="Analysis mode">
            <button type="button" className={analysisMode==="branch"?"selected":""} aria-pressed={analysisMode==="branch"} disabled={loading} onClick={()=>{setAnalysisMode("branch");setError("");}}><GitBranch size={18}/> Branch</button>
            <button type="button" className={analysisMode==="pr"?"selected":""} aria-pressed={analysisMode==="pr"} disabled={loading} onClick={()=>{setAnalysisMode("pr");setError("");}}><GitPullRequest size={18}/> Pull request</button>
          </div>
          {analysisMode==="branch" ? <>
            <label htmlFor="branch">Select branch</label>
            {branches.length > 8 && <div className="input-wrap"><Search size={17}/><input type="search" aria-label="Filter branches" placeholder="Search branches…" value={filter} disabled={loading} onChange={e=>setFilter(e.target.value)}/></div>}
            <div className="input-wrap select">
              {branchLoading ? <Loader2 className="spin" size={19}/> : <GitBranch size={19}/>}
              <select id="branch" value={branch} disabled={loading || branchLoading || !branchData} onChange={e=>setBranch(e.target.value)}>
                {!branchData && <option value="">{branchLoading?"Fetching branches…":"Enter a repository URL"}</option>}
                {shown.map(name=><option key={name} value={name}>{name}{name===branchData?.defaultBranch?" (default)":""}</option>)}
              </select>
            </div>
            {branchError && <div className="notice error" role="alert"><Info size={18}/><div><strong>Couldn't fetch branches</strong><p>{branchError}</p></div><button type="button" className="icon-button" aria-label="Retry branch lookup" disabled={loading} onClick={()=>setRetry(n=>n+1)}><RefreshCw size={17}/></button></div>}
            {branchData && !branchData.complete && <p className="field-hint">Showing up to 300 discovered branches and the default branch.</p>}
            <p className="field-hint">Scans up to 12 supported source files from the selected branch. No pull request number needed.</p>
          </> : <>
            <label htmlFor="number">Pull request number</label>
            <div className="input-wrap"><GitPullRequest size={19}/><input id="number" type="number" min="1" max="1000000000" step="1" value={number} onChange={e=>setNumber(e.target.value)} placeholder="e.g. 128" required disabled={loading}/></div>
            <p className="field-hint">Find the number at the end of the pull request URL.</p>
          </>}
          {error&&<ErrorBox error={error}/>}
          <button className="primary full" disabled={loading || !enabled} type="submit">
            {loading&&running!=="demo"?<><Loader2 className="spin" size={18}/> Analyzing {running==="branch"?"branch":"pull request"}…</>:<>Analyze {analysisMode==="branch"?"branch":"pull request"} <ArrowRight size={17}/></>}
          </button>
          {loading&&<div role="status" className="notice"><Info size={17}/><p>Fetching source, scanning patterns and calculating risk. Free hosting may take a few minutes to wake up.</p></div>}
        </form>
      </section>
      <aside className="side-stack">
        <section className="panel"><div className="panel-heading"><div><h2>Analysis pipeline</h2><p>What PRism checks</p></div></div><div className="pipeline">
          {[[ShieldCheck,"Security scan","Potential credential exposure, unsafe calls and insecure patterns"],[Code2,"Static analysis","JavaScript and Python source"],[ChartNoAxesCombined,"Risk scoring","Mode-specific weighted assessment"],[BrainCircuit,"AI guidance","Optional Groq explanations and remediation"]].map(([Icon,title,desc])=><div className="pipeline-item" key={title}><span className="metric-icon cyan"><Icon size={19}/></span><div><strong>{title}</strong><p>{desc}</p></div></div>)}
        </div></section>
        <section className="panel demo-panel"><div className="inline-title"><FlaskConical size={22}/><h2>Try a demo</h2></div><p>Run the pipeline on synthetic source code containing deliberately risky patterns.</p><button className="secondary full" disabled={loading} onClick={()=>run(true)}>{loading&&running==="demo"?<><Loader2 className="spin" size={17}/> Running demo…</>:<>Run demo analysis <ArrowRight size={16}/></>}</button></section>
      </aside>
    </div>
  </>;
}
