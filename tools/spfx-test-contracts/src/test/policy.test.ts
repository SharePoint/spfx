// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import {
  campaignScenarios,
  createScenarios,
  selectScenarios,
  POLICY_DIGEST,
  REGISTRY,
  SCHEMA_VERSION
} from '../scenarioPolicy';
import { verifyAttestation, type IAttestation } from '../evidence';
import { SDK_VERSION } from '../scaffold';

const SHA: string = 'a'.repeat(40);
function evidence(): IAttestation {
  const archives = ['@microsoft/spfx-cli', '@microsoft/spfx-template-api'].map((name, i) => ({
    file: `${i}.tgz`,
    name,
    version: '0.1.0',
    sha256: 'b'.repeat(64)
  }));
  return {
    schema: SCHEMA_VERSION,
    suite: 'full',
    policyDigest: POLICY_DIGEST,
    registry: REGISTRY,
    sourceSha: SHA,
    bundleDigest: 'c'.repeat(64),
    dryRun: false,
    archives,
    reports: campaignScenarios('distribution', 'full').map((scenario) => ({
      schema: SCHEMA_VERSION,
      policyDigest: POLICY_DIGEST,
      registry: REGISTRY,
      scenario,
      sourceSha: SHA,
      sourceDirty: false,
      bundleDigest: 'c'.repeat(64),
      dryRun: false,
      archives,
      nodeVersion: `v${scenario.node}.14.0`,
      managerVersion: scenario.manager === 'yarn' ? '1.22.22' : '10.15.1',
      npmVersion: '10.15.1',
      packageVersions: { cli: '0.1.0', api: '0.1.0' },
      templateVersions: Object.fromEntries(scenario.templates.map((name) => [name, SDK_VERSION])),
      stages: scenario.stages.map((name) => ({ name, status: 'pass', durationMs: 1 }))
    }))
  };
}
describe('Authoritative release policy', () => {
  it('deduplicates full and smoke and separates modes/environments/local slices', () => {
    const full = campaignScenarios('distribution', 'full');
    expect(full).toHaveLength(30);
    expect(new Set(full.map((s) => s.id)).size).toBe(full.length);
    expect(campaignScenarios('source', 'smoke')).toHaveLength(3);
    expect(full.some((s) => s.platform === 'darwin')).toBe(false);
    expect(createScenarios('source', 'darwin', 22).length).toBeGreaterThan(20);
  });
  it('intersects filters, ORs sequence templates, and rejects unknown/incompatible/empty selection', () => {
    const base = { mode: 'source', suite: 'full', platform: 'linux', node: 24 } as const;
    expect(
      selectScenarios({ ...base, templates: ['extension-application-customizer'], manager: 'npm' }).map(
        (s) => s.name
      )
    ).toEqual(['extension-application-customizer', 'minimal-then-app-customizer']);
    for (const change of [
      { templates: ['missing'] },
      { manager: 'invalid' },
      { manager: 'yarn', templates: ['library'] },
      { ids: ['distribution__webpart-react__npm__linux__node24'] },
      { ids: ['source__webpart-react__npm__win32__node24'] }
    ])
      expect(() => selectScenarios({ ...base, ...change })).toThrow();
    expect(() =>
      selectScenarios({ ...base, suite: 'smoke', ids: ['source__library__npm__linux__node24'] })
    ).toThrow();
  });
  it('accepts only a complete bound attestation', () =>
    expect(() => verifyAttestation(evidence(), SHA)).not.toThrow());
  it('accepts a SHA/archive-bound campaign without bundle transport, but rejects inconsistent workers', () => {
    const e = evidence();
    delete e.bundleDigest;
    for (const report of e.reports) delete report.bundleDigest;
    expect(() => verifyAttestation(e, SHA)).not.toThrow();
    e.reports[0]!.bundleDigest = 'c'.repeat(64);
    expect(() => verifyAttestation(e, SHA)).toThrow('Inconsistent candidate evidence');
  });
  it('requires boundary coverage once per authored distribution environment, not each template', () => {
    const full = campaignScenarios('distribution', 'full');
    const boundaries = full.filter((s) => s.boundary);
    expect(boundaries).toHaveLength(4);
    expect(new Set(boundaries.map((s) => `${s.platform}/${s.node}`)).size).toBe(4);
    for (const scenario of full) {
      expect(scenario.stages.includes('api-consumer')).toBe(scenario.boundary);
      expect(scenario.stages).toContain('install-consumer');
      expect(scenario.stages).toContain('resolution');
      expect(scenario.stages).toContain('create-1');
    }
    const filtered = selectScenarios({
      mode: 'distribution',
      suite: 'full',
      platform: 'linux',
      node: 24,
      templates: ['webpart-react']
    });
    expect(filtered.every((s) => !s.boundary)).toBe(true);
    const e = evidence();
    const boundary = e.reports.find((r) => r.scenario.boundary)!;
    boundary.stages = boundary.stages.filter((s) => s.name !== 'api-consumer');
    expect(() => verifyAttestation(e, SHA)).toThrow();
  });
  it.each([
    (e: IAttestation) => {
      e.schema = 99;
    },
    (e: IAttestation) => {
      e.policyDigest = 'old';
    },
    (e: IAttestation) => {
      e.sourceSha = 'd'.repeat(40);
    },
    (e: IAttestation) => {
      e.reports.pop();
    },
    (e: IAttestation) => {
      e.reports[0] = e.reports[1]!;
    },
    (e: IAttestation) => {
      e.reports[0]!.stages.pop();
    },
    (e: IAttestation) => {
      e.reports[0]!.stages[0] = e.reports[0]!.stages[1]!;
    },
    (e: IAttestation) => {
      e.reports[0]!.stages[0]!.status = 'blocked';
    },
    (e: IAttestation) => {
      e.reports[0]!.nodeVersion = 'v18.0.0';
    },
    (e: IAttestation) => {
      e.reports[0]!.nodeVersion = 'v24.0.0';
    },
    (e: IAttestation) => {
      e.reports[0]!.bundleDigest = 'd'.repeat(64);
    },
    (e: IAttestation) => {
      e.dryRun = true;
    },
    (e: IAttestation) => {
      e.registry = 'https://private.invalid';
    },
    (e: IAttestation) => {
      e.reports[0]!.sourceDirty = true;
    }
  ])('rejects tampered or incomplete evidence %#', (mutate) => {
    const e = evidence();
    mutate(e);
    expect(() => verifyAttestation(e, SHA)).toThrow();
  });
});
