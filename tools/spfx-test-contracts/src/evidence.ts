// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import {
  campaignScenarios,
  POLICY_DIGEST,
  REGISTRY,
  SCHEMA_VERSION,
  MANAGER_VERSIONS,
  isSupportedRuntime,
  type IScenario
} from './scenarioPolicy';
import type { IArchive } from './packages';
import { SDK_VERSION } from './scaffold';

export interface IStageResult {
  name: string;
  status: 'pass' | 'fail' | 'blocked';
  durationMs: number;
  command?: string;
  exitCode?: number;
  signal?: string;
  error?: string;
  log?: string;
}
export interface IScenarioReport {
  schema: number;
  policyDigest: string;
  scenario: IScenario;
  sourceSha: string;
  sourceDirty: boolean;
  registry: string;
  nodeVersion: string;
  managerVersion: string;
  npmVersion: string;
  packageVersions: { cli: string; api: string };
  templateVersions: { [name: string]: string };
  archives: IArchive[];
  bundleDigest?: string;
  dryRun: boolean;
  stages: IStageResult[];
}
export interface IAttestation {
  schema: number;
  suite: 'full';
  policyDigest: string;
  sourceSha: string;
  bundleDigest?: string;
  registry: string;
  dryRun: boolean;
  archives: IArchive[];
  reports: IScenarioReport[];
}
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function verifyReport(report: IScenarioReport, expected: IScenario, sha: string): void {
  assert(
    report.schema === SCHEMA_VERSION && report.policyDigest === POLICY_DIGEST,
    'Unsupported report schema/policy'
  );
  assert(report.sourceSha === sha && report.registry === REGISTRY, 'Wrong report SHA/registry');
  assert(report.sourceDirty === false, 'Dirty source cannot authorize a campaign');
  assert(
    JSON.stringify(report.scenario) === JSON.stringify(expected),
    `Scenario/environment mismatch: ${expected.id}`
  );
  assert(
    isSupportedRuntime(report.nodeVersion) && new RegExp(`^v?${expected.node}\\.`).test(report.nodeVersion),
    'Wrong Node environment'
  );
  assert(
    typeof report.managerVersion === 'string' && report.managerVersion.length > 0,
    'Missing manager version'
  );
  if (expected.manager !== 'npm')
    assert(report.managerVersion === MANAGER_VERSIONS[expected.manager], 'Wrong pinned manager version');
  assert(/^\d+\.\d+\.\d+/.test(report.npmVersion), 'Missing runtime npm version');
  for (const template of expected.templates)
    assert(report.templateVersions?.[template] === SDK_VERSION, 'Wrong template SDK version');
  assert(
    Array.isArray(report.stages) && report.stages.length === expected.stages.length,
    'Incomplete or duplicate stages'
  );
  for (const name of expected.stages) {
    const stages: IStageResult[] = report.stages.filter((s) => s.name === name);
    assert(
      stages.length === 1 &&
        stages[0]?.status === 'pass' &&
        Number.isFinite(stages[0].durationMs) &&
        stages[0].durationMs >= 0,
      `Stage did not pass: ${expected.id}/${name}`
    );
  }
}
export function verifyAttestation(evidence: IAttestation, sha: string, allowDryRun: boolean = false): void {
  assert(
    evidence &&
      evidence.schema === SCHEMA_VERSION &&
      evidence.suite === 'full' &&
      evidence.policyDigest === POLICY_DIGEST,
    'Unsupported attestation schema, suite or shared policy (queue a fresh candidate)'
  );
  assert(/^[a-f0-9]{40}$/.test(sha) && evidence.sourceSha === sha, 'Source SHA mismatch');
  if (evidence.bundleDigest !== undefined)
    assert(/^[a-f0-9]{64}$/.test(evidence.bundleDigest), 'Invalid transport bundle digest');
  assert(
    typeof evidence.dryRun === 'boolean' && (allowDryRun || !evidence.dryRun),
    'Dry-run evidence cannot authorize publication'
  );
  assert(evidence.registry === REGISTRY, 'Consumer registry mismatch');
  assert(Array.isArray(evidence.archives) && evidence.archives.length === 2, 'Incomplete archive evidence');
  const names: Set<string> = new Set(evidence.archives.map((a) => a.name));
  assert(
    names.has('@microsoft/spfx-cli') && names.has('@microsoft/spfx-template-api'),
    'Wrong archive names'
  );
  assert(evidence.archives[0]?.version === evidence.archives[1]?.version, 'Lockstep mismatch');
  for (const archive of evidence.archives)
    assert(/^[a-f0-9]{64}$/.test(archive.sha256), 'Bad archive digest');
  const expected: IScenario[] = campaignScenarios('distribution', 'full');
  assert(
    Array.isArray(evidence.reports) && evidence.reports.length === expected.length,
    'Incomplete/duplicate campaign'
  );
  for (const scenario of expected) {
    const reports: IScenarioReport[] = evidence.reports.filter((r) => r.scenario.id === scenario.id);
    assert(reports.length === 1, `Missing/duplicate scenario: ${scenario.id}`);
    const report: IScenarioReport = reports[0]!;
    verifyReport(report, scenario, sha);
    assert(
      report.dryRun === evidence.dryRun && report.bundleDigest === evidence.bundleDigest,
      'Inconsistent candidate evidence'
    );
    assert(
      JSON.stringify(report.archives) === JSON.stringify(evidence.archives),
      'Inconsistent archive evidence'
    );
    assert(
      report.packageVersions.cli ===
        evidence.archives.find((a) => a.name === '@microsoft/spfx-cli')?.version &&
        report.packageVersions.api ===
          evidence.archives.find((a) => a.name === '@microsoft/spfx-template-api')?.version,
      'Report package version mismatch'
    );
  }
}
