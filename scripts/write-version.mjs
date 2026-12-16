// Writes src/version.ts for the User-Agent. tsc's rootDir keeps package.json out
// of the build, and reading it at run time would need Node APIs that edge runtimes lack.
// npm publish builds first (prepublishOnly), so the build sees the version being published.
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
writeFileSync(
  new URL('../src/version.ts', import.meta.url),
  `// Written by scripts/write-version.mjs from package.json before each build and test run.\nexport const VERSION = ${JSON.stringify(version)};\n`,
);
