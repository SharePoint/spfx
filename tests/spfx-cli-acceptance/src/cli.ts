// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as os from 'node:os';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';

import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import {
  campaignScenarios,
  selectScenarios,
  POLICY_DIGEST,
  SCHEMA_VERSION,
  REGISTRY,
  verifyAttestation,
  inspectPackagesAsync,
  verifyReport,
  requireContract,
  type IMode,
  type ISuite,
  type IScenario,
  type IScenarioReport,
  type IAttestation
} from '@microsoft/spfx-test-contracts';

import { runProcessAsync } from './processes';
import { runScenarioAsync } from './runScenarios';
import { writeSummaryAsync } from './reporting';

export const REPO: string = path.resolve(__dirname, '../../..');
export function parseOptions(args: string[]): ReturnType<typeof parseArgs> {
  return parseArgs({
    args,
    strict: true,
    allowPositionals: true,
    options: {
      suite: { type: 'string', default: 'smoke' },
      mode: { type: 'string', default: 'source' },
      template: { type: 'string', multiple: true },
      scenario: { type: 'string', multiple: true },
      'package-manager': { type: 'string' },
      'packages-path': { type: 'string' },
      'output-folder': { type: 'string' },
      'consumer-root': { type: 'string' },
      format: { type: 'string', default: 'json' },
      'reports-path': { type: 'string' },
      'source-sha': { type: 'string' },
      'bundle-digest': { type: 'string' },
      'archive-manifest': { type: 'string' },
      'dry-run': { type: 'boolean', default: false }
    }
  });
}
export function matrix(scenarios: IScenario[], format: string): unknown {
  if (!scenarios.length) throw new Error('Empty campaign');
  const rows: { scenario: string; os: string; node: string; platform: string }[] = scenarios.map(
    (scenario) => ({
      scenario: scenario.id,
      os: scenario.platform === 'win32' ? 'windows-latest' : 'ubuntu-latest',
      node: scenario.node === 24 ? '24.14.x' : scenario.node === 22 ? '22.14.x' : '26.x',
      platform: scenario.platform
    })
  );
  switch (format) {
    case 'json':
      return scenarios;
    case 'github':
      return { include: rows };
    default:
      throw new Error(`Unknown matrix format: ${format}`);
  }
}
async function reportsAsync(folder: string): Promise<IScenarioReport[]> {
  const reports: IScenarioReport[] = [];
  for (const item of await FileSystem.readFolderItemsAsync(folder)) {
    const file: string = `${folder}/${item.name}`;
    if (item.isDirectory()) reports.push(...(await reportsAsync(file)));
    else if (item.isFile() && item.name === 'report.json') {
      const report: IScenarioReport = (await JsonFile.loadAsync(file)) as IScenarioReport;
      if (
        !report ||
        typeof report.scenario?.id !== 'string' ||
        !Array.isArray(report.stages) ||
        !report.stages.every(
          (stage) =>
            stage &&
            typeof stage.name === 'string' &&
            ['pass', 'fail', 'blocked'].includes(stage.status) &&
            Number.isFinite(stage.durationMs) &&
            (stage.error === undefined || typeof stage.error === 'string')
        )
      )
        throw new Error(`Malformed scenario report: ${file}`);
      reports.push(report);
    }
  }
  return reports;
}
export async function mainAsync(args: string[]): Promise<void> {
  let output: string = `${REPO}/common/temp/scaffold-test-results/${randomUUID()}`;
  const reports: IScenarioReport[] = [];
  let notSelected: string[] = [];
  let errorMessage: string | undefined;
  let scope: string = 'environment-slice';
  const controller: AbortController = new AbortController();
  const abort = (): void => controller.abort();
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  try {
    const parsed: ReturnType<typeof parseOptions> = parseOptions(args);
    if (parsed.positionals.length !== 1) throw new Error('Expected exactly one action');
    const action: string = parsed.positionals[0]!;
    const values: typeof parsed.values = parsed.values;
    const string = (key: string): string | undefined => {
      const value: (typeof values)[string] = values[key];
      if (value !== undefined && typeof value !== 'string') throw new Error(`Expected string: ${key}`);
      return value;
    };
    const strings = (key: string): string[] => {
      const value: (typeof values)[string] = values[key];
      if (value === undefined) return [];
      if (!Array.isArray(value)) throw new Error(`Expected repeated selector: ${key}`);
      if (value.some((item) => typeof item !== 'string')) throw new Error(`Expected strings: ${key}`);
      return value as string[];
    };
    output = path.resolve(REPO, string('output-folder') || output);
    const suite: ISuite = (string('suite') || 'smoke') as ISuite;
    const mode: IMode = action === 'distribution' ? 'distribution' : ((string('mode') || 'source') as IMode);
    if (!['source', 'distribution'].includes(mode) || !['smoke', 'full'].includes(suite))
      throw new Error('Invalid suite/mode');
    if (action === 'inspect-packages') {
      const packagesPath: string | undefined = string('packages-path');
      if (!packagesPath) throw new Error('Missing --packages-path');
      await JsonFile.saveAsync(
        await inspectPackagesAsync(path.resolve(REPO, packagesPath)),
        `${output}/archives.json`,
        { ensureFolderExists: true }
      );
      return;
    }
    if (action === 'list-scenarios') {
      scope = 'campaign-plan';
      let scenarios: IScenario[] = campaignScenarios(mode, suite);
      const requested: string[] = strings('scenario');
      const templates: string[] = strings('template');
      for (const id of requested)
        if (!scenarios.some((s) => s.id === id)) throw new Error(`Unknown/incompatible scenario: ${id}`);
      for (const template of templates)
        if (!scenarios.some((s) => s.templates.includes(template)))
          throw new Error(`Unknown/incompatible template: ${template}`);
      const manager: string | undefined = string('package-manager');
      if (manager && !['npm', 'pnpm', 'yarn'].includes(manager)) throw new Error('Invalid package manager');
      scenarios = scenarios.filter(
        (s) =>
          (!requested.length || requested.includes(s.id)) &&
          (!templates.length || s.templates.some((t) => templates.includes(t))) &&
          (!manager || manager === s.manager)
      );
      const result: unknown = matrix(scenarios, string('format') || 'json');
      await FileSystem.ensureFolderAsync(output);
      await JsonFile.saveAsync(result, `${output}/matrix.json`);
      process.stdout.write(JSON.stringify(result) + '\n');
      return;
    }
    if (action === 'aggregate') {
      scope = 'full-campaign';
      const packagesPath: string | undefined = string('packages-path');
      const sourceSha: string | undefined = string('source-sha');
      const bundleDigest: string | undefined = string('bundle-digest');
      const reportsPath: string | undefined = string('reports-path');
      if ((mode === 'distribution' && !packagesPath) || !sourceSha || !reportsPath)
        throw new Error('Aggregate requires SHA and reports, and distribution requires packages');
      const evidence: IAttestation = {
        schema: SCHEMA_VERSION,
        suite: 'full',
        policyDigest: POLICY_DIGEST,
        registry: REGISTRY,
        sourceSha,
        ...(bundleDigest !== undefined ? { bundleDigest } : {}),
        dryRun: values['dry-run'] === true,
        archives:
          mode === 'distribution' ? await inspectPackagesAsync(path.resolve(REPO, packagesPath!)) : [],
        reports: await reportsAsync(path.resolve(REPO, reportsPath))
      };
      reports.push(...evidence.reports);
      if (mode === 'distribution') {
        verifyAttestation(evidence, sourceSha, values['dry-run'] === true);
        await JsonFile.saveAsync(evidence, `${output}/acceptance-attestation.json`, {
          ensureFolderExists: true
        });
      } else {
        const expected: IScenario[] = campaignScenarios(mode, 'full');
        requireContract(evidence.reports.length === expected.length, 'Incomplete campaign');
        for (const scenario of expected) {
          const matches: IScenarioReport[] = evidence.reports.filter(
            (report) => report.scenario.id === scenario.id
          );
          requireContract(matches.length === 1, 'Missing/duplicate scenario');
          verifyReport(matches[0]!, scenario, sourceSha);
        }
        await JsonFile.saveAsync(evidence, `${output}/campaign.json`, { ensureFolderExists: true });
      }
      return;
    }
    if (!['scaffolds', 'distribution'].includes(action)) throw new Error(`Unknown action: ${action}`);
    const selected: IScenario[] = selectScenarios({
      mode,
      suite,
      platform: process.platform as IScenario['platform'],
      node: Number(process.versions.node.split('.')[0]),
      templates: strings('template'),
      manager: string('package-manager'),
      ids: strings('scenario')
    });
    const selectedIds: Set<string> = new Set(selected.map((s) => s.id));
    const consumerRoot: string | undefined = string('consumer-root');
    requireContract(!consumerRoot || path.isAbsolute(consumerRoot), '--consumer-root must be absolute');
    notSelected = campaignScenarios(mode, suite)
      .filter((s) => !selectedIds.has(s.id))
      .map((s) => s.id);
    const sourceSha: string = (
      await runProcessAsync('git', ['rev-parse', 'HEAD'], {
        cwd: REPO,
        environment: process.env,
        timeoutMs: 120000
      })
    ).stdout.trim();
    if (string('source-sha') && string('source-sha') !== sourceSha)
      throw new Error('Checkout does not match candidate SHA');
    const sourceDirty: boolean =
      (
        await runProcessAsync('git', ['status', '--porcelain'], {
          cwd: REPO,
          environment: process.env,
          timeoutMs: 120000
        })
      ).stdout.trim().length > 0;
    for (const scenario of selected)
      reports.push(
        await runScenarioAsync(scenario, {
          repo: REPO,
          output,
          sourceSha,
          sourceDirty,
          consumerRoot: consumerRoot || path.resolve(os.tmpdir(), 'spfx-cli-acceptance'),
          packagesPath: string('packages-path') && path.resolve(REPO, string('packages-path')!),
          expectedArchives: string('archive-manifest')
            ? await JsonFile.loadAsync(path.resolve(REPO, string('archive-manifest')!))
            : undefined,
          bundleDigest: string('bundle-digest'),
          dryRun: values['dry-run'] === true,
          signal: controller.signal
        })
      );
    if (reports.some((r) => r.stages.some((s) => s.status !== 'pass')))
      throw new Error('Selected acceptance stages failed/blocked; see reports');
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    process.removeListener('SIGINT', abort);
    process.removeListener('SIGTERM', abort);
    await writeSummaryAsync(output, reports, notSelected, errorMessage, scope);
    process.stderr.write(`Acceptance reports: ${output}\n`);
  }
}
