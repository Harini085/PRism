import React,{useState} from "react";
import {Link,useNavigate} from "react-router-dom";
import {ArrowRight,Eye,EyeOff,Mail,LockKeyhole,UserRound,Loader2} from "lucide-react";
import {ErrorBox} from "../components/ui";

export default function Auth({mode,onAuthenticate}) {
  const registering=mode==="register";
  const navigate=useNavigate();
  const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState("");
  const [show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(e) {
    e.preventDefault();
    if(busy) return;
    setError("");
    if(registering && [...password].length<15) return setError("Use a password of at least 15 characters.");
    if(registering && password!==confirm) return setError("Passwords do not match.");
    setBusy(true);
    try {
      await onAuthenticate(mode,{email,password,...(registering?{name}:{})});
      setPassword("");setConfirm("");
      navigate("/dashboard",{replace:true});
    } catch(e) {setError(e.message);}
    finally {setBusy(false);}
  }
  return <div className="auth-stage">
    <section className="panel auth-card" aria-labelledby="auth-heading">
      <Link to="/" className="auth-brand" aria-label="PRism home" onClick={e=>{if(busy)e.preventDefault();}}><span className="prism-mark" aria-hidden="true"><i/><i/><i/></span><span>PRism</span></Link>
      <h1 id="auth-heading">{registering?"Create your account":"Welcome back"}</h1>
      <p className="auth-intro">{registering?"Save your analysis history in your own workspace.":"Sign in to access your saved analyses."}</p>
      <form className="auth-form" onSubmit={submit}>
        {registering && <label>Full name<span className="input-wrap"><UserRound size={17}/><input autoComplete="name" required maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={busy} placeholder="Your name"/></span></label>}
        <label>Email address<span className="input-wrap"><Mail size={17}/><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} disabled={busy} placeholder="you@example.com"/></span></label>
        <label>Password<span className="input-wrap"><LockKeyhole size={17}/><input type={show?"text":"password"} autoComplete={registering?"new-password":"current-password"} required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} placeholder={registering?"At least 15 characters":"Enter your password"}/><button type="button" className="icon-button" onClick={()=>setShow(v=>!v)} title={show?"Hide password":"Show password"} aria-label={show?"Hide password":"Show password"}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
        {registering && <label>Confirm password<span className="input-wrap"><LockKeyhole size={17}/><input type={show?"text":"password"} autoComplete="new-password" required maxLength={256} value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy} placeholder="Repeat your password"/></span></label>}
        {error && <ErrorBox error={error}/>}
        <button type="submit" className="primary auth-submit" disabled={busy}>{busy?<><Loader2 className="spin" size={17}/> Please wait…</>:<>{registering?"Create account":"Sign in"}<ArrowRight size={17}/></>}</button>
      </form>
      <div className="auth-switch">{registering?"Already have an account?":"New to PRism?"} {busy?<span>{registering?"Sign in":"Create an account"}</span>:<Link to={registering?"/login":"/register"}>{registering?"Sign in":"Create an account"}</Link>}</div>
      <div className="auth-guest">{busy?<button className="secondary" disabled>Continue as guest</button>:<Link className="secondary" to="/dashboard">Continue as guest</Link>}<p>Guest reports are temporary and won't be transferred to your account. Export any reports you want to keep before signing in.</p></div>
    </section>
  </div>;
}
