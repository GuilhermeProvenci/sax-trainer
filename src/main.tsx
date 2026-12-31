// O começo de tudo: o React desenha a página e depois o som, o 3D e a pauta entram nela.
import { start } from './app/main.ts';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './screens/App.tsx';

const root = createRoot(document.getElementById('root')!);
flushSync(() => root.render(<App />));
start();
