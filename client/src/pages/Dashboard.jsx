import React, {useEffect, useState} from "react";
import {Activity, ArrowRight, GitPullRequest, ShieldAlert, Bug, Plus} from "lucide-react";
import {Link} from "react-router-dom";
import {ResponsiveContainer, PieChart, Pie, Cell, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid} from "recharts";
import {api} from "../services/api";
import {Loading, ErrorBox, Empty, ReportTable, colors, reportLabel} from "../components/ui";

const levels = ["Low","Medium","High","Critical"];
const metricSpecs = [
  ["Total analyses", GitPullRequest, "violet"],
  ["Average risk", Activity, "cyan"],
  ["High & critical", ShieldAlert, "orange"],
  ["Findings detected", Bug, "green"]
];
const tooltipStyle = {background:"var(--popout)", border:"1px solid var(--border)", borderRadius:8, color:"var(--text)", boxShadow:"var(--shadow)"};

export default function Dashboard({registered=false}) {
  const [data, setData] = useState(null), [error, setError] = useState("");
  function load(){setError("");setData(null);api("/stats").then(setData).catch(e=>setError(e.message));}
  useEffect(load, []);
  const values = data ? [data.total, data.averageRisk, data.highRisk, data.totalFindings] : [];
  const chart = levels.map(name=>({name, count:data?.distribution?.[name]||0}));
  const recent = data?.recent || [];
  const recentScores = [...recent].reverse().map((item,index)=>({...item, label:reportLabel(item), key:index}));
  return <>
    <div className="page-heading">
      <div><h1>Overview</h1><p>{registered?"Risk and analysis activity in your account.":"Risk and analysis activity in your temporary guest workspace."}</p></div>
      <Link className="primary" to="/new"><Plus size={19}/> New analysis</Link>
    </div>
    {error ? <ErrorBox error={error} retry={load}/> : !data ? <Loading label="Loading dashboard…"/> : <>
      <div className="metric-grid">
        {metricSpecs.map(([name,Icon,tone],i)=><section className="metric" key={name}>
          <div className="metric-title"><span>{name}</span><span className={"metric-icon "+tone}><Icon size={18}/></span></div>
          <div className="metric-value">{values[i]}{i===1&&<span className="metric-unit"> / 100</span>}</div>
          <small>{i===0?"Saved reports":i===1?"Weighted heuristic":i===2?"Reports requiring review":"Across saved reports"}</small>
        </section>)}
      </div>
      <div className="dashboard-charts">
        <section className="panel chart-panel">
          <div className="panel-heading"><div><h2>Risk distribution</h2><p>{registered?"Analyses in your account":"Analyses in this guest session"}</p></div></div>
          <div className="distribution">
            <div className="donut">
              {data.total===0 ? <div className="empty-donut"/> : <ResponsiveContainer width="100%" height={190}><PieChart><Pie data={chart.filter(x=>x.count>0)} dataKey="count" nameKey="name" innerRadius={61} outerRadius={83} paddingAngle={chart.filter(x=>x.count>0).length>1?3:0} stroke="none" startAngle={90} endAngle={-270}>{chart.filter(x=>x.count>0).map(c=><Cell key={c.name} fill={colors[c.name]}/>)}</Pie><Tooltip contentStyle={tooltipStyle} itemStyle={{color:"var(--text)"}}/></PieChart></ResponsiveContainer>}
              <div className="donut-label"><strong>{data.total}</strong><small>analyses</small></div>
            </div>
            <div className="distribution-legend">{chart.map(item=><div className="legend-row" key={item.name}><span className="legend-dot" style={{background:colors[item.name]}}/><span>{item.name}</span><strong>{item.count} <small className="legend-percent">({data.total?Math.round(100*item.count/data.total):0}%)</small></strong></div>)}</div>
          </div>
        </section>
        <section className="panel chart-panel">
          <div className="panel-heading"><div><h2>Recent risk scores</h2><p>Latest {recent.length || 0} analyses · different scoring modes</p></div><span className="chart-unit">Score / 100</span></div>
          {recentScores.length ? <div className="chart-body"><ResponsiveContainer width="100%" height={190}><AreaChart data={recentScores} margin={{top:6,right:6,left:-20,bottom:0}}><defs><linearGradient id="riskArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.36}/><stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0.02}/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/><XAxis dataKey="label" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false}/><YAxis domain={[0,100]} ticks={[0,25,50,75,100]} stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false}/><Tooltip cursor={{stroke:"var(--chart-line)",strokeDasharray:"3 4"}} contentStyle={tooltipStyle} itemStyle={{color:"var(--text)"}} formatter={v=>[v+"/100","Risk score"]} labelFormatter={(label,payload)=>payload?.[0]?.payload?.repository+" "+label}/><Area type="monotone" dataKey="riskScore" stroke="var(--chart-line)" strokeWidth={2.5} fill="url(#riskArea)" dot={{r:3.5,fill:"var(--chart-line)",stroke:"var(--text)",strokeWidth:1}} activeDot={{r:5}} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div> : <div className="chart-empty">Risk scores appear after your first analysis.</div>}
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading"><div><h2>Recent analyses</h2><p>{recent.length} most recent reports</p></div><Link className="text-button" to="/history">View history <ArrowRight size={16}/></Link></div>
        {recent.length ? <ReportTable items={recent}/> : <Empty/>}
      </section>
    </>}
  </>;
}
