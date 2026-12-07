import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const outfile = path.join(backendRoot, '.wrangler/local-server.mjs');

await build({
  entryPoints: [path.join(backendRoot, 'src/dev/nodeServer.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile,
  sourcemap: 'inline',
});

const child = spawn(process.execPath, [outfile], {
  stdio: 'inherit',
  cwd: backendRoot,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
