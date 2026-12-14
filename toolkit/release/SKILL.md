---
name: climate-release
description: Review a local climate edition, approve an exact revision when authorized and stage its public snapshot for a GitHub pull request.
---

From AI-climate-monitor follow OPERATIONS.md. Confirm the edition and PDF are cleared for external circulation. Inspect all source mappings, dates, summary claims and AI Insight targets. Compare the full monthly set against the previous release so omissions are intentional.

Use `npm run monitor -- submit <edition>` and retain the returned hash. Approval must be explicitly authorized for that exact content. Only then run `npm run monitor -- approve <revision> --public`. Run `npm run monitor -- stage`, inspect the catalogue and every changed month, and copy only reviewed public data to docs/data on a branch. Preserve country boundaries and verify the PDF link. Run checks and preview the site. Use a pull request. Keep credentials, drafts, original inputs, backups and local paths out of Git.
