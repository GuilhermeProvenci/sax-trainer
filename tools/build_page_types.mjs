// Escreve src/core/page-elements.ts: o tipo de cada id das telas (src/screens). Com ele, $('id-errado') não compila.
// node tools/build_page_types.mjs   (com --check só confere)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const TAGS = { a: 'Anchor', button: 'Button', canvas: 'Canvas', details: 'Details', dialog: 'Dialog', div: 'Div', form: 'Form', h1: 'Heading', h2: 'Heading', h3: 'Heading', img: 'Image', input: 'Input', label: 'Label', meter: 'Meter', ol: 'OList', option: 'Option', p: 'Paragraph', progress: 'Progress', select: 'Select', span: 'Span', table: 'Table', textarea: 'TextArea', ul: 'UList', video: 'Video' };
const folder = new URL('../src/screens/', import.meta.url);
const html = readdirSync(folder).filter((f) => f.endsWith('.tsx')).sort().map((f) => readFileSync(new URL(f, folder), 'utf8')).join('\n').replace(/=>/g, '');
const ids = [...html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*?\sid="([^"]+)"/g)].map(([, tag, id]) => [id, `HTML${TAGS[tag] ?? ''}Element`]);
const twice = ids.map(([id]) => id).filter((id, i, all) => all.indexOf(id) !== i);
if (twice.length) throw new Error(`id repetido nas telas: ${twice.join(', ')}`);
const text = `// Feito por tools/build_page_types.mjs a partir de src/screens; não edite à mão.
export interface PageElements {
${ids.map(([id, type]) => `  '${id}': ${type};`).join('\n')}
}
`;
const file = new URL('../src/core/page-elements.ts', import.meta.url);
if (!process.argv.includes('--check')) writeFileSync(file, text);
else if (readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text) { console.error('src/core/page-elements.ts está velho: rode node tools/build_page_types.mjs'); process.exit(1); }
console.log(`${ids.length} elementos da página com tipo`);
