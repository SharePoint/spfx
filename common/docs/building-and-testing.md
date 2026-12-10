# Building and Testing

## Building

Install dependencies and build everything:

```bash
rush install
rush build
```

To build a single project:

```bash
cd examples/webpart-minimal
rushx build
```

## Running Tests

```bash
cd tests/spfx-template-test
rushx build
```

## Azure DevOps Node.js Setup

The versioning and publishing pipelines share the
[Node.js installer template](../config/azure-pipelines/templates/install-node.yaml).
The `publish-rushstack` pool's `ubuntu-24-minimal` image leaves the agent tool cache
owned by root. On Linux, the template repairs ownership of only
`$(Agent.ToolsDirectory)/node` when needed before running `NodeTool@0`, following
[Rush Stack's workaround](https://github.com/microsoft/rushstack/blob/main/common/config/azure-pipelines/templates/install-node.yaml).
It preserves the standard cache location and leaves other tool caches unchanged.

## Rush Phased Commands

This repo uses explicit Rush phases defined in `common/config/rush/command-line.json`:

- `_phase:build`
- `_phase:test`
- `_phase:package-solution`

Script expectations by project type:

- All Rush projects should define a `_phase:build` `package.json` script.
- SPFx solution projects should also define `_phase:package-solution`.
- Non-SPFx projects (for example, API/tooling packages) should not add `_phase:package-solution`.
- Projects with tests should define `_phase:test`.

When a template is scaffolded in non-CI mode, these scripts will be stripped out.

For projects where a phase does not apply but is still expected, use an empty script (`""`) as an explicit no-op.

## How Template Snapshot Testing Works

The test suite uses a **golden-master snapshot** approach:

1. For each template, the test scaffolds a project using `spfx create` into a test-owned directory (`tests/spfx-template-test/temp/examples/<template-name>/`).
2. It compares the scaffolded output **file-by-file** against the committed example in `examples/<template-name>/`.
3. Binary files are compared as bytes; ignored build outputs are excluded. Text line endings are normalized.
4. If any file differs — or a file is missing/extra — the test fails.

This means the `examples/` directories are the source of truth. Any template change that alters output will be caught automatically.

## Updating Snapshots

Only after intentionally editing a template, run `node_modules/.bin/heft test --clean -u` from
`tests/spfx-template-test`. The native Heft `-u` flag updates Jest snapshots and enables the explicit
golden-update path. Review every changed example and snapshot; never update goldens to make an
unexplained failure disappear. Re-run without `-u` afterwards. Do not use `rushx build -- -u`.

## Change Log Requirements

Change files are only required when modifying **published packages**:

- `@microsoft/spfx-cli` (`apps/spfx-cli/`)
- `@microsoft/spfx-template-api` (`api/spfx-template-api/`)

To create one:

```bash
rush change
```

| Type | Use for |
|------|---------|
| `none` | Dev dependency or config-only changes |
| `patch` | Bug fixes |
| `minor` | New features |

Do not use `major` — this project is pre-1.0 so the maximum bump is `minor`.

Before the initial release, published-package changefiles must instead use `none` and an empty comment,
under `common/changes/@microsoft/spfx-cli/`, including API-only changes.

## Standalone CLI consumer acceptance

These are external acceptance operations, **not** part of `rush test`. They perform real public
installs, SDK builds/tests and solution packaging. They do not authenticate, deploy, start a browser,
install certificates, or demonstrate hosted SharePoint behavior. Use Node `>=22.14.0 <23`,
`>=24.12.0 <25`, or `>=26.0.0 <27`; check `node --version` first. Where nvs is used, prepend the
documented nvs runtime directory to PATH for each command; do not globally switch another user's Node.

Bootstrap only the harness and its upstream dependencies from the repository root:

```bash
node common/scripts/install-run-rush.js install --to @microsoft/spfx-cli-acceptance
node common/scripts/install-run-rush.js build --to @microsoft/spfx-cli-acceptance
node common/scripts/install-run-rush.js test-scaffolds --suite smoke
node common/scripts/install-run-rush.js test-scaffolds --suite full --template webpart-react --package-manager npm
```

All command paths above work on Windows as well as Linux/macOS. `--template` and `--scenario` are
repeatable. Template filters are ORed across a sequence, while suite, manager, exact scenario IDs and
the worker environment intersect. Unknown, incompatible or empty selections fail. Normal defaults
are checked separately from CI-mode golden parity. macOS has an explicitly labelled portable local
slice, with `darwin` IDs; these results **never** count towards the Linux/Windows release campaign.

List the fixed cross-platform campaign or reproduce exactly one worker:

```bash
node tests/spfx-cli-acceptance/lib/start.js list-scenarios --mode source --suite full --format json
node tests/spfx-cli-acceptance/lib/start.js list-scenarios --mode distribution --suite full --format github
node common/scripts/install-run-rush.js test-scaffolds --suite full --scenario source__webpart-react__npm__linux__node24
```

An exact ID requires its encoded OS and Node major. Use `source__webpart-minimal__npm__darwin__node22`
for the corresponding macOS/Node 22 local reproduction. A local `full` run covers its current
environment slice only. Reports explicitly list the nonselected campaign rows, not fabricated passes.

### Isolation, costs and diagnostics

Every scenario allocates a unique, owned directory outside all worktrees, package-manager workspaces
and ancestor `node_modules`. The default parent is `spfx-cli-acceptance` beneath `os.tmpdir()`;
override it with an **absolute** `--consumer-root` if local policy requires another location. No directory
other than the exact token-owned run is cleaned. HOME, Windows profile/application directories,
XDG locations, caches, scratch space and user/global npm config are redirected inside that root.
Inherited npm/pnpm/Yarn configuration, module hooks, CI-mode scaffolding and repository PATH entries
are not retained. The transport allowlist retains HTTP(S)/NO_PROXY (upper/lower case),
NODE_EXTRA_CA_CERTS, SSL_CERT_FILE/DIR and Windows process necessities. Do not put credentials in
these runs. Public consumer installs require `https://registry.npmjs.org/`;
Rush bootstrap retains its existing feed configuration. A public SDK preflight fails explicitly
when public egress or SPFx 1.24.1 is unavailable. Never substitute authenticated developer config.

npm comes from the selected Node runtime; pnpm 10.15.1 and Yarn Classic 1.22.22 are provisioned
locally through that npm, never globally or through implicit Corepack. Each selected manager is
required. Yarn runs through owned launchers with `--no-default-rc` and an explicit owned yarnrc;
its startup and npm-registry loaders cannot discover ancestor yarnrc/npmrc files. Explicit public
Yarn/npm registry environment configuration and `YARN_IGNORE_PATH` are retained by nested lifecycle
invocations. The first scaffold records the manager in engines; composition checks the conflicting
second flag warning and preservation of the first component and user edit.

The generated `build` script runs once per component-create cycle and already includes SDK tests
and packaging. Create/install has a 12-minute process limit, composite build ten minutes, a single
scenario 25 minutes, composition 50 minutes, and each hosted worker 75 minutes. Process-tree
cancellation targets only the owned subprocess group on POSIX; command completion also terminates
remaining group members even when their stdio is redirected. Windows uses a PowerShell/.NET job
owner: the bootstrap is created suspended, assigned to a non-breakaway, kill-on-close Job Object,
then resumed. The owner waits for all descendants, not just the immediate parent; killing the owner
closes the job and terminates descendants even if their parent has already exited. A separate
owned compiler-scratch directory stays under the harness's ignored `temp`; the actual command gets
its original isolated temporary-directory environment, not that compiler location. A
five-second cleanup/drain deadline bounds inherited-pipe and termination failures and reports them
as failures. Windows requires PowerShell, Add-Type and nested Job Object support; native execution
must be verified on the official Windows pool (not inferred from portable/fault-injection tests).
The bespoke native owner and its repeated PowerShell/compiler cold-start cost remain unmeasured on Windows.
The full campaign has 30 rows per mode and at most six workers: worst-case queue time plus five
75-minute waves, not a 20-minute promise. Cold/warm public-consumer timings remain unmeasured until
the required public registry is reachable; baseline workspace SDK builds are not consumer evidence.

JSON, JUnit and bounded redacted logs default to ignored `common/temp/scaffold-test-results/<run-id>`.
Use `--output-folder` to select a stable report location. Relative paths resolve from the repo root,
even when Rush is invoked in a subdirectory. Failures retain bounded generated package/config/log
reproduction files, not node_modules, caches, user config, environment dumps or raw npm debug logs.
Every selected failed/blocked/timeout stage yields a nonzero exit; reports are also written for
invalid selection or setup errors. Successful consumer roots are removed; failed roots are removed
after sanitized diagnostics are collected.

### Exact package distribution

Build before packing. Choose a **new/empty run-owned** release folder; never reuse stale archives.
`--pack` must remain present: this command packs locally and does not publish to npm.

```bash
node common/scripts/install-run-rush.js publish --publish --pack --include-all --release-folder common/temp/scaffold-test-packages
node common/scripts/install-run-rush.js test-distribution --packages-path common/temp/scaffold-test-packages --suite full
```

Exactly one internally identified CLI/API archive pair is required, with lockstep versions matching candidate source manifests,
API runtime/declaration entries, CLI executable, license/README entries and no unresolved local dependency protocols.
The original archives remain read-only. A new consumer installs both as direct dependencies, checks
that the CLI package context resolves the exact API, and uses the installed npm executable shim for
the scenario lifecycle. The CLI's legacy `main` metadata is not a library import contract. API imports,
render/write and shim help/invalid-argument checks run on the authored npm `webpart-minimal` row once
per OS/Node/archive pair, not on every template row. Every row still installs both immutable archives,
checks exact resolution and creates/installs/builds/packages its template through the real CLI shim.
Filtered/manual runs include only their declared stages; to cover those extra package boundaries,
also select the npm `webpart-minimal` row on that environment. Full-campaign verification requires all
authored boundary rows and rejects incomplete stages.
No live repository output directory is renamed/deleted to prove isolation.
For archive provenance, `test-distribution` accepts `--archive-manifest <archives.json>`.
Full campaign evidence binds checkout SHA, exact archives and the compiled authored policy; GitHub
uses the checked-out `GITHUB_SHA` without creating an unused Git bundle or requiring full history.
An optional transport bundle digest, when supplied, must agree across all reports. Generic evidence
is not an Azure publication authorization. A dirty local worktree cannot authorize a full campaign.

### Framework tests and incremental inputs

```bash
node common/scripts/install-run-rush.js test --to @microsoft/spfx-cli-acceptance --to @microsoft/spfx-template-test
node common/scripts/install-run-rush.js test-and-package-solution --production
```

The template-test project declares example workspace dependencies as Rush requires; Rush rejects
`dependsOnAdditionalFiles` globs into another workspace project. This makes source example changes
invalidate parity through supported dependency hashing. Template files remain explicit additional
test inputs. This deliberately expands parity's dependency fanout to all 20 example builds; it is
not an acceptance-harness prerequisite. Generated/ignored outputs do not become source inputs. Consumer acceptance bootstrap
does not depend on template-test or examples. Unit tests mock network boundaries; real public
consumer acceptance is never replaced with a passing mock.

### GitHub CI and rollout gates

The existing CI build/check names and OS/Node matrix are retained. Three unconditional, fork-safe
PR smoke jobs use read-only checkout and no secrets. Nightly/manual `scaffold-acceptance.yml`
plans the authored union, caps workers at six, packs a distribution once, and fans in exact reports.
A manual single-row reproduction does not emit a full-campaign attestation. Artifacts retain for
seven days. Branch-protection requirements must be configured by maintainers after successful rollout.

These acceptance tests do not enforce Azure publication gates or change existing Azure pipelines
or repo-toolbox publication behavior.

**Rollout prerequisites not proven locally:** fork reports, all official Linux/Windows/Node/manager
rows, native Windows ownership and public SDK egress. Maintainers must validate these before enabling
branch protection. Public registry transport failures are blockers, not expected passes.
