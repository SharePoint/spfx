// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import type { IScenarioReport, IStageResult } from '@microsoft/spfx-test-contracts';

export function redact(text: string): string {
  // eslint-disable-next-line no-control-regex -- Strip terminal control sequences from uploaded diagnostics.
  const ansi: RegExp = /\u001b\[[0-9;]*m/g;
  return text
    .replace(ansi, '')
    .replace(/(authorization\s*[:=]\s*)(?:Bearer|Basic)\s+\S+/gi, '$1<redacted>')
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1<redacted>@')
    .replace(/((?:_authToken|_auth|password|token|authorization)\s*[=:]\s*)[^\s"',;]+/gi, '$1<redacted>')
    .replace(/\b(?:npm_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9_]{20,})\b/g, '<redacted>');
}
export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .split('')
    .filter((character) => character.charCodeAt(0) >= 32 || '\t\n\r'.includes(character))
    .join('');
}
export function junit(reports: readonly IScenarioReport[], error?: string): string {
  const cases: string[] = [];
  for (const report of reports)
    for (const stage of report.stages) {
      cases.push(
        `<testcase classname="${xmlEscape(report.scenario.id)}" name="${xmlEscape(stage.name)}" time="${stage.durationMs / 1000}">${stage.status === 'pass' ? '' : `<failure message="${xmlEscape(stage.status)}">${xmlEscape(redact(stage.error || stage.status))}</failure>`}</testcase>`
      );
    }
  if (error) cases.push(`<testcase name="setup"><failure>${xmlEscape(redact(error))}</failure></testcase>`);
  const failures: number = reports.reduce(
    (n, r) => n + r.stages.filter((s) => s.status !== 'pass').length,
    error ? 1 : 0
  );
  return `<?xml version="1.0" encoding="UTF-8"?><testsuites><testsuite name="scaffold-acceptance" tests="${cases.length}" failures="${failures}">${cases.join('')}</testsuite></testsuites>\n`;
}
export async function writeSummaryAsync(
  folder: string,
  reports: IScenarioReport[],
  notSelected: string[],
  error?: string,
  scope: string = 'environment-slice'
): Promise<void> {
  await FileSystem.ensureFolderAsync(folder);
  await JsonFile.saveAsync(
    {
      scope,
      reports,
      notSelected,
      counts: {
        selectedScenarios: reports.length,
        selectedStages: reports.reduce((n, report) => n + report.stages.length, 0),
        failedStages: reports.reduce(
          (n, report) => n + report.stages.filter((s) => s.status === 'fail').length,
          0
        ),
        blockedStages: reports.reduce(
          (n, report) => n + report.stages.filter((s) => s.status === 'blocked').length,
          0
        )
      },
      ...(error ? { error: redact(error) } : {})
    },
    `${folder}/summary.json`,
    { ignoreUndefinedValues: true }
  );
  await FileSystem.writeFileAsync(`${folder}/junit.xml`, junit(reports, error));
}
export function blockedStage(name: string, error: string): IStageResult {
  return { name, status: 'blocked', durationMs: 0, error: redact(error) };
}
