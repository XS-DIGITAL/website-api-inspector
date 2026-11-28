import type { CapturedRequest } from "./types";

export type EndpointSummary = {
  key: string; method: string; hostname: string; path: string; count: number;
  statuses: number[]; mimeTypes: string[]; labels: string[]; lastSeen: string;
  samples: CapturedRequest[];
};

export function groupEndpoints(requests: CapturedRequest[]): EndpointSummary[] {
  const map = new Map<string, EndpointSummary>();
  for (const request of requests) {
    const current = map.get(request.endpointKey) ?? {
      key: request.endpointKey, method: request.method, hostname: request.hostname, path: request.path,
      count: 0, statuses: [], mimeTypes: [], labels: [], lastSeen: request.startedDateTime, samples: []
    };
    current.count += 1;
    if (!current.statuses.includes(request.status)) current.statuses.push(request.status);
    if (request.mimeType && !current.mimeTypes.includes(request.mimeType)) current.mimeTypes.push(request.mimeType);
    if (request.label && !current.labels.includes(request.label)) current.labels.push(request.label);
    if (new Date(request.startedDateTime).getTime() > new Date(current.lastSeen).getTime()) current.lastSeen = request.startedDateTime;
    if (current.samples.length < 4) current.samples.push(request);
    map.set(request.endpointKey, current);
  }
  return [...map.values()].sort((a,b) => b.count-a.count);
}

export function inferAuth(requests: CapturedRequest[]): string[] {
  const findings: string[] = [];
  const authHeaders = new Set<string>();
  for (const request of requests) for (const header of request.requestHeaders) {
    if (/^(authorization|x-api-key|x-auth-token|x-access-token)$/i.test(header.name)) authHeaders.add(header.name.toLowerCase());
  }
  if (authHeaders.has("authorization")) findings.push("Authorization header observed. The value is redacted; inspect the original site's documented login flow to understand token lifecycle.");
  if (authHeaders.has("x-api-key")) findings.push("x-api-key header observed. Its value is redacted and should not be copied into a client app.");
  if (authHeaders.has("x-auth-token") || authHeaders.has("x-access-token")) findings.push("A custom authentication token header was observed. Token refresh and expiry behavior are not inferred from traffic alone.");
  if (requests.some(r => r.requestHeaders.some(h => /^cookie$/i.test(h.name)))) findings.push("Cookie-based session traffic observed. Cookie values are redacted; browser-managed cookies are not exported.");
  if (!findings.length) findings.push("No common authentication header pattern was detected in the captured sample. This does not prove the API is unauthenticated.");
  return findings;
}

export function buildMarkdownDocs(requests: CapturedRequest[]): string {
  const endpoints = groupEndpoints(requests);
  const lines = ["# API Notes", "", `Generated: ${new Date().toISOString()}`, "", "> Generated from observed browser traffic. This is an inferred reference, not an official API specification. Secret values are redacted.", ""];
  for (const endpoint of endpoints) {
    const sample = endpoint.samples[0];
    lines.push(`## ${endpoint.method} ${endpoint.path}`, "", `- Host: \`${endpoint.hostname}\``, `- Observed calls: ${endpoint.count}`, `- Status codes: ${endpoint.statuses.join(", ") || "Unknown"}`, `- Content types: ${endpoint.mimeTypes.join(", ") || "Unknown"}`);
    if (sample.label) lines.push(`- Interaction: ${sample.label}`);
    if (sample.notes) lines.push(`- Notes: ${sample.notes}`);
    if (sample.queryString.length) {
      lines.push("", "### Query parameters", "", "| Name | Observed value |", "|---|---|");
      for (const param of sample.queryString) lines.push(`| ${param.name} | ${param.value.replace(/\|/g,"\\|")} |`);
    }
    if (sample.requestHeaders.length) {
      lines.push("", "### Request headers", "", "| Header | Value |", "|---|---|");
      for (const header of sample.requestHeaders) lines.push(`| ${header.name} | ${header.value.replace(/\|/g,"\\|")} |`);
    }
    if (sample.requestBody) lines.push("", "### Example request body", "", "```", sample.requestBody, "```");
    if (sample.responseBody) lines.push("", "### Example response", "", "```", sample.responseBody.slice(0,6000), "```");
    lines.push("");
  }
  lines.push("## Authentication observations", "", ...inferAuth(requests).map(item => `- ${item}`), "");
  return lines.join("\n");
}
