# rest.py [BUILD]: no picture may write a texture that one of the last two pictures has read. Safari (ANGLE for Metal, Texture::replaceRegion) stops the page until the chip
# is through with it, so page and chip work one after the other. Lists that did not change are not sent (main.js: lists): what lies on the chip must still be what the page has. Also: the same picture whether a skeleton has four textures by turns or one.   Usage: python3 tests/rest.py dist
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'doctor'))
import common
from playwright.sync_api import sync_playwright
IN = """()=>{const S=SOMA,A=S.app,d=A.graphicsDevice;A.off('update',S.frame);A.timeScale=0;A.autoRender=false;S.start();window.GO=n=>{for(let i=0;i<n;i++){A.update(1/60);S.frame(1/60);A.fire('framerender')}};
let now=0,own=0,on=0;const read=new Map(),bad=new Map(),P=pc.Texture.prototype,up=P.upload,set=d.setTexture;let n=0;
P.upload=function(){if(on){n++;const age=now-(read.get(this)??-99);if(age<=2&&this.impl._glTexture){const k=this.name||'(no name)',q=bad.get(k)||bad.set(k,[0,9]).get(k);q[0]++;q[1]=Math.min(q[1],age)}}own++;try{return up.call(this)}finally{own--}};
d.setTexture=function(t,u){if(!own)read.set(t,now);return set.call(this,t,u)};
const V=pc.VertexBuffer.prototype,un=V.unlock,gl=d.gl;let look=0,sent=0,asked=0,wrong=0;const bs=gl.bufferSubData.bind(gl),bd=gl.bufferData.bind(gl);gl.bufferSubData=(...a)=>{sent++;return bs(...a)};gl.bufferData=(...a)=>{sent++;return bd(...a)};
V.unlock=function(at=0,n=this.numBytes-at){const r=un.apply(this,arguments);if(look&&this.usage===pc.BUFFER_DYNAMIC&&this.impl.bufferId){asked++;const b=new Uint8Array(n),q=this.storage;gl.bindBuffer(gl.ARRAY_BUFFER,this.impl.bufferId);gl.getBufferSubData(gl.ARRAY_BUFFER,at,b);const w=new Uint8Array(q.buffer||q,(q.byteOffset||0)+at,n);for(let i=0;i<n;i++)if(b[i]!==w[i]){wrong++;break}}return r};
window.LISTS=k=>{look=1;sent=asked=wrong=0;GO(k);look=0;return [asked/k,sent/k,wrong]};
window.RUN=k=>{on=1;n=0;bad.clear();for(let i=0;i<k;i++){now++;GO(1);A.render()}on=0;return [n,[...bad]]};
window.PIC=()=>{A.render();const g=d.gl,w=g.drawingBufferWidth,h=g.drawingBufferHeight,b=new Uint8Array(w*h*4);g.bindFramebuffer(g.FRAMEBUFFER,null);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,b);return b};
window.SAME=()=>{const a=PIC(),b=PIC();if(!pc.SkinInstance)return[0,0,0,99];const U=pc.SkinInstance.prototype.uploadBones;let k=0;pc.SkinInstance.prototype.uploadBones=function(){k++;this.boneTexture.upload()};for(const l of A.scene.layers.layerList)for(const m of l.meshInstances)if(m.skinInstance)m.skinInstance._dirty=true;const c=PIC();pc.SkinInstance.prototype.uploadBones=U;let x=0,y=0;for(let i=0;i<a.length;i++){x+=a[i]!==b[i];y+=a[i]!==c[i]}return [k,x,y,a.reduce((s,v)=>s+v,0)/a.length]}}"""
ok = True
with sync_playwright() as p:
    b = common.launch(p); g = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); g.set_default_timeout(400000); g.on('pageerror', lambda e: print('PAGE', str(e)[:300]))
    g.goto(common.serve(sys.argv[1] if len(sys.argv) > 1 else 'dist') + '/index.html?test&ads=7', wait_until='commit'); g.wait_for_function('window.READY', polling=200); g.evaluate(IN)
    for name, mode in (('from behind', 0), ('from the seat', 2)):
        if mode == 2: g.evaluate("async()=>{SOMA.mode=2;Cabin.load();for(let i=0;i<60;i++){GO(2);SOMA.app.render();await new Promise(r=>setTimeout(r,60))}}")
        g.evaluate("mode=>{SOMA.mode=mode;SOMA.tp(60,-63,1.57);SOMA.input.tg=.4;GO(60);RUN(5)}", mode)
        n, bad = g.evaluate("RUN(60)"); k, x, y, m = g.evaluate("SAME()"); q, w, e = g.evaluate("LISTS(90)"); good = not bad and not y and m > 5 and not e; ok = ok and good
        print(f"{'ok  ' if good else 'BAD '} {name}: {n} textures written in 60 pictures, " + (', '.join(f'{q}: {c} times one read {a} picture(s) ago' for q, (c, a) in bad) or 'none that the last two had read') + f"; {k} skeletons, {y} of the picture's numbers differ with one texture each (again the same: {x}; mean {m:.0f}); lists a picture: {q:.0f}, sent {w:.0f}, {e} of them not on the chip as they should be")
    b.close()
sys.exit(0 if ok else 1)
