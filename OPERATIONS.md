# Operating the monitor

Run the following commands from the **AI-climate-monitor** checkout. The parent directory contains this checkout, local workflow instructions and private state. Only the checkout has a Git remote. No collection service, database or model is required to read the site.

## Preview and verify

Use Node.js 24, npm and Chrome. The browser uses native ES modules. TypeScript and Playwright are development dependencies. The checked-in `docs/` directory works on any static host under a project subpath.

```powershell
npm ci
npm run setup
npm run check
npm run build
npm test
npm run test:browser
npm run preview
```

Open [the local preview](http://127.0.0.1:8766/). Setup creates sibling folders and a local password file. It copies each generic task guide into `../local-skills/climate-*/SKILL.md` only when missing. Compare a customized copy against the corresponding toolkit template when upgrading.

The site uses a multi-edition catalogue. Historical demonstration data lives in tests/fixtures. The map counts records by publisher location, including the publisher of an event announcement. ZZ covers global or unclassified organizations and remains filterable outside the map. Country shading preserves the alternatives available after keyword and source filters. The list and matching publishers also honor the selected country.

## Publish cleared display records without PDFs

Use version 2 for multiple editions in one month. Keep the offline review page, attachments, mail records, PostgreSQL receipts and source hashes local. Only proceed with explicit clearance covering the exact extracted records, including overview text, source profiles, date history and AI Insight. Approval of one batch does not cover future reports.

1. Run `npm run monitor -- public-archive <review-folder>` to calculate the proposed display revision and ordered list of PDF hashes locally. Check the list against the reviewed batch.
2. Once cleared, keep the matching JSON object in `public-display-approval.json` in the same private review folder. Run `npm run monitor -- public-archive <review-folder> <revision>`. The command verifies the document list, scope and content digest and stages only display fields in a new local export directory.
3. On a branch, replace `docs/data/catalog.json` and the matching `docs/data/archive` files with the staged set. Remove obsolete chunks, keep the globe files and inspect the decoded output. Make sure no private PDF, local path, credential or review link is present. Run the checks above and use a pull request.

The catalogue holds the first 15 updates and scope keys. Filenames in the archive carry content hashes. The browser decompresses gzip payloads using DecompressionStream. Only the selected summary and requested pages are needed to browse records. Full-text search loads the relevant edition indexes on first use. The PDF control displays “Not provided” for all editions in this format.

## Set up local PostgreSQL

```powershell
npm run monitor -- migrate
npm run monitor -- backup
```

The dedicated PostgreSQL 16 container uses a local data directory and exposes no host port. Stop it with `docker compose stop db`. Keep `../local-information/postgres-password` private. Backups are custom-format pg_dump files under `../local-information/backups`. Copy them to a separate protected backup location. Use pg_restore against a clean database to rehearse recovery. Back up original PDFs and review decisions separately.

With Docker Desktop running, both migrate and import-batch start the project service and wait for its final TCP listener inside the container. The importer connects to the postgres maintenance database, creates climate_monitor only if missing, then verifies the target with a SQL query before migration. If a first run previously stopped with a missing database, rerun the same command. Keep the existing data directory and password file in place. Native installations skip this automatic setup.

For an existing PostgreSQL installation, use a dedicated database with psql and pg_dump on PATH. Set `$env:CLIMATE_PSQL='1'` and use normal libpq environment or service settings. Run the migration in that database. CI runs `npm run test:postgres` on a disposable database named climate_ci. That test refuses an existing climate schema.

## Register publishers

Use one registry for all report sections. An example input file named sources.json follows.

```json
[
  {"id":"wmo","name":"World Meteorological Organization","country":"CH","url":"https://wmo.int/"}
]
```

```powershell
npm run monitor -- registry ../local-information/review/sources.json
npm run monitor -- registry
```

An existing ID updates that profile. Missing IDs in a batch remain untouched. Changing the profile creates a new snapshot on the next submission that references it. The catalogue uses the most recently approved profile for each referenced source. An unused or draft-only publisher stays local.

## Convert a PDF or use JSON

Only PDF conversion needs Python. Install uv and Poppler (`pdftotext` and `pdfinfo`). Python 3.13 is the minimum. The checkout pins 3.14 for development. CI checks the locked dependencies, Ruff and the PDF helper on both versions.

```powershell
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run python -m unittest discover -s tests
```

Use `uv run ruff format .` to apply formatting. For production conversion, after the dependency checks and tests pass on 3.14, run `uv sync --locked --no-dev --python 3.14`. This installs pypdf without Ruff. The converter uses the checkout's `.venv` directly, so conversion works offline without activation. An explicit `CLIMATE_PYTHON` interpreter takes precedence. Without either, the converter tries system Python. Custom interpreters need the locked pypdf version.

```powershell
npm run monitor -- pdf ../local-information/inbox/report.pdf 2026-10
```

The offline converter supports the monthly and numbered committee report layouts. Python reads PDF link rectangles. The parsing, reconciliation and review pages use TypeScript. PostgreSQL is optional for conversion.

Keep each original PDF in the private inbox. Use the month at the end of the reporting period. Each run writes to `../local-information/review/<month>/<pdf-sha256>/<output-hash>/`. A matching run verifies and reuses identical files. Changed outputs get a separate directory. The private review.html opens offline with search and links to the original pages. It includes separate entries for publisher narratives, appendix coverage rows and publication references. The archive counts distinct reconciled source names.

| File | Content |
| --- | --- |
| sources.json | Coverage, publisher sections, links to update references and any publication index |
| updates.json | Complete updates, original labels, citations, page references and supplementary material |
| dates.json | Calendar rows, date qualifiers, hosts, relevance, context and additional mentions |
| executive-summary.json | All summary sections including unnumbered text |
| pages.txt and evidence.json | Full layout text, original word positions, line and section references, link rectangles and destinations |
| validation.json and checksums.json | Cover checks, counts, ambiguous date references, missing link flags and SHA-256 per output |
| draft.json | Private database intake with the four parts and review flags |

### Batch conversion

Place selection.json under a private review subfolder. Each entry needs filename and month. Add edition, size, sha256, counts and note when known. Prefer independent counts from the originals. Use the edition value `monthly` for the inaugural format. Keep sender and message provenance in the private manifest. A sample follows.

```json
[
  {"filename":"report.pdf","month":"2026-10","edition":"12b",
   "counts":{"pages":50,"updates":80,"dates":30,"developments":8},
   "note":"Revision confirmed in the sending thread."}
]
```

```powershell
npm run monitor -- archive ../local-information/review/batch/selection.json
```

The command checks documents sequentially and returns a versioned HTML index after all checks pass. A duplicate file hash, inconsistent count, missing section or unassigned annotation stops the batch. Previous conversions are preserved. Scanned, rotated and unfamiliar layouts need manual review. A passed structural check does not establish accurate interpretation of each claim or permission to publish.

### Local globe and cross-report calendar

Order the manifest from oldest to newest, or include an ISO timestamp in each received field. The archive command prints a private batch manifest path. In the same review folder, create dashboard.json with that manifest filename. An older conversion-audit.json file can be used by omitting audit.

```json
{
  "audit":"batch-123456789abc.json",
  "locations":{"Example Council":{"name":"Council","country":"CA"}},
  "reviewed":[]
}
```

Location keys are exact publisher or host labels. Give aliases a shared name and ISO country. Locations refer to the source organization. Global or unresolved labels default to ZZ. Keep all assignment and review files private.

Repeated dates with matching normalized title, source, date label, day range and category are grouped automatically. To combine renamed or corrected events, add objects to reviewed with a reason and a refs array of `<PDF SHA-256>/<calendar reference>` strings. Check each against the original. Do not merge different deadlines, consultations or meetings just because a date matches. A report can contribute at most one row to a group. Original shows the latest wording and expandable history across reports. A specific report shows its own version.

For a reviewed calendar, copy the previous private date-review.json into the new batch and run `npm.cmd run monitor -- curate-dates ../local-information/review/batch`. A missing or incomplete review produces a pending-dates file and stops. Set asOf to the review day and supply one decision in entries per latest document digest and row reference. Use an uppercase activity category and a separate status. Recheck earlier forecasts against new updates. Published needs an actual day, dateLabel, note and matching updates references or a verified HTTPS url. A past date alone establishes no outcome. Supply until with day, month or year precision for forecast windows and long-term targets.

Rerun curate-dates to verify a separate versioned SQLite file. Query the dates view for section_at_review, latest_ref, history and linked_updates. The offline dashboard validates this snapshot and embeds its decisions. Curated shows the latest assessment for events mentioned in the selected reports and recalculates expiry by local day. Batches without a review retain the original-only view. Neither review nor dashboard writes to PostgreSQL.

```powershell
npm.cmd run monitor -- dashboard ../local-information/review/batch
npm.cmd run monitor -- import-batch ../local-information/review/batch
```

The first command writes the private offline Climate-Monitor.html at workspace level and a versioned calendar with full histories in the review folder. It runs independently of the database. The second command needs a running local Docker engine or the dedicated native database setup above. It starts the local Compose database, migrates the schema, stores the exact drafts and date groups in a transaction, reconciles counts and writes a backup and receipt. Repeating a batch reuses the same revision. Filter climate.private_dates by the revision in the receipt. The original calendar entries and complete summary sections remain in climate.candidates. These commands never update the public site.

### Private intake and separate release decisions

Use the printed draft path for local intake.

```powershell
$draft = Read-Host 'Paste the draft path'
npm run monitor -- intake "$draft"
```

Intake stores private evidence in climate.intake. Run the migration to expose individual entries through climate.candidates and coverage and publisher evidence through climate.intake_sources. The committee converter sets restricted to true. Keep those reports outside the release process. Link rectangles and printed addresses need independent verification.

Use `npm run monitor -- resolve <draft> <decision>` for separately cleared documents only. It excludes drafts flagged as restricted. A decision JSON explicitly selects candidate references. Provide any missing exact dates and use optional title, text and endDate corrections when warranted. Example structure with illustrative values follows.

```json
{
  "reportUrl":"https://example.org/2026-10.pdf",
  "selected":[
    {"ref":"u1","sourceId":"wmo","url":"https://wmo.int/"},
    {"ref":"s1","sourceId":"wmo","url":"https://wmo.int/","date":"2026-10-12"},
    {"ref":"e1","sourceId":"wmo","url":"https://wmo.int/"}
  ],
  "insight":[]
}
```

For a preprocessed report use the [edition JSON](docs/data/months/2025-03.json) as the shape, omit the sample flag and supply the complete monthly set. One month can combine multiple reports. Prefix IDs with the issue identifier when item numbers repeat. Preserve original evidence and decisions locally. Use a publication date for an update, the briefing date for a summary and the actual start and optional end date for an event. Uncertain calendar windows stay in review.

## Prepare AI Insight

### Private report batches

Run these jobs from the project checkout. The first command creates a local reading list using terms from the overview and leading developments. It prioritizes dated deadlines and reviews relative to each edition. Use the full report to check timing, status, relevance and missing candidates.

```sh
npm run monitor -- highlight-candidates ../local-information/review/batch
```

Write `highlight-picks.json` inside that review folder. Include one object per PDF. Use its full SHA-256 as `issue`, a one-sentence introduction of up to 240 characters and one to three choices per section. Each reason can have up to 180 characters. Use the edition cutoff when referring to upcoming dates. Preserve uncertainty and distinguish consultations from effective dates.

```json
[{
  "issue":"<PDF SHA-256>",
  "introduction":"A brief introduction to the edition.",
  "dates":[{"ref":"e1","reason":"Explain why this date matters."}],
  "updates":[{"ref":"u1","reason":"Identify the decision this evidence informs."}]
}]
```

```sh
npm run monitor -- highlights ../local-information/review/batch
npm run monitor -- dashboard ../local-information/review/batch
```

The first command validates every reference and saves a versioned briefing. The second rebuilds the offline page. Neither sends reports to a model or updates PostgreSQL. The dashboard uses published links embedded in the report or printed addresses. For an event missing a link, an optional private `originals.json` maps `<PDF SHA-256>/e1` to a related update such as `<PDF SHA-256>/u3`. Check the relationship manually. The page labels these references, links from another occurrence of the same event, and fallbacks to the original PDF page.

### Link the main Executive Summary

After checking Updates and Dates, review each numbered development (including Top Developments) and each Time-Sensitive item. Match the subject, organisation and milestone within the same edition. Check shared dates and items containing several deadlines individually. Check the actual target of any inherited event link. Prefer a specific announcement over a generic page. Leave uncertain matches unlinked.

In the new private batch, carry forward and extend `summary-links.json`. Key each selection by the main PDF SHA-256 and summary reference. Use the exact, unique opening words of each item in reading order, starting at the first character. Include unlinked items with empty `refs`. For example, a time-sensitive section may contain two items on the same day.

```json
{
  "<sha256>/s1": [{"start":"The forecasts","refs":["u15","u7"]}],
  "<sha256>/section-9": [
    {"start":"14 Jan — webinar","refs":["e16"]},
    {"start":"14 Jan — release","refs":["e17"]}
  ]
}
```

The dashboard and display export use the record’s embedded links or its primary fallback link. For a verified match from another edition, such as a recording replacing an expired registration page, use the full `<other-sha256>/u7` reference. Without a selection, the original text stays unchanged. Check the expanded sections and the display revision before requesting clearance.

### Import an accompanying two-page summary

In the private selection.json, add a nested `companion` object on the matching main PDF with `filename`, `size` in bytes and `sha256`. Keep both originals in the private inbox. Run these commands after preparing the batch manifest and dashboard settings.

```sh
npm run monitor -- import-insight ../local-information/review/batch
npm run monitor -- highlights ../local-information/review/batch
npm run monitor -- dashboard ../local-information/review/batch
```

The first command saves a versioned review copy. The offline dashboard reads the same selection and checks the originals again. It offers the imported summary alongside generated highlights and uses the latter for reports without a companion. The main report supplies the calendar and full Executive Summary. Companion rows must match that report. Check the three time windows, omissions, decision table and internal-use notice against both pages. A cleared display export includes the imported introduction and linked sections alongside generated highlights. Attachments, internal decisions and notices stay private. Companion rows do not affect database date counts. When a date review exists, inspect the separate curated display records and their public update references as part of the same approval.

For automatic local extracts, use `{"issue":"<PDF SHA-256>","auto":true}` as that report’s entry in highlight-picks.json. This ranks candidates and takes short excerpts without calling a hosted model. Use the explicit picks format above to retain reviewed AI writing.

### Public editions

Use the optional `category` on events for uppercase types such as `REVIEW` or `DEADLINE`. The calendar defaults to today and forthcoming dates, including events still in progress. Use Past & closed for historical dates. Select All dates to include imprecise dates in the offline archive.

Set the main summary item's `section` to `overview`. Give the other items section labels and keep consecutive items together in report order. The optional edition `introduction` appears above the two insight sections.

```powershell
npm run monitor -- insight ../local-information/review/edition.json
```

The command separates dates and reports for the local AI editor. Each selection needs a target item ID and a reason. Check every recommendation before approval. To inspect the sample without PostgreSQL use `npm run monitor -- insight tests/fixtures/months/2025-03.json tests/fixtures/catalog.json`.

## Review and publish a single-edition-per-month catalogue (version 1)

This older workflow replaces the multi-edition catalogue if deployed. Omit `reportUrl` to disable downloads.

1. Review the full month and verify publication rights for every claim, source URL and download. The monthly report may use an approved HTTPS URL or `reports/YYYY-MM.pdf` under docs. For a remote file, the host controls whether a browser downloads or opens it.
2. Run `npm run monitor -- submit <edition.json>`. Record the returned SHA-256 revision. This freezes the edition and referenced source profiles in climate.editions. Query climate.records to inspect the normalized records. A new submission leaves the approved pointer unchanged.
3. When authorized for the exact revision, run `npm run monitor -- approve <revision> --public`. This appends a local approval and updates the monthly selection in climate.published. Reapproving an older revision can intentionally restore it.
4. Run `npm run monitor -- stage`. The command creates a fresh release directory under the local export folder. It only reads approved releases. Check the catalogue, source changes and all monthly files. Confirm previously published months are present. Keep the two historical examples out of a live catalogue unless explicitly wanted.
5. On a working branch, copy the reviewed catalog.json and months files into docs/data. Leave country-boundaries.json in place. Review any approved PDF under docs/reports separately. Rebuild, test and inspect the Git diff. Open a pull request. No CLI command commits, pushes, merges or deploys.
6. To host after merge, use GitHub Pages with main and /docs. A branch or a pull request alone does not activate hosting.

## Extending one task

Each display section has its own renderer under web. The shared explorer is responsible for source joins, counts and filtering. Keep the schema in contracts and recompile the browser after changing it. The PDF reader dispatches independent parsers in toolkit/updates, toolkit/summary and toolkit/events. Add layout fixtures to tests before changing recognition rules. SQL access is confined to toolkit/storage and the local domain modules.

The six directories under toolkit/future contain TypeScript interfaces only. Monthly intake and pending checks can emit review tasks. Source snapshots and change detection can feed new candidates into intake. Daily updates and daily dates can prepare separate review batches. None has a scheduler, network collector or publication authority.
