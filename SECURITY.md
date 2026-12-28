# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting
(the "Security" tab of this repository, then "Report a vulnerability").

Include what you found, how to reproduce it and what the impact could be. You will get a reply as soon as possible.

## What the extension does and does not do

- It sends no data anywhere on its own; the recording stays in the browser's local extension storage. The optional **Send to Forge** button only POSTs the export to `http://127.0.0.1:4177/api/load` when you explicitly click it.
- It never stores the value of a cookie, authorization header or token header by default. Of those it keeps at most a short fingerprint (12 characters of a SHA-256). Other headers are kept as names, plus a short list of harmless values (see the README). The setting "Analyse headers" turns it off.
- An optional setting, "Include local session & custom headers (local testing only)", is **off by default**. When explicitly enabled, custom request header values and raw session/auth headers are stored locally and included in JSON exports for local replay or API client generation. Never commit or share exports recorded with this setting enabled.
- It has no host permissions and runs no code inside the pages you visit.
- Recordings can contain personal data when "Keep example values and sample calls" is on. Handle exports accordingly.
