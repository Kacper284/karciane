import sys, os
d=os.path.dirname(os.path.abspath(__file__))
r=lambda f: open(os.path.join(d,'src',f),encoding='utf-8').read()
def build(hub, out):
    t=r('template.html')
    for k,f in [('CSS','style.css'),('CORE','core.js'),('SOUND','sound.js'),('GAME','game.js')]:
        t=t.replace('/*%s*/'%k, r(f).replace('</script','<\\/script'))
    t=t.replace('/*HUB*/', hub)
    open(out,'w',encoding='utf-8').write(t)
build("'index.html'", os.path.join(d,'..','poker.html'))
print('ok')
import shutil; shutil.copy(os.path.join(d,'src','index.html'), os.path.join(d,'..','index.html'))
