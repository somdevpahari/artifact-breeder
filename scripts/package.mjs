// Builds the deliverable archive: all sources, tests, scripts, docs, experiment results and
// the offline build — everything except node_modules and transient test output.
//
//   npm run package [output.zip]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const out = path.resolve(process.argv[2] ?? `../artifact-breeder-v${version}-source.zip`);
if (out.startsWith(process.cwd() + path.sep)) throw new Error('Place the archive outside the source directory.');
if (!fs.existsSync('dist/index.html')) throw new Error('Run `npm run build` first: dist/index.html is missing.');
if (fs.existsSync(out)) fs.rmSync(out);
const root = path.basename(process.cwd());
execFileSync('zip', ['-r', '-q', out, root, '-x', `${root}/node_modules/*`, `${root}/test-results/*`, `${root}/*/test-results/*`, `${root}/playwright-report/*`, `${root}/.git/*`], { cwd: '..', stdio: 'inherit' });
console.log(`${out} (${(fs.statSync(out).size / 1024).toFixed(0)} kB)`);
