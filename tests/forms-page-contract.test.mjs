import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateFormsPageContract } from '../scripts/validate-forms-page-contract.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-forms-contract-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'assets')); fs.mkdirSync(path.join(root, 'forms'));
  fs.writeFileSync(path.join(root, 'assets/academy-page-contract.js'), 'var VERSION = "2026.11.05.2";');
  const navigation = 'var BRAND_THEME_VERSION = "2026.09.08.2";\nvar BRAND_THEME_ASSET_VERSION = "2026.09.08.3";\nvar BRAND_THEME_REVISION = "2026.11.05.2";';
  fs.writeFileSync(path.join(root, 'assets/academy-navigation.js'), navigation);
  const html = `<html><head>
<link data-skunkworks-favicon="canonical" href="/favicon.ico">
<link data-skunkworks-forms-style="canonical" href="/assets/academy-forms.css">
<script data-skunkworks-global-nav="forms-canonical" src="/assets/academy-navigation.js"></script>
<link data-skunkworks-brand-theme="canonical" href="https://www.skunkworksacademy.com/assets/academy-brand-theme.css?v=2026.09.08.3&rev=2026.11.05.2">
<script data-skunkworks-page-contract="runtime" src="https://www.skunkworksacademy.com/assets/academy-page-contract.js?v=2026.11.05.2"></script>
</head></html>`;
  const file = path.join(root, 'forms/example.html'); fs.writeFileSync(file, html);
  return { root, file, html, navigation };
}

test('accepts the asset version when the compatibility version differs', t => {
  const f = fixture(t);
  assert.deepEqual(validateFormsPageContract(f.root).failures, []);
});
test('reports the exact file, expected version and stale stylesheet URL', t => {
  const f = fixture(t); fs.writeFileSync(f.file, f.html.replace('css?v=2026.09.08.3', 'css?v=2026.09.08.2'));
  const { failures } = validateFormsPageContract(f.root);
  assert.equal(failures.length, 1);
  assert.match(failures[0], /^forms\/example.html: expected href=/);
  assert.match(failures[0], /v=2026\.09\.08\.3&rev=2026\.11\.05\.2/);
  assert.match(failures[0], /found .*v=2026\.09\.08\.2/);
});
test('reports missing markers and stale runtime versions across all files', t => {
  const f = fixture(t);
  fs.writeFileSync(f.file, f.html.replace('data-skunkworks-forms-style="canonical"', ''));
  fs.writeFileSync(path.join(f.root, 'forms/second.html'), f.html.replace('js?v=2026.11.05.2', 'js?v=2026.09.07.1'));
  const { failures } = validateFormsPageContract(f.root);
  assert.equal(failures.length, 2);
  assert.match(failures[0], /example.html: missing data-skunkworks-forms-style/);
  assert.match(failures[1], /second.html: expected src=/);
});
test('does not fall back to an empty or ambiguous asset version', t => {
  const f = fixture(t);
  const nav = path.join(f.root, 'assets/academy-navigation.js');
  fs.writeFileSync(nav, f.navigation.replace('BRAND_THEME_ASSET_VERSION', 'REMOVED_VERSION'));
  assert.throws(() => validateFormsPageContract(f.root), /BRAND_THEME_ASSET_VERSION/);
  fs.writeFileSync(nav, f.navigation + '\nvar BRAND_THEME_ASSET_VERSION = "other";');
  assert.throws(() => validateFormsPageContract(f.root), /expected one BRAND_THEME_ASSET_VERSION/);
});
test('rejects an empty forms directory', t => {
  const f = fixture(t); fs.unlinkSync(f.file);
  assert.throws(() => validateFormsPageContract(f.root), /no HTML documents/);
});
