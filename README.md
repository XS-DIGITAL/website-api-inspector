# Website API Inspector

A local-first Chrome DevTools extension for inspecting network activity on websites you own or are authorized to test.

## Features

- Chrome Extension Manifest V3 with a dedicated DevTools panel.
- Live request capture for methods, URLs, status, timing, initiator, query parameters, headers, request payloads and response previews.
- Search across URLs and captured text, plus method and status filters.
- Endpoint explorer grouped by HTTP method, host and path.
- Per-request interaction labels and developer notes.
- Authentication-pattern observations for common auth headers and cookie sessions.
- Generated Markdown API notes with example request/response data.
- JSON session export and sanitized HAR 1.2 export.
- cURL generation with redacted secrets omitted.
- Explicit request replay editor, restricted to the inspected page's same origin.
- Local session persistence through Chrome storage.

## Important capture behavior

The DevTools panel must be open before the activity you want to capture. Open DevTools, select **API Inspector**, then reload the inspected website and perform the workflows you want to document. Chrome's DevTools network event stream is not a reliable way to recover traffic from before the panel was opened.

The panel stores its current capture session in the extension's local Chrome storage. Use **Clear session** when you want to remove the saved capture.

## Install from source

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run build
```

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose the generated `dist` folder.
4. Open the site you are authorized to inspect.
5. Open DevTools and select **API Inspector**.
6. Reload the site while the panel is open to capture its requests.

After pulling code changes, run `npm run build` again and click **Reload** on the extension card in Chrome.

## Request replay

Replay is deliberately constrained to the inspected page's current origin. It runs from that page's context so same-origin browser session behavior can be tested. Cross-origin replay is blocked. Review the method, URL, headers and body before executing. Replay may trigger real actions on the website; use a test account and safe test data.

## Privacy and security

Traffic is processed locally in the extension. Common sensitive headers and common secret-like JSON, query and form fields are redacted on a best-effort basis. Redaction is not guaranteed for arbitrary formats, nested binary payloads, unusual secret field names, or values embedded in free text. Treat every export as sensitive and review it before sharing. Cookie and authorization values are not exported as replay headers.

Authentication insights are heuristics only. They do not discover passwords, bypass access controls, defeat anti-bot protections, or infer undocumented token refresh mechanisms. Do not use this extension to access accounts, APIs, or data without permission.

## Build

A GitHub Actions workflow runs the TypeScript/Vite production build on pushes and pull requests to `main`, then uploads the `dist/` folder as an artifact.
