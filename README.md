# Gry karciane

Strona z darmowymi grami karcianymi w przeglądarce. Żetony są tylko wirtualne.

- `index.html` – strona główna z listą gier
- `poker.html` – Poker Elite (Texas Hold'em No-Limit, gra z botami)

## Dla twórców
Kod źródłowy jest w folderze `dev/`:
- `dev/src/core.js` – silnik pokera (zasady, układy, pule boczne, boty)
- `dev/src/game.js` – interfejs i animacje
- `dev/src/sound.js` – dźwięki generowane w przeglądarce
- `dev/src/style.css` – wygląd

Po zmianach uruchom `python3 dev/build.py` – zbuduje `poker.html` i `index.html` w głównym folderze.
Testy silnika: `node dev/test/core.test.js`.
