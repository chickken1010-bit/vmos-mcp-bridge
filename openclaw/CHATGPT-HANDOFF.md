# ChatGPT ↔ OpenClaw handoff design

This is a design contract, not a live integration. ChatGPT cannot invoke OpenClaw merely because both are configured on Railway.

## Minimal contract

ChatGPT submits an authenticated job to a small task gateway. OpenClaw polls/receives the job, runs it, and posts a result. The gateway stores only job metadata and status; large media files live in persistent object storage or GitHub Releases/user storage.

### Job shape

```json
{
  "id": "server-generated-uuid",
  "type": "content.create",
  "goal": "Create a 30-second vertical explainer about ...",
  "constraints": {
    "budget_usd": 0,
    "publish_mode": "draft_only",
    "max_retries_per_step": 2
  },
  "created_at": "ISO-8601 timestamp"
}
```

### State machine

```
queued -> accepted -> running -> review_required -> completed
                                   |                  |
                                   +-> blocked        +-> failed
```

- The gateway generates job IDs; clients cannot choose or overwrite them.
- Every request uses TLS and a high-entropy bearer token stored as a secret.
- Validate JSON schema, request size, allowed job types, and rate limits.
- Never expose the VMOS bridge token to ChatGPT or content-generation tools.
- Never let a job increase its own budget or switch from draft-only to public publishing.
- Record tool name, timestamps, result status, and bounded error details; redact credentials.
- Provide cancellation and a maximum execution deadline.
- Public publishing and paid API calls require a separate explicit approval event.

## Free-tier implementation order

1. Keep the existing VMOS Bridge unchanged.
2. Build and test the job schema and state machine locally or in GitHub Actions.
3. Store workflow definitions and content artifacts in the private project repository or user-controlled storage.
4. Only deploy a gateway when a suitable free host and persistent storage are verified.
5. Connect OpenClaw to the VMOS MCP endpoint from its own host.
6. Add media-provider adapters only after checking whether the provider has a genuine free tier and an allowed API.

## Why not put all of this on current Railway Free?

The existing bridge is already a live service. The Free service limit is too small for a reliable OpenClaw Gateway plus media processing, and adding another process to the bridge risks breaking the working VMOS control path. The free-tier plan therefore separates development artifacts from runtime deployment.
