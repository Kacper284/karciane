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
shutil.copy(os.path.join(d, 'src', 'index.html'), os.path.join(root, 'index.html'))
print('ok')
