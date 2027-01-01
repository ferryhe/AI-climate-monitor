# AI Climate Monitor

A lightweight climate research monitor for actuaries. Read monthly updates, executive summaries and events by publisher location. Use AI Insight to identify dates to watch and reports to read. The site runs as static files, with no API or database connection in the browser.

**Start here** — [Live monitor](https://ferryhe.github.io/AI-climate-monitor/) · [Operating guide](OPERATIONS.md) · [Archive contract](contracts/archive.ts)

With Node.js 26 LTS and npm 12, run `npm ci` and `npm run preview` to view the [local site](http://127.0.0.1:8766/). Run `npm run setup` before using the local editorial workflow. The public edition archive displays cleared records and source links. Original report downloads are currently unavailable.

The initial catalogue includes the first 15 updates and compact filter keys for the entire archive. Other pages, edition summaries, full-text search and calendar histories load on demand. The globe loads independently.

## Versions and dependencies

Reading the published site only requires a browser. Development, testing and offline PDF conversion use the tools below. Python is not required.

| Tool | Version | Where it is used |
| --- | --- | --- |
| [Node.js](https://nodejs.org/en/about/previous-releases) | 26.15.1 LTS for development and CI, minimum 22.18.0 | Runs the TypeScript CLI, preview and tests. The default is in [`.nvmrc`](.nvmrc). |
| [npm](https://www.npmjs.com/package/npm/v/12.2.3) | 12.2.3 with Node 26 | Installs the exact packages in [`package-lock.json`](package-lock.json) with `npm ci`. Use the bundled npm on older Node releases. |
| TypeScript / @types/node | 7.1.2 / 22.20.8 | Type checking and browser builds. Node types follow the oldest supported major. |
| @cantoo/pdf-lib | 2.11.1 | Reads PDF link rectangles and destinations locally. |
| [Poppler](https://poppler.freedesktop.org/) | [Windows 26.09.0](https://github.com/oschwartz10612/poppler-windows/releases/tag/v26.09.0-0) tested, Linux CI uses the Ubuntu package | PDF conversion and `npm run test:pdf` require `pdftotext` and `pdfinfo` on PATH. |
| playwright-core | 1.66.1 | Browser tests use a locally installed Google Chrome. |
| PostgreSQL | 16 | Database imports, backups and database tests. Optional for preview and PDF conversion. |

Select Node 26.15.1 with `nvm use` if your version manager reads `.nvmrc`, or [install it directly](https://nodejs.org/en/download/archive/v26.15.1). It ships with npm 11.21.3. To match CI, run the following in your Node 26 environment. The global install updates npm for that environment.

```sh
node -v
npm install --global npm@12.2.3
npm -v
npm ci
```

For PDF work, check `pdftotext -v` and `pdfinfo -v`, then run `npm run test:pdf`. See the [operating guide](OPERATIONS.md) for the full test and setup commands.

## Workspace design

Only the **AI-climate-monitor** subdirectory is a checkout of [ferryhe/AI-climate-monitor](https://github.com/ferryhe/AI-climate-monitor). Keep the parent directory outside Git. Work from the checkout when running commands.

| Folder relative to the workspace | Responsibility | Sync |
| --- | --- | --- |
| `AI-climate-monitor/web/` | TypeScript views for Updates, Executive Summary, Events, AI Insight and Sources, plus the shared explorer and globe | GitHub |
| `AI-climate-monitor/contracts/` | Versioned types and validation shared by the local writer and public reader | GitHub |
| `AI-climate-monitor/docs/` | Static Pages root, compiled browser modules, public monthly data and approved report links | GitHub and Pages |
| `AI-climate-monitor/toolkit/` | Reusable TypeScript commands, generic workflow templates, PostgreSQL migrations and future interfaces | GitHub |
| `AI-climate-monitor/tests/` | Contract, workflow and display checks with public or synthetic fixtures | GitHub |
| `local-skills/` | Workspace copies of the workflows, editable locally, grouped by task across all publishers | Local only |
| `local-information/inbox/` | Original PDFs and optional JSON sidecars | Local only |
| `local-information/review/` | Page evidence, proposed sources, extracted records and editorial decisions | Local only |
| `local-information/postgres/` | Dedicated PostgreSQL data directory | Local only |
| `local-information/backups/` | Database dumps stored separately from live data | Local only |
| `local-information/snapshots/` | Reserved source snapshots and future comparisons | Local only |
| `local-information/export/` | Staged public data for inspection before updating the checkout | Local only |

## How a report moves through the system

1. Extract text with page numbers from a PDF. Use a structured JSON import for a difficult layout, corrections or a preprocessed report. Keep the original document and its digest local.
2. Resolve publisher IDs against one registry. A new source is a data change. No per-publisher collector or skill is needed.
3. Review updates, summary points and event dates independently. Distinguish the reporting month from an item's publication date and an event's actual date. Preserve uncertain dates for review.
4. Store versions in PostgreSQL. A draft must never displace a previously approved edition. Keep internal evidence out of public releases.
5. Select the monthly dates and reports for AI Insight from the reviewed records. Link recommendations to evidence. Stage a public snapshot, inspect the diff and use a pull request to publish.
6. The browser reads the catalogue and the selected month's data. Source and geography filters share the same IDs across views. The monthly download is attached to the edition, independent of the filters.

## Design references

- [Actuarial AI Monitor](https://github.com/ferryhe/AI-Actuarial-CaseStudy) supplies the light interface, interactive globe and static Pages pattern.
- [Climate Monitor Wiki](https://github.com/ferryhe/climate_monitor_wiki) informs the PDF sections, source identity and separation of review from publication.
- [AI Actuarial Info Search](https://github.com/ferryhe/AI_actuarial_inforsearch) informs the independently callable tasks and structured inputs.

Monthly scheduling, pending checks, source snapshots, change detection and daily publication of Updates and Dates are extension points. No crawler, scheduler or live publishing job is enabled.

The globe adapts the TypeScript projection and presentation from [Actuarial AI Monitor](https://github.com/ferryhe/AI-Actuarial-CaseStudy/tree/35fdad7de10e639b8147c52988b7512870d576b7). Boundaries are derived from [Natural Earth](https://www.naturalearthdata.com/). The bundled D3 modules retain their [licenses](docs/vendor/).
