#!/usr/bin/env node
/*
  Validates the consolidated Skunkworks Academy public theme contract.
  The brand theme is now the single authored source for palette, typography,
  conformance and runtime surface-contrast CSS, including the base design
  system, WCAG safeguards and homepage hero contrast contract.
*/

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const VERSION = '2026.09.08.3';
const PAGE_CONTRACT_VERSION = '2026.11.05.2';

const files = {
  shell: 'assets/academy-navigation.js',
  brand: 'assets/academy-brand-theme.css',
  pageContract: 'assets/academy-page-contract.js',
  forms: 'forms/index.html',
};

const source = {};
const failures = [];

function fail(message) {
  failures.push(message);
}

for (const [name, relative] of Object.entries(files)) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) {
    fail('Missing required theme asset: ' + relative);
    continue;
  }
  source[name] = fs.readFileSync(absolute, 'utf8');
}

function requireText(file, fragment, label) {
  if (!source[file]?.includes(fragment)) fail(files[file] + ' is missing ' + label + '.');
}

requireText('brand', 'Version: ' + VERSION, 'the consolidated theme version banner');
requireText('brand', '--swa-theme-contract-version: "' + VERSION + '"', 'the theme contract version token');
requireText('brand', '--sw-ink-navy: #03033a', 'Ink Navy');
requireText('brand', '--sw-skunk-blue: #1e6bd0', 'Skunk Blue');
requireText('brand', '--sw-signal-orange: #f24208', 'Signal Orange');
requireText('brand', '--sk-font-display: "Inter"', 'Inter display typography');
requireText('brand', '--sk-font-sans: "Open Sans"', 'Open Sans body/UI typography');
requireText('brand', '--swa-content-max:', 'the content-width token');
requireText('brand', '--swa-control-height:', 'the control-height token');
requireText('brand', '--swa-action:', 'the semantic action token');
requireText('brand', '--swa-focus:', 'the focus token');
requireText('brand', ':root[data-theme="dark"]', 'the explicit dark-theme contract');
requireText('brand', ':root[data-swa-theme="dark"]', 'the footer dark-theme contract');
requireText('brand', '@media (prefers-color-scheme: dark)', 'the OS dark-theme fallback');
requireText('brand', '@media (prefers-reduced-motion: reduce)', 'the reduced-motion contract');
requireText('brand', 'Academy-wide foundation', 'the global page foundation');
requireText('brand', 'body:not([data-swa-theme-scope="isolated"])', 'the governed body selector');
requireText('brand', '--bg: var(--sk-bg) !important', 'the legacy background token bridge');
requireText('brand', ':where(.card, .panel, .tile, .surface, .box', 'the legacy content-surface bridge');
requireText('brand', 'data-swa-theme-scope="isolated"', 'the documented isolated-app escape hatch');
requireText('brand', '[data-sk-component="button"]', 'the opt-in button component selector');
requireText('brand', '[data-sk-component="card"]', 'the opt-in card component selector');
requireText('brand', '[data-sk-component="field"]', 'the opt-in field component selector');
requireText('brand', '[data-sk-component="notice"]', 'the opt-in notice component selector');
requireText('brand', '[data-sk-component="prose"]', 'the opt-in prose component selector');
requireText('brand', '[data-swa-surface-tone="light"]', 'the light runtime surface contract');
requireText('brand', '[data-swa-surface-tone="dark"]', 'the dark runtime surface contract');
requireText('brand', '.swa-global-nav {', 'the canonical shell brand override');
requireText('brand', '.swa-global-footer {', 'the canonical footer brand override');
requireText('brand', '--swa-footer-bg: #ffffff !important', 'the light monochrome footer background');
requireText('brand', '--swa-footer-text: #000000 !important', 'the light monochrome footer text');
requireText('brand', '--swa-footer-bg: #000000 !important', 'the dark monochrome footer background');
requireText('brand', '--swa-footer-text: #ffffff !important', 'the dark monochrome footer text');
requireText('brand', '--swa-bg: #000000 !important', 'the monochrome global-navigation background');
requireText('brand', '--swa-panel: #000000 !important', 'the monochrome mobile drawer surface');
requireText('brand', '--swa-accent: #ffffff !important', 'the monochrome shell divider');
requireText('brand', '--swa-link: #ffffff !important', 'the monochrome shell link treatment');

requireText('brand', 'Base design-system primitives', 'the base design-system layer');
requireText('brand', 'WCAG contrast and publisher surface safeguards', 'the accessibility layer');
requireText('brand', 'Homepage split-hero contrast contract', 'the homepage hero layer');

