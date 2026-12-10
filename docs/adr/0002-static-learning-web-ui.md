# Static learning web interface

Status: accepted

The RSI learning interface is a zero-dependency, read-only static site in `web/` that presents committed Artifact Snapshots from the four offline demos plus documented lab entries. It deliberately has no server-side command execution, model calls, accounts, CDN assets or external hosting: learners should understand a verified run before choosing to run commands themselves, and the same files must pass the repository's security checks. The rejected alternative was an interactive dashboard with live CLI/HTTP execution, which would create a second control plane and a new way to expose business context. The static server defaults to binding `0.0.0.0` for LAN access; this is still a read-only file server with no authentication or write path, so it must never be exposed to the public internet or used with real business files.
