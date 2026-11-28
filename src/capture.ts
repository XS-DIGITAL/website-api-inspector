import type { CapturedRequest } from "./types";
import { redactHeaders, redactText, safeUrl } from "./security";

export function captureRequest(entry: chrome.devtools.network.Request): Promise<CapturedRequest> {
  return new Promise(resolve => {
    const request = entry.request;
    const response = entry.response;
    const url = new URL(request.url);
    const postData = request.postData?.text ?? "";
    entry.getContent((content, encoding) => {
      const body = encoding === "base64" ? "[Base64 response omitted from preview]" : redactText(content ?? "");
      resolve({
        id: crypto.randomUUID(), startedDateTime: entry.startedDateTime, time: entry.time,
        method: request.method, url: safeUrl(request.url), hostname: url.hostname, path: url.pathname,
        status: response.status, statusText: response.statusText, mimeType: response.content.mimeType,
        requestHeaders: redactHeaders(request.headers), responseHeaders: redactHeaders(response.headers),
        queryString: request.queryString.map(({name,value}) => ({name, value: /(token|secret|key|password|session)/i.test(name) ? "[REDACTED]" : value})),
        requestBody: redactText(postData), responseBody: body, responseSize: response.content.size,
        initiator: entry.initiator?.type
      });
    });
  });
}