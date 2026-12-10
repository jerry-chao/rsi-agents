import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const DATA = join(ROOT, 'web', 'data');
const read = async (name) => JSON.parse(await readFile(join(DATA, name), 'utf8'));
const SNAPSHOT_KEYS = [
  'schema_version', 'step_id', 'track', 'title', 'command', 'input_summary',
  'output', 'concepts', 'checkpoints', 'source_files',
];
const SENSITIVE = ['DECOY_', '/tmp/', 'handoff_id', 'created_at', 'userid', 'chatid', 'botid'];

test('manifest declares two tracks and sixteen learning steps', async () => {
  const manifest = await read('manifest.json');
  assert.equal(manifest.schema_version, '1.0');
  assert.deepEqual(manifest.tracks.map((track) => track.id), ['main', 'advanced']);
  assert.deepEqual(manifest.tracks.map((track) => track.steps.length), [8, 8]);
  assert.equal(manifest.tracks[1].steps.find((step) => step.id === 'a7').status, 'not_run');
});

test('every step has a matching artifact snapshot with closed contract', async () => {
  const manifest = await read('manifest.json');
  for (const track of manifest.tracks) {
    for (const step of track.steps) {
      const snapshot = await read(`${step.id}.json`);
      assert.deepEqual(Object.keys(snapshot), SNAPSHOT_KEYS, step.id);
      assert.equal(snapshot.schema_version, '1.0');
      assert.equal(snapshot.step_id, step.id);
      assert.equal(snapshot.track, track.id);
      assert.equal(snapshot.title, step.title);
      assert.ok(snapshot.command && snapshot.input_summary && Array.isArray(snapshot.concepts));
      assert.ok(Array.isArray(snapshot.checkpoints) && snapshot.checkpoints.length > 0, step.id);
      for (const check of snapshot.checkpoints) {
        assert.ok(check.prompt && check.answer, step.id);
      }
    }
  }
});

test('snapshots contain no sensitive markers or nondeterministic fields', async () => {
  const manifest = await read('manifest.json');
  for (const track of manifest.tracks) {
    for (const step of track.steps) {
      const text = await readFile(join(DATA, `${step.id}.json`), 'utf8');
      for (const marker of SENSITIVE) assert.equal(text.includes(marker), false, `${step.id}: ${marker}`);
      assert.equal(/\b\d{12,}\b/.test(text), false, step.id);
    }
  }
});

test('data.js embeds the same manifest and snapshots for file:// use', async () => {
  const manifest = await read('manifest.json');
  const code = await readFile(join(DATA, 'data.js'), 'utf8');
  assert.match(code, /^window\.RSI_WEB_DATA = /);
  const embedded = JSON.parse(code.slice('window.RSI_WEB_DATA = '.length).trim().replace(/;\s*$/, ''));
  assert.deepEqual(embedded.manifest, manifest);
  assert.equal(Object.keys(embedded.snapshots).length, 16);
});

test('static assets are self-contained and keyboard accessible', async () => {
  const html = await readFile(join(ROOT, 'web', 'index.html'), 'utf8');
  const css = await readFile(join(ROOT, 'web', 'styles.css'), 'utf8');
  const js = await readFile(join(ROOT, 'web', 'app.js'), 'utf8');
  assert.match(html, /<nav id="breadcrumb"[^>]*aria-label/);
  assert.match(html, /<main id="main"/);
  assert.match(html, /class="skip-link"/);
  assert.match(css, /prefers-color-scheme/);
  assert.match(css, /@media \(max-width/);
  assert.match(js, /hashchange/);
  assert.match(js, /keydown/);
  assert.match(js, /localStorage/);
  assert.doesNotMatch(html + css + js, /https?:\/\/cdn\./i);
});

test('static server binds LAN address with read-only hardening', async () => {
  const source = await readFile(join(ROOT, 'tools', 'serve-web.mjs'), 'utf8');
  assert.match(source, /RSI_WEB_HOST \?\? '0\.0\.0\.0'/);
  assert.match(source, /server\.listen\(PORT, HOST/);
  assert.match(source, /file\.startsWith\(ROOT \+ sep\)/);
  assert.match(source, /x-content-type-options/);
  assert.match(source, /connect-src 'none'/);
  assert.doesNotMatch(source, /app\.post|req\.on\('data'/);
});
