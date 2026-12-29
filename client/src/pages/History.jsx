import React,{useEffect,useState} from "react";
import {ChevronRight,Search,Plus,Filter} from "lucide-react";
import {Link} from "react-router-dom";
import {api} from "../services/api";
import {ReportTable,Loading,ErrorBox,Empty,reportLabel,reportTitle} from "../components/ui";
export default function History({registered=false}){
 const [items,setItems]=useState(null),[error,setError]=useState(""),[query,setQuery]=useState(""),[level,setLevel]=useState("All"),[target,setTarget]=useState(null),[busy,setBusy]=useState(false);
 function load(){setError("");api("/analyses").then(setItems).catch(e=>setError(e.message));}
 useEffect(load,[]);
 async function remove(){setBusy(true);try{await api("/analyses/"+target._id,{method:"DELETE"});setItems(old=>old.filter(x=>x._id!==target._id));setTarget(null);}catch(e){setError(e.message);setTarget(null);}finally{setBusy(false);}}
 const filtered=(items||[]).filter(x=>(level==="All"||x.riskLevel===level)&&[x.repository,reportTitle(x),reportLabel(x)].join(" ").toLowerCase().includes(query.toLowerCase()));
 return <><div className="page-heading"><div><h1>History</h1><p>{registered?"Search and manage reports saved to your account.":"Search and manage reports from your guest session."}</p></div><Link className="primary" to="/new"><Plus size={18}/> New analysis</Link></div>
 <section className="panel"><div className="panel-heading"><div><h2>All reports</h2><p>{items?items.length+" saved reports":"Loading reports"}</p></div></div><div className="filters"><div className="input-wrap search"><Search size={18}/><input aria-label="Search reports" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search repository, branch or PR…"/></div><div className="input-wrap select"><Filter size={17}/><select aria-label="Risk filter" value={level} onChange={e=>setLevel(e.target.value)}>{["All","Low","Medium","High","Critical"].map(x=><option key={x} value={x}>{x==="All"?"All risk levels":x}</option>)}</select></div></div>
 {error&&<ErrorBox error={error} retry={load}/>} {!items&&!error?<Loading/>:items&&(filtered.length?<ReportTable items={filtered} allowDelete onDelete={setTarget}/>:<Empty title={items.length?"No matching reports":"No reports yet"} description={items.length?"Try a different search or risk filter.":undefined} action={!items.length}/>)}</section>
 {target&&<div className="modal-backdrop"><div className="modal" role="dialog" aria-modal="true" aria-label="Delete report"><h2>Delete analysis?</h2><p>This permanently removes the saved report for {target.repository} · {reportLabel(target)}.</p><div className="modal-actions"><button className="secondary" disabled={busy} onClick={()=>setTarget(null)}>Cancel</button><button className="danger-button" disabled={busy} onClick={remove}>{busy?"Deleting…":"Delete report"}</button></div></div></div>}</>;
}
