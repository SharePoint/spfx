// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import type { ChildProcess } from 'node:child_process';

import type { ITerminal } from '@rushstack/terminal';
import type { IRequiredCommandLineStringParameter } from '@rushstack/ts-command-line';
import {
  Async,
  Executable,
  FileSystem,
  JsonFile,
  type FolderItem,
  type IPackageJson
} from '@rushstack/node-core-library';
import { CommandLineAction } from '@rushstack/ts-command-line';

import { readPackageInfoFromTgzAsync } from '../../utilities/PackageTgzUtilities';

/**
 * Verifies that each .tgz package in a directory has been published to npm under the expected tag.
 */
export class VerifyNpmTagAction extends CommandLineAction {
  private readonly _terminal: ITerminal;
  private readonly _packagesPathParameter: IRequiredCommandLineStringParameter;
  private readonly _npmTagParameter: IRequiredCommandLineStringParameter;

  public constructor(terminal: ITerminal) {
    super({
      actionName: 'verify-npm-tag',
      summary: 'Verifies that the version of each .tgz package in a directory matches the expected npm tag.',
      documentation: ''
    });

    this._terminal = terminal;

    this._packagesPathParameter = this.defineStringParameter({
      parameterLongName: '--packages-path',
      argumentName: 'PATH',
      description: 'Path to directory containing .tgz package files.',
      required: true
    });

    this._npmTagParameter = this.defineStringParameter({
      parameterLongName: '--npm-tag',
      argumentName: 'TAG',
      description: 'The npm tag to verify against (e.g., "latest").',
      required: true
    });
  }

  protected override async onExecuteAsync(): Promise<void> {
    const terminal: ITerminal = this._terminal;
    const packagesPath: string = this._packagesPathParameter.value;
    const npmTag: string = this._npmTagParameter.value;

    const folderItems: FolderItem[] = await FileSystem.readFolderItemsAsync(packagesPath);
    const tgzFiles: string[] = [];
    for (const folderItem of folderItems) {
      const folderItemName: string = folderItem.name;
      if (folderItem.isFile() && folderItemName.endsWith('.tgz')) {
        const fullPath: string = `${packagesPath}/${folderItemName}`;
        tgzFiles.push(fullPath);
      }
    }

    if (tgzFiles.length === 0) {
      throw new Error(`No .tgz packages found in ${packagesPath}`);
    }

    let hasFailure: boolean = false;

    await Async.forEachAsync(
      tgzFiles,
      async (tgzPath: string) => {
        terminal.writeLine(`Verifying package: ${tgzPath}`);

        let packageInfo: IPackageJson;
        try {
          packageInfo = await readPackageInfoFromTgzAsync(tgzPath);
        } catch (e) {
          terminal.writeErrorLine(`Unable to read package metadata from ${tgzPath}: ${e}`);
          hasFailure = true;
          return;
        }

        const { name: packageName, version: packageVersion } = packageInfo;
        terminal.writeLine(`Package name: ${packageName}`);
        terminal.writeLine(`Package version: ${packageVersion}`);

        try {
          const verifyNpmTagVersionAsync = async (): Promise<void> => {
            // The tagged endpoint avoids encoded scope separators rejected by some registry proxies.
            const packagePath: string = encodeURIComponent(packageName)
              .replace(/^%40/, '@')
              .replace(/%2F/g, '/');
            const registryUrl: string = `https://registry.npmjs.org/${packagePath}/${encodeURIComponent(npmTag)}`;
            // curl honors the agent's proxy settings; fetch does not do so by default on all supported Node versions.
            // Verify public npm directly because the package mirror delays new versions by seven days.
            const registryProcess: ChildProcess = Executable.spawn('curl', [
              '--fail-with-body',
              '--silent',
              '--show-error',
              '--connect-timeout',
              '10',
              '--max-time',
              '30',
              '--url',
              registryUrl
            ]);
            const { stdout, stderr, exitCode } = await Executable.waitForExitAsync(registryProcess, {
              encoding: 'utf8',
              throwOnSignal: true
            });
            if (exitCode !== 0) {
              throw new Error(
                `Registry request to ${registryUrl} exited with code ${exitCode}: ${stderr.trim()}\n${stdout.trim()}`
              );
            }

            const metadata: unknown = JsonFile.parseString(stdout);
            if (
              typeof metadata !== 'object' ||
              metadata === null ||
              !('name' in metadata) ||
              metadata.name !== packageName ||
              !('version' in metadata) ||
              typeof metadata.version !== 'string' ||
              !metadata.version
            ) {
              throw new Error(`Invalid package metadata from ${registryUrl}`);
            }

            if (packageVersion !== metadata.version) {
              throw new Error(
                `Version mismatch for ${packageName}: expected ${packageVersion} at tag "${npmTag}", found "${metadata.version}".`
              );
            }
          };
          // Allow five minutes of retry delays for npm to index the ESRP publication.
          // Retry stale tag versions as well as request failures.
          await Async.runWithRetriesAsync({
            action: verifyNpmTagVersionAsync,
            maxRetries: 10,
            retryDelayMs: 30000
          });
        } catch (e) {
          terminal.writeErrorLine(`Failed to verify npm tag for ${packageName}@${npmTag}: ${e}`);
          hasFailure = true;
          return;
        }

        terminal.writeLine(`Package ${packageName}@${packageVersion} matches "${npmTag}" tag`);
      },
      { concurrency: 5 }
    );

    if (hasFailure) {
      throw new Error('One or more packages failed npm tag verification.');
    }
  }
}
