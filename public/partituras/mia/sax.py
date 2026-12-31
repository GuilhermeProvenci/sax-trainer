"""O sax de M.I.A.: criado aqui, a música original não tem. Notas escritas para o alto (Si menor; soa Ré menor).
Motivo: Si Dó# Ré -> Fá#, que desce para Mi e Ré. Nas guitarras dobradas o sax faz a mesma linha (Fácil e Média)
ou uma terceira voz por cima (Difícil). compor.py chama write()."""
import re
W = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def midi(p): m = re.match(r'([A-G])([#b]?)(\d)', p); return 12 * (int(m[3]) + 1) + PC[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]
def up(bar):                       # a linha da guitarra, na escrita do alto
    out = []
    for tok in bar.split():
        body = tok.split(':')[0]; m = re.match(r'(.+?)([whqestx]\.?[35]?~?)$', body)
        if m[1] == 'r': out.append(body); continue
        top = max(midi(p) for p in m[1].split('+')) + 9; out.append(W[top % 12] + str(top // 12 - 1) + m[2])
    return ' '.join(out)
def above(bar, state=[None]):      # terceira voz: uma terça acima, ou a nota do acorde quando a guitarra segura
    out = []
    for tok in bar.split():
        m = re.match(r'(r|[A-G]#?\d)(.+)$', tok); p, fig = m[1], m[2]
        if p == 'r': out.append(tok); state[0] = None; continue
        q = state[0] or {'D5': 'F#5', 'E5': 'A5' if fig[0] in 'hwq' or '~' in fig else 'G5', 'F#5': 'A5', 'G5': 'B5', 'C#5': 'E5'}.get(p, p)
        out.append(q + fig); state[0] = q if '~' in fig else None
    return ' '.join(out)

MEDIA = {
 5: 'F#4q. B4q. | D5q. B4q. | C#5q. E5q. | C#5h.',
 9: 'B4e:sl C#5e D5e F#5q.:el | E5q D5e B4q. | C#5e:sl D5e E5e A5q.:el | G5q F#5e C#5q. | B4e:sl C#5e D5e F#5q.:el | G5q F#5e D5q. | E5e D5e C#5e E5q. | F#5h.',
 17: 'F#5e:tn F#5e:tn G5e F#5q. | D5q. B4q. | E5e:tn E5e:tn F#5e E5q. | D5e C#5e D5e B4q. | B4e:sl C#5e D5e F#5q.:el | A5q G5e F#5q. | E5e:sl F#5e A5e C#6q.:el | C#6q B5e A#5q. | B5q.:ac rq.',
 34: 'rq B4q C#5q D5q | F#5h.:ac E5q | D5h B4q C#5e D5e~ | D5q. C#5e B4h | rq B4e:sl C#5e D5e E5e F#5q:el | A5q. F#5e E5e F#5q. | E5q. C#5e E5q A5q | E5h. rq',
 42: 'rq B4q C#5q D5q | F#5h.:ac G5q | F#5q D5q B4q C#5e D5e~ | D5q. E5e F5h | F#5q.:ac E5e D5q C#5e B4e | D5e:sl E5e F#5e A5e B5h:el | A5q. G5e F#5q D5q | E5w',
 50: 'rh rq E5q | F#5h.:ac rq | rh rq E5q | F#5q:ac A5q F#5h | G5h D5h | F#5h A5h | C#5q E5q F#5q A5q | B5h.:ac rq',
 58: 'D5h F#5h | B5h.:ac A5q | A5h. G5e F#5e~ | F#5w | G5h. F#5q | F#5q E5q D5h | E5h C#5h~ | C#5h rh',
 66: 'D5h F#5h | B5h.:ac C#6q | C#6h. B5e A5e~ | A5w | B5h. A5q | A5q F#5q G5h | E5h. F#5q | E5h. rq',
 106: 'B4e:sl D5e F#5h:el | G5e F#5e D5h | C#5e:sl E5e A5h:el | F#5h C#5q | B4e:sl D5e F#5h:el | B5q A5q G5q | A5e G5e E5h | F#5q E5q C#5q',
 114: 'rh. | B4q. C#5e D5q | F#5h E5q | D5q. A4e B4q | B4h. | rh. | B4q. C#5e D5q | F#5h A5q | B5h. | A5q. F#5e E5q | D5h B4q | A4h.',
 126: 'B4h. | C#5h. | D5h. | C#5q E5q A#5q',
 138: 'F#5w | D5w | D5w | B4w | C#5w | E5w | F#5h A#5h | C#6h. rq',
 146: 'B5h. C#6q | D6h. B5q | B5h. A5q | G5w | A5h. B5q | C#6w | C#6h. A#5q | C#6h. rq',
 154: 'F#5q.:ac E5e D5q B4q | A5h. F#5q | G5q. F#5e E5q D5q | F#5h. rq | E5q. F#5e E5q C#5q | A5h. E5q | A#5q. B5e A#5q G5q | F#5h. rq',
 162: 'B5q.:ac A5e F#5q D5q | A5h. F#5q | B5q. A5e G5q D5q | F#5h. B5q | C#6q. B5e A5q E5q | C#6h. A5q | A#5q B5q C#6h~ | C#6h. rq',
 170: 'D5q. E5e F#5h | B5h.:ac A5q | A5q. G5e F#5q E5q | F#5h. D5q | G5q. F#5e E5q B5q | A5q F#5q G5h | E5h. F#5q | E5h. rq',
 178: 'D5q. E5e F#5h | B5h.:ac C#6q | C#6q. B5e A5q E5q | A5h. F#5q | B5q. A5e G5q E5q | A5q F#5q B5h | C#6h. B5q | A5h. rq',
 194: 'F#5h.~ | F#5h. | rh. | rh.',
 202: 'B4q. C#5e D5q | E5h D5q | C#5h. | A#4h.',
 206: 'B4e:sl C#5e D5q F#5q:el | E5q. D5e B4q | C#5e:sl D5e E5q A5q:el | G5q F#5h | B4e:sl C#5e D5q F#5q:el | G5q. F#5e D5q | E5e D5e C#5q E5q | F#5h.',
 214: 'D5q. E5e D5q | B4h. | F#5h. | D5h C#5q | D5h. | F5h A5q | E5h.',
 225: 'D5h. | B4h. | B4q. C#5e D5q | C#5h. | F#5h. | D5h. | E5q. F#5e G5q | F#5h. | E5h C#5q | B4e:sl C#5e D5e F#5q.:el | E5q D5e B4q. | C#5h. | F#4h.:fe',
}
MEDIA_1 = {146: 'B4h. C#5q | D5h. F#5q | G5h. F#5q | D5w | E5h. F#5q | A5w | A#5h. G5q | F#5h. rq'}      # só na primeira vez
FACIL = {
 5: 'F#4h. | D5h. | C#5h. | C#5h.',
 9: 'B4q. F#5q. | E5q. B4q. | C#5q. A5q. | F#5q. C#5q. | B4q. F#5q. | G5q. D5q. | C#5q. E5q. | F#5h.',
 17: 'F#5q. F#5q. | D5q. B4q. | E5q. E5q. | D5q. B4q. | B4q. F#5q. | G5q. F#5q. | E5q. A5q. | A#5h. | B5q. rq.',
 26: 'D5h F#5h~ | F#5h G5h | E5w | E5h C#5h | D5h F#5h~ | F#5h G5h | E5h D5h | D5h. rq',
 34: 'rh B4h | F#5h. E5q | D5h B4h | D5h B4h | rh D5h | A5h F#5h | E5h A5h | E5h. rq',
 42: 'rh B4h | F#5h. G5q | F#5h D5h | D5h F5h | F#5h D5h | F#5h B5h | A5h F#5h | E5w',
 50: 'rw | F#5h. rq | rw | F#5h. rq | G5h D5h | F#5h A5h | E5h A5h | B5h. rq',
 58: 'D5h F#5h | B5w | A5w | F#5w | G5w | F#5h D5h | E5w | C#5h rh',
 66: 'D5h F#5h | B5w | C#6w | A5w | B5w | A5h G5h | E5w | E5h rh',
 106: 'F#5h. | D5h. | E5h. | F#5h C#5q | F#5h. | G5h. | A5h. | F#5h C#5q',
 114: 'rh. | B4h D5q | F#5h. | D5h. | B4h. | rh. | B4h D5q | F#5h. | B5h. | A5h F#5q | D5h. | A4h.',
 146: 'B5w | B5w | D6w | B5h. rq | A5w | C#6w | C#6h A#5h | C#6h. rq',
 154: 'F#5h D5h | A5h. F#5q | G5h D5h | F#5h. rq | E5h C#5h | A5h. E5q | A#5h G5h | F#5h. rq',
 162: 'B5h F#5h | A5h. F#5q | B5h G5h | F#5h. rq | C#6h A5h | A5w | A#5h C#6h~ | C#6h. rq',
 170: 'D5h F#5h | B5w | A5w | F#5w | G5h B5h | A5h G5h | E5w | E5h rh',
 178: 'D5h F#5h | B5w | C#6h A5h | A5w | B5h G5h | A5h B5h | C#6w | A5h. rq',
 202: 'B4h D5q | E5h. | C#5h. | A#4h.',
 206: 'B4h F#5q | E5h B4q | C#5h A5q | F#5h. | B4h F#5q | G5h D5q | C#5h E5q | F#5h.',
 214: 'D5h. | B4h. | F#5h. | D5h. | D5h. | F5h A5q | E5h.',
 225: 'D5h. | B4h. | B4h D5q | C#5h. | F#5h. | D5h. | E5h G5q | F#5h. | E5h C#5q | B4h F#5q | E5h B4q | C#5h. | F#4h.',
}
FACIL_1 = {146: 'B4w | D5w | G5w | D5h. rq | E5w | A5w | A#5h G5h | F#5h. rq'}
DIFICIL = {
 5: 'F#4e:sl B4e C#5e D5q.:el | D5e:sl E5e D5e B4q.:el | C#5e:sl D5e E5e A5q.:el | C#5h.:mo',
 9: 'B4e:sl C#5s D5s E5e F#5q.:el | E5q:ap D5s C#5s B4q. | C#5e:sl D5s E5s G5e A5q.:el | G5e:mo F#5e E5e C#5q. | B4e:sl C#5s D5s E5e F#5q.:el | G5q:gr F#5s E5s D5q. | E5s:sl F#5s E5s D5s C#5e E5q.:el | F#5q. E5e D5e C#5e',
 17: 'F#5e:tn F#5e:tn G5s F#5s F#5q. | D5e E5e F#5e B4q. | E5e:tn E5e:tn F#5s E5s E5q.:mo | D5s:sl E5s D5s C#5s B4e:el D5q. | B4s:sl C#5s D5s E5s F#5e B5q.:el | A5q:ap G5s F#5s F#5q. | E5s:sl F#5s A5s B5s C#6e E6q.:el | C#6e D6s C#6s B5e A#5q.:tr | B5q.:sf B5s:sl A5s F#5s E5s D5s C#5s:el',
 34: 'rq B4e:st B4e C#5e:st C#5e D5e E5e | F#5h:ac G5e F#5e E5q | D5q. E5e D5e B4e C#5e D5e~ | D5e C#5e B4e A4e B4q. F5e | F#5e:ac G5e F#5e E5e D5e C#5e B4e A4e | B4e:sl D5e F#5e B5e:el A5q. F#5e | E5e C#5e E5e A5e F#5e D5e F#5e A5e | E5h.:tr re C#5e',
 42: 'rq B4e:st B4e C#5e:st C#5e D5e E5e | F#5h:ac A5e G5e F#5q | F#5e E5e D5e C#5e B4e A4e C#5e D5e~ | D5q. E5e F5h | F#5e:ac E5e D5e C#5e D5e E5e F#5e A5e | B5e:ac A5e F#5e E5e F#5e A5e B5q:ac | C#6q. B5e A5e F#5e D5e F#5e | E5q. A5e E6h:tr',
 50: 'rh re D5e E5e F5e | F#5h.:ac rq | rh re D5e E5e F5e | F#5q:ac A5q:ac B5h:ac | G5q. F#5e G5e A5e B5e D6e | A5q. F#5e D5e F#5e A5e D6e | C#6q. A5e F#5e A5e C#6e E6e | D6h.:ac rq',
 58: 'D5q. E5e F#5h | B5h.:ac C#6e B5e | A5q. B5e A5e G5e E5e F#5e~ | F#5h. D5e E5e | G5q. A5e G5q F#5q | F#5e G5e F#5e E5e D5h | E5h:mo C#5h~ | C#5q. A4e C#5e E5e A5e C#6e',
 66: 'D6q.:ac C#6e B5h | B5h. C#6e D6e | E6h.:ac C#6e A5e~ | A5h. F#5e A5e | B5q. C#6e B5q A5q | A5e B5e A5e F#5e G5h | E5q. F#5e E5e C#5e E5e A5e | C#6h.:tr rq',
 106: 'B4s:sl C#5s D5s E5s F#5h:el | G5s:sl A5s G5s F#5s D5h:el | C#5s:sl D5s E5s G5s A5h:el,tr | A5e F#5e E5e D5e C#5q | B4s:sl C#5s D5s F#5s B5h:el | B5e C#6e A5e F#5e G5q | A5s:sl G5s E5s C#5s E5h:el | F#5e E5e C#5e A#4e C#5q',
 114: 'rh. | B4e:sl D5e F#5e E5e D5q:el | F#5h E5e D5e | D5q. C#5e A4q | B4e:sl D5e G5e B5e A5q:el | G5h F#5s E5s D5s B4s | B4e:sl D5e F#5e B5e A5q:el | F#5h A5e B5e | D6h.:mo | C#6e B5e A5e F#5e E5q | D5s:sl E5s F#5s G5s B5h:el | A5h.:tr',
 126: 'B5e:sl F#5e D5e B4e D5e F#5e:el | C#6e:sl A5e E5e C#5e E5e A5e:el | D6e:sl A5e F#5e D5e F#5e A5e:el | E6e:sl C#6e A#5e F#5e A#5e C#6e:el',
 138: 'F#5h. E5e D5e | F#5w | G5h. F#5e E5e | D5w | E5h. D5e C#5e | E5w | F#5q G5q A#5q B5q | C#6h E6h:tr',
 146: 'B5q.:ac C#6e D6q C#6q | D6h. B5q | B5q. C#6e B5e A5e F#5q | G5h. A5e B5e | C#6q. B5e A5q E5q | C#6h. D6e C#6e | A#5e C#6e E6e C#6e A#5q G5q | C#6h.:tr rq',
 154: 'F#5e:ac E5e D5e B4e D5e E5e F#5e A5e | A5q.:ac B5e A5e F#5e D5e F#5e | G5e B5e D6e B5e A5e G5e F#5e E5e | F#5h:ac rq D5e E5e | E5e C#5e E5e A5e C#6e A5e E5e C#5e | E5e F#5e A5e B5e C#6q:ac A5q | A#5s:sl B5s C#6s B5s A#5e:el F#5e A#5e C#6e E6q:ac | E6e D6e C#6e A#5e F#5h',
 162: 'B5e:ac C#6e D6e C#6e B5e A5e F#5e D5e | F#5e A5e D6e A5e C#6e A5e E5e A5e | B5s:sl A5s G5s F#5s G5e B5e:el D6q:ac B5q | F#5e B5e D6e F#6e D6q:ac B5q | C#6e E6e C#6e A5e E5e A5e C#6e E6e | E6q:ac C#6e A5e B5e C#6e A5q | A#5e C#6e E6e C#6e A#5e F#5e A#5e C#6e | E6h:tr E6e D6e C#6e E6e',
 170: 'F#6h.:ac D6q | B5q. C#6e B5e A5e G5q | A5q. G5s F#5s E5e C#5e E5e A5e | F#5h:mo D5s:sl E5s F#5s A5s D6q:el | B5q. A5e G5e F#5e E5e G5e | A5e B5e A5e F#5e G5h | E5q. F#5e E5s:sl D5s C#5s D5s E5e A5e:el | C#6h:tr A5e E5e C#5e E5e',
 178: 'D5q. E5e F#5s:sl G5s F#5s E5s F#5q:el | B5h:ac C#6e D6e C#6q | E6q.:ac D6e C#6e B5e A5q | A5q. B5e A5e F#5e D5q | G5s:sl A5s B5s C#6s D6q:el B5q G5q | A5e B5e C#6q D6h:ac | E6h.:ac C#6q | C#6h.:tr rq',
 194: 'B4e:sl D5e F#5h~:el | F#5h. | rh. | rh.',
 202: 'B4e:sl C#5e D5s E5s D5e C#5q:el | E5q.:mo D5e B4q | C#5h B4s:sl A4s B4s C#5s:el | A#4h F#4q',
 206: 'B4e:sl C#5s D5s E5e F#5q.:el | E5q:ap D5s C#5s B4q. | C#5e:sl D5s E5s G5e A5q.:el | G5e:mo F#5e E5e C#5q. | B4s:sl C#5s D5s E5s F#5e B5q.:el | A5e G5e F#5e D5q. | E5s:sl F#5s E5s D5s C#5e E5q.:el | F#5q. E5s D5s C#5s B4s A#4e',
 214: 'B4e:sl D5e G5e F#5q.:el | D5e C#5e D5e B4q. | F#5h.:mo | D5s:sl E5s F#5s A5s B5h:el | D5q F5q A#5q | A5h F5q | E5h.:tr',
 221: 'E5h. | rh. | rh. | rh. | D5e:sl E5e F#5q D5q:el | B4h C#5s D5s E5s D5s | B4q. C#5e D5q | C#5e:sl E5e A5h:el | B5q. A5e F#5q | D5e E5e F#5h | E5q. F#5e G5e B5e | A5h.:mo | C#6q. A5e E5q | B4e:sl C#5s D5s E5e F#5q.:el | E5q:ap D5s C#5s B4q. | C#5h.:tr | F#4h.:fe',
}
SEGUNDA = {
 37: 'rh rq F5q | rw | rw | rw | rq C#5e D5e E5q C#5q', 49: 'rq E5e D5e C#5q A4q',
 58: 'B4h D5h | G5h. F#5q | E5h. E5e D5e~ | D5w | E5h. D5q | D5q C#5q B4h | C#5h A4h~ | A4h rh | B4h D5h | G5h. A5q | A5h. G5e F#5e~ | F#5w | G5h. F#5q | F#5q D5q D5h | C#5h. D5q | C#5h. rq',
 106: 'D5h. | B4h. | C#5h. | D5h A#4q | D5h. | D5h. | C#5h. | D5h A#4q', 118: 'D5h. | B4h.', 124: 'B4h. | D5h. | F#4h. | A4h. | A4h. | A#4h C#5q',
 138: 'D5w | B4w | B4w | G4w | A4w | C#5w | C#5h E5h | E5h. rq | F#4w | B4w | D5w | B4w | C#5w | E5w | C#5w | A#4h. rq',
 154: 'D5w | F#5w | D5w | D5h. rq | C#5w | E5w | E5w | C#5h. rq | D5w | F#5h E5h | G5w | D5h. rq | E5w | E5w | E5w | C#5h. rq',
 170: 'B4h D5h | G5h. F#5q | E5h C#5h | D5w | E5h G5h | F#5q C#5q D5h | C#5w | C#5h. rq | B4h D5h | G5w | A5h E5h | F#5w | G5h E5h | F#5h G5h | A5w | E5h. rq',
 186: 'D5h. | B4h. | C#5h. | D5h A#4q | D5h. | D5h. | C#5h. | D5h A#4q', 214: 'B4h. | G4h. | D5h. | B4h. | F5h. | D5h F5q | C#5h.', 234: 'D5h. | B4h. | A4h. | A#4h.',
}
# A melodia da voz, tirada da gravação oficial: 30 s de áudio (compassos 84 a 105), com a voz separada da banda e lida no espectrograma,
# com a grade de colcheias por cima. Tudo uma oitava acima da voz, para aparecer sobre as guitarras sem pular de oitava entre as partes.
# Os compassos 50/51 e 82/83 repetem 84/85 (mesmo riff) e o refrão em meio tempo (170) usa a mesma melodia: isso é dedução.
# Onde não há voz, o sax faz a linha gravada do violão ou da guitarra. O verso (34 a 49) é cantado, mas nenhuma fonte aberta traz a
# melodia: fica em pausa, em vez de uma linha inventada.
REFRAO = {0: 'B5q.:ac F#5q A5q A5e~ | A5q G5e F#5e G5h | A5q E5q. G5q F#5e | G5q F#5q E5q D5q | E5e F#5q G5q E5q G5e~ | G5e G5e B5h. | C#6q D6e B5e C#6q D6e B5e | C#6q. D6e C#6q rq',
          8: 'B5q.:ac F#5q A5q A5e~ | A5q G5e F#5e G5h | A5e E5q E5q G5q F#5e | G5q F#5q. E5q re | E5e F#5q G5q. F#5q~ | F#5q B5h. | C#6q D6e B5e C#6q D6e B5e | C#6q. D6e C#6q rq'}
VOZ = {50: 'rh. B5q | B5h D6q B5e D6e | rh. B5q | B5h D6q B5e D6e | A5q G5e F#5q E5q F#5e | G5q F#5e E5q D5q C#5e~ | C#5e D5q E5q E5q E5e~ | E5h D5q. re',
       58: REFRAO[0], 66: REFRAO[8], 170: REFRAO[0], 178: REFRAO[8]}
VOZ_MARCAS = {17: 'Violão', 34: 'Verso (em pausa)', 50: 'Pré-refrão (voz)', 58: 'Refrão (voz)', 82: 'Pré-refrão (voz)', 90: 'Refrão (voz)', 170: 'Refrão em meio tempo (voz)'}
FORCE = {5: 'pp@0', 9: 'p@0', 15: '<@0', 17: 'mp@0', 23: '<@0', 25: 'f@0', 34: 'mf@0', 38: 'f@0', 42: 'mf@0', 46: 'f@0', 50: 'mf@0', 54: '<@0', 57: 'f@0', 58: 'f@0', 74: 'mf@0', 82: 'mf@0', 86: '<@0', 89: 'f@0', 90: 'f@0',
         106: 'mf@0', 114: 'p@0', 121: 'mp@0', 126: '<@0', 130: 'mf@0', 138: 'p@0', 143: '<@0', 146: 'mf@0', 150: '<@0', 153: 'f@0', 154: 'f@0', 167: '<@0', 170: 'ff@0', 186: 'mf@0', 194: '>@0', 196: 'p@0', 206: 'mp@0', 214: '<@0', 216: 'mf@0', 221: 'p@0', 229: 'mp@0', 234: 'p@0', 236: '>@0', 237: 'pp@2'}
def spread(table): return {n + i: b.strip() for n, text in table.items() for i, b in enumerate(text.split('|'))}

def write(base, marks, heads, save, tracks, pitched):
    g1, g2 = [[up(b) for b in pitched(tracks[k])] for k in (3, 4)]
    rest = lambda n: 'rw' if heads[n - 1].length == 3840 else 'rh.'
    twin = [*range(26, 34), *range(74, 82)]; quiet = {n: 'rw' for n in (26, 27, 28, 29, 74, 75, 76, 77)}      # na 1ª vez as guitarras apresentam
    line = {n: g1[n - 1] for n in twin}; third = {n: g1[n - 1] if n in (33, 81) else above(g1[n - 1]).rstrip('~' if n in (32, 80) else ' ') for n in twin}
    def part(key, own, first=None, marks=marks):
        own = spread(own)
        for a, b, size in ((58, 90, 16), (50, 82, 8), (106, 186, 8)):          # o que volta igual
            for i in range(size):
                if a + i in own: own.setdefault(b + i, own[a + i])
        if key == 'facil': own.update({74 + i: own[26 + i] for i in range(8)})
        if key in ('media', 'voz'): own.update(line)
        if key == 'dificil': own.update(third)
        if key == 'segunda-voz': own.update({n: g2[n - 1] for n in twin})
        bars = [own.get(n, rest(n)) for n in range(1, len(heads) + 1)]
        ahead = {**spread(first or {}), **quiet}
        save(key, {**base, 'marks': marks, 'dynamics': FORCE, 'first': ahead, 'measures': bars})
    part('facil', FACIL | {126: MEDIA[126], 138: MEDIA[138], 194: MEDIA[194]}, FACIL_1); part('media', MEDIA, MEDIA_1)
    part('dificil', DIFICIL, {146: ' | '.join(g1[145:153])}); part('segunda-voz', SEGUNDA)
    lead = [up(b) for b in pitched(tracks[2])]
    real = {n: lead[n - 1] for n in range(17, 26)} | {n: g1[n - 1] for n in range(106, 114)}      # o que o violão e a guitarra cantam sem a voz
    part('voz', {n: ' '.join(b.split()) for n, b in real.items()} | VOZ, None, {**marks, **VOZ_MARCAS})
    sax = {'group': 'Solo', 'sound': 'sax', 'shift': -9}
    return [{'id': 'facil', 'name': 'Fácil', **sax, 'level': True}, {'id': 'media', 'name': 'Média', **sax, 'level': True, 'first': True},
            {'id': 'dificil', 'name': 'Difícil', **sax, 'level': True}, {'id': 'voz', 'name': 'Melodia da voz', **sax, 'level': True}, {'id': 'segunda-voz', 'name': 'Segunda voz', **sax}]
