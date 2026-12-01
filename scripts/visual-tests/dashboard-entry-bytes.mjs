// Offline inventory of /cockpit's production HTML references. Does not start a server.
// node scripts/visual-tests/dashboard-entry-bytes.mjs [before|after|other-capture-label]
import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const label = process.argv[2];
assert(process.argv.length === 3 && label && label !== 'before', 'Supply a capture label other than the read-only before baseline');
assert.match(label, /^[a-z][a-z0-9-]{0,39}$/);
const folder = path.join(root, 'docs/redesign', label);
const next = path.join(root, '.next/standalone/.next');
const buildId = (await readFile(path.join(next,'BUILD_ID'),'utf8')).trim();
assert.equal(JSON.parse(await readFile(path.join(folder,'scenarios.json'),'utf8')).buildId, buildId, 'The evidence and standalone build must match');
const html = await readFile(path.join(next,'server/app/cockpit.html'),'utf8');
const byUrl = new Map();
for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
  const url = tag.match(/\b(?:src|href)="(\/_next\/static\/[^"?#]+\.(?:js|css))(?:\?[^"#]+)?"/)?.[1];
  if (!url) continue;
  const file = path.join(next, decodeURIComponent(url.slice('/_next/'.length)));
  assert(file.startsWith(path.join(next,'static') + path.sep));
  const legacy = /\bnomodule(?:\s|=|>)/i.test(tag);
  byUrl.set(url,{url,bytes:(await stat(file)).size,legacyOnly:legacy && (byUrl.get(url)?.legacyOnly ?? true)});
}
const assets = [...byUrl.values()].sort((a,b)=>a.url.localeCompare(b.url));
const sum = (ext, modernOnly) => assets.filter(a=>a.url.endsWith(ext) && (!modernOnly||!a.legacyOnly)).reduce((s,a)=>s+a.bytes,0);
assert(sum('.js',true) && sum('.css',true),'No production entry references');
const evidence = {buildId, route:'/cockpit', method:'Deduplicated local .js and .css linked from the generated route HTML by script or link. Raw minified bytes on disk, not compressed/network transfer, not inline or lazy-loaded modules. Modern excludes noModule-only scripts.', modern:{jsBytes:sum('.js',true),cssBytes:sum('.css',true)}, includingLegacy:{jsBytes:sum('.js',false),cssBytes:sum('.css',false)}, assets};
await writeFile(path.join(folder,'entry-bytes.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({modern:evidence.modern,includingLegacy:evidence.includingLegacy,files:assets.length}));
