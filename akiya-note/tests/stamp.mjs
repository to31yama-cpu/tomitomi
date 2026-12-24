// 中身から版の番号を作り、sw.js に書く。--check なら確かめるだけ
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const at = f => fileURLToPath(new URL('../' + f, import.meta.url));
const sw = fs.readFileSync(at('sw.js'), 'utf8').replace(/const VER = '[^']*'/, "const VER = 'dev'");
const files = [...sw.match(/FILES = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
const h = crypto.createHash('sha256').update(sw);
for (const f of files) h.update(f).update(fs.readFileSync(at(f)));
const out = sw.replace("const VER = 'dev'", `const VER = '${h.digest('hex').slice(0, 10)}'`);
if (process.argv.includes('--check')) { if (out !== fs.readFileSync(at('sw.js'), 'utf8')) { console.error('版の番号が古いままです。npm run stamp を実行してください'); process.exit(1); } }
else fs.writeFileSync(at('sw.js'), out);
