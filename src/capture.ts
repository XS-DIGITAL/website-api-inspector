import type { CapturedRequest } from "./types";
import { redactHeaders, redactText, safeUrl } from "./security";

export function captureRequest(entry: chrome.devtools.network.Request): Promise<CapturedRequest> {
  return new Promise(resolve => {
    const request = entry.request;
    const response = entry.response;
    let parsed: URL;
    try { parsed = new URL(request.url); } catch { parsed = new URL("https://unknown.invalid/"); }
    const endpointKey = request.method.toUpperCase() + " " + parsed.hostname + parsed.pathname;
    const postData = request.postData?.text ?? "";
    const queryString = (request.queryString ?? []).map(({name,value}) => ({
      name,
      value: /(?:password|token|secret|key|session|csrf|xsrf|credential)/i.test(name) ? "[REDACTED]" : value
    }));
    let settled = false;
    const finish = (content: string, encoding: string) => {
      if (settled) return;
      settled = true;
      resolve({
        id: crypto.randomUUID(),
        startedDateTime: entry.startedDateTime,
        time: Number(entry.time) || 0,
        method: request.method.toUpperCase(),
        url: safeUrl(request.url),
        hostname: parsed.hostname,
        path: parsed.pathname,
        status: response.status,
        statusText: response.statusText,
        mimeType: response.content.mimeType || "",
        requestHeaders: redactHeaders(request.headers ?? []),
        responseHeaders: redactHeaders(response.headers ?? []),
        queryString,
        requestBody: redactText(postData).slice(0, 12000),
        responseBody: encoding === "base64" ? "[Binary response omitted from text preview]" : redactText(content ?? "").slice(0, 12000),
        responseSize: response.content.size || 0,
        initiator: (typeof entry._initiator === "string" ? entry._initiator : entry._initiator?.type),
        endpointKey,
        label: "",
        notes: ""
      });
    };
    try { entry.getContent((content, encoding) => finish(content ?? "", encoding)); }
    catch { finish("", ""); }
    window.setTimeout(() => finish("", ""), 2500);
  });
}
