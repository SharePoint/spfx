// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { mainAsync } from './cli';
import { redact } from './reporting';

mainAsync(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(redact(error instanceof Error ? error.message : String(error)) + '\n');
  process.exitCode = 1;
});
