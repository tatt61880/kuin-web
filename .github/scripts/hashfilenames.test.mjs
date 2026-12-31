import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('./hashfilenames.mjs', import.meta.url));

function fixture(t, files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-hash-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const filename = path.join(directory, name);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
  }
  return directory;
}

function digest(content) {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

function hashed(name, content) {
  const extension = path.extname(name);
  return `${name.slice(0, -extension.length)}.${digest(content)}${extension}`;
}

function run(directory) {
  execFileSync(process.execPath, [script, directory]);
}

test('AceのJavaScriptだけをサブディレクトリ込みでhashes.jsonに登録し、変更時に更新する', (t) => {
  const ace = 'window.ace = {};';
  const snippet = 'window.snippet = {};';
  const directory = fixture(t, {
    'src-noconflict/ace.js': ace,
    'src-noconflict/snippets/kuin.js': snippet,
    'src-noconflict/LICENSE': 'license',
    'src/ace-loader.js': 'window.loadKuinAce = () => {};',
    'lib/kuin_ja.js': 'window.kuin = {};',
  });
  function checkHashes(content) {
    run(directory);
    const hashes = JSON.parse(fs.readFileSync(path.join(directory, 'src-noconflict/hashes.json'), 'utf8'));
    assert.deepEqual(hashes, {
      'ace.js': digest(ace),
      'snippets/kuin.js': digest(content),
    });
  }
  checkHashes(snippet);
  const updated = 'window.snippet = { updated: true };';
  fs.writeFileSync(path.join(directory, 'src-noconflict/snippets/kuin.js'), updated);
  checkHashes(updated);
});

test('Aceとローダーとlibのパスを維持し、通常のスクリプトはハッシュ名で参照する', (t) => {
  const shared = {
    'src/ace-loader.js': 'window.loadKuinAce = () => {};',
    'src-noconflict/ace.js': 'window.ace = {};',
    'lib/kuin_ja.js': 'window.kuin = {};',
  };
  const unchanged = Object.keys(shared)
    .map((name) => `<script src="./${name}"></script>`)
    .join('\n');
  const runner = 'window.run = () => {};';
  const directory = fixture(t, {
    ...shared,
    'src/kuin-runner.js': runner,
    'index.html': unchanged + '\n<script src="./src/kuin-runner.js?v=1#run"></script>',
  });
  run(directory);
  for (const [name, content] of Object.entries(shared)) {
    assert.equal(fs.readFileSync(path.join(directory, name), 'utf8'), content);
  }
  const name = hashed('src/kuin-runner.js', runner);
  assert.equal(fs.readFileSync(path.join(directory, name), 'utf8'), runner);
  assert.equal(fs.existsSync(path.join(directory, 'src/kuin-runner.js')), false);
  assert.equal(fs.readFileSync(path.join(directory, 'index.html'), 'utf8'), unchanged + `\n<script src="./${name}?v=1#run"></script>`);
});
