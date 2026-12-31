// Hot reload simples: verifica se os arquivos JS/CSS mudaram e recarrega a página.
// Útil enquanto se edita o Sax Trainer — não precisa recarregar a mão.
// Ativo só quando a página abre com ?reload ou localhost.
(function () {
  const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const force = location.search.includes('reload');
  if (!isLocal && !force) return;

  const FILES = [
    './src/main.js',
    './src/drums.js',
    './src/styles.css',
    './index.html',
  ];
  let cache = new Map();
  let ticking = false;

  async function check() {
    if (ticking) return;
    ticking = true;
    try {
      for (const file of FILES) {
        try {
          const res = await fetch(file, { cache: 'no-cache' });
          if (!res.ok) continue;
          const text = await res.text();
          const prev = cache.get(file);
          if (prev !== undefined && prev !== text) {
            console.log(`hot reload: ${file} mudou`);
            location.reload();
            return;
          }
          cache.set(file, text);
        } catch { /* ignora erro individual */ }
      }
    } finally {
      ticking = false;
    }
  }

  // checa a cada 2 segundos
  setInterval(check, 2000);
  // aviso discreto de que o hot reload está ativo
  const badge = document.createElement('div');
  badge.textContent = '● hot reload ativo';
  badge.style = 'position:fixed;top:6px;right:6px;z-index:9999;font:11px/1 monospace;color:#a8a8a8;background:#141a3a;padding:4px 8px;border-radius:6px;border:1px solid #4a60b0;pointer-events:none;user-select:none;';
  document.body?.appendChild(badge);
  setTimeout(() => badge.remove(), 4000);
})();
