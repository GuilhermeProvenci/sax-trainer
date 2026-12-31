// Na Bateria e na Guitarra: a versão da música que o sax toca, a mesma escolha de "Nível" e "Parte" das Músicas.
import { chooseVersion } from '../app/my-scores.ts';
import { deskVersions } from '../app/song-view.ts';
import { useSite } from '../app/site.ts';
import { RichSelect } from '../ui/fields.tsx';

export function VersionPick({ id }: { id: string }) {
  const options = useSite(deskVersions);
  if (!options) return null;
  return <label className="select wide version" title="Fácil, Média, Difícil, a melodia da voz: troca sem parar a música"><span>Versão do sax</span><RichSelect id={id} options={options} onPick={chooseVersion} /></label>;
}
