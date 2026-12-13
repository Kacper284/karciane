# Buduje gotowe pliki strony (poker.html, blackjack.html, index.html) w głównym folderze repozytorium.
import os, shutil
d = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(d, '..')
r = lambda f: open(os.path.join(d, 'src', f), encoding='utf-8').read()

def build(template, parts, out, hub="'index.html'"):
    t = r(template)
    for k, f in parts:
        t = t.replace('/*%s*/' % k, r(f).replace('</script', '<\\/script'))
    t = t.replace('/*HUB*/', hub)
    open(out, 'w', encoding='utf-8').write(t)

build('template.html', [('CSS', 'style.css'), ('CORE', 'core.js'), ('SOUND', 'sound.js'), ('GAME', 'game.js')], os.path.join(root, 'poker.html'))
build('template_bj.html', [('CSS', 'style.css'), ('BJCSS', 'bj.css'), ('BJCORE', 'bj-core.js'), ('SOUND', 'sound.js'), ('GAME', 'blackjack.js')], os.path.join(root, 'blackjack.html'))
build('template_makao.html', [('CSS', 'style.css'), ('MKCSS', 'makao.css'), ('MKCORE', 'makao-core.js'), ('SOUND', 'sound.js'), ('GAME', 'makao.js')], os.path.join(root, 'makao.html'))
def game(out, title, desc, gamecss, core, js):
    t = r('template_game.html')
    for k, f in [('CSS', 'style.css'), ('COMMONCSS', 'common.css'), ('GAMECSS', gamecss), ('SOUND', 'sound.js'), ('COMMON', 'common.js'), ('CORE', core), ('GAME', js)]:
        t = t.replace('/*%s*/' % k, (r(f) if f else '').replace('</script', '<\\/script'))
    t = t.replace('/*TITLE*/', title).replace('/*DESC*/', desc)
    open(os.path.join(root, out), 'w', encoding='utf-8').write(t)

game('wojna.html', 'Wojna — gra karciana online', 'Darmowa Wojna w przeglądarce: odkrywaj karty, wygrywaj wojny i zdobądź całą talię.', None, 'war-core.js', 'wojna.js')
game('pasjans.html', 'Pasjans Klondike — gra karciana online', 'Darmowy pasjans Klondike w przeglądarce: przeciągaj karty, układaj od asa do króla, cofaj ruchy.', 'pasjans.css', 'solitaire-core.js', 'pasjans.js')
game('tysiac.html', 'Tysiąc — gra karciana online', 'Darmowy Tysiąc w przeglądarce: licytacja, musik, meldunki i gra do 1000 punktów z dwoma botami.', 'tysiac.css', 'thousand-core.js', 'tysiac.js')
game('remik.html', 'Remik — gra karciana online', 'Darmowy Remik w przeglądarce: układaj grupy i sekwensy, używaj jokerów i wyłóż się za 51 punktów. Gra z dwoma botami.', 'remik.css', 'rummy-core.js', 'remik.js')
shutil.copy(os.path.join(d, 'src', 'index.html'), os.path.join(root, 'index.html'))
print('ok')
