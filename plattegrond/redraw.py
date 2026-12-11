import pymupdf as fitz, numpy as np
src=fitz.open('plan.pdf'); p=src[0]
CLIP=fitz.Rect(58,108.5,549,464)
def hx(h): return tuple(int(h[i:i+2],16)/255 for i in (1,3,5))
def lerp(a,b,t): return tuple(a[i]+(b[i]-a[i])*t for i in range(3))
def ramp(stops,L):
    if L<=stops[0][0]: return hx(stops[0][1])
    for (l0,c0),(l1,c1) in zip(stops,stops[1:]):
        if L<=l1: return lerp(hx(c0),hx(c1),(L-l0)/(l1-l0))
    return hx(stops[-1][1])
BLUE=[(0.0,'#2B1C0F'),(0.28,'#472F19'),(0.45,'#9C8771'),(0.6,'#CDBFA9'),(0.72,'#DACEBB'),(0.8,'#DDD2C0'),(0.9,'#EEE6D8'),(0.96,'#F7F2EA'),(1.0,'#FCFAF7')]
GREEN=[(0.0,'#3E4A33'),(0.85,'#D3DBC8'),(0.9,'#DDE3D3'),(0.95,'#E7EBDF'),(1.0,'#F2F4EE')]
GREY=[(0.0,'#24180C'),(0.1,'#33210F'),(0.5,'#8C7B69'),(0.7,'#C9BBA6'),(0.85,'#E2D8C8'),(0.95,'#F3EEE6'),(1.0,'#FCFAF7')]
def rc(c):
    if c is None: return None
    r,g,b=c[:3]; L=0.2126*r+0.7152*g+0.0722*b
    if max(r,g,b)-min(r,g,b)<0.035: return ramp(GREY,L)
    if g>r and g-r>0.03 and b<g: return ramp(GREEN,L)
    return ramp(BLUE,L)
log=p.get_bboxlog()
imginfo={tuple(round(v,1) for v in i['bbox']):i for i in p.get_image_info(xrefs=True)}
events=[]
for d in p.get_drawings():
    if d['seqno']<1375 or not CLIP.intersects(d['rect']): continue
    events.append((d['seqno'],'d',d))
for i,(t,r) in enumerate(log):
    if t=='fill-image' and i>1375 and CLIP.intersects(fitz.Rect(r)):
        info=imginfo.get(tuple(round(v,1) for v in r))
        events.append((i,'i',(fitz.Rect(r),info['xref'] if info else None)))
events.sort(key=lambda e:e[0])
# room labels (dark tags with white text): enlarge, anchored at the tip of the pointer
TAGS=[]; tagmap={}
dtag=[d for d in p.get_drawings() if d['seqno']>=1375 and CLIP.intersects(d['rect']) and 'f' in d['type'] and d.get('fill') and abs(d['fill'][0]-0.14)<0.02 and abs(d['fill'][1]-0.12)<0.02]
for b in p.get_text('rawdict')['blocks']:
    for l in b.get('lines',[]):
        for sp in l['spans']:
            if sp['color']!=0xffffff or sp['size']>10 or not CLIP.intersects(fitz.Rect(sp['bbox'])): continue
            r=fitz.Rect(sp['bbox']); big=fitz.Rect(r.x0-6,r.y0-6,r.x1+6,r.y1+6)
            mine=[d for d in dtag if big.contains(d['rect'])]
            ptr=[d for d in mine if len(d['items'])>1]
            if not ptr: continue
            pr=ptr[0]['rect']; A=fitz.Point((pr.x0+pr.x1)/2, pr.y1)
            sc=(8.0 if sp['size']>4 else 7.0)/sp['size']
            TAGS.append((r,A,sc))
            for d in mine: tagmap[d['seqno']]=(A,sc)
def tf(pt,A,sc): return fitz.Point(A.x+(pt.x-A.x)*sc, A.y+(pt.y-A.y)*sc)
def tagfor(rect):
    for r,A,sc in TAGS:
        if fitz.Rect(r.x0-1,r.y0-1,r.x1+1,r.y1+1).contains(rect): return A,sc
    return None
