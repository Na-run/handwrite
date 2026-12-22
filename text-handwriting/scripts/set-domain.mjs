#!/usr/bin/env node
/* Replace the placeholder domain and contact email everywhere.
 *   node scripts/set-domain.mjs https://your-domain.com you@your-domain.com
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [domainArg, email] = process.argv.slice(2);
if (!domainArg || !/^https:\/\/[^/\s]+$/.test(domainArg)) {
  console.error('Usage: node scripts/set-domain.mjs https://your-domain.com [contact@your-domain.com]');
  process.exit(1);
}
const OLD = 'https://text-handwriting.example';
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? (n === 'vendor' || n === 'fonts' || n === 'images' ? [] : walk(p)) : [p];
});

let changed = 0;
for (const f of walk('public')) {
  if (!/\.(html|xml|txt|json|webmanifest|js)$/.test(f)) continue;
  let s = readFileSync(f, 'utf8'); const o = s;
  s = s.split(OLD).join(domainArg);
  if (email) s = s.split('{{CONTACT_EMAIL}}').join(email);
  if (s !== o) { writeFileSync(f, s); changed++; }
}
console.log(`Updated ${changed} files.` + (email ? '' : ' (No email given: {{CONTACT_EMAIL}} on /contact/ is still a placeholder.)'));
