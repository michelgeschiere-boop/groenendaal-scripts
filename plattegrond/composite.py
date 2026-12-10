import pymupdf as fitz, numpy as np
from PIL import Image
CL=fitz.Rect(58.3595,108.812,548.5475,463.7045)
b=fitz.open('plan_brown.pdf')[0]
b.get_pixmap(clip=CL,dpi=600,alpha=False).save('brown600.png')
A=np.asarray(Image.open('plan_raw.png').convert('RGB')).astype(float)/255
B=np.asarray(Image.open('brown600.png').convert('RGB')).astype(float)/255
h=min(A.shape[0],B.shape[0]); w=min(A.shape[1],B.shape[1]); A=A[:h,:w]; B=B[:h,:w]
LA=A@[0.2126,0.7152,0.0722]; LB=B@[0.2126,0.7152,0.0722]
line=((A[:,:,2]-A[:,:,0])>0.08)&(LA<0.9)&(LB>0.8)
alpha=np.clip((0.95-LA)/(0.6),0,1)*line
col=np.array([0x9C,0x88,0x70])/255
C=B*(1-alpha[...,None])+col*alpha[...,None]
im=Image.fromarray((C*255).round().astype(np.uint8)); im.save('plan_final600.png')
for wpx,name in [(2400,'lg-plattegrond-2400.webp'),(1400,'lg-plattegrond-1400.webp')]:
    r=im.resize((wpx,round(wpx*im.height/im.width)),Image.LANCZOS); r.save(name,'WEBP',quality=88,method=6)
print(im.size)
x0,y0=int((440-58.36)*600/72),int((330-108.8)*600/72)
im.crop((x0,y0,x0+900,y0+500)).save('arrow_zoom.png')
