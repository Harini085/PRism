import React from "react";
import {Link} from "react-router-dom";
import {ArrowRight,ArrowUpRight,GitBranch,ScanLine,ShieldCheck,History,GitCommitHorizontal,Github} from "lucide-react";

const features=[
  {icon:GitBranch,title:"Review the code that matters",description:"Select a public GitHub branch or enter a pull request number. Analyze source without cloning or running the repository."},
  {icon:ScanLine,title:"Understand potential risk",description:"Explore code findings, file references, weighted risk scores, and AI-assisted recommendations when available."},
  {icon:History,title:"Keep your reviews organized",description:"Save reports to your own account, compare past analyses, and export results as JSON. Guest access is available too."}
];
function Logo(){return <Link className="landing-logo" to="/" aria-label="PRism home"><span className="prism-mark" aria-hidden="true"><i/><i/><i/></span><span>PRism<span className="logo-period">.</span></span></Link>;}

export default function Landing({user,themeSwitch}) {
  return <div className="landing">
    <header className="landing-header">
      <Logo/>
      <nav className="landing-navigation" aria-label="Main navigation">
        <a href="#features">Features</a><a href="#how-it-works">How it works</a><Link to="/dashboard">Workspace <ArrowUpRight size={13}/></Link>
      </nav>
      <div className="landing-header-actions">
        {themeSwitch}
        {user?<Link className="primary landing-nav-cta" to="/dashboard">Open workspace <ArrowRight size={15}/></Link>:<><Link className="landing-signin" to="/login">Sign in</Link><Link className="primary landing-nav-cta" to="/register">Create account</Link></>}
      </div>
    </header>
    <main className="landing-main">
      <section className="landing-hero" aria-labelledby="landing-heading">
        <div className="landing-hero-copy">
          <div className="landing-repo-label"><Github size={16}/> For public GitHub repositories</div>
          <h1 id="landing-heading">See the risk.<br/><span>Before you merge.</span></h1>
          <p>Make every code review more informed. Analyze branches and pull requests, surface potential issues, and understand what deserves a closer look.</p>
          <div className="landing-hero-actions">
            <Link className="primary" to={user?"/new":"/register"}>{user?"Start an analysis":"Get started"} <ArrowRight size={18}/></Link>
            <Link className="secondary" to="/dashboard">{user?"Open workspace":"Continue as guest"}</Link>
          </div>
          <p className="landing-note">Python and JavaScript · No repository code execution</p>
        </div>
        <div className="landing-visual">
          <div className="landing-orbit" aria-hidden="true"/>
          <img className="landing-prism" src="/prism-optical.png" alt="" width="1536" height="1024" fetchPriority="high"/>
          <div className="landing-preview panel">
            <div className="landing-preview-head">
              <span className="landing-preview-icon"><GitCommitHorizontal size={19}/></span>
              <div><strong>Demo report</strong><small>Example analysis</small></div>
              <span className="landing-preview-risk">High risk</span>
            </div>
            <div className="landing-preview-score"><strong>60<span>/100</span></strong><div><span>Risk score</span><small>8 potential findings</small></div></div>
            <div className="landing-preview-track"><i/></div>
            <Link to="/new" className="landing-preview-link">Try a demo <ArrowUpRight size={14}/></Link>
          </div>
        </div>
      </section>
      <section className="landing-features" id="features">
        <div className="landing-section-heading"><h2>Clarity at every review.</h2><p>From repository to actionable report.</p></div>
        <div className="landing-feature-grid">{features.map(({icon:Icon,title,description})=><article className="landing-feature" key={title}><span className="landing-feature-icon"><Icon size={22} strokeWidth={1.7}/></span><h3>{title}</h3><p>{description}</p></article>)}</div>
      </section>
      <section className="landing-workflow" id="how-it-works">
        <div className="landing-section-heading"><h2>How it works</h2></div>
        <div className="landing-step-grid">
          <div><span className="landing-step-icon"><Github size={20}/></span><strong>Choose a repository</strong><p>Paste a public GitHub URL and select a branch or PR.</p></div>
          <div><span className="landing-step-icon"><ScanLine size={20}/></span><strong>Run the analysis</strong><p>Static rules and syntax checks look for potential issues in supported source.</p></div>
          <div><span className="landing-step-icon"><ShieldCheck size={20}/></span><strong>Review the report</strong><p>Understand findings, coverage limits, and suggested improvements before deciding what to merge.</p></div>
        </div>
        <Link to="/new" className="primary">Start an analysis <ArrowRight size={17}/></Link>
      </section>
    </main>
    <footer className="landing-footer"><Logo/><span>Heuristic risk insights. Not a replacement for human review.</span><Link to="/dashboard">Workspace <ArrowUpRight size={13}/></Link></footer>
  </div>;
}