out=fitz.open(); pg=out.new_page(width=p.rect.width,height=p.rect.height)
pg.draw_rect(CLIP, color=None, fill=hx('#FCFAF7'))
def recolor_pix(xref):
    pix=fitz.Pixmap(src,xref)
    sm=src.extract_image(xref).get('smask',0)
    if pix.n>3 or pix.colorspace.n!=3: pix=fitz.Pixmap(fitz.csRGB,pix)
    a=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.h,pix.w,pix.n)[:,:,:3].astype(float)/255
    flat=a.reshape(-1,3); q=np.round(flat*64)/64
    uq,inv=np.unique(q,axis=0,return_inverse=True)
    mapped=np.array([rc(tuple(c)) for c in uq])
    res=(mapped[inv.reshape(-1)].reshape(a.shape)*255).clip(0,255).astype(np.uint8)
    newp=fitz.Pixmap(fitz.csRGB,pix.w,pix.h,res.tobytes(),False)
    if sm:
        mask=fitz.Pixmap(src,sm); newp=fitz.Pixmap(newp,mask)
    return newp
nd=ni=0
for seq,k,obj in events:
    if k=='i':
        rect,xref=obj
        if xref: pg.insert_image(rect,pixmap=recolor_pix(xref),keep_proportion=False); ni+=1
        continue
    d=obj; sh=pg.new_shape()
    T=tagmap.get(d['seqno'])
    X=(lambda q: tf(q,*T)) if T else (lambda q: q)
    for it in d['items']:
        t=it[0]
        if t=='l': sh.draw_line(X(it[1]),X(it[2]))
        elif t=='c': sh.draw_bezier(X(it[1]),X(it[2]),X(it[3]),X(it[4]))
        elif t=='re': r=it[1]; sh.draw_rect(fitz.Rect(X(r.tl),X(r.br)))
        elif t=='qu': q=it[1]; sh.draw_quad(fitz.Quad(X(q.ul),X(q.ur),X(q.ll),X(q.lr)))
    typ=d['type']
    lc=d.get('lineCap'); lc=max(lc) if isinstance(lc,(list,tuple)) else (lc or 0)
    sh.finish(fill=rc(d.get('fill')) if 'f' in typ else None, color=rc(d.get('color')) if 's' in typ else None,
              width=d.get('width') or 0, closePath=d.get('closePath',False), even_odd=d.get('even_odd',False),
              dashes=d.get('dashes') if 's' in typ else None, lineCap=lc, lineJoin=int(d.get('lineJoin') or 0),
              fill_opacity=d.get('fill_opacity') or 1, stroke_opacity=d.get('stroke_opacity') or 1)
    sh.commit(); nd+=1
nt=0
pg.insert_font(fontname='FR',fontfile='font_5.ttf'); pg.insert_font(fontname='FB',fontfile='font_19.ttf')
ts=pg.new_shape()
for b in p.get_text('rawdict')['blocks']:
    for l in b.get('lines',[]):
        for s in l['spans']:
            t=''.join(c['c'] for c in s['chars'])
            if s['size']>10 or not CLIP.intersects(fitz.Rect(s['bbox'])): continue
            ff='font_19.ttf' if 'Bold' in s['font'] else 'font_5.ttf'
            c=s['color']; col=(((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255)
            col=(1,1,1) if col==(1,1,1) else rc(col)
            vert=l['dir'][1]<-0.5
            rot=90 if vert else 0
            for ch in s['chars']:
                g=ch['c']
                if g in '◀▶':
                    r=fitz.Rect(ch['bbox']); cx,cy=(r.x0+r.x1)/2,(r.y0+r.y1)/2; a=s['size']*0.28
                    back=(g=='◀')
                    if not vert:
                        pts=[(cx-a,cy),(cx+a,cy-a),(cx+a,cy+a)] if back else [(cx+a,cy),(cx-a,cy-a),(cx-a,cy+a)]
                    else:
                        pts=[(cx,cy+a),(cx-a,cy-a),(cx+a,cy-a)] if back else [(cx,cy-a),(cx-a,cy+a),(cx+a,cy+a)]
                    ts.draw_polyline(pts+[pts[0]]); ts.finish(color=None,fill=col,closePath=True)
                elif g.strip():
                    TT=tagfor(fitz.Rect(ch['bbox'])) if s['color']==0xffffff else None
                    org=tf(fitz.Point(ch['origin']),*TT) if TT else ch['origin']; fsz=s['size']*(TT[1] if TT else 1)
                    ts.insert_text(org,g,fontsize=fsz,fontname='F'+('B' if 'Bold' in s['font'] else 'R'),color=col,rotate=rot)
            nt+=1
ts.commit()
print(nd,ni,nt)
out.save('plan_brown.pdf')
pix=pg.get_pixmap(clip=CLIP,dpi=400,alpha=False); pix.save('plan_brown.png'); print(pix.width,pix.height)
from PIL import Image
im=Image.open('plan_brown.png'); im.resize((im.width//3,im.height//3),Image.LANCZOS).save('brown_q.png')
