import fs from 'node:fs';

const file = 'index.html';
const html = fs.readFileSync(file, 'utf8');
const errors = [];
if (/googletagmanager\.com\/gtag\/js\?id=/i.test(html)) errors.push('index.html must not load GA4 before explicit analytics consent');
if (/gtag\(['\"]config['\"]/i.test(html)) errors.push('index.html must not configure GA4 before explicit analytics consent');
if (!fs.existsSync('docs/decisions/analytics-privacy.md')) errors.push('the accepted analytics/privacy decision record is missing');

if (errors.length) {
  console.error('Analytics privacy validation failed:');
  for (const error of errors) console.error('- ' + error);
  process.exit(1);
}

console.log('Analytics privacy validation passed: general analytics is disabled by default.');
