---
name: climate-registry
description: Register and maintain publishers for the AI Climate Monitor from new report evidence or JSON. Use for source additions, corrections and duplicate checks.
---

Run commands from the AI-climate-monitor checkout. Read the current list with `npm run monitor -- registry`. Match the official organization name and canonical website before adding an ID. Reuse a stable ID when a name changes. Resolve parent bodies versus subsidiaries explicitly.

Prepare a JSON array under ../local-information/review. Each entry needs id, name, country and url. Use publisher country in ISO alpha-2, or ZZ for global or unclassified organizations. Verify public HTTPS URLs. Do not infer location from event venues. Review the delta. Run `npm run monitor -- registry <file>` and read the list again. Report new, changed and unresolved sources. Share this workflow across all publishers.
