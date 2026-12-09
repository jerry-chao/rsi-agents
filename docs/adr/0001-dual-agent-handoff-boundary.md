# Dual-agent handoff boundary

Status: accepted

The Payment Agent owns applicant clarification and out-of-repo redaction; the RSI Agent is an opencode coding-agent role that receives a versioned, redacted Handoff Package and proposes bounded improvements. We prototype the latter offline in `rsi-agents` first: no runtime service, no direct edits to `general-agents`, and no deployment rights. A handoff requires an enumerable trigger to survive applicant clarification and an LLM triage decision above a fixed threshold; deployment remains a separate human-approved action using the existing digest release path. We chose this boundary to keep payment state, credentials and WeCom identity out of the improvement loop, and to avoid a third long-running agent. The rejected alternative was a long-running rsi-agent service with direct repository write and deploy access, which would collapse the clarification, approval and release boundaries.
