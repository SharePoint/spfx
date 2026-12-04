# SPFx CLI testing framework implementation plan

## Status and baseline

- Implementation is prepared as dependent local layers: the focused rendering fix, core framework/GitHub tests, then separate Azure release enforcement. The original planning branch remains unchanged. This reviewed specification includes the upper Azure layer's requirements; core alone does not enable them. Local validation and outstanding rollout prerequisites are documented in [Building and testing](building-and-testing.md), not claimed as hosted execution evidence.
- Baseline: freshly fetched `origin/main`, commit `d36795657f289235bff03548e6d6634a2064d784`, inspected December 2, 2026.
- Planning branch: `ctanlimco/cli-testing-framework-plan`.
- The separate SPA work is not a dependency, fixture, or implementation reference. This baseline has 20 templates: three web parts, eight extensions, five ACEs, three Copilot components, and one library, targeting SPFx 1.24.1.
- Preserve existing CLI behavior and existing required checks. Do not promise hosted SharePoint behavior from scaffolding/build tests.

## 1. Objective and non-goals

Prove separately that the engine behaves correctly, the CLI composes it correctly, rendered templates satisfy independent contracts, and normal consumer projects install, build, and package outside Rush. Finally, prove that the exact CLI/API archives selected for publication work without workspace resolution.

Keep Jest, Heft, Rush, and the shared rig. Do not adopt another test runner, create a generic test DSL, duplicate the production engine, or replace existing tests with snapshots of newly generated expectations.

Out of scope: tenant authentication/deployment, browser automation, running `heft start`, installing certificates, the Yeoman generator, runtime feature implementation, SDK upgrades, and unrelated dependency cleanup. Live-source checks are optional external smoke checks, not substitutes for local-source acceptance.

## 2. Existing architecture and evidence

| Area                          | Baseline files                                                                                                  | Preserve / extend                                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| API unit and disk integration | `api/spfx-template-api/src/**/test/*.test.ts`, especially `writing/test/SPFxTemplateWriter.integration.test.ts` | Mock external boundaries in unit tests; use real isolated directories for file behavior.                                                             |
| CLI unit tests                | `apps/spfx-cli/src/cli/actions/tests/*.test.ts`                                                                 | Parser, source precedence, package-manager execution/failures, terminal snapshots.                                                                   |
| Template parity               | `tests/spfx-template-test/src/tests/templates.test.ts`                                                          | Real CLI subprocess, explicit canonical inputs, file inventory/content comparison; binary comparison exists.                                         |
| CLI helper                    | `tests/spfx-template-test/src/tests/testUtilities.ts`                                                           | Currently always sets `SPFX_CI_MODE=1`, chooses `--package-manager none`, and runs from the repo root. Do not use unchanged for consumer acceptance. |
| Composition                   | `tests/spfx-template-test/src/tests/multi-component.test.ts`                                                    | One web-part then application-customizer scenario and merged-file snapshots.                                                                         |
| Incremental inputs            | `tests/spfx-template-test/config/rush-project.json`                                                             | Currently declares template inputs, but not the external example trees used in comparisons.                                                          |
| Shared reporting/build        | `tools/spfx-cli-build-rig/profiles/default/config/`, `tsconfig-base.json`                                       | Jest/JUnit/V8 coverage already configured. Confirm effective coverage roots: config names `lib-commonjs`, while TypeScript declares `lib`.           |
| PR CI                         | `.github/workflows/ci.yml`                                                                                      | Existing Ubuntu Node 22/24/26 and Windows Node 24 matrix runs Rush install and `test-and-package-solution`.                                          |
| Publication                   | `common/config/azure-pipelines/bump-versions.yaml`, `spfx-esrp-publish.yaml`, `templates/pack.yaml`             | Versioning builds/packs archives; publishing downloads those archives, uses ESRP, then verifies npm tags and creates GitHub releases.                |

Important distinctions: Rush `build` is build-only; `test` adds Jest; `test-and-package-solution` also packages committed examples. All current template `build` scripts already run `heft test --clean --production && heft package-solution --production`; they do not have separate `test` or `package-solution` npm scripts. Do not invent those scripts or run the same composite build three times.

## 3. Implementation layout and ownership

Extend the existing template-test project for fast deterministic tests. Add two private Rush projects: `@microsoft/spfx-cli-acceptance` at `tests/spfx-cli-acceptance/` for the network/install-heavy orchestration and its Jest unit tests, and `@microsoft/spfx-test-contracts` at `tools/spfx-test-contracts/` for the small authoritative test catalog/scenario-policy/schema shared with release verification. Both are `private: true`, `shouldPublish: false`, and have no version policy.

Proposed modules (names may be adjusted consistently, responsibilities may not):

