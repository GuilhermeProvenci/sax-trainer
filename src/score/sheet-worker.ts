// Lê as páginas fora da tela principal: são segundos de conta por partitura.
import { readPage } from './sheet-reader.ts';
import { songFromPages } from './sheet-song.ts';

const jobs = { page: readPage, song: songFromPages };

onmessage = ({ data: { id, job, input } }) => {
  try { postMessage({ id, result: jobs[job](input) }); } catch (error) { postMessage({ id, error: String(error) }); }
};
