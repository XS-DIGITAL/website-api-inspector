import { useEffect, useMemo, useState } from "react";
import { Activity, Braces, ChevronRight, CirclePause, CirclePlay, Copy, Download, FileJson, Globe2, Search, ShieldCheck, Trash2, X } from "lucide-react";
import { captureRequest } from "../capture";
import type { CapturedRequest } from "../types";

type DetailTab = "overview" | "request" | "response" | "headers";
const pretty = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value, null, 2);

export default function App() {
  const [requests, setRequests] = useState<CapturedRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recording, setRecording] = useState(true);
  const [filter, setFilter] = useState("");
  const [method, setMethod] = useState("ALL");
  const [tab, setTab] = useState<DetailTab>("overview");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const listener = (entry: chrome.devtools.network.Request) => {
      if (!recording) return;
      void captureRequest(entry).then(item => {
        setRequests(current => [item, ...current].slice(0, 2000));
        setSelectedId(current => current ?? item.id);
      });
    };
    chrome.devtools.network.onRequestFinished.addListener(listener);
    return () => chrome.devtools.network.onRequestFinished.removeListener(listener);
  }, [recording]);

  const selected = requests.find(item => item.id === selectedId) ?? null;
  const endpoints = useMemo(() => new Set(requests.map(item => item.method + " " + item.hostname + item.path)).size, [requests]);
  const filtered = useMemo(() => requests.filter(item => {
    const matchesMethod = method === "ALL" || item.method === method;
    const haystack = [item.url, item.method, item.statusText, item.mimeType].join(" ").toLowerCase();
    return matchesMethod && haystack.includes(filter.toLowerCase());
  }), [requests, filter, method]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), requests }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = "website-api-inspector-session.json"; a.click(); URL.revokeObjectURL(url);
  };
  const copyCurl = async () => {
    if (!selected) return;
    const headers = selected.requestHeaders.filter(h => !/^(cookie|authorization|proxy-authorization)$/i.test(h.name) && h.value !== "[REDACTED]")
      .map(h => ` -H ${JSON.stringify(h.name + ": " + h.value)}`).join("");
    const body = selected.requestBody ? ` --data-raw ${JSON.stringify(selected.requestBody)}` : "";
    await navigator.clipboard.writeText(`curl -X ${selected.method}${headers} ${body} ${JSON.stringify(selected.url)}`);
    setCopied(true); window.setTimeout(() => setCopied(false), 1600);
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark">WI</div><div><strong>Website API Inspector</strong><small>Network intelligence workspace</small></div></div>
      <div className="top-actions">
        <span className={recording ? "record-state live" : "record-state"}><i />{recording ? "Recording" : "Paused"}</span>
        <button className="icon-button" title={recording ? "Pause capture" : "Resume capture"} onClick={() => setRecording(v => !v)}>{recording ? <CirclePause size={16}/> : <CirclePlay size={16}/>}</button>
        <button className="icon-button" title="Clear session" onClick={() => {setRequests([]);setSelectedId(null);}}><Trash2 size={16}/></button>
        <button className="export-button" onClick={exportJson}><Download size={15}/> Export JSON</button>
      </div>
    </header>

    <section className="stats">
      <div className="stat-card"><span>Total requests</span><strong>{requests.length.toLocaleString()}</strong><Activity size={18}/></div>
      <div className="stat-card"><span>Unique endpoints</span><strong>{endpoints.toLocaleString()}</strong><Braces size={18}/></div>
      <div className="stat-card"><span>JSON responses</span><strong>{requests.filter(r => /json/i.test(r.mimeType)).length.toLocaleString()}</strong><FileJson size={18}/></div>
      <div className="stat-card"><span>Failed responses</span><strong>{requests.filter(r => r.status >= 400).length.toLocaleString()}</strong><ShieldCheck size={18}/></div>
    </section>

    <main className="workspace">
      <section className="request-pane">
        <div className="pane-heading"><div><h2>Network requests</h2><p>Captured from the inspected tab</p></div><span className="count">{filtered.length}</span></div>
        <div className="filters"><div className="search-box"><Search size={15}/><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter URL or method..."/></div>
          <select value={method} onChange={e => setMethod(e.target.value)}><option>ALL</option>{["GET","POST","PUT","PATCH","DELETE","OPTIONS"].map(m=><option key={m}>{m}</option>)}</select>
        </div>
        <div className="request-list">
          {filtered.map(item => <button key={item.id} className={selectedId === item.id ? "request-row selected" : "request-row"} onClick={() => {setSelectedId(item.id);setTab("overview");}}>
            <div className="request-line"><span className={"method method-"+item.method.toLowerCase()}>{item.method}</span><span className="status">{item.status || "—"}</span></div>
            <strong title={item.url}>{item.path || item.url}</strong><small><Globe2 size={11}/>{item.hostname}</small>
          </button>)}
          {filtered.length === 0 && <div className="empty"><Activity size={24}/><strong>No requests captured yet</strong><p>Reload the inspected website or interact with it to generate network traffic.</p></div>}
        </div>
      </section>

      <section className="detail-pane">
        {selected ? <>
          <div className="detail-heading"><div><span className="eyebrow">REQUEST DETAILS</span><h2>{selected.method} <span>{selected.status}</span></h2><p>{selected.url}</p></div><button className="icon-button" title="Close details" onClick={() => setSelectedId(null)}><X size={16}/></button></div>
          <nav className="tabs">{(["overview","request","response","headers"] as DetailTab[]).map(name=><button key={name} className={tab===name?"active":""} onClick={()=>setTab(name)}>{name[0].toUpperCase()+name.slice(1)}</button>)}</nav>
          <div className="detail-content">
            {tab === "overview" && <><div className="info-grid"><Info label="Request method" value={selected.method}/><Info label="Status" value={selected.status + " " + selected.statusText}/><Info label="Content type" value={selected.mimeType || "Unknown"}/><Info label="Duration" value={selected.time.toFixed(1)+" ms"}/><Info label="Response size" value={formatBytes(selected.responseSize)}/><Info label="Host" value={selected.hostname}/></div>
              <h3>Query parameters</h3>{selected.queryString.length ? <div className="key-list">{selected.queryString.map((p,i)=><div key={i}><code>{p.name}</code><span>{p.value}</span></div>)}</div> : <p className="muted">No query parameters.</p>}
              <h3>Request payload</h3><Code value={selected.requestBody || "No request body."}/>
              <div className="action-row"><button className="export-button" onClick={() => void copyCurl()}><Copy size={14}/>{copied?"Copied cURL":"Copy cURL"}</button></div>
            </>}
            {tab === "request" && <><h3>Request payload</h3><Code value={selected.requestBody || "No request body."}/><h3>Query parameters</h3><Code value={pretty(selected.queryString)}/></>}
            {tab === "response" && <><div className="section-label">RESPONSE BODY</div><Code value={selected.responseBody || "No response body available."}/></>}
            {tab === "headers" && <><h3>Request headers</h3><HeaderList items={selected.requestHeaders}/><h3>Response headers</h3><HeaderList items={selected.responseHeaders}/></>}
          </div>
        </> : <div className="empty detail-empty"><ChevronRight size={25}/><strong>Select a request</strong><p>Choose any captured network request to inspect its payload, response, headers and metadata.</p></div>}
      </section>
    </main>
    <footer><span><ShieldCheck size={13}/> Sensitive headers and common JSON secrets are redacted locally by default.</span><span>v0.1.0 · Local session</span></footer>
  </div>;
}
function Info({label,value}:{label:string;value:string|number}) { return <div className="info-item"><span>{label}</span><strong>{value}</strong></div>; }
function Code({value}:{value:string}) { return <pre className="code-block">{value}</pre>; }
function HeaderList({items}:{items:{name:string;value:string}[]}) { return items.length ? <div className="key-list">{items.map((h,i)=><div key={i}><code>{h.name}</code><span>{h.value}</span></div>)}</div> : <p className="muted">No headers available.</p>; }
function formatBytes(bytes:number) { if (!bytes) return "—"; return bytes < 1024 ? bytes+" B" : (bytes/1024).toFixed(1)+" KB"; }