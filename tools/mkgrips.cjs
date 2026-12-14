// bake notes/grips/*.pose.json (output of tools/author.cjs, then hand-tweaked) into src/grips.js
const fs = require('fs'); const path = require('path'); const root = path.join(__dirname, '..'); const G = {};
for (const k of ['pistol', 'service', 'carbine', 'shotgun']) { const f = path.join(root, 'notes/grips', k + '.pose.json'); if (fs.existsSync(f)) G[k] = JSON.parse(fs.readFileSync(f, 'utf8')); }
const fmt = (o) => JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/},/g, '},\n    ');
const body = '{\n' + Object.entries(G).map(([k, v]) => '  ' + k + ': ' + fmt(v)).join(',\n') + '\n}';
const p = path.join(root, 'src/grips.js'); let s = fs.readFileSync(p, 'utf8'); s = s.replace(/export const GRIPS = [\s\S]*?\n(?=const FN)/, 'export const GRIPS = ' + body + ';\n'); fs.writeFileSync(p, s); console.log('baked', Object.keys(G).join(','));