| File / group                                                                      | Responsibility                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools/spfx-test-contracts/src/index.ts`, `templateCases.ts`, `scenarioPolicy.ts` | Extract canonical cases unchanged and define independent expected categories/subtypes, scenario environment/stage requirements, attestation schema and versioned policy. Export through the package entry point. |
| `tests/spfx-template-test/src/tests/templateContracts.test.ts`                    | Independently authored category contracts and selected input variants.                                                                                                                                           |
| `tests/spfx-template-test/src/tests/multi-component.test.ts`                      | Additional bounded CLI workflows, not a Cartesian product.                                                                                                                                                       |
| `tests/spfx-cli-acceptance/src/start.ts`, `cli/`                                  | Typed command parsing and explicit validated selectors.                                                                                                                                                          |
| `src/scenarios.ts`                                                                | Explicit smoke/full scenarios, including independent expected category/subtype and manager selection.                                                                                                            |
| `src/runScenarios.ts`, `processes.ts`, `isolation.ts`                             | Stage orchestration, bounded process execution, environment isolation, owned-directory cleanup.                                                                                                                  |
| `src/assertArtifacts.ts`, `distribution.ts`, `reporting.ts`                       | Cross-file/package assertions, exact tarball consumers, sanitized JSON/JUnit/log reports.                                                                                                                        |
| `src/**/test/*.test.ts`                                                           | Jest tests of the new harness, using tiny fixtures and mocked install/network boundaries.                                                                                                                        |
| `tools/repo-toolbox/src/cli/actions/VerifyScaffoldValidationAction.ts`            | Verify publication archive digests and complete acceptance evidence immediately before ESRP.                                                                                                                     |

The new projects inherit the existing rig. Their `_phase:build` compiles; `_phase:test` runs unit tests only, never installs consumer dependencies. Acceptance declares CLI/API/contracts workspace dependencies for build ordering, not consumer module resolution; existing template tests and repo-toolbox consume the contracts package through its public private-package entry point. Contracts must not depend on either consumer or import test files; use existing API types as type-only imports with properly declared dependencies where necessary, without adding a graph cycle. Add only directly used dependencies; reuse `Executable`, `FileSystem`, `JsonFile`, `Path`, terminal and command-line utilities. Use `adm-zip` for `.sppkg` zip inspection, the maintained Node `tar` package for bounded `.tgz` metadata inspection on Linux and Windows (not system `tar`), and a maintained namespace-aware XML parser for package XML. Declare each dependency directly where used; verify namespace handling with fixtures before choosing the XML package/version. No archive extraction to arbitrary paths is needed for metadata inspection.

Keep the catalog and versioned scenario policy in the contracts package. The harness and the bundled toolbox verifier consume the identical authored policy, including all expected environments/stages, and embed its digest. Neither trusts a report-supplied expected list as the authority. A policy mismatch between the publishing checkout and candidate blocks publication and requires a newly validated candidate, not an automatic downgrade. Do not import another project's `src` or compiled relative paths. Discovery checks must not derive expected category/runtime from the generated manifest itself.

## 4. Commands and execution contract

These are proposed commands, not existing commands. Register global commands and their parameters in `common/config/rush/command-line.json`:

| Command                                                                           | Behavior                                                                                                                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `rush test-scaffolds --suite smoke`                                               | Normal-mode source-CLI acceptance for the three smoke scenarios. Default suite is smoke.                                                        |
| `rush test-scaffolds --suite full`                                                | All baseline templates on npm plus the bounded supplemental workflows/manager cases.                                                            |
| `rush test-scaffolds --suite full --template webpart-react --package-manager npm` | Filter declared scenarios. Unknown names, incompatible selectors, or zero selected cases fail before execution.                                 |
| `rush test-distribution --packages-path <folder>`                                 | Validate exactly one CLI and one API archive, install them as a consumer, exercise the API, and run the smoke scenarios with the installed CLI. |
| `rush test-distribution --packages-path <folder> --suite full`                    | Same boundary validation with the full acceptance set; required before publishing.                                                              |

`--template` is repeatable; `--package-manager` filters the supported npm/pnpm/yarn rows rather than silently changing the matrix. Register repeatable `--scenario ID` on both commands for exact scenario selection; IDs uniquely identify execution mode (`source` or `distribution`), template/sequence, manager, OS and Node major. Explicit incompatible IDs fail, not skip. Combining scenario IDs and other filters means intersection, with empty selection rejected. Distribution and scaffold runs accept `--output-folder` for reports (default ignored `common/temp/scaffold-test-results/<run-id>`). No success-shaped behavior for empty selection or unknown flags.

Repeated template filters are ORed: a scenario matches if its ordered template sequence contains any requested template. All other supplied filter dimensions are ANDed, including suite, mode, scenario IDs, environment and manager. Each scenario's manager is its effective primary/recorded package manager; an intentionally conflicting second-create flag is scenario test data, not another manager matrix row. Scenario IDs from another mode or environment are rejected, not silently filtered away. CI workers always supply the intended suite and exact ID, so the default smoke suite cannot accidentally remove a full-only row.

A local `--suite full` invocation runs the declared slice for the current OS/Node environment, labels its report with that scope, and never claims the entire cross-platform campaign passed. Planning a full campaign instead enumerates the fixed union across environments, using the same pure matrix function; workers receive explicit scenario IDs and verify their environment matches. Reports list planned nonlocal rows separately as not selected, never as passed or runtime skips. The full campaign attestation requires the exact union, not the current worker's subset.

Global commands execute `node tests/spfx-cli-acceptance/lib/start.js <action>` and do not spawn nested Rush commands. They are non-cacheable external acceptance operations; no Rush incremental skip can replace fresh installation. Leave simultaneous-Rush safety disabled. Required bootstrap is explicit:

```bash
node common/scripts/install-run-rush.js install --to @microsoft/spfx-cli-acceptance
node common/scripts/install-run-rush.js build --to @microsoft/spfx-cli-acceptance
node common/scripts/install-run-rush.js test-scaffolds --suite smoke
```

For distribution testing, pack separately, before invoking the global test command. Use the existing Rush pack invocation with a fresh, run-owned release directory; `--pack` must remain present so no npm publication occurs:

```bash
node common/scripts/install-run-rush.js publish --publish --pack --include-all --release-folder common/temp/scaffold-test-packages
node common/scripts/install-run-rush.js test-distribution --packages-path common/temp/scaffold-test-packages --suite full
```

The pack directory must be empty or newly created by the caller; fail on ambiguous/stale archives, do not delete arbitrary contents. The CLI/API and acceptance package must be built before packing. Relative global-command paths resolve from the repository root, not the shell's original subdirectory; document absolute paths for callers needing a different location. Document the supported Node requirements and cross-platform commands. No global installation of the CLI or generated-project dependencies is required.

## 5. Fast contract and workflow coverage

### Inventory and deterministic parity

Extract existing cases first and retain all parity snapshots. Distinguish the synthetic `test` fixture from real `templates/*/template.json` entries. Compare real template names against the explicit catalog, ensure unique names, corresponding committed examples and Rush entries, and fail for missing or stale cases. A newly discovered category must require an explicit contract, not fall back to a permissive default.

Preserve CI-mode parity, including phase scripts. Add example files and any shared external fixtures actually read as explicit Rush `_phase:test` inputs. Use source-only globs/exclusions so ignored `node_modules`, generated build files, and logs do not invalidate every cached run. Prove invalidation by changing a temporary example source fixture, running the same command without clearing caches, observing the comparison failure, and restoring only the test-owned modification.

### Independent contracts

For every template, render in normal mode using a small canonical context; parse JSON/JSONC appropriately and assert:

- Correct expected component type and extension subtype where applicable, valid IDs, and consistent IDs across manifest, solution, and configurations.
- Every bundle entrypoint/manifest reference corresponds to the generated layout; localization resource names and paths agree with declared modules/files.
- No unresolved EJS/filename substitutions; no `undefined` values in parsed version/identifier fields. Do not ban valid SPFx tokens such as `{locale}` or `{tenantDomain}`.
- Declared SDK versions are compatible with the manifest target, using an explicit SPFx-package allowlist rather than treating every `@microsoft/*` dependency as the SDK.
- `_phase:*` scripts are absent in consumer output; CI-mode behavior remains separately covered.
- Package-solution identity/feature metadata and selected category-specific configuration are independently valid.

Bound variants by behavior: multiword component name, omitted optional flags/defaults, scoped library name, explicit solution name, description containing quotes/newlines/markup, and output directory containing spaces. Verify parsing/compilation where escaping matters, not just string presence. Do not quietly redefine unsupported names as supported; failures expose product bugs requiring a focused regression fix and normal README/changefile obligations.

### Real CLI workflows

Add selected no-install workflows with real CLI exits/files: two differently named web parts, web part then application customizer (retain current), reversed category order, preservation of a user-edited source file and JSONC comments, and deliberately conflicting SDK dependencies using a local tiny fixture. Assert intended success/failure and preserved metadata independently of snapshots.

Test defaults and representative invalid arguments as CLI subprocesses. For same-name re-scaffolding, assert current documented preservation/merge behavior with captured original IDs; do not assume normal-mode random UUIDs make the whole result byte-idempotent. Scope any newly exposed behavior bug separately; never update goldens to hide it.

## 6. Consumer acceptance lifecycle

Each scenario owns a newly allocated OS-temp root outside every repository/worktree. Its parent must not contain `node_modules` or workspace configuration. Run CLI from a neutral directory, passing absolute CLI/template paths and explicit target paths (except the dedicated default-target test). Random real IDs are expected; assert GUID validity, uniqueness where required, and referential consistency, not exact UUID snapshots.

1. Validate selectors/tool versions before expensive work. Record source SHA, platform, Node, package-manager versions, scenario ID, and package/template versions.
2. Construct the child environment from an explicit allowlist, not the Rush parent's environment. Rebuild `PATH` using the selected Node executable's directory, the run-owned package-manager directory, and required OS utilities (`SystemRoot`/system directories on Windows); exclude every repository `.bin`, Rush temp path, and global JavaScript-tool directory. Remove `SPFX_CI_MODE`, `NODE_PATH`, `NODE_OPTIONS`, module/loader hooks, `INIT_CWD`, inherited `npm_*`/`npm_config_*`, `PNPM_*`, and `YARN_*` settings. Redirect `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, and manager cache/global/user-config locations to run-owned directories; do not retain the real home as a package-manager config fallback. Reintroduce only explicit run-local manager/cache/user-config settings. Preserve OS process necessities, proxy and CA configuration, with a documented variable allowlist. Test both a fake repo `heft` on the parent PATH and poisoned parent-home `.npmrc`/`.yarnrc` files: neither binaries nor parent registry/auth settings may be read. Public CI uses `https://registry.npmjs.org/` and run-local user/global config, not developer authentication files. Do not disable install scripts, peer checks, or SDK validation to force a pass.
3. Scaffold with the selected manager through the CLI's actual `--package-manager` behavior. Main-template baseline managers are pinned in CI; initial choices are the npm bundled with the selected supported Node runtime (record actual version), pnpm 10.15.1, and Yarn Classic 1.22.22. Provision pnpm/yarn by invoking that Node runtime's npm with `install --prefix <owned-tools-dir>` and exact package versions, under the isolated public config. Use the resulting `.bin` shims on the matching OS, not global installs or implicit Corepack downloads. Unit tests mock provisioning; acceptance records versions and runs real installs. Every declared matrix row is required when selected.
4. Validate normal-mode scripts, default values, IDs, manifests, scaffold log and package-manager `engines` recording. Consumer build tools must resolve under that project's installed dependency tree, not the repo or a global install. Do not assert that every transitive store path is physically nested: pnpm stores are valid, workspace links are not.
5. Execute `<manager> run build` once. At the baseline this includes build/test/package. If future templates split those scripts, their explicit scenario capabilities must name each required command; do not infer success from absent scripts or skip a required stage.
6. Inspect emitted bundles and component manifests using the generated `config/config.json` mapping, and inspect the `.sppkg` at the path declared in `config/package-solution.json` relative to the generated project's packaging output. Verify the archive is nonempty/readable, required package parts exist, solution/feature/component IDs correspond to the scaffold, and expected component manifests/assets are included according to the actual SPFx package structure. Use namespace-aware XML where package parts are XML; do not assume it is a flat JSON zip or that component assets have fixed names. Establish structure from one real baseline build per category before finalizing helpers.
7. For multi-component acceptance, use distinct names, install/build after the first create, make an owned user edit, add the second component with a conflicting manager flag, and assert the first recorded manager wins with a warning. Rebuild and verify both component identities/bundles survive while solution metadata and edits remain preserved.
8. Write stage results and sanitized diagnostics. Clean only the exact allocated directory on success. On failure retain only a bounded, sanitized reproduction set; never upload `node_modules`, caches, user config, environment dumps, or raw authenticated registry logs. Remove the owned temp root after diagnostics are collected; cleanup errors are reported without replacing the original failure.

Use argument arrays with `Executable`, never shell-concatenated commands. For no-install create allow 2 minutes; CLI-managed create plus install is one observed subprocess stage with a 12-minute deadline (do not pretend the harness independently clocks its internal install). Allow 10 minutes per composite build. A single-component scenario has a 25-minute deadline; composition has 50 minutes for both create/install/build cycles and assertions. Worker jobs have 75-minute limits, reserving room for bootstrap, reporting and cleanup. Terminate the specific spawned process tree and wait for exit on timeout/cancellation, including Windows grandchildren. Validate process-tree cleanup with a dedicated fixture; if a platform needs an extra utility, add the smallest explicit dependency and cover it. Never rely on Jest's timeout alone. Start with one scenario at a time per worker and use CI sharding, capped initially at six workers. Actual wall-clock time is unmeasured until Phase 3; record cold/warm timings there and revise limits before rollout. The upper campaign budget is queue time plus `ceil(selected rows / 6) * 75 minutes`, not a promise that all templates fit today's 20-minute job.

## 7. Scenario matrix

| Set                     | Scenarios                                                                                                                | Platform / Node / manager                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| PR smoke                | `webpart-minimal`, `webpart-react`, `webpart-minimal` then `extension-application-customizer`                            | Ubuntu Node 24.14.x / npm, three separate matrix jobs                                                                        |
| Full canonical          | Each of the 20 baseline templates, exactly once                                                                          | Ubuntu Node 24.14.x / npm, one scenario per job                                                                              |
| Supplemental managers   | `webpart-minimal` / pnpm; `webpart-react` / Yarn Classic                                                                 | Ubuntu Node 24.14.x                                                                                                          |
| Supplemental platforms  | `webpart-minimal`, `webpart-react`                                                                                       | Windows Node 24.14.x / npm                                                                                                   |
| Supplemental Node       | `webpart-minimal`, `webpart-react`                                                                                       | Ubuntu Node 22.14.x and Node 26.x / npm                                                                                      |
| Composition             | The PR composition case plus two distinct React web parts                                                                | Ubuntu Node 24.14.x / npm                                                                                                    |
| Distribution smoke/full | Same selected smoke/full cases, plus API consumer import/render/write and executable shim validation in each environment | Installed exact CLI/API archives; npm bootstrap, scenario managers as above, including Windows Node 24 and Ubuntu Node 22/26 |

Use the public repeatable `--scenario` selector from Section 4 for each worker. For example, `source__webpart-react__npm__linux__node24`, `distribution__webpart-react__npm__linux__node24`, and `source__minimal-then-app-customizer__npm__linux__node24` are distinct IDs. Every scenario has explicit mode, OS and Node constraints, manager, command capabilities, and required stages. Deduplicate the smoke cases included in full, especially the shared composition case; one report per ID is required, and duplicate results are an error. The policy defines expected IDs per campaign type; Azure publication requires the full distribution campaign, not duplicate source-mode results. Share a deterministic matrix-listing function between the runner and CI planning, exposing a `list-scenarios --mode source|distribution --suite full --format github|azure|json` runner action after build. No SPA or private-feed row belongs in this initial inventory. Future unsupported prerequisites require an explicit lane and a failing blocked result, not a silent skip.

## 8. Exact distribution boundary

Accept a directory of actual Rush-produced `.tgz` files; identify packages by their internal package.json, not filenames. Require exactly one CLI and one API package, a matching lockstep version, no unresolved `workspace:` dependency declarations, and expected bin/runtime/declaration/license/README entries. Fail rather than selecting the newest file or fetching a published substitute. The harness treats input archives as read-only, writes caches/reports elsewhere, and hashes at first read, after acceptance, and immediately before upload. Attestations/reports are separate artifacts outside the packages directory consumed by ESRP.

Install both archives as direct dependencies of a fresh bootstrap consumer. This must satisfy the CLI's API dependency using the tested API archive without editing or repacking either artifact. Check resolution from the installed CLI, inspect the installed dependency tree and realpaths, and fail if it loads another API version, a nested registry copy, or workspace files. Retain original archive SHA-256 digests throughout.

Exercise the npm-created executable shim (including `.cmd` on Windows), `--help`, missing/invalid arguments, and normal-mode create from the supplied local templates. Independently run a small Node consumer of the installed API: import public entry, load a local template, render, write, and validate output. Prove the consumer works without the repository CLI/API output directories by using only installed package paths and checking resolution; never rename or delete live repository output directories.

Local templates here intentionally test the packages under review. A separately labeled, scheduled/manual remote smoke can run `list-templates` and create against the public `version/latest` ref. It must record the resolved ref/commit or honestly report a mutable-ref check; it is not the release artifact gate and is never required for fork PRs. Keep real network calls out of Jest unit tests.

## 9. CI, reporting, and release integration

### GitHub Actions

Keep current CI job/check names and its Node/OS matrix. Add named smoke jobs with explicit 75-minute limits; each restores/builds only the harness and upstream CLI/API/contracts before its single acceptance scenario, using `install --to` and `build --to`. Do not install/build all example projects just to bootstrap acceptance. Publish JUnit plus sanitized per-stage logs/JSON summaries even on failure, using SHA-pinned actions compatible with current runners. Give each artifact a run/job/scenario-specific name and seven-day retention.

Use ordinary `pull_request`, read-only permissions, no secrets, and `persist-credentials: false` for acceptance checkout. Never use `pull_request_target` to execute candidate code. Cache package download stores only with OS/Node/manager/config-aware keys; do not cache generated projects, installed dependency trees, or acceptance results. Set `fail-fast: false` for acceptance matrices so independent results are retained.

Add a scheduled/manual `.github/workflows/scaffold-acceptance.yml` (initial nightly cron `0 7 * * *`) with a preparation job that builds the harness, emits the selected source/distribution scenario matrices, and validates nonempty selection. For a distribution campaign, pack once in preparation, record digests, and upload the one immutable archive set; workers download and verify that same set rather than rebuilding/repacking it. Workers build only their harness/tool dependencies and run exactly one scenario from the pinned source checkout. Aggregate expected IDs/environments before declaring the campaign successful. Manual selection is validated identically to local selection. Full and distribution jobs must not accidentally run merely because `rush test` invokes harness unit tests.

For the PR workflow, keep smoke jobs unconditional with respect to changed-file paths. Add their names to branch protection only after a successful rollout and maintainer configuration; changing YAML alone does not make checks required. Ordinary merge CI and publishing gates must stay distinct.

### Result semantics

Each scenario has selected stages with pass/fail/blocked status, durations, command labels, exit/signal information, and artifact paths. Nonselected cases are not fabricated as passes. Any selected fail/blocked/timeout yields a nonzero run exit. Unsupported optional remote lanes must be excluded explicitly by suite selection, not skipped inside a selected scenario. Generate a final summary even when setup fails or selection is invalid; publish an error diagnostic with no success count.

Normalize only volatile fields in snapshots (temp paths, timestamps, UUIDs where needed). Assertions retain actual values for consistency checks. Add focused unit tests for JSON/JUnit serialization and XML escaping, secret redaction, zero selection, failing subprocesses, signal exits, timeouts, cleanup, and a missing/corrupt package. Do not fail on every stderr byte: package managers legitimately write warnings there; assert exit code and explicit contracts instead.

### Azure publication gate

Do not treat the GitHub distribution job as sufficient for publishing: it may have packed different bytes.

1. Split `bump-versions.yaml` into candidate preparation, sharded validation, and finalization rather than running 20+ installs sequentially in its existing job. Preparation retains version bump/build/pack/commit behavior but does not push yet. Use a full-history checkout and create a self-contained Git bundle of the candidate branch, without revision exclusions; verify it can be fetched into an empty repository without prerequisites. All workers/finalization import this exact commit into a real Git worktree so Rush hashing/cache does not run from a source zip without `.git`. When changes exist, preparation emits uniquely named `candidate-packages`, `candidate-metadata`, `candidate-package-versions`, and `candidate-git` artifacts. Run existing record-versions/metadata generation against the bumped tree while its Rush plugins are available. Candidate metadata adds digests, source SHA and the fixed matrix without changing the existing release metadata's field meanings. Never copy `.git/config`, credentials, environment files, node_modules or agent working directories into artifacts. Verify source state matches the built/packed candidate.

   Preserve `artifact-metadata.json.commitHash = Build.SourceVersion` (the triggering main commit), `commitBranch`, pipeline identifiers/URL, and timestamp semantics. Add a separate `candidateCommitSha` for the newly created bump commit; do not overwrite `commitHash` with it. Run `record-published-versions --output-path <candidate-package-versions>/published-versions.json` in preparation after the bump, using the existing Rush plugin, and require the expected nonempty version JSON for finalization/publishing. These files are copied/verified in finalization, not regenerated from an unprepared worker or inferred from the attestation.

2. Validation uses the emitted matrix: one scenario per job, explicit Linux/Windows pools and the required Node version, 75-minute worker limits, and a six-worker cap. Download the same candidate packages/Git bundle/metadata in each job, verify their digests, initialize an owned Git repository, fetch the self-contained candidate ref from the bundle, and check out/verify the exact bump SHA and a clean tree. Restore/build only the harness/upstream projects, then invoke full distribution boundary validation plus that job's explicit scenario. This includes the supplemental environment/manager rows, not just Linux Node 24. Emit sanitized per-scenario reports/digests even on failure. There is no single sequential full-suite Azure job. Confirm authorized 1ES pools exist for both OSes before rollout; lack of a pool is a reported prerequisite blocker.
3. Finalization runs only after every required validation job succeeds. Recompute the expected matrix from the candidate's catalog and require exactly one successful report with every required stage for every ID. Verify all reports reference identical package/bundle digests. Emit a versioned acceptance attestation containing bump commit SHA, CLI/API names/versions/archive digests, candidate Git-bundle digest, policy digest, suite/schema, effective registry/toolchain, and complete scenario/stage outcomes. Import the original candidate commit from the Git bundle, verify its SHA and clean tree, then push/open or update the bump PR using that same commit (not a recreated commit). Re-hash and republish candidate artifacts under the existing public-consumer names `packages`, `metadata`, and `package-versions` exactly once per run; publish the acceptance attestation separately. Preparation must never also use those final artifact names. Keep the existing final stage/job names `BumpVersions`/`BumpVersions` and its `TagBuild`/`EmitGitHubVars`/`CreateOrUpdatePr` outputs, or update every `PostGitHubStatus` reference together. No-change runs must not require absent candidate artifacts or publish an attestation; retain the existing empty-SHA status guard. A failed validation must not push, open a bump PR, or manufacture a successful attestation.
4. Keep archives and attestation in the same versioning pipeline run. In `spfx-esrp-publish.yaml`, download the attestation from the same located bump run as the archives. Explicitly map both `BumpPipelineRunId` and `BumpCommitSha` from Prepare into the Publish job (today only the run ID is mapped there). Immediately before ESRP, bundled `repo-toolbox verify-scaffold-validation` recomputes archive digests and verifies source SHA equals the mapped bump commit, expected package versions match, the supported suite/schema and embedded shared-policy digest match, all required scenario IDs/stages passed, and no selected case was blocked/skipped. Missing evidence, incomplete matrix, duplicate result, or mismatch blocks publication. Do not trust a self-declared `success: true` field or a report's self-declared expected count/list alone; the verifier uses its compiled contracts-package policy. Ensure preparation and finalization verify digests as their last step before publishing package artifacts.

   Here the version check means each archive's internal `package.json` agrees with its attested name/version, and the CLI/API archive versions agree under lockstep. This is a consistency check, not independent provenance: the recomputed archive digests and verified bump SHA are the authoritative artifact-to-validation binding.

5. Add `VerifyScaffoldValidationAction` to the existing toolbox CLI and cover tampered/missing archives, bad schema, missing/duplicate scenarios/stages, wrong environment, and wrong SHA. No publication credentials are passed to acceptance workers. Preserve ESRP, npm-tag verification, and tagging order. Validate conditional artifact handling and 1ES matrix/output support in a nonpublishing service run before enabling production enforcement.

6. Add a boolean `DryRun` parameter to the bump pipeline, default false for its existing main trigger. When true, still prepare an owned local candidate and run validation/fan-in, but suppress push, PR creation/update, build-discovery tagging, GitHub statuses, and any production release side effects. Mark all output evidence explicitly dry-run. For publish-pipeline testing, keep `DryRun: true` and use an explicit validation-only bump-run selector; verification runs against that run's SHA/digests without relying on discovery tags that dry-run deliberately does not create. Reject the override unless publish DryRun is true, and reject dry-run attestations for production publication. Gate preparation jobs and finalization conditions so no-change runs remain successful no-ops, not missing-artifact failures.

7. Define the shared digest over the authored release-gate policy (scenario IDs/environments, required stages, schema and contract expectations), never volatile absolute paths or built package versions. Add `tools/spfx-test-contracts/**`, `tests/spfx-cli-acceptance/**`, and relevant `templates/**` inputs to bump-pipeline trigger paths so policy/acceptance changes refresh an open candidate. If the publishing checkout's embedded policy differs from the attested candidate, stop and have the release owner manually queue the bump pipeline from latest main to replace the candidate/evidence, then merge that freshly validated PR. Do not waive the mismatch or reuse stale evidence. No-change runs still remain no-ops; if no candidate can be produced, publication remains blocked until there is an actual validated versioning candidate.

Registry policy is explicit: public GitHub and Azure consumer acceptance both use `https://registry.npmjs.org/`, even though Rush bootstrap itself uses the existing `packagefeedproxy.microsoft.io` config. Record the effective consumer registry in every report and attestation. Validate direct npmjs access from each official Azure pool during Phase 1. If blocked by pool/network policy, stop rollout and request the release owner's approved egress configuration; do not silently substitute a feed, import authenticated developer config, or mark the public-consumer gate passed. Any approved registry-policy change must update the plan, configuration and evidence before rerunning.

Keep public acceptance limited to public SDK dependencies. If a baseline template cannot install from public npm, report the exact blocker and fix the template or explicitly obtain maintainer approval for an authenticated lane; do not add an exception that makes the public full suite falsely green.

## 10. Ordered implementation and acceptance gates

### Phase 1: baseline and test plumbing

Run the existing suites on clean main using supported Node and Rush; record actual failing baselines separately. Confirm authorized Linux and Windows 1ES pools and direct npmjs egress (with required proxy/CA transport) from both before promising release-matrix rollout. Extract the test catalog without changing goldens, add inventory checks, declare all external comparison inputs, and inspect effective Heft/Jest configuration. Correct coverage glob/reporting only if a real run confirms missing production files; verify that an intentionally uncovered production function appears in coverage before setting any coverage policy. No arbitrary percentage threshold.

Gate: unchanged existing tests pass (or independently reproduced baseline blockers are explicit); every main template is catalogued; example-only input edits invalidate parity tests; fast tests perform no new external network calls; required official pools/registry access are verified or documented as a rollout blocker.

### Phase 2: harness and fast semantic tests

Create the private contracts and acceptance projects, explicit nonpublishing Rush entries, rig configuration, typed runner and shared process/isolation/reporting helpers. Add unit fixtures and fast contracts/workflows. Update manifests before `rush update`; commit Rush-generated lock/repo-state changes. Do not install package dependencies ad hoc into monorepo project folders.

Gate: selected runner unit tests and contracts pass; failure injection verifies nonzero exit, bounded process termination, safe cleanup, useful reports, and unknown/empty selector rejection. No consumer installation is triggered by normal `rush test`.

### Phase 3: consumer smoke

Implement the two web parts and composition acceptance, normal mode, CLI-managed npm install, one composite build, real package inspection. Confirm package layout from actual generated outputs. Add the global commands and documented bootstrap. Prove a missing runtime dependency fails standalone acceptance rather than resolving from Rush (use a test-owned mutated fixture, not a tracked template).

Gate: all three smoke cases pass locally on the canonical platform; default-target and paths-with-spaces behavior is exercised; deliberate broken/missing bundle/package parts fail; repo status is unchanged by runs.

### Phase 4: full matrix and distribution

Add explicit contracts/acceptance for all 20 templates, supplemental Node/OS/manager rows, and exact-archive consumers. Implement supported package-manager provisioning and Windows process/shim behavior. Add one broken archive/API-resolution regression fixture. Keep each full row runnable independently.

Gate: every declared row passes in its environment, or delivery is explicitly blocked; no stale/repacked/substitute archive passes distribution validation; ordinary templates are not changed just to add test-only phase scripts.

### Phase 5: CI and publication enforcement

Land GitHub smoke/full/manual orchestration and report uploads; maintain existing checks. Add the full exact-artifact gate and attestation to Azure versioning/publication. Confirm release job dependencies still work for dry runs, no-change versioning runs, and failed acceptance. Validate with nonpublishing dry-run pipeline executions; do not publish or push as part of implementing this plan without authorization.

Gate: fork-safe smoke reports correctly; manual single-row and nightly full runs produce honest aggregate results; a real 1ES validation-only run proves runtime matrix expansion, Linux/Windows pools, unique per-leg/candidate/final artifact names, successful fan-in and conditional no-change outputs; the self-contained bundle imports into an empty repo; dry-run publication refuses bad/missing evidence before ESRP and accepts matching successful evidence. Release-owner review is required for enabling production enforcement/branch protection, not for silently bypassing validation.

### Phase 6: documentation and handoff

Update `common/docs/building-and-testing.md`, `creating-a-new-template.md`, and the root README's contributor links as necessary. Document commands, prerequisites, suite cost, individual reproduction, reports, baseline SDK availability, adding a template/contract/scenario, and explicit golden-update procedure. Keep contributor-only commands out of npm-facing READMEs unless published behavior changes. Published CLI/API changes require their README updates and the current lockstep changefile rule (`none`, empty comment before initial release).

Gate: a maintainer can reproduce one failure and run one scenario from a clean clone using only documented commands. The implementation PR lists the exact baseline SHA, command results, CI runs, release-gate evidence, and any truly blocked environment.

## 11. Verification checklist for implementation

- `rush install` succeeds from the committed lockfile; `rush check` reports consistent dependencies.
- `rush test --to @microsoft/spfx-template-test --to @microsoft/spfx-cli-acceptance` builds upstream packages and runs focused suites; rerun normal `rush test-and-package-solution --production` after integration changes.
- Run all three smoke scenarios plus a filtered full scenario; verify bad selectors and controlled stage failures return nonzero.
- Run full canonical and supplemental matrices in CI; include actual Windows and Node-minimum execution, not platform mocks alone.
- Run distribution smoke/full using freshly packed local artifacts; repeat against a missing/corrupt API archive and an incorrect digest attestation.
- Confirm test-generated code cannot fall back to repo modules, global CLI/Heft, developer npm configuration, or `SPFX_CI_MODE`.
- Confirm JUnit/JSON expected counts, stage durations, sanitized failure logs, and cleanup match actual outcomes.
- Change an example-only test-owned input and confirm a normal incremental run does not reuse stale success.
- Validate workflows and Azure templates with their existing supported tooling/services; no new YAML-lint stack solely for this work.
- Run existing formatting, whitespace checks, and lockstep change verification where required; inspect final diff for unrelated examples/snapshots/version churn.

## 12. Risks and explicit decisions

- Network installs are not hermetic: record resolved locks as sanitized diagnostic artifacts and tool versions; never advertise bit-for-bit reproducibility without consumer lockfiles. Do not add lockfiles to production templates as a testing shortcut.
- Package-manager/SDK compatibility may reveal real pre-existing bugs. Fail visibly and fix narrowly with a regression, or leave implementation blocked with evidence; do not weaken checks or hide them with expected-failure lists.
- All-template composition is combinatorial: use explicit representative sequences plus per-template contracts rather than every ordered pair.
- Real package contents must be investigated in Phase 3; archive assertions are a prerequisite to claiming completion, not optional future polish.
- Current 20-minute existing CI limit does not apply to new install-heavy jobs; use independent explicit deadlines and bounded sharding.
- Keep production behavior changes out of the framework unless a demonstrated failure requires a focused dependent fix. Existing installed-package-manager and partial-write semantics are not redesigned by this plan.
- Adoption decisions requiring maintainers: branch-protection check configuration, Azure production pipeline rollout, and any future authenticated SDK lane. The implementation must provide safe checks and dry-run evidence before those are enabled.

## 13. Adversarial review record

Completed December 2, 2026 against the pinned main worktree. Separate adversarial agents reviewed architecture/consumer fidelity and CI/release feasibility, followed by iterative re-review and a narrow final clarification check. A follow-up architecture agent replaced the initial synchronous reviewer for re-review; reviewers made no repository edits or dependency/build changes.

| Review area                 | Findings resolved                                                                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consumer fidelity           | Rebuilt PATH, isolated home/config/cache locations, poisoned-parent tests, honest composite-stage budgets and explicit manager provisioning.                                           |
| Scenario identity           | Source/distribution mode, exact scenario selector, environment slices versus full campaigns, sequence-filter semantics and independently shared policy.                                |
| Azure feasibility           | Sharded multi-environment validation, self-contained Git candidate import, fan-in, explicit pool/egress gates and dry-run behavior.                                                    |
| Release integrity           | Disjoint candidate/final artifact names, preserved metadata/version-plugin semantics, digest verification, exact bump SHA, authoritative required policy and stale-candidate recovery. |
| Implementation completeness | Cross-platform tar reading, explicit nonpublishing projects, scoped bootstrap installs, pack-once distribution matrices and phase gates.                                               |

Final architecture disposition: **no actionable findings**. Final CI/release disposition, including the last version-consistency clarification: **no remaining actionable findings, blocking or otherwise**. This records the reviewers' conclusions, not a guarantee of zero undiscovered defects. Environment/service feasibility checks remain explicit implementation gates, not claimed executed results.

Historical plan-only verification: existing Prettier formatting, Markdown structure/reference checks, baseline template count and absence of SPA additions, whitespace checks, and a plan-only Git diff. Framework tests and pipeline dry runs were not executed during that planning review; this record is not an implementation review or hosted execution claim.
