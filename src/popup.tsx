import React from "react";
import ReactDOM from "react-dom/client";
import "./ui/styles.css";
function Popup() {
  return <main className="popup"><div className="brand-mark">WI</div><h1>Website API Inspector</h1><p>Open Chrome DevTools on the website you want to inspect, then select the API Inspector tab.</p><div className="hint">Right-click the page → Inspect → API Inspector</div></main>;
}
ReactDOM.createRoot(document.getElementById("popup-root")!).render(<React.StrictMode><Popup /></React.StrictMode>);