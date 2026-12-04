// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

export { TEMPLATE_CASES, type ITemplateCase } from './templateCases';
export {
  createScenarios,
  campaignScenarios,
  selectScenarios,
  SCHEMA_VERSION,
  REGISTRY,
  MANAGER_VERSIONS,
  NODE_MINIMUMS,
  isSupportedRuntime,
  COMPOSITIONS,
  POLICY,
  POLICY_DIGEST,
  type IMode,
  type ISuite,
  type IManager,
  type IScenario,
  type ISelection
} from './scenarioPolicy';
export {
  verifyReport,
  verifyAttestation,
  type IStageResult,
  type IScenarioReport,
  type IAttestation
} from './evidence';
export { digestFileAsync, inspectPackagesAsync, assertArchivesEqual, type IArchive } from './packages';
export {
  SDK_VERSION,
  SDK_PACKAGES,
  GUID,
  requireContract,
  listFilesAsync,
  ownedPath,
  assertScaffoldAsync,
  type IScaffoldIdentity
} from './scaffold';
