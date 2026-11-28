import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Activity, Braces, CirclePause, CirclePlay, Copy, Download, FileJson, FileText, Globe2, Search, ShieldCheck, Trash2, X, Layers, LockKeyhole, RefreshCw } from "lucide-react";
import { captureRequest } from "../capture";
import { buildMarkdownDocs, groupEndpoints, inferAuth } from "../analysis";
import { buildHar } from "../har";
import type { CapturedRequest } from "../types";

type View = "requests" | "endpoints" | "auth" | "docs";
type DetailTab = "overview" | "request" | "response" | "headers";
const pretty = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value, null, 2);
const saveFile = (name:string, data:string, type:string) => {
  const blob = new Blob([data], {type}); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download=name; a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
};

export default function App() {
  const [requests,setRequests] = useState<CapturedRequest[]>([]);
  const [selectedId,setSelectedId] = useState<string|null>(null);
  const [recording,setRecording] = useState(true);
  const [filter,setFilter] = useState("");
  const [method,setMethod] = useState("ALL");
  const [statusFilter,setStatusFilter] = useState("ALL");
  const [view,setView] = useState<View>("requests");
  const [tab,setTab] = useState<DetailTab>("overview");
  const [copied,setCopied] = useState(false);
  const [loaded,setLoaded] = useState(false);
  const [replayOpen,setReplayOpen] = useState(false);
  const [replayMethod,setReplayMethod] = useState("GET");
  const [replayUrl,setReplayUrl] = useState("");
  const [replayHeaders,setReplayHeaders] = useState("{}");
  const [replayBody,setReplayBody] = useState("");
  const [replayResult,setReplayResult] = useState("");
  const [replayBusy,setReplayBusy] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(["wai-session-v1"], result => {
      const saved = result["wai-session-v1"];
      if (Array.isArray(saved)) setRequests(saved as CapturedRequest[]);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) chrome.storage.local.set({"wai-session-v1":requests}, () => { if (chrome.runtime.lastError) console.warn("API Inspector session storage is full; clear older requests to continue saving.", chrome.runtime.lastError.message); });
  }, [requests,loaded]);
  useEffect(() => {
    const listener = (entry:chrome.devtools.network.Request) => {
      if (!recording) return;
      void captureRequest(entry).then(item => {
        setRequests(current => [item,...current].slice(0,250));
        setSelectedId(current => current ?? item.id);
      });
    };
    chrome.devtools.network.onRequestFinished.addListener(listener);
    return () => chrome.devtools.network.onRequestFinished.removeListener(listener);
  },[recording]);

  const selected = requests.find(item=>item.id===selectedId) ?? null;
  const endpoints = useMemo(()=>groupEndpoints(requests),[requests]);
  const filtered = useMemo(()=>requests.filter(item=>{
    const methodOk = method==="ALL" || item.method===method;
    const statusOk = statusFilter==="ALL" || (statusFilter==="ERROR" ? item.status>=400 : statusFilter==="SUCCESS" ? item.status>=200 && item.status<400 : item.status===0);
    const haystack=[item.url,item.method,item.statusText,item.mimeType,item.requestBody,item.responseBody,item.label].join(" ").toLowerCase();
    return methodOk && statusOk && haystack.includes(filter.toLowerCase());
  }),[requests,filter,method,statusFilter]);
  const updateSelected = (patch:Partial<CapturedRequest>) => {
    if (!selected) return;
    setRequests(current=>current.map(item=>item.id===selected.id?{...item,...patch}:item));
  };
  const exportJson = () => saveFile("website-api-inspector-session.json",JSON.stringify({exportedAt:new Date().toISOString(),requests},null,2),"application/json");
  const exportHar = () => saveFile("website-api-inspector.har",JSON.stringify(buildHar(requests),null,2),"application/json");
  const exportDocs = () => saveFile("api-notes.md",buildMarkdownDocs(requests),"text/markdown");
  const copyCurl = async () => {
    if (!selected) return;
    const headers=selected.requestHeaders.filter(h=>! /^(cookie|authorization|proxy-authorization)$/i.test(h.name) && h.value!=="[REDACTED]")
      .map(h=>` -H ${JSON.stringify(h.name+": "+h.value)}`).join("");
    const body=selected.requestBody?` --data-raw ${JSON.stringify(selected.requestBody)}`:"";
    await navigator.clipboard.writeText(`curl -X ${selected.method}${headers}${body} ${JSON.stringify(selected.url)}`);
    setCopied(true); window.setTimeout(()=>setCopied(false),1500);
  };
  const prepareReplay = () => {
    if(!selected) return;
    setReplayMethod(selected.method); setReplayUrl(selected.url);
    const safeHeaders = Object.fromEntries(selected.requestHeaders.filter(h=>h.value!=="[REDACTED]" && !/^(host|content-length|cookie|origin|referer)$/i.test(h.name)).map(h=>[h.name,h.value]));
    setReplayHeaders(JSON.stringify(safeHeaders,null,2)); setReplayBody(selected.requestBody); setReplayResult(""); setReplayOpen(true);
  };
  const runReplay = () => {
    let headers:Record<string,string>;
    try { headers=JSON.parse(replayHeaders); if(!headers || Array.isArray(headers) || typeof headers!=="object") throw new Error("Headers must be a JSON object."); }
    catch(e){setReplayResult("Invalid headers JSON: "+String(e));return;}
    let target:URL;
    try { target=new URL(replayUrl); } catch {setReplayResult("Enter a valid absolute URL.");return;}
    setReplayBusy(true); setReplayResult("Checking inspected page origin…");
    chrome.devtools.inspectedWindow.eval("location.origin",(origin,exceptionInfo)=>{
      if(exceptionInfo || typeof origin!=="string"){setReplayBusy(false);setReplayResult("Could not read the inspected page origin.");return;}
      if(target.origin!==origin){setReplayBusy(false);setReplayResult("Replay blocked: this first version only permits same-origin requests from the inspected page. Target origin: "+target.origin+"; page origin: "+origin);return;}
      const safeHeaders=Object.fromEntries(Object.entries(headers).filter(([name])=>! /^(host|content-length|cookie|origin|referer)$/i.test(name)));
      const options={method:replayMethod,headers:safeHeaders,credentials:"same-origin",...(replayMethod==="GET"||replayMethod==="HEAD"?{}:{body:replayBody})};
      const expression="(async()=>{try{const r=await fetch("+JSON.stringify(target.toString())+","+JSON.stringify(options)+");const t=await r.text();return JSON.stringify({ok:true,status:r.status,statusText:r.statusText,headers:Array.from(r.headers.entries()),body:t.slice(0,16000)});}catch(e){return JSON.stringify({ok:false,error:String(e)});}})()";
      chrome.devtools.inspectedWindow.eval(expression,(result,error)=>{
        setReplayBusy(false);
        if(error && error.isException){setReplayResult("Replay failed: "+(error.description||"Page execution error"));return;}
        setReplayResult(typeof result==="string"?result:JSON.stringify(result,null,2));
      });
    });
  };
  const selectEndpoint = (key:string) => {
    const match=requests.find(item=>item.endpointKey===key);
    if(match){setSelectedId(match.id);setView("requests");setTab("overview");}
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark">WI</div><div><strong>Website API Inspector</strong><small>Network intelligence workspace</small></div></div>
      <div className="top-actions">
        <span className={recording?"record-state live":"record-state"}><i/>{recording?"Recording":"Paused"}</span>
        <button className="icon-button" title={recording?"Pause capture":"Resume capture"} onClick={()=>setRecording(v=>!v)}>{recording?<CirclePause size={16}/>:<CirclePlay size={16}/>}</button>
        <button className="icon-button" title="Clear session" onClick={()=>{if(confirm("Clear all captured requests and saved session data?")){setRequests([]);setSelectedId(null);}}}><Trash2 size={16}/></button>
        <button className="export-button" onClick={exportJson}><Download size={14}/> JSON</button>
        <button className="export-button secondary-export" onClick={exportHar}><Download size={14}/> HAR</button>
      </div>
    </header>
    <section className="stats">
      <Stat label="Total requests" value={requests.length} icon={<Activity size={18}/>}/>
      <Stat label="Unique endpoints" value={endpoints.length} icon={<Braces size={18}/>}/>
      <Stat label="JSON responses" value={requests.filter(r=>/json/i.test(r.mimeType)).length} icon={<FileJson size={18}/>}/>
      <Stat label="Failed responses" value={requests.filter(r=>r.status>=400).length} icon={<ShieldCheck size={18}/>}/>
    </section>
    <nav className="view-nav">
      {([["requests","Requests",Activity],["endpoints","Endpoints",Layers],["auth","Auth insights",LockKeyhole],["docs","API docs",FileText]] as const).map(([id,label,Icon])=>
        <button key={id} className={view===id?"active":""} onClick={()=>setView(id)}><Icon size={14}/>{label}</button>)}
    </nav>

    {view==="requests" && <main className="workspace">
      <section className="request-pane">
        <div className="pane-heading"><div><h2>Network requests</h2><p>Captured from the inspected tab</p></div><span className="count">{filtered.length}</span></div>
        <div className="filters">
          <div className="search-box"><Search size={15}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search URL, payload, response..."/></div>
          <select value={method} onChange={e=>setMethod(e.target.value)}><option value="ALL">All methods</option>{["GET","POST","PUT","PATCH","DELETE","OPTIONS","HEAD"].map(m=><option key={m}>{m}</option>)}</select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="ALL">All status</option><option value="SUCCESS">2xx/3xx</option><option value="ERROR">4xx/5xx</option><option value="0">No status</option></select>
        </div>
        <div className="request-list">
          {filtered.map(item=><button key={item.id} className={selectedId===item.id?"request-row selected":"request-row"} onClick={()=>{setSelectedId(item.id);setTab("overview");}}>
            <div className="request-line"><span className={"method method-"+item.method.toLowerCase()}>{item.method}</span><span className={item.status>=400?"status error":"status"}>{item.status||"—"}</span></div>
            <strong title={item.url}>{item.label?item.label+" · ":""}{item.path||item.url}</strong><small><Globe2 size={11}/>{item.hostname} <span>· {item.time.toFixed(0)} ms</span></small>
          </button>)}
          {!filtered.length&&<Empty title="No requests captured" text="Open this panel before reloading the inspected website, then interact with the page to record its network activity."/>}
        </div>
      </section>
      <section className="detail-pane">
        {selected?<>
          <div className="detail-heading"><div><span className="eyebrow">REQUEST DETAILS</span><h2>{selected.method} <span className={selected.status>=400?"error-text":""}>{selected.status||"Pending"}</span></h2><p>{selected.url}</p></div><button className="icon-button" title="Close details" onClick={()=>setSelectedId(null)}><X size={16}/></button></div>
          <nav className="tabs">{(["overview","request","response","headers"] as DetailTab[]).map(name=><button key={name} className={tab===name?"active":""} onClick={()=>setTab(name)}>{name[0].toUpperCase()+name.slice(1)}</button>)}</nav>
          <div className="detail-content">
            {tab==="overview"&&<>
              <div className="info-grid"><Info label="Request method" value={selected.method}/><Info label="Status" value={selected.status+" "+selected.statusText}/><Info label="Content type" value={selected.mimeType||"Unknown"}/><Info label="Duration" value={selected.time.toFixed(1)+" ms"}/><Info label="Response size" value={formatBytes(selected.responseSize)}/><Info label="Initiator" value={selected.initiator||"Unknown"}/></div>
              <h3>Interaction label</h3><input className="edit-input" value={selected.label} onChange={e=>updateSelected({label:e.target.value})} placeholder="e.g. Sign in, Load dashboard, Search products"/>
              <h3>Developer notes</h3><textarea className="edit-area" value={selected.notes} onChange={e=>updateSelected({notes:e.target.value})} placeholder="What triggered this request? Any dependencies or observations?"/>
              <h3>Query parameters</h3>{selected.queryString.length?<KeyList items={selected.queryString}/>:<p className="muted">No query parameters.</p>}
              <h3>Request payload</h3><Code value={selected.requestBody||"No request body."}/>
              <div className="action-row"><button className="export-button" onClick={()=>void copyCurl()}><Copy size={14}/>{copied?"Copied cURL":"Copy cURL"}</button><button className="export-button secondary-export" onClick={prepareReplay}><RefreshCw size={14}/> Prepare replay</button></div>
            </>}
            {tab==="request"&&<><h3>Request payload</h3><Code value={selected.requestBody||"No request body."}/><h3>Query parameters</h3><Code value={pretty(selected.queryString)}/></>}
            {tab==="response"&&<><div className="section-label">RESPONSE BODY</div><Code value={selected.responseBody||"No text response body available."}/></>}
            {tab==="headers"&&<><h3>Request headers</h3><HeaderList items={selected.requestHeaders}/><h3>Response headers</h3><HeaderList items={selected.responseHeaders}/></>}
          </div>
        </>:<Empty title="Select a request" text="Choose a captured request to inspect its metadata, payload, response and headers."/>}
      </section>
    </main>}

    {view==="endpoints"&&<section className="full-view">
      <div className="pane-heading"><div><h2>Endpoint explorer</h2><p>Requests grouped by HTTP method, host and path</p></div><span className="count">{endpoints.length} endpoints</span></div>
      <div className="endpoint-table"><div className="endpoint-head"><span>Endpoint</span><span>Calls</span><span>Status codes</span><span>Content types</span><span>Interaction</span></div>
        {endpoints.map(endpoint=><button className="endpoint-row" key={endpoint.key} onClick={()=>selectEndpoint(endpoint.key)}>
          <span><b className={"method method-"+endpoint.method.toLowerCase()}>{endpoint.method}</b><strong>{endpoint.path}</strong><small>{endpoint.hostname}</small></span>
          <span>{endpoint.count}</span><span>{endpoint.statuses.join(", ")}</span><span>{endpoint.mimeTypes.join(", ")||"—"}</span><span>{endpoint.labels.join(", ")||"Unlabeled"}</span>
        </button>)}
        {!endpoints.length&&<Empty title="No endpoints yet" text="Capture requests to automatically build an endpoint catalogue."/>}
      </div>
    </section>}

    {view==="auth"&&<section className="full-view">
      <div className="pane-heading"><div><h2>Authentication observations</h2><p>Heuristics based on the traffic captured in this browser tab</p></div><LockKeyhole size={19}/></div>
      <div className="insight-list">{inferAuth(requests).map((finding,i)=><div className="insight" key={i}><ShieldCheck size={17}/><p>{finding}</p></div>)}</div>
      <div className="notice"><strong>Important limitations</strong><p>This is pattern detection, not authentication reverse engineering. It cannot establish how credentials are issued, refreshed, revoked, or validated. Secret values remain redacted. Use the site's documented authentication flow and only test accounts you control.</p></div>
      <h3 className="subheading">Observed credential-related headers</h3><div className="key-list">{[...new Set(requests.flatMap(r=>r.requestHeaders.filter(h=>/auth|token|cookie|key|session/i.test(h.name)).map(h=>h.name)))].map(name=><div key={name}><code>{name}</code><span>Observed · value redacted</span></div>)}{!requests.some(r=>r.requestHeaders.some(h=>/auth|token|cookie|key|session/i.test(h.name)))&&<p className="muted">No matching headers observed in this session.</p>}</div>
    </section>}

    {view==="docs"&&<section className="full-view">
      <div className="pane-heading"><div><h2>Generated API notes</h2><p>Draft documentation inferred from captured requests. Review before relying on it.</p></div><button className="export-button" onClick={exportDocs}><Download size={14}/> Export Markdown</button></div>
      <div className="docs-preview"><pre>{requests.length?buildMarkdownDocs(requests):"# API Notes\n\nCapture some requests to generate endpoint documentation."}</pre></div>
    </section>}
    {replayOpen&&<div className="modal-backdrop"><section className="replay-modal"><div className="modal-head"><div><span className="eyebrow">REQUEST REPLAY</span><h2>Prepare and run request</h2></div><button className="icon-button" onClick={()=>setReplayOpen(false)}><X size={16}/></button></div><div className="notice"><strong>Same-origin safety restriction</strong><p>Replay runs in the inspected page context and is limited to that page’s origin. Browser-managed same-origin cookies may accompany the request. Review every field before running it.</p></div><label>Method<select className="edit-input" value={replayMethod} onChange={e=>setReplayMethod(e.target.value)}>{["GET","POST","PUT","PATCH","DELETE","HEAD"].map(m=><option key={m}>{m}</option>)}</select></label><label>Request URL<input className="edit-input" value={replayUrl} onChange={e=>setReplayUrl(e.target.value)}/></label><label>Headers (JSON object)<textarea className="edit-area replay-code" value={replayHeaders} onChange={e=>setReplayHeaders(e.target.value)}/></label><label>Request body<textarea className="edit-area replay-code" value={replayBody} onChange={e=>setReplayBody(e.target.value)} placeholder="Optional request body"/></label><div className="action-row"><button className="icon-button" onClick={()=>setReplayOpen(false)}>Cancel</button><button className="export-button" disabled={replayBusy} onClick={runReplay}>{replayBusy?"Running…":"Run same-origin replay"}</button></div>{replayResult&&<><h3>Replay result</h3><pre className="code-block replay-result">{replayResult}</pre></>}</section></div>}
    <footer><span><ShieldCheck size={13}/> Local-only capture · common secrets redacted best-effort</span><span><RefreshCw size={12}/> Session auto-saved in Chrome storage · v0.2.0</span></footer>
  </div>;
}
function Stat({label,value,icon}:{label:string;value:number;icon:ReactNode}){return <div className="stat-card"><span>{label}</span><strong>{value.toLocaleString()}</strong>{icon}</div>}
function Info({label,value}:{label:string;value:string|number}){return <div className="info-item"><span>{label}</span><strong>{value}</strong></div>}
function Code({value}:{value:string}){return <pre className="code-block">{value}</pre>}
function KeyList({items}:{items:{name:string;value:string}[]}){return <div className="key-list">{items.map((p,i)=><div key={i}><code>{p.name}</code><span>{p.value}</span></div>)}</div>}
function HeaderList({items}:{items:{name:string;value:string}[]}){return items.length?<KeyList items={items}/>:<p className="muted">No headers available.</p>}
function Empty({title,text}:{title:string;text:string}){return <div className="empty"><Activity size={24}/><strong>{title}</strong><p>{text}</p></div>}
function formatBytes(bytes:number){if(!bytes)return "—";return bytes<1024?bytes+" B":(bytes/1024).toFixed(1)+" KB"}
