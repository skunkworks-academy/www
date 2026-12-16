#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function declaration(source, name, file) {
  const matches = [...source.matchAll(new RegExp(`\\b(?:var|const|let)\\s+${name}\\s*=\\s*(["'])([^"']+)\\1\\s*;`, 'g'))];
  if (matches.length !== 1) throw new Error(`${file}: expected one ${name} declaration`);
  return matches[0][2];
}

function attribute(tag, name) {
  return [...tag.matchAll(/(?:^|\s)([\w:-]+)\s*=\s*(["'])(.*?)\2/g)]
    .find(match => match[1].toLowerCase() === name)?.[3];
}

export function validateFormsPageContract(root = '.') {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const runtime = read('assets/academy-page-contract.js');
  const navigation = read('assets/academy-navigation.js');
  const version = declaration(runtime, 'VERSION', 'assets/academy-page-contract.js');
  // BRAND_THEME_VERSION is a compatibility version, not the stylesheet URL version.
  const themeVersion = declaration(navigation, 'BRAND_THEME_ASSET_VERSION', 'assets/academy-navigation.js');
  const themeRevision = declaration(navigation, 'BRAND_THEME_REVISION', 'assets/academy-navigation.js');
  const origin = 'https://www.skunkworksacademy.com';
  const expectedRuntime = `${origin}/assets/academy-page-contract.js?v=${version}`;
  const expectedTheme = `${origin}/assets/academy-brand-theme.css?v=${themeVersion}&rev=${themeRevision}`;
  const files = fs.readdirSync(path.join(root, 'forms'), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.html')).map(entry => `forms/${entry.name}`).sort();
  if (!files.length) throw new Error('forms/: no HTML documents found');
  const failures = [];
  for (const file of files) {
    const tags = read(file).match(/<(?:link|script)\b[^>]*>/gi) || [];
    for (const [marker, value, urlAttribute, expected] of [
      ['data-skunkworks-favicon', 'canonical'],
      ['data-skunkworks-forms-style', 'canonical'],
      ['data-skunkworks-global-nav', 'forms-canonical'],
      ['data-skunkworks-brand-theme', 'canonical', 'href', expectedTheme],
      ['data-skunkworks-page-contract', 'runtime', 'src', expectedRuntime],
    ]) {
      const matches = tags.filter(tag => attribute(tag, marker) === value);
      if (!matches.length) failures.push(`${file}: missing ${marker}="${value}"`);
      else if (expected && !matches.some(tag => attribute(tag, urlAttribute) === expected)) {
        failures.push(`${file}: expected ${urlAttribute}="${expected}"; found ${matches.map(tag => attribute(tag, urlAttribute) || '(missing URL)').join(', ')}`);
      }
    }
  }
  return { files, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = validateFormsPageContract(process.argv[2] || '.');
    if (result.failures.length) {
      for (const failure of result.failures) console.error(failure);
      process.exitCode = 1;
    } else console.log(`Forms asset contract verified on ${result.files.length} HTML documents.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
