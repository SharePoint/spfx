// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';

import { SPFxScaffoldLog, type IPackageManagerInstallCompletedEvent } from '@microsoft/spfx-template-api';
import { FileSystem, JsonFile, type JsonObject } from '@rushstack/node-core-library';
import {
  POLICY_DIGEST,
  REGISTRY,
  SCHEMA_VERSION,
  MANAGER_VERSIONS,
  SDK_VERSION,
  inspectPackagesAsync,
  isSupportedRuntime,
  assertScaffoldAsync,
  assertArchivesEqual,
  requireContract,
  type IScenario,
  type IScenarioReport,
  type IScaffoldIdentity,
  type IStageResult,
  type IArchive
} from '@microsoft/spfx-test-contracts';

import { allocateIsolationAsync, configureIsolatedYarnAsync, type IIsolation } from './isolation';
import { ProcessFailure, runProcessAsync, type IProcessResult } from './processes';
import { blockedStage, redact } from './reporting';
import { assertArtifactsAsync } from './assertArtifacts';
import {
  installConsumerAsync,
  checkResolutionAsync,
  exerciseApiAsync,
  type IInvocation,
  type IRun
} from './distribution';

export interface IRunOptions {
  repo: string;
  consumerRoot: string;
  output: string;
  sourceSha: string;
  sourceDirty: boolean;
  packagesPath?: string;
  expectedArchives?: IArchive[];
  bundleDigest?: string;
  dryRun: boolean;
  signal?: AbortSignal;
}
export async function runScenarioAsync(scenario: IScenario, options: IRunOptions): Promise<IScenarioReport> {
  const report: IScenarioReport = {
    schema: SCHEMA_VERSION,
    policyDigest: POLICY_DIGEST,
    scenario,
    sourceSha: options.sourceSha,
    sourceDirty: options.sourceDirty,
    registry: REGISTRY,
    nodeVersion: process.version,
    managerVersion: '',
    archives: [],
    npmVersion: '',
    packageVersions: { cli: '', api: '' },
    templateVersions: {},
    bundleDigest: options.bundleDigest,
    dryRun: options.dryRun,
    stages: []
  };
  const started: number = Date.now();
  const deadline: number = started + (scenario.templates.length > 1 ? 50 : 25) * 60 * 1000;
  let isolation: IIsolation | undefined;
  let failed: string | undefined;
  let currentStage: IStageResult | undefined;
  const run: IRun = async (command, args, cwd, timeoutMs) => {
    requireContract(isolation, 'Isolation not initialized');
    if (currentStage)
      currentStage.command = `${path.basename(command)} ${args.map((a) => redact(a.replaceAll(isolation!.root, '<CONSUMER>').replaceAll(options.repo, '<REPO>'))).join(' ')}`;
    try {
      const result: IProcessResult = await runProcessAsync(command, args, {
        cwd,
        environment: isolation.environment,
        timeoutMs: Math.min(timeoutMs, deadline - Date.now()),
        signal: options.signal
      });
      if (currentStage) {
        currentStage.exitCode = result.exitCode ?? undefined;
        currentStage.signal = result.signal ?? undefined;
        const log: string = `${scenario.id}/${currentStage.name}.log`;
        currentStage.log = log;
        await FileSystem.writeFileAsync(
          `${options.output}/${log}`,
          redact(result.stdout + '\n' + result.stderr).replaceAll(isolation.root, '<CONSUMER>'),
          { ensureFolderExists: true }
        );
      }
      return result;
    } catch (error) {
      if (currentStage && error instanceof ProcessFailure) {
        currentStage.exitCode = error.result.exitCode ?? undefined;
        currentStage.signal = error.result.signal ?? undefined;
        currentStage.log = `${scenario.id}/${currentStage.name}.log`;
        await FileSystem.writeFileAsync(
          `${options.output}/${currentStage.log}`,
          redact(error.result.stdout + '\n' + error.result.stderr)
            .replaceAll(isolation.root, '<CONSUMER>')
            .slice(-256 * 1024),
          { ensureFolderExists: true }
        );
      }
      throw error;
    }
  };
  async function stage(name: string, action: () => Promise<void>): Promise<void> {
    if (failed && name !== 'cleanup') {
      report.stages.push(blockedStage(name, failed));
      return;
    }
    const result: IStageResult = { name, status: 'pass', durationMs: 0 };
    currentStage = result;
    const start: number = Date.now();
    try {
      if (name !== 'cleanup')
        requireContract(
          Date.now() < deadline && !options.signal?.aborted,
          'Scenario deadline/cancellation reached'
        );
      await action();
    } catch (error) {
      result.status = 'fail';
      result.error = redact(error instanceof Error ? error.message : String(error))
        .replaceAll(isolation?.root || '<none>', '<CONSUMER>')
        .slice(-64 * 1024);
      failed = failed || result.error;
    } finally {
      result.durationMs = Date.now() - start;
      report.stages.push(result);
      currentStage = undefined;
    }
  }
  let invocation: IInvocation = {
    command: process.execPath,
    args: [`${options.repo}/apps/spfx-cli/bin/spfx`]
  };
  const templates: string = `${options.repo}/templates`;
  let consumer: string = '';
  let project: string = '';
  let firstIdentity: IScaffoldIdentity | undefined;
  let identity: IScaffoldIdentity | undefined;
  let edited: string = '';
  let originalSolution: string = '';
  if (scenario.mode === 'distribution')
    await stage('archives', async () => {
      requireContract(options.packagesPath, 'Distribution requires --packages-path');
      report.archives = await inspectPackagesAsync(options.packagesPath);
      if (options.expectedArchives) assertArchivesEqual(options.expectedArchives, report.archives);
      report.packageVersions = {
        cli: report.archives.find((a) => a.name === '@microsoft/spfx-cli')!.version,
        api: report.archives.find((a) => a.name === '@microsoft/spfx-template-api')!.version
      };
      requireContract(
        report.packageVersions.cli ===
          (await JsonFile.loadAsync(`${options.repo}/apps/spfx-cli/package.json`)).version &&
          report.packageVersions.api ===
            (await JsonFile.loadAsync(`${options.repo}/api/spfx-template-api/package.json`)).version,
        'Packed versions do not match candidate source manifests'
      );
    });
  await stage('toolchain', async () => {
    requireContract(
      process.platform === scenario.platform && Number(process.versions.node.split('.')[0]) === scenario.node,
      'Scenario environment does not match worker'
    );
    requireContract(isSupportedRuntime(process.versions.node), 'Unsupported Node runtime');
    isolation = await allocateIsolationAsync(options.consumerRoot);
    project = `${isolation.root}/project with spaces`;
    if (scenario.mode === 'source')
      report.packageVersions = {
        cli: (await JsonFile.loadAsync(`${options.repo}/apps/spfx-cli/package.json`)).version,
        api: (await JsonFile.loadAsync(`${options.repo}/api/spfx-template-api/package.json`)).version
      };
    report.templateVersions = Object.fromEntries(
      await Promise.all(
        scenario.templates.map(async (name) => [
          name,
          (await JsonFile.loadAsync(`${templates}/${name}/template.json`)).spfxVersion
        ])
      )
    );
    report.npmVersion = (await run('npm', ['--version'], isolation.neutral, 120000)).stdout.trim();
    await run(
      'npm',
      [
        'view',
        `@microsoft/sp-core-library@${SDK_VERSION}`,
        'version',
        '--fetch-retries',
        '0',
        '--fetch-timeout',
        '30000'
      ],
      isolation.neutral,
      60000
    );
    if (scenario.manager !== 'npm') {
      await run(
        'npm',
        ['install', '--prefix', isolation.tools, `${scenario.manager}@${MANAGER_VERSIONS[scenario.manager]}`],
        isolation.neutral,
        12 * 60 * 1000
      );
    }
    if (scenario.manager === 'yarn')
      await configureIsolatedYarnAsync(isolation.root, `${isolation.tools}/node_modules/yarn/lib/cli.js`);
    report.managerVersion = (
      await run(scenario.manager, ['--version'], isolation.neutral, 120000)
    ).stdout.trim();
  });
  if (scenario.mode === 'distribution') {
    await stage('install-consumer', async () => {
      consumer = await installConsumerAsync(options.packagesPath!, isolation!, report.archives, run);
      invocation = {
        command: `${consumer}/node_modules/.bin/spfx${process.platform === 'win32' ? '.cmd' : ''}`,
        args: []
      };
    });
    await stage('resolution', async () => {
      await checkResolutionAsync(consumer, run);
    });
  }
  if (scenario.boundary) {
    await stage('shim', async () => {
      await run(invocation.command, ['--help'], isolation!.neutral, 120000);
      for (const invalid of [['create'], ['--not-a-real-argument']]) {
        let rejected: boolean = false;
        try {
          await run(invocation.command, invalid, isolation!.neutral, 120000);
        } catch (error) {
          if (!(error instanceof ProcessFailure) || error.result.exitCode === null) throw error;
          rejected = true;
        }
        requireContract(rejected, 'Installed CLI accepted invalid/missing arguments');
      }
    });
    await stage('api-consumer', async () => {
      await exerciseApiAsync(consumer, templates, run);
      await assertScaffoldAsync(`${consumer}/api-output`, ['webpart-minimal']);
    });
  }
  for (let index: number = 0; index < scenario.templates.length; index++) {
    await stage(`create-${index + 1}`, async () => {
      const name: string = index === 0 ? 'Consumer Example' : 'Second Component';
      const result: IProcessResult = await run(
        invocation.command,
        [
          ...invocation.args,
          'create',
          '--template',
          scenario.templates[index]!,
          '--local-source',
          templates,
          '--target-dir',
          project,
          '--library-name',
          'scaffold-consumer',
          '--component-name',
          name,
          '--package-manager',
          index > 0 ? 'yarn' : scenario.manager
        ],
        isolation!.neutral,
        12 * 60 * 1000
      );
      if (index > 0)
        requireContract(
          (result.stdout + result.stderr).includes('overridden by'),
          'Missing conflicting manager warning'
        );
    });
    await stage(`contracts-${index + 1}`, async () => {
      identity = await assertScaffoldAsync(project, scenario.templates.slice(0, index + 1), scenario.manager);
      const log: SPFxScaffoldLog = await SPFxScaffoldLog.loadFromFolderAsync(project);
      const installs: IPackageManagerInstallCompletedEvent[] = log.events.filter(
        (event) => event.kind === 'package-manager-install-completed'
      );
      requireContract(
        installs.length === index + 1 &&
          installs.every(
            (event) => event.packageManager === scenario.manager && event.exitCode === 0 && !event.signal
          ),
        'Missing/failed scaffold install lifecycle log'
      );
      requireContract(
        log.events.some((event) => event.kind === 'file-write'),
        'Missing scaffold file-write lifecycle log'
      );
      // Resolve from the consumer directory without importing any repository tool.
      const resolutionScript: string = `${project}/verify-tool.mjs`;
      await FileSystem.writeFileAsync(
        resolutionScript,
        `import {realpathSync} from 'node:fs'; import {sep} from 'node:path'; import {createRequire} from 'node:module'; const resolved = realpathSync(createRequire(import.meta.url).resolve('@rushstack/heft/lib/start.js')); if (!resolved.startsWith(realpathSync('./node_modules') + sep)) throw new Error('Heft escaped project dependency tree');`
      );
      await run(process.execPath, [resolutionScript], project, 120000);
    });
    await stage(`build-${index + 1}`, async () => {
      const pkg: JsonObject = await JsonFile.loadAsync(`${project}/package.json`);
      for (const command of scenario.commands) {
        requireContract(
          typeof pkg.scripts?.[command] === 'string',
          `Missing required consumer command: ${command}`
        );
        await run(scenario.manager, ['run', command], project, 10 * 60 * 1000);
      }
    });
    await stage(`artifacts-${index + 1}`, async () => {
      await assertArtifactsAsync(project, identity!);
      if (index === 0 && scenario.templates.length > 1) {
        firstIdentity = identity;
        edited = `${project}/${identity!.components[0]!.entrypoint.replace(/^\.\/lib\//, 'src/').replace(/\.js$/, '.ts')}`;
        await FileSystem.appendToFileAsync(edited, '\n// acceptance-owned user edit\n');
        originalSolution = await FileSystem.readFileAsync(`${project}/config/package-solution.json`);
      }
    });
  }
  if (scenario.templates.length > 1)
    await stage('preservation', async () => {
      requireContract(
        (await FileSystem.readFileAsync(edited)).includes('// acceptance-owned user edit'),
        'User edit lost'
      );
      requireContract(
        identity!.solutionId === firstIdentity!.solutionId &&
          firstIdentity!.components.every((c) => identity!.components.some((n) => n.id === c.id)),
        'Original identity lost'
      );
      const before: JsonObject = JsonFile.parseString(originalSolution);
      const after: JsonObject = await JsonFile.loadAsync(`${project}/config/package-solution.json`);
      requireContract(
        before.solution.name === after.solution.name && before.solution.version === after.solution.version,
        'Solution metadata changed'
      );
    });
  if (scenario.mode === 'distribution')
    await stage('archive-integrity', async () => {
      const actual: IArchive[] = await inspectPackagesAsync(options.packagesPath!);
      assertArchivesEqual(report.archives, actual);
    });
  await stage('cleanup', async () => {
    try {
      if (failed && project)
        for (const relative of [
          'package.json',
          'config/config.json',
          'config/package-solution.json',
          '.spfx-scaffold.jsonl'
        ]) {
          const source: string = `${project}/${relative}`;
          if (
            (await FileSystem.existsAsync(source)) &&
            (await FileSystem.getStatisticsAsync(source)).size <= 256 * 1024
          ) {
            const contents: string = redact(await FileSystem.readFileAsync(source)).replaceAll(
              isolation!.root,
              '<CONSUMER>'
            );
            await FileSystem.writeFileAsync(
              `${options.output}/${scenario.id}/reproduction/${relative}`,
              contents,
              { ensureFolderExists: true }
            );
          }
        }
    } finally {
      await isolation?.cleanupAsync();
    }
  });
  await JsonFile.saveAsync(report, `${options.output}/${scenario.id}/report.json`, {
    ensureFolderExists: true,
    ignoreUndefinedValues: true
  });
  return report;
}
