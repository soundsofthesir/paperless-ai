# Fork notes

This is soundsofthesir/paperless-ai, a fork of [clusterzx/paperless-ai](https://github.com/clusterzx/paperless-ai).
Remotes: `origin` is the fork, `upstream` is clusterzx.

## What the fork adds

**Summary and digital version.** After the normal analysis, a second AI request rewrites the document
text as a reflowing, email-style Markdown message (tables recreated, page numbers and repeated
headers dropped) and writes a one to three sentence summary. The document page opens on this
"Digital" view; "Original" shows the file.

- Server: `src/server/digital/` (prompt, answer parsing, repository), called from
  `ProcessingEngine.run` after the analysis is applied. A failure only logs a warning.
- Setting: `processing.functions.digitalVersion` (on by default), Settings, card "What the AI may change".
  Documents analysed before the fork get a digital version with "Analyse again".
- API: `GET /api/documents/:id/digital` returns the version or `null`.
- Storage: table `document_digital`, created with `CREATE TABLE IF NOT EXISTS` in `DigitalRepo`,
  not as a numbered migration, so it never takes a migration number a later upstream release uses.
- Tests: `test/digital/`, `test/integration/digital.test.ts`. The shared test harness switches the
  feature off so upstream's tests, which count AI requests, stay unchanged.

## Pulling upstream releases

```
git fetch upstream --tags
git checkout main && git merge upstream/main   # or rebase a feature branch onto upstream/main
npm ci && npm run check && npm run build
git push
```

Two upstream tests fail on this Mac with or without the fork's changes
(`test/util/http.test.ts` header timeouts, `test/integration/intakeRules.test.ts` watch folder guards).

## Image and deployment

`.github/workflows/fork-image.yml` builds `ghcr.io/soundsofthesir/paperless-ai:latest` (amd64, CPU)
on every push to `main`. Tower runs that image in place of `clusterzx/paperless-ai:latest`, with the
same `docker run` flags.
