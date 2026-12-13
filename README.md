# Gry karciane

Strona z darmowymi grami karcianymi w przeglądarce. Żetony są tylko wirtualne.

- `index.html` – strona główna z listą gier
- `poker.html` – Poker Elite (Texas Hold'em No-Limit, gra z botami)
- `blackjack.html` – Blackjack (6 talii, blackjack płaci 3:2, krupier staje na 17)
- `makao.html` – Makao (ty + 3 boty, karty funkcyjne, żądania, zmiana koloru)

## Dla twórców
Kod źródłowy jest w folderze `dev/`:
- `dev/src/core.js` – silnik pokera (zasady, układy, pule boczne, boty)
- `dev/src/game.js` – interfejs i animacje
- `dev/src/sound.js` – dźwięki generowane w przeglądarce
- `dev/src/style.css` – wspólny wygląd
- `dev/src/bj-core.js`, `dev/src/blackjack.js`, `dev/src/bj.css` – Blackjack
- `dev/src/makao-core.js`, `dev/src/makao.js`, `dev/src/makao.css` – Makao

Po zmianach uruchom `python3 dev/build.py` – zbuduje `poker.html`, `blackjack.html`, `makao.html` i `index.html` w głównym folderze.
Testy: `node dev/test/core.test.js` (poker) `node dev/test/bj.test.js` (blackjack) i `node dev/test/makao.test.js` (makao).
