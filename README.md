# OpenCSG Automation Tests

This repository contains two interview automation test tasks based on OpenCSG projects.

## API Automation

Project: `api/csghub-lite`

Added smoke-level API tests in:

- `api/csghub-lite/internal/server/api_automation_test.go`

Suggested command:

```bash
cd api/csghub-lite
go test ./internal/server -run TestAPIAutomationSmokeSuite
```

The test suite covers health checks, pipeline tag response structure, local model error handling, and OpenAI-compatible request validation.

## UI Automation

Project: `ui/csgclaw`

Added Playwright E2E tests in:

- `ui/csgclaw/web/app/playwright.config.ts`
- `ui/csgclaw/web/app/tests/e2e/workspace.spec.ts`

Suggested command:

```bash
cd ui/csgclaw
./scripts/web-pnpm.sh install --frozen-lockfile
./scripts/web-pnpm.sh test:e2e
```

The UI tests start the Vite web app, mock backend API responses, verify the workspace renders, switch core sections, and send a room message through the composer.

## Local Verification Notes

- `./scripts/web-pnpm.sh test:e2e` passed locally for `ui/csgclaw`.
- API tests were added but not executed locally because the current machine did not have the Go toolchain installed.
