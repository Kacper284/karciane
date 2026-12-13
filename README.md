# Gry karciane

Strona z darmowymi grami karcianymi w przeglądarce. Żetony są tylko wirtualne.

- `index.html` – strona główna z listą gier
- `poker.html` – Poker Elite (Texas Hold'em No-Limit, gra z botami)
- `blackjack.html` – Blackjack (6 talii, blackjack płaci 3:2, krupier staje na 17)
- `makao.html` – Makao (ty + 3 boty, karty funkcyjne, żądania, zmiana koloru)
- `wojna.html` – Wojna (ty kontra bot, szybka gra albo do końca)
- `pasjans.html` – Pasjans Klondike (dobieranie po 1 albo 3, cofanie, podpowiedzi)
- `tysiac.html` – Tysiąc (ty + 2 boty, licytacja, musik, meldunki)
- `remik.html` – Remik (ty + 2 boty, 2 talie + jokery, otwarcie 51 pkt)

- `muzyka/lounge_jazz.mp3` – spokojny jazz w tle (przycisk „Muzyka” w każdej grze)

## Dla twórców
Kod źródłowy jest w folderze `dev/`:
- `dev/src/core.js` – silnik pokera (zasady, układy, pule boczne, boty)
- `dev/src/game.js` – interfejs i animacje
- `dev/src/sound.js` – dźwięki generowane w przeglądarce
- `dev/src/style.css` – wspólny wygląd
- `dev/src/bj-core.js`, `dev/src/blackjack.js`, `dev/src/bj.css` – Blackjack
- `dev/src/makao-core.js`, `dev/src/makao.js`, `dev/src/makao.css` – Makao
- `dev/src/common.js`, `dev/src/common.css` – wspólny interfejs nowszych gier
- `dev/src/war-core.js` + `wojna.js` – Wojna
- `dev/src/solitaire-core.js` + `pasjans.js` + `pasjans.css` – Pasjans
- `dev/src/thousand-core.js` + `tysiac.js` + `tysiac.css` – Tysiąc
- `dev/src/rummy-core.js` + `remik.js` + `remik.css` – Remik

Po zmianach uruchom `python3 dev/build.py` – zbuduje wszystkie gry i `index.html` w głównym folderze.
Testy: `node dev/test/core.test.js` (poker) `node dev/test/bj.test.js`, `makao.test.js`, `war.test.js`, `solitaire.test.js`, `thousand.test.js`, `rummy.test.js` — każda gra ma swoje testy.