requireText('shell', 'BRAND_THEME_VERSION = "' + VERSION + '"', 'the consolidated brand asset version');
requireText('shell', 'PAGE_CONTRACT_VERSION = "' + PAGE_CONTRACT_VERSION + '"', 'the page-contract cache version');
requireText('shell', 'academy-brand-theme.css', 'the consolidated theme stylesheet reference');
requireText('shell', 'applyIndependentThemeScope()', 'the cross-property theme isolation bootstrap');
requireText('shell', 'main[data-swa-contrast="preserve"]', 'the independent content contrast signal');
requireText('pageContract', 'element.closest(\'[data-swa-theme-scope="isolated"]\')', 'the isolated surface-classification guard');


// Forms landing: Group monochrome contract and privacy-preserving integration.
requireText('forms', 'id="career-assessment-group-theme"', 'the scoped Group token snapshot');
requireText('forms', '--ca-bg: #ffffff;', 'the Group light canvas');
requireText('forms', '--ca-bg: #111111;', 'the Group dark canvas');
requireText('forms', '--ca-action: #111111;', 'the Group light action');
requireText('forms', '--ca-action: #f5f5f5;', 'the Group dark action');
requireText('forms', ':root.career-assessment-root[data-theme="dark"]', 'explicit dark selection');
requireText('forms', ':root.career-assessment-root:not([data-theme="light"]):not([data-theme="dark"]):not([data-swa-theme="light"]):not([data-swa-theme="dark"])', 'system fallback that respects explicit light and dark choices');
requireText('forms', 'data-swa-contrast="preserve"', 'local contrast ownership');
requireText('forms', 'data-skunkworks-global-nav="forms-canonical"', 'the canonical navigation include');
requireText('forms', 'data-skunkworks-page-contract="runtime"', 'the shared page contract');
requireText('forms', 'data-ad-inventory="ineligible"', 'the no-ad form policy');
requireText('forms', 'content="noindex, follow"', 'the form indexing policy');
requireText('forms', '@media (prefers-reduced-motion:reduce)', 'reduced-motion support');
requireText('forms', '@media (forced-colors:active)', 'forced-colours support');
requireText('forms', 'minmax(0,1fr)', 'the shrinkable mobile layout');
if (source.forms) {
  const formPage = source.forms;
  // Keep guided discovery above the full-width intake; avoid a narrow sidebar embed.
  const guided = formPage.indexOf('id="guided-assessments"');
  const intake = formPage.indexOf('id="assessment-form"');
  const operations = formPage.indexOf('class="panel assessment-operations"');
  if (!(guided >= 0 && guided < intake && intake < operations)) {
    fail('Forms landing must present guided discovery, full intake and response operations in learner-first order.');
  }
  if (!formPage.includes('repeat(4,minmax(0,1fr))') || !formPage.includes('repeat(2,minmax(0,1fr))') ||
      !formPage.includes('.process { grid-template-columns:minmax(0,1fr); }')) {
    fail('Forms landing must retain responsive four-, two- and one-column assessment cards.');
  }
  if (/<script[^>]*src="[^"]*(?:googletagmanager|adsbygoogle|analytics)/i.test(formPage)) {
    fail('Forms landing must not introduce analytics or advertising scripts.');
  }
  if ((formPage.match(/data-skunkworks-global-nav=/g) || []).length !== 1) {
    fail('Forms landing must load exactly one global navigation entry point.');
  }
  if (/career-assessment-(contrast-fix|final-overrides|dark-theme-v2)/.test(formPage)) {
    fail('Forms landing must not reinstate competing legacy theme overrides.');
  }
  const formLinks = [...formPage.matchAll(/href="(https:\/\/forms\.cloud\.microsoft\/r\/[^"]+)"/g)].map(match => match[1]);
  if (formLinks.length !== 3 || new Set(formLinks).size !== 1) {
    fail('Forms landing must retain consistent Microsoft Forms direct and fallback links.');
  }
  if (!/<iframe\b[^>]*\bsrc="https:\/\/forms\.cloud\.microsoft\/Pages\/ResponsePage\.aspx\?[^"]*&embed=true"/i.test(formPage)) {
    fail('Forms landing must retain the Microsoft-hosted assessment embed.');
  }
  for (const route of ['member-profile', 'professional-preferences', 'career-goals', 'learning-readiness']) {
    if (!formPage.includes('href="/forms/assessments/' + route + '/"')) {
      fail('Forms landing is missing the ' + route + ' assessment route.');
    }
  }
}

if (failures.length) {
  console.error('Theme conformance validation failed:\n');
  for (const message of failures) console.error('- ' + message);
  process.exit(1);
}

console.log('Theme conformance validation passed (v' + VERSION + '; page contract ' + PAGE_CONTRACT_VERSION + ').');
console.log('Validated the consolidated Academy palette, typography, base design system, WCAG safeguards, light/dark modes, common components, runtime surface contrast and shell styling.');
