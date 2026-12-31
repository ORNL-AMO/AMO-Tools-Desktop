# Agent Orientation: AMO-Tools-Desktop

Start here for repo-wide context. If you are working in a subdirectory that has its own `AGENTS.md`, read that file as well; local files carry the detailed guidance for that part of the tree.

## Project Context

AMO-Tools-Desktop is the MEASUR application: an Angular web app packaged for both web and Electron desktop runtimes. Its calculation backend is `measur-tools-suite`, a C++ library compiled to WebAssembly and distributed through npm.

The AMO-Tools-Desktop and MEASUR-Tools-Suite projects are maintained by the same team. Suite changes often require adapter, model, dependency, or verification updates in this repository.

## Documentation Map

Read only the documents relevant to the current task; this map is not a required-reading list.

- `ARCHITECTURE.md`: stable, human-facing overview of the application structure and major runtime boundaries.
- `docs/architecture/measur-tools-suite-integration.md`: how the WebAssembly suite is loaded and adapted.
- `docs/development/suite-coordination.md`: task-specific workflow for coordinated Suite changes; load it through the `suite-coordination` skill when the task matches that skill.
- `docs/architecture/data-persistence.md`: IndexedDB, default data, backups, and saved assessment data.
- `docs/architecture/build-and-runtime.md`: Angular, Electron, process-flow component, and WASM build/runtime concerns.
- `docs/release-process.md`: CI/CD gates, version policy, release promotion and hotfixes, macOS runner, and failure/retry workflow. Read it when changing release workflows; preserve the same-run desktop gate and preceding-release checks.
- `docs/architecture/main-tab-routing.md`: how assessment and inventory main tabs route through the URL, the shared helpers, and the standard for new module routing.
- `docs/testing/assessment-regression-tests.md`: how calculation-regression corpora work and how to extend the pattern to another assessment.
- `docs/adr/0001-suite-api-boundary.md`: decision record for keeping suite calls behind `src/app/tools-suite-api/`.
- `src/app/tools-suite-api/AGENTS.md`: detailed guidance for suite wrapper services, typings, Emscripten object cleanup, and suite migration work.
- `scripts/compressed-air-regression-tests/AGENTS.md`: fixture, privacy, comparison, reporting, and baseline workflow for compressed-air regression tests.
- `src/app/compressed-air-assessment/calculations/regression-tests/AGENTS.md`: browser runner, real-WASM calculation, and synthetic-fixture guidance.
- `process-flow-diagram-component/AGENTS.md`: guidance for the React process-flow package.

## Repo-Wide Rules

- Keep calculation calls behind the intended adapter boundary in `src/app/tools-suite-api/`. Do not add new direct `measur-tools-suite` or `ToolsSuiteModule` usage in Angular components, feature services, reducers, or UI code.
- Keep the root `package.json` and `process-flow-diagram-component/package.json` `measur-tools-suite` versions aligned.
- Use the installed suite declarations in `node_modules/measur-tools-suite/ts_def/` when updating suite-facing code.
- Preserve existing units, percentage conventions, and saved data shapes unless the requested change intentionally updates them.
- Treat default database data carefully. Reseeding or changing default records can affect existing IndexedDB state and user-defined materials.
- Follow `CODING_STYLE_GUIDE.MD` for new Angular/TypeScript code; consistency with the surrounding code wins over it in legacy areas.
- Keep changes scoped to the affected feature, adapter, or package. If a suite change alters calculation meaning, trace it from input form to wrapper, result display, reports/exports, and saved assessment data.

## Pull Requests

The pull request guidelines in `CONTRIBUTING.md` apply to every PR; these are the additional rules for agents opening PRs. Suite-facing work is coordinated in the Desktop issue, see `docs/development/suite-coordination.md`.

- Base branch: `develop`, or the `epic-*` branch the work belongs to. Only release and hotfix PRs target `master` (see `docs/release-process.md`).
- Title: `Issue <number>: <short description paraphrasing the issue title>`, e.g. `Issue 8645: Populate Total Outflow field`. The older `Issue 8645 - …` form is still accepted; prefer the colon.
- Body: fill in `.github/pull_request_template.md`. Keep every `<!-- -->` comment; write below each one.
- Summary: written in simple, concise language, under 100 words, and says why the change is made. No file names or code references.
- Changes: a bulleted list or concise write-up of what behaves differently, not an exhaustive breakdown or a list of files. If a full breakdown is needed, add an optional `## Details` section after Changes.
- Exceptions: note any exception to the `CONTRIBUTING.md` guidelines in Changes.
- First line of the body: the bare issue number on its own line, e.g. `#8645` (the last line is also accepted). Do not use `Closes #8645`; issues stay open through QA.
- No linked issue: title the PR `No issue: <short description>` and use `No issue: <one-line reason>` in place of the issue number line.
- History: no merge commits in the PR branch; rebase or cherry-pick instead.

## Task-Specific Workflows

Suite coordination guidance is task-specific. Use the `suite-coordination` skill when a task changes a Suite API, calculation behavior, Suite-backed default data, declarations, dependency version, or WASM packaging, or when it coordinates linked Suite/Desktop issues, pull requests, or releases. Do not load that workflow for ordinary Desktop work.

## Resetting Dependencies and Build Output

Never delete `node_modules`, `dist`, or lockfiles with `rm -rf` or another direct shell delete. Managed endpoint security on developer machines can treat bulk deletes as malicious and terminate the agent. Use the repo scripts instead:

- `npm run reset`: removes `node_modules`, `dist`, and `package-lock.json` in the root and `process-flow-diagram-component/`.
- `npm run install-packages`: reinstalls dependencies in both.

`npm run reset` also deletes the lockfiles. Unless a lockfile change is intended, restore them before reinstalling: `git checkout -- package-lock.json process-flow-diagram-component/package-lock.json`.

## Useful Search Patterns

- Find suite wrappers: `rg "ToolsSuiteModule" src/app/tools-suite-api`
- Find direct suite usage outside the Angular wrapper boundary: `rg "ToolsSuiteModule|measur-tools-suite" src/app process-flow-diagram-component/src`
- Find suite dependency pins: `rg "\"measur-tools-suite\"" package.json process-flow-diagram-component/package.json`
- Find suite declarations: `rg "ClassOrMethodName" node_modules/measur-tools-suite/ts_def`

## Verification

Use the narrowest verification that covers the change:

- Suite wrapper typecheck: `npx tsc -p src/tsconfig.app.json --noEmit`
- Root app build: `npm run build`
- Root app tests: `npm test` (Angular/Karma, ChromeHeadless); single spec: `ng test --include='**/path/to/file.spec.ts'`
- Process-flow component tests: run from `process-flow-diagram-component/` with `npm run test` (Vitest)
- Process-flow component typecheck: run from `process-flow-diagram-component/` with `npm run test:typecheck`

For runtime checks, `npm run start` builds the process-flow component and serves the Angular app. Use Electron-specific testing when a change touches `ElectronService`, desktop packaging, file paths, preload/main process behavior, backups, or WASM `locateFile` behavior.
