// node tools/build_catalog.mjs — refaz assets/acervo.json: o que há nos acervos abertos de
// partituras. O site procura nele e só baixa a partitura escolhida (a API do GitHub tem
// limite por hora, e a lista inteira é grande).
import fs from 'node:fs';

const tree = async (repo, branch) => {
  const response = await fetch(`https://api.github.com/repos/${repo}/git/trees/${branch}?recursive=1`, { headers: { 'User-Agent': 'score-catalog' } });
  if (!response.ok) throw new Error(`${repo}: ${response.status}`);
  const { tree: files, truncated } = await response.json();
  if (truncated) throw new Error(`${repo}: lista cortada`);
  return files.map((f) => f.path).filter((p) => p.endsWith('.mxl'));
};
const [ewld, lieder, page] = await Promise.all([
  tree('00sapo/OpenEWLD', 'master'),
  tree('OpenScore/Lieder', 'main'),
  fetch('https://raw.githubusercontent.com/musetrainer/library/master/README.md').then((r) => r.text()),
]);
const piano = [...page.matchAll(/^- (.+?) &middot;.*?\[Download\]\(https:\/\/musetrainer\.github\.io\/library\/scores\/(\S+?\.mxl)\)/gm)].map(([, title, file]) => [title, file]);
const catalog = {
  // dataset/Autor-Autor/Título/Título.mxl
  ewld: ewld.map((p) => p.replace(/^dataset\//, '').replace(/\/[^/]+$/, (file, at, all) => (file === `/${all.split('/')[1]}.mxl` ? '' : file))),
  // scores/Autor/Obra/Título/arquivo.mxl
  lieder: lieder.map((p) => p.replace(/^scores\//, '').replace(/\.mxl$/, '')),
  piano,
};
fs.writeFileSync(new URL('../assets/acervo.json', import.meta.url), JSON.stringify(catalog));
console.log(Object.entries(catalog).map(([k, v]) => `${k}: ${v.length}`).join(', '));
