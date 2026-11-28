# Website API Inspector

A local-first Chrome DevTools extension for inspecting network activity on websites you are authorized to test.

## Current status

**Early development — v0.1.0.** The initial dashboard and request-capture foundation are in place.

### Included
- Chrome Extension Manifest V3 scaffold
- Dedicated Chrome DevTools panel
- Live request capture through `chrome.devtools.network.onRequestFinished`
- Request metadata, query parameters, request/response headers and response body preview
- Search and HTTP method filtering
- Local JSON session export
- cURL generation for captured requests
- Basic redaction of sensitive headers and common JSON/query parameter secrets

### Planned
- More robust redaction for form-encoded and multipart payloads
- HAR export
- Endpoint grouping and interaction labeling
- Authentication/session pattern analysis
- Editable request replay with explicit user confirmation
- API documentation generation

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run build
```

The build output is written to `dist/`.

## Load in Chrome

1. Run `npm install` and `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the generated `dist` folder.
5. Open a website you are authorized to inspect.
6. Open DevTools (F12) and select **API Inspector**.

For development, run `npm run dev` and use the generated extension build workflow after changes. Vite's dev server is for UI iteration; Chrome loads the packaged files from `dist`.

## Privacy and safety

Captured traffic stays in the browser session and is not sent to a remote service. The extension redacts common secret-bearing headers and JSON keys by default. Treat exports as sensitive regardless: request and response bodies can contain personal or confidential data. Only inspect sites and accounts you are authorized to test. The extension does not bypass authentication, anti-bot controls, access controls, or other security restrictions.

## Architecture

- `manifest.json`: Extension metadata and permissions
- `src/devtools.ts`: Registers the DevTools panel
- `src/capture.ts`: Converts DevTools network entries into local records
- `src/security.ts`: Redaction helpers
- `src/ui/App.tsx`: Inspector workspace
- `src/ui/styles.css`: Dark developer dashboard
