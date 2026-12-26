import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const configName = pkg.scripts['dev:renderer']?.match(/--config\s+([^\s]+)/)?.[1]
  || ['vite.config.mjs', 'vite.config.js'].find((name) => fs.existsSync(path.join(root, name)));
const config = fs.readFileSync(path.join(root, configName), 'utf8');
const serverPort = Number(config.match(/server:\s*\{[^}]*\bport:\s*(\d+)/)?.[1]);

test('all explicit dev, desktop, and preview commands use the strict configured port', () => {
  assert.ok(serverPort > 1024 && serverPort < 65536);
  assert.match(config, /server:\s*\{[^}]*strictPort:\s*true/);
  assert.match(config, /preview:\s*\{[^}]*strictPort:\s*true/);
  assert.equal(Number(config.match(/preview:\s*\{[^}]*\bport:\s*(\d+)/)?.[1]), serverPort);
  let checked = 0;
  for (const [name, command] of Object.entries(pkg.scripts)) {
    if (!/^(start|dev|preview)(:|$)/.test(name)) continue;
    const ports = [...command.matchAll(/--port(?:=|\s+)(\d+)|(?:localhost|127\.0\.0\.1):(\d+)/g)];
    for (const match of ports) {
      assert.equal(Number(match[1] || match[2]), serverPort, name);
      checked++;
    }
    if (/\bvite (dev|preview)\b/.test(command)) assert.ok(command.includes('--strictPort'), name);
  }
  assert.ok(checked > 0);
});

test('fallback launchers and main-process local URLs cannot drift to another project', () => {
  const fallback = path.join(root, 'scripts/start-local-fallback.cjs');
  if (fs.existsSync(fallback)) {
    const source = fs.readFileSync(fallback, 'utf8');
    assert.equal(Number(source.match(/const defaultPort = (\d+)/)?.[1]), serverPort);
  }
  const launcher = path.join(root, 'scripts/run-shared-if-present.cjs');
  if (fs.existsSync(launcher)) assert.ok(fs.readFileSync(launcher, 'utf8').includes(`|| '${serverPort}'`));
  const main = path.join(root, 'main.js');
  if (fs.existsSync(main)) {
    const source = fs.readFileSync(main, 'utf8');
    for (const match of source.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1):(\d+)/g)) assert.equal(Number(match[1]), serverPort);
  }
});
