// Render WebGL2: luz HDR con sombras reales sobre una rejilla de píxeles gordos, contornos de sprite y paleta fija con tramado.
'use strict';
const GFX = (() => {
  let gl,
    cv,
    W = 0,
    H = 0,
    scale = 1,
    hdr = false,
    F = {},
    P = {},
    meshes = [],
    ibuf,
    quad,
    wallVAO,
    wallN = 0,
    occTex,
    tex = {},
    colsB = [],
    banB = [],
    nicB = [],
    chaB = [],
    nicL = [],
    staB = [],
    canB = [],
    slaB = [],
    retB = [],
    winB = [],
    lmN = 192,
    biome = -1,
    vp = new Float32Array(16),
    eye = [0, 0, 0],
    view = { w: 14, h: 14 },
    right = [1, 0, 0],
    up = [0, 1, 0],
    ok = true;
  const RN = 256,
    SNAP = (16 / RN) * 30, // el mapa de luz salta de sonda en sonda: así nada parpadea al andar
    LM = 30,
    N = 64;
  const BIO = [
    // ambiente, rim, niebla, gradación, rugosidad de muro, luz de fondo
    { amb: [0.011, 0.012, 0.015], rim: [0.3, 0.3, 0.32], fog: [0.13, 0.12, 0.11], grade: [1.04, 1.0, 0.93], shade: [0.76, 0.98, 1.2], rough: 0.06, bounce: [0.42, 0.33, 0.24] },
    {
      amb: [0.012, 0.015, 0.019],
      rim: [0.36, 0.42, 0.48],
      fog: [0.13, 0.145, 0.16],
      grade: [0.93, 1.0, 1.1],
      shade: [0.76, 0.92, 1.44],
      rough: 0.08,
      bounce: [0.42, 0.42, 0.42],
    },
    {
      amb: [0.013, 0.01, 0.009],
      rim: [0.42, 0.27, 0.18],
      fog: [0.17, 0.11, 0.08],
      grade: [1.08, 0.97, 0.88],
      shade: [1.16, 0.78, 0.94],
      rough: 0.05,
      bounce: [0.46, 0.27, 0.17],
    },
    {
      amb: [0.011, 0.013, 0.01],
      rim: [0.31, 0.34, 0.27],
      fog: [0.12, 0.13, 0.095],
      grade: [0.97, 1.04, 0.88],
      shade: [0.82, 1.12, 0.84],
      rough: 0.17,
      bounce: [0.3, 0.32, 0.2],
    },
    { amb: [0.01, 0.01, 0.014], rim: [0.34, 0.32, 0.42], fog: [0.1, 0.095, 0.125], grade: [1.0, 0.96, 1.08], shade: [0.96, 0.78, 1.46], rough: 0.03, bounce: [0.4, 0.3, 0.36] },
  ];

  const NOISE = `
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;
  const HEAD = '#version 300 es\nprecision highp float;precision highp sampler2D;\n';
  // trama de Bayer anclada al mundo: al andar, los puntos viajan con el suelo y no con la pantalla
  const DITH = `uniform ivec2 uBo;float by4(){ivec2 q=(ivec2(gl_FragCoord.xy)+uBo)&3;const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);return (B[q.x+q.y*4]+.5)/16.-.5;}`;
  const GLASS = `
vec4 glass(vec2 u){float r=length(u),a=atan(u.y,u.x);if(r>.86)return vec4(0);float k=r<.2?1.:r<.55?8.:16.;float sg=a/6.28318*k+(r<.55?0.:.5);float id=floor(sg),f=abs(fract(sg)-.5);
 float ld=min((.5-f)*6.28318*max(r,.12)/k,min(abs(r-.2),min(abs(r-.55),.86-r)));if(k>1.&&k<9.)ld=min(ld,abs(length(vec2((fract(sg)-.5)*.62*r/.4,r-.37))-.13));
 float pet=k>1.&&k<9.?step(length(vec2((fract(sg)-.5)*.62*r/.4,r-.37)),.13):0.;float c=mod(id+(r>.55?1.:0.)+pet*2.+(k<2.?3.:0.),4.);
 vec3 A=uB==1?vec3(.10,.32,.95):uB==2?vec3(.95,.16,.04):uB==4?vec3(.42,.12,.85):vec3(.82,.05,.06),Bc=uB==1?vec3(.55,.85,1.):uB==2?vec3(1.,.62,.12):uB==4?vec3(.95,.62,.18):vec3(.08,.16,.80),Cc=uB==2?vec3(.55,.05,.10):vec3(1.,.66,.16),Dc=uB==1?vec3(.30,.12,.70):vec3(.06,.42,.24);
 vec3 q=c<.5?A:c<1.5?Bc:c<2.5?Cc:Dc;return vec4(q,smoothstep(.012,.03,ld));}`;
  const LIT = `${DITH}
uniform sampler2D uLM;uniform vec4 uLMR;uniform vec3 uEye,uAmb,uRim,uP;uniform float uT;
vec2 luv(vec2 w){return (w-uLMR.xy)*uLMR.z;}
vec3 lm(vec2 w){vec3 c=texture(uLM,luv(w)).rgb;float m=max(c.r,max(c.g,c.b));return c/(1.+max(m-.55,0.)*.62);}
uniform sampler2D uSh;
float shd(vec2 w){float d=length(w-uP.xz);float f=(1.-smoothstep(4.5,9.5,d))*smoothstep(.15,.7,d);if(f<=0.)return 0.;vec2 u=luv(w);float r=.0009+.00075*d;float s=texture(uSh,u).r*2.+texture(uSh,u+vec2(r,r*.4)).r+texture(uSh,u+vec2(-r*.4,r)).r+texture(uSh,u-vec2(r,r*.4)).r+texture(uSh,u-vec2(-r*.4,r)).r;return s/6.*f;}
float lum(vec3 c){return dot(c,vec3(.35,.45,.2));}
// la luz cae en escalones, como la pintaría alguien con pocos colores
vec3 band(vec3 L){float l=lum(L);float q=max(floor(pow(l,.42)*7.+.5+by4()*.8),0.);return L*pow(q/7.,2.38)/max(l,1e-4);}
float bnd(float v,float n){return max(floor(v*n+.5+by4()*.5),0.)/n;}
vec3 ldir(vec2 w,float h){float e=.42;float a=lum(lm(w+vec2(e,0))),b=lum(lm(w-vec2(e,0))),c=lum(lm(w+vec2(0,e))),d=lum(lm(w-vec2(0,e)));vec2 g=vec2(a-b,c-d)/(a+b+c+d+.05)*4.;return normalize(vec3(g.x,h,g.y));}`;

  const SRC = {
    bake: [
      `in vec2 p;void main(){gl_Position=vec4(p,0,1);}`,
      `uniform int uB;uniform float uWall;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;${NOISE}
float pn(vec2 p,float r){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(mod(i,r)),h21(mod(i+vec2(1,0),r)),f.x),mix(h21(mod(i+vec2(0,1),r)),h21(mod(i+1.,r)),f.x),f.y);}
float pf(vec2 u,float r){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*pn(u*r,r);r*=2.;a*=.5;}return s;}
// voronoi periódico: x=dist al borde, y=id
vec3 vor(vec2 u,float r,float jit){vec2 p=u*r,i=floor(p),f=fract(p);float d=9.;vec2 mg,mr;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=.5+(h22(mod(i+g,r))-.5)*jit;vec2 q=g+o-f;float t=dot(q,q);if(t<d){d=t;mr=q;mg=g;}}
 float e=9.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=mg+vec2(x,y),o=.5+(h22(mod(i+g,r))-.5)*jit;vec2 q=g+o-f;if(dot(mr-q,mr-q)>.0001)e=min(e,dot(.5*(mr+q),normalize(q-mr)));}
 return vec3(e,h21(mod(i+mg,r)+.5),sqrt(d));}
// sillares desplazados
vec3 brick(vec2 u,vec2 n,float off){vec2 p=u*n;float row=floor(p.y);p.x+=off*mod(row,2.)+h21(vec2(mod(row,n.y),3.))*.0;vec2 i=floor(p),f=fract(p);vec2 e=min(f,1.-f)/n*max(n.x,n.y);return vec3(min(e.x,e.y),h21(vec2(mod(i.x,n.x),mod(i.y,n.y))+7.),0.);}
float H(vec2 u,out vec3 col,out float em){em=0.;float n=pf(u,8.),n2=pf(u+.37,24.),h;
 if(uWall>.5){
  if(uB==1){vec2 P=u*8.;float rw=floor(P.y);P.x+=.5*mod(rw,2.);vec2 id=mod(vec2(floor(P.x),rw),8.);float k=h21(id+3.);vec2 c=fract(P)-.5;c+=(h22(id+9.)-.5)*.12;float tl=(k-.5)*.5;c=mat2(cos(tl),sin(tl),-sin(tl),cos(tl))*c;float sz=.90+.22*h21(id+1.);c*=sz;float cr=length(c*vec2(1.08,1.)+vec2(0,.07));float jaw=length((c-vec2(0,.24))*vec2(1.5,1.25));float dm=max(smoothstep(.47,.12,cr),smoothstep(.34,.05,jaw)*.8);float ey=smoothstep(.115,.075,length((vec2(abs(c.x),c.y)-vec2(.155,.045))*vec2(1.,1.12)));float no=smoothstep(.055,.03,length((c-vec2(0,.185))*vec2(1.3,.8)));float te=smoothstep(.02,.0,abs(fract(c.x*13.)-.5)-.36)*step(abs(c.x),.15)*step(.26,c.y)*step(c.y,.37);float ho=max(max(ey,no),te*.6);h=dm*(1.-ho*.85)+n*.14;col=mix(vec3(.05,.05,.05),mix(vec3(.30,.27,.22),vec3(.52,.48,.40),k*.6+n*.5),smoothstep(.05,.45,dm));col*=1.-ho*.9;col=mix(col,vec3(.50,.55,.58),smoothstep(.60,.78,pf(u+.4,6.))*.45);}
  else if(uB==3){vec3 q=brick(u,vec2(5,8),.5);h=smoothstep(.0,.16,q.x)*.5+q.y*.2+n*.4;col=mix(vec3(.15,.14,.12),vec3(.27,.25,.21),q.y*.6+n*.5);float r1=1.-abs(pf(u*vec2(1.,1.)+.11,4.)*2.-1.),r2=1.-abs(pf(u+.63,7.)*2.-1.);float rt=max(smoothstep(.86,.97,r1),smoothstep(.90,.98,r2)*.8);h=mix(h,1.05+n2*.3,rt);col=mix(col,mix(vec3(.13,.09,.06),vec3(.26,.19,.13),n2),rt);col=mix(col,vec3(.11,.13,.07),smoothstep(.52,.7,n)*.6*(1.-rt));}
  else if(uB==4){vec3 q=brick(u,vec2(2,4),.5);h=smoothstep(0.,.05,q.x)*.6+n*.06;float vn1=1.-abs(pf(u+.3,5.)*2.-1.);col=mix(vec3(.045,.043,.052),vec3(.10,.095,.11),q.y*.6+n*.5);col=mix(col,vec3(.42,.32,.17),smoothstep(.965,.99,vn1)*.8);float fr=smoothstep(.02,.0,abs(q.x-.10));col=mix(col,vec3(.46,.34,.17),fr*step(.45,q.y)*(.4+n2));h-=fr*.1;em=fr*step(.93,q.y)*.25;}
  else if(uB==2){vec3 q=brick(u,vec2(4,4),.5);vec2 rv=abs(fract(u*vec2(16,16))-.5);float edge=smoothstep(.10,.07,q.x);float ri=smoothstep(.16,.10,length(fract(u*16.)-.5))*edge*step(.03,q.x);h=smoothstep(0.,.035,q.x)*.5+ri*.35+n*.16;float ru=smoothstep(.42,.68,n+n2*.25);col=mix(vec3(.085,.082,.085),vec3(.17,.16,.16),n2+q.y*.3);col=mix(col,mix(vec3(.105,.058,.036),vec3(.18,.105,.066),n2),ru*.7);em=smoothstep(.018,.0,q.x)*smoothstep(.60,.74,pf(u+.2,3.));}
  else{vec3 q=brick(u,vec2(4,8),.5);h=smoothstep(.0,.13,q.x)*.6+q.y*.22+n*.45;col=mix(vec3(.13,.125,.12),vec3(.29,.27,.24),q.y*.75+n*.35);col*=.55+.8*n2;float dr=smoothstep(.55,.75,pf(u*vec2(1.,1.)+.7,6.));col=mix(col,vec3(.045,.042,.04),dr*.7);}
 }else{
  if(uB==1){vec3 q=vor(u,6.,.95);vec3 k=vor(u+.13,19.,1.);h=smoothstep(.0,.05,q.x)*.35+q.y*.2+n*.35+smoothstep(0.,.05,k.x)*.04;col=mix(vec3(.13,.145,.155),vec3(.33,.35,.36),n*.8+q.y*.3);col=mix(col,vec3(.12,.10,.075),smoothstep(.50,.72,pf(u+.8,5.))*.75);col=mix(col,vec3(.52,.55,.57),smoothstep(.60,.76,n)*.35);
   // solería de cubos en trampantojo: tres mármoles y ningún relieve de verdad; donde está gastada asoma la losa
   vec2 r=vec2(1.,1.75),z=u*7.,A=mod(z,r)-r*.5,Q=mod(z-r*.5,r)-r*.5,g=dot(A,A)<dot(Q,Q)?A:Q;float s=mod(atan(g.y,g.x)+.5236,6.28318)/2.0944,fs=fract(s);vec2 id=mod(z-g+.01,7.);
   float e2=min(.5-max(abs(g.x),dot(abs(g),vec2(.5,.866))),length(g)*sin(min(min(fs,1.-fs)*2.0944,1.57))),kw=h21(floor(id*4.)+floor(s)*7.);
   float wr=smoothstep(.50,.54,pf(u+.21,4.)+n2*.10);vec3 mc=s<1.?vec3(.060,.066,.082):s<2.?vec3(.145,.18,.225):vec3(.37,.355,.32);mc*=.72+.35*kw+.35*(n-.5);mc=mix(mc,mc*1.6+.02,smoothstep(.90,.97,1.-abs(pf(u+.77,6.)*2.-1.))*.6);
   col=mix(col,mix(vec3(.05,.045,.04),mc,smoothstep(.008,.035,e2)),wr);h=mix(h,smoothstep(.0,.03,e2)*.42+kw*.10+n*.10,wr);}
  else if(uB==2){vec3 q=brick(u,vec2(4,4),.5);float edge=smoothstep(.12,.085,q.x);float ri=smoothstep(.17,.10,length(fract(u*16.)-.5))*edge*step(.035,q.x);h=smoothstep(.0,.03,q.x)*.5+ri*.35+n*.18+n2*.08;float ru=smoothstep(.40,.66,n+n2*.22);col=mix(vec3(.075,.072,.075),vec3(.17,.16,.155),n2+q.y*.35);col=mix(col,mix(vec3(.095,.054,.034),vec3(.175,.105,.068),n2),ru*.7);em=smoothstep(.020,.0,q.x)*smoothstep(.56,.70,pf(u+.61,3.));}
  else if(uB==3){vec3 q=vor(u,12.,.85);float md=smoothstep(.40,.62,pf(u+.2,5.));h=smoothstep(.0,.2,q.x)*.55+q.y*.2+n*.2;col=mix(vec3(.15,.14,.12),vec3(.28,.26,.22),q.y);col=mix(col,mix(vec3(.075,.06,.045),vec3(.15,.12,.085),n2),md*.9);h=mix(h,.35+n2*.25,md*.85);float r1=1.-abs(pf(u+.11,5.)*2.-1.),r2=1.-abs(pf(u+.63,9.)*2.-1.);float rt=max(smoothstep(.90,.985,r1),smoothstep(.93,.99,r2)*.7);h=mix(h,1.+n2*.35,rt);col=mix(col,mix(vec3(.12,.085,.055),vec3(.25,.185,.125),n2),rt);}
  else if(uB==4){vec3 q=brick(u,vec2(4,4),0.);vec2 c=fract(u*4.)-.5;float r=length(c),a=atan(c.y,c.x);float st=min(abs(r-.30-.07*cos(a*8.)),abs(r-.15));float ray=abs(sin(a*8.))*r;h=smoothstep(0.,.03,q.x)*.5+n*.05;float ve=1.-abs(pf(u+.4,5.)*2.-1.);col=mix(vec3(.040,.038,.046),vec3(.095,.09,.105),n+q.y*.35);col=mix(col,vec3(.20,.19,.20),smoothstep(.95,.99,ve)*.6);float wr=smoothstep(.35,.6,pf(u+.9,7.));float ins=smoothstep(.016,.004,st)*step(.35,q.y)*wr;col=mix(col,vec3(.50,.36,.17),ins);em=ins*step(.93,q.y)*.2;h-=ins*.1;}
  else{vec3 q=brick(u,vec2(6,6),.5);vec3 k=vor(u,9.,1.);float cr=smoothstep(.025,.0,k.x)*step(.45,k.y)*step(.3,q.y);h=smoothstep(.0,.07,q.x)*.5+q.y*.26+n*.38-cr*.35;col=mix(vec3(.12,.115,.11),vec3(.29,.27,.24),q.y*.7+n*.4);col*=.5+.85*n2;col*=1.-cr*.6;
   // una losa de cada seis lleva una estrella de pórfido, hueso y latón
   vec2 P=u*6.;float rw=floor(P.y);P.x+=.5*mod(rw,2.);vec2 z=fract(P)-.5,id=mod(vec2(floor(P.x),rw),6.);if(h21(id+31.)>.87){float di=abs(z.x)+abs(z.y),sq=max(abs(z.x),abs(z.y)),st=min(di*.75,sq),k=.75+.5*n2;if(st<.30){vec3 m=st>.27?vec3(.50,.34,.13):st>.17?vec3(.27,.055,.05):st>.145?vec3(.50,.34,.13):vec3(.40,.37,.30);col=mix(col,m*k,.92*(1.-cr*.7));h=mix(h,.62+n*.10,.8);}}
   col=mix(col,vec3(.05,.045,.042),smoothstep(.52,.74,pf(u+.7,5.))*.75);}
 }return h;}
uniform vec2 uRs;
void main(){ivec2 ip=ivec2(gl_FragCoord.xy);vec2 v=(vec2(ip)+.5)/uRs;vec3 c,t;float e,x;float h=H(v,c,e);vec2 d=1./uRs;float hx=H(v+vec2(d.x,0),t,x),hy=H(v+vec2(0,d.y),t,x),hz=H(v-vec2(0,d.y),t,x);
 // el volumen se pinta en la propia baldosa: arista clara arriba, sombra abajo, y pocos tonos por piedra
 const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);float b=(B[(ip.x&3)+(ip.y&3)*4]+.5)/16.-.5;
 float l=max(dot(c,vec3(.35,.45,.2)),1e-4);float sh=(hx-h)*.8+(hy-h)*1.5-max(hz-h,0.)*.4;float tn=sqrt(l)*(.70+.42*clamp(h,0.,1.))*(1.+clamp(sh*2.6,-.55,.75));
 tn=max(floor(tn*13.+.5+b*.30),1.)/13.;c*=tn*tn/l;c*=mix(vec3(.80,.90,1.30),vec3(1.12,1.,.84),smoothstep(.12,.50,tn));c=mix(vec3(dot(c,vec3(.35,.45,.2))),c,.8);
 vec2 g=vec2(h-hx,h-hy)*2.2;vec3 n=normalize(vec3(clamp(g,-1.,1.),1.));o0=vec4(sqrt(c),clamp(e,0.,1.));o1=vec4(n.xy*.5+.5,clamp(h,0.,1.),1.);}`,
    ],

    light: [
      `in vec2 p;in vec4 a,b;uniform vec4 uLMR;out vec2 w;flat out vec4 A,B;void main(){w=a.xy+p*a.z;A=a;B=b;gl_Position=vec4((w-uLMR.xy)*uLMR.z*2.-1.,0,1);}`,
      `in vec2 w;flat in vec4 A,B;uniform sampler2D uOcc;out vec4 o;void main(){vec2 d=A.xy-w;float r=length(d)/A.z;if(r>1.)discard;float k=1.-r*r;k*=k;k*=.10+.90/(1.+r*r*9.);float s=1.;if(A.z>2.3){float dist=length(d);int n=int(clamp(dist*2.6,3.,20.));float hit=0.;for(int i=0;i<n;i++){float t=(float(i)+.6)/float(n);float oc=texture(uOcc,(w+d*t)/64.).r;hit+=smoothstep(.42,.95,oc)*smoothstep(0.,.16,t);}s=exp(-hit*1.9);}o=vec4(B.rgb*k*s,1.);}`,
    ],

    // Radiance cascades resueltas en el plano de la mazmorra.
    // 1) qué emite y qué tapa: los muros devuelven la luz que recibieron en el fotograma anterior
    rcwall: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uOcc,uLM;uniform vec4 uLMR,uOld;uniform vec3 uAlb;out vec4 o;
float oc(vec2 w){return texelFetch(uOcc,ivec2(clamp(floor(w),0.,63.)),0).r;}
void main(){vec2 w=uLMR.xy+v/uLMR.z;float a=oc(w);if(a<.3){o=vec4(0);return;}if(a<.9){vec2 q=fract(w)-.5;o=vec4(0,0,0,length(q)<.3?1.:0.);return;}
 vec3 s=vec3(0);float n=0.;for(int i=0;i<4;i++){vec2 d=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1);vec2 q=w+d*.55;if(oc(q)<.9){s+=texture(uLM,(q+d*.12-uOld.xy)*uOld.z).rgb;n+=1.;}}
 o=vec4(n>0.?min(s/n,vec3(1.6))*uAlb:vec3(0),1.);}`,
    ],
    rcemit: [
      `in vec2 p;in vec4 a,b;uniform vec4 uLMR;out vec2 u;flat out vec4 B;void main(){float r=max(.26,a.z*.075);vec2 w=a.xy+p*r;u=p;B=vec4(b.rgb*pow(a.z*.25,.75)*1.15/r,1.);gl_Position=vec4((w-uLMR.xy)*uLMR.z*2.-1.,0,1);}`,
      `in vec2 u;flat in vec4 B;out vec4 o;void main(){float r=dot(u,u);if(r>1.)discard;o=vec4(B.rgb*(1.-r*.5),0.);}`,
    ],
    // 2) cada cascada: cuatro veces más rayos, cuatro veces menos sondas, intervalos cuatro veces más largos
    rc: [
      `in vec2 p;void main(){gl_Position=vec4(p,0,1);}`,
      `uniform sampler2D uSc,uUp;uniform int uI,uTop;uniform float uN,uFogK;out vec4 o;
void main(){ivec2 px=ivec2(gl_FragCoord.xy);int s=2<<uI;ivec2 dc=px%s,pr=px/s;int di=dc.x+dc.y*s,nd=s*s;vec2 pc=(vec2(pr)+.5)*float(s);
 float an=(float(di)+.5)/float(nd)*6.2831853;vec2 d=vec2(cos(an),sin(an));float k=pow(4.,float(uI)),t0=2.*(k-1.)/3.,len=2.*k;int n=uI==0?3:uI==1?7:uI==2?12:16;float st=len/float(n),lod=max(0.,log2(st)-.6);
 vec3 rad=vec3(0);float T=1.;for(int i=0;i<n;i++){vec2 q=(pc+d*(t0+(float(i)+.5)*st))/uN;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break;vec4 e=textureLod(uSc,q,lod);float a=min(e.a,.999),tr=pow(1.-a,st);rad+=T*e.rgb*(a>.004?(1.-tr)/a:st);T*=tr*exp(-uFogK*st);if(T<.01)break;}
 if(uI<uTop&&T>.01){int s2=s*2;ivec2 mx=ivec2(uN)/s2-1;vec2 up=pc/float(s2)-.5;ivec2 b=ivec2(floor(up));vec2 f=up-vec2(b);vec3 acc=vec3(0);
  for(int j=0;j<4;j++){ivec2 of=ivec2(j&1,j>>1);ivec2 q=clamp(b+of,ivec2(0),mx);float w=(of.x==1?f.x:1.-f.x)*(of.y==1?f.y:1.-f.y);vec3 m=vec3(0);for(int r=0;r<4;r++){int id=di*4+r;m+=texelFetch(uUp,q*s2+ivec2(id%s2,id/s2),0).rgb;}acc+=m*.25*w;}
  rad+=T*acc;}
 o=vec4(min(rad,vec3(40.)),1.);}`,
    ],
    // vistas del motor (tecla F2): emisores, cascadas y mapa de luz
    dbg: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uS;uniform float uAsp;out vec4 o;void main(){vec2 q=(v-.5)*vec2(max(uAsp,1.),max(1./uAsp,1.))+.5;q.y=1.-q.y;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){o=vec4(.015,.013,.012,1.);return;}vec4 c=texture(uS,q);vec3 r=c.rgb/(1.+c.rgb);o=vec4(pow(r*1.25,vec3(.4545)),1.);}`,
    ],
    // 3) la cascada 0 se suma al mapa de luz
    rcsum: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uUp;uniform float uN;out vec4 o;void main(){vec2 u=v*uN*.5-.5;ivec2 b=ivec2(floor(u)),mx=ivec2(uN)/2-1;vec2 f=u-vec2(b);vec3 c=vec3(0);for(int j=0;j<4;j++){ivec2 of=ivec2(j&1,j>>1);ivec2 q=clamp(b+of,ivec2(0),mx)*2;float w=(of.x==1?f.x:1.-f.x)*(of.y==1?f.y:1.-f.y);c+=w*(texelFetch(uUp,q,0).rgb+texelFetch(uUp,q+ivec2(1,0),0).rgb+texelFetch(uUp,q+ivec2(0,1),0).rgb+texelFetch(uUp,q+1,0).rgb);}o=vec4(c*.25,1.);}`,
    ],

    floor: [
      `in vec2 p;uniform mat4 uVP;out vec3 w;void main(){w=vec3(32.+p.x*40.,0.,32.+p.y*40.);gl_Position=uVP*vec4(w,1);}`,
      `in vec3 w;uniform sampler2D uA,uN,uOcc,uRx;uniform int uB;uniform float uWa;layout(location=0)out vec4 o;layout(location=1)out vec4 gb;${LIT}${NOISE}
void main(){vec2 u=w.xz/8.;vec4 a=texture(uA,u),n=texture(uN,u);vec3 alb=a.rgb*a.rgb;vec3 N=normalize(vec3(n.x*2.-1.,.9,n.y*2.-1.));
 float big=bnd(fbm(w.xz*.23+3.),7.);alb*=.50+1.05*big;
 // cenefa de taracea: sigue los muros con ingletes, como el marco de un cuadro, y falta donde se ha gastado
 if(uB!=3){ivec2 ce=ivec2(floor(w.xz));vec2 f=fract(w.xz);float dd=9.,al=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)if(x!=0||y!=0)if(texelFetch(uOcc,clamp(ce+ivec2(x,y),0,63),0).r>.9){vec2 g=max(max(vec2(x,y)-f,f-vec2(x,y)-1.),0.);float m=max(g.x,g.y);if(m<dd){dd=m;al=g.x>g.y?w.z:w.x;}}
  float ra=(dd-.30)/.34;if(ra>0.&&ra<1.&&fbm(w.xz*.62+31.)+vn(w.xz*5.)*.10>.42){vec3 au=uB==2?vec3(.42,.17,.07):vec3(.50,.33,.12),hu=uB==1?vec3(.40,.39,.36):uB==2?vec3(.20,.15,.13):uB==4?vec3(.30,.20,.38):vec3(.38,.33,.25),ne=uB==4?vec3(.03,.025,.04):vec3(.055,.045,.045);
   float t=abs(fract(al*2.)-.5)*2.,b=(ra-.15)/.70;vec3 m=b<0.||b>1.?au:t<b?hu:ne;if(abs(b-.5)<.16&&t>.86)m=uB==1?vec3(.10,.20,.34):vec3(.34,.05,.045);alb=mix(alb,m*(.70+.5*alb.g/max(big*.2+.1,.1)),.90);N=normalize(mix(N,vec3(0,1,0),.6));}}
 float ao=1.-.80*smoothstep(.06,.72,textureLod(uOcc,w.xz/64.,1.4).r);
 vec3 L=band(lm(w.xz)*(1.-.86*shd(w.xz)));L=mix(vec3(lum(L)),L,.66);vec3 D=ldir(w.xz,.62),V=normalize(uEye-w);float df=.30+.95*max(dot(N,D),0.);
 float wet=smoothstep(.52,.72,fbm(w.xz*.55+9.))*(uB==2?.2:uB==1?1.:.7);vec3 Hh=normalize(D+V);float gl=mix(18.,90.,wet);float sp=pow(max(dot(normalize(mix(N,vec3(0,1,0),wet*.55)),Hh),0.),gl)*mix(.04,.85,wet);sp=bnd(sp,4.);
 alb*=1.-wet*.30;vec3 c=alb*(L*df+uAmb*1.6)*ao+L*sp*(uB==1?.55:.5)*ao;
 vec3 ec=uB==2?vec3(1.5,.26,.03):vec3(.8,.5,.2);float pu=.72+.28*sin(uT*1.3+big*14.);c+=ec*a.a*pu*(uB==2?1.:.5)*smoothstep(.30,.62,fbm(w.xz*.16+21.)+(uB==2?0.:.4));
 // agua en los hoyos de la losa: refleja la escena dibujada boca abajo, con ondas a saltos y una orilla clara
 if(uWa>.5){float lv=fbm(w.xz*.31+vec2(4.,17.))-n.b*.05;float th=uB==0?.515:uB==1?.575:uB==3?.505:uB==4?0.:9.;float po=step(th,lv)*step(texelFetch(uOcc,ivec2(clamp(floor(w.xz),0.,63.)),0).r,.9);
  if(po>.5){float T=floor(uT*10.)/10.,pd=length(w.xz-uP.xz);float rip=sin(pd*15.-T*9.)*exp(-pd*1.7)*1.4+sin(w.z*7.+T*1.7+vn(w.xz*3.)*5.)*(uB==4?.15:uB==1?.25:.8);
   vec3 R=texelFetch(uRx,ivec2(gl_FragCoord.xy)+ivec2(floor(rip+.5),0),0).rgb;vec3 ti=uB==0?vec3(.62,.80,.84):uB==1?vec3(.72,.88,1.):uB==3?vec3(.66,.78,.42):vec3(.90,.82,1.);
   float dp=smoothstep(th,th+.10,lv);if(uB==4)c+=R*.30;else{c=c*mix(.55,.16,dp)*ti+R*ti*mix(.55,.95,dp)+L*ti*.018;if(lv<th+.010)c+=L*ti*.16+uAmb*2.;float gl2=step(.86,vn(w.xz*vec2(5.,11.)+vec2(T*.7,T*.3)))*dp;c+=L*ti*gl2*.10;}}}
 o=vec4(c,1.);gb=vec4(.5,1.,0.,1.);}`,
    ],

    wall: [
      `in vec3 p;in vec3 n;in float t;uniform mat4 uVP;uniform float uRo;out vec3 w;out vec3 nn;out float tp;${NOISE}
void main(){vec3 q=p;vec2 k=floor(p.xz*2.+.5)+p.y*31.;q.xz+=(h22(k)-.5)*uRo*2.*(p.y>.05?1.:.35);q.y+=(h21(k+4.)-.5)*uRo*(p.y>1.?2.4:0.);w=q;nn=n;tp=t;gl_Position=uVP*vec4(q,1);}`,
      `in vec3 w,nn;in float tp;uniform sampler2D uA,uN,uOcc;uniform int uB;uniform vec3 uFoc;layout(location=0)out vec4 o;layout(location=1)out vec4 gb;${LIT}${NOISE}
void main(){vec3 V=normalize(uEye-w);
 // recorta en trama los muros que tapan al jugador
 vec3 ro=uFoc+vec3(0,.7,0);vec3 rd=normalize(uEye-ro);vec3 q=w-ro;float along=dot(q,rd);float off=length(q-rd*along);if(along>.35){float a=smoothstep(1.1,2.5,off);if(a<h21(floor(gl_FragCoord.xy))*.94+.04)discard;}
 vec2 u;vec3 T,Bt;if(tp>.5){u=w.xz/4.;T=vec3(1,0,0);Bt=vec3(0,0,1);}else if(abs(nn.x)>.5){u=vec2(w.z,-w.y)/4.;T=vec3(0,0,1);Bt=vec3(0,-1,0);}else{u=vec2(w.x,-w.y)/4.;T=vec3(1,0,0);Bt=vec3(0,-1,0);}
 vec4 a=texture(uA,u),m=texture(uN,u);vec3 alb=a.rgb*a.rgb;vec3 G=normalize(cross(dFdx(w),dFdy(w)));if(dot(G,V)<0.)G=-G;G=normalize(mix(nn,G,.6));vec3 N=normalize(G+T*(m.x*2.-1.)*.9+Bt*(m.y*2.-1.)*.9);
 vec2 s=w.xz+nn.xz*.45;vec3 L=band(lm(s)*(1.-.75*shd(w.xz+nn.xz*.15)*smoothstep(1.9,.5,w.y))),D=ldir(s,.30);
 float big=fbm(w.xz*.3+w.y*.4);alb*=.45+.95*bnd(big,7.);
 vec3 tr=uB==1?vec3(.40,.37,.31):uB==2?vec3(.24,.13,.08):uB==4?vec3(.42,.29,.11):vec3(.33,.26,.18),au=vec3(.62,.38,.10);float gd=0.;
 if(tp<.5&&uB!=3){float hx=abs(nn.z)>.5?w.x:w.z,y=w.y,ph=abs(mod(hx+1.,2.)-1.);float md=-1.;
  if(y>1.86)md=1.7;else if(y>1.81){md=.35;}else if(y>1.75){md=1.;gd=1.;}else if(y>1.63)md=length(vec2(fract(hx*5.)-.5,(y-1.69)*5.))<.42?1.25:.28;else if(y>1.59)md=.9;
  else if(y<.05)md=.35;else if(y<.20)md=.75;else if(y<.25)md=1.5;
  else if(ph<.17){md=ph>.125?.35:(ph<.03||ph>.09)?1.15:.7;if(y>1.44){md=y>1.52?1.3:fract(ph*14.)<.5?1.2:.5;gd=y>1.52?1.:0.;}if(y<.36)md=1.25;}
  else if(uB!=2&&h21(vec2(floor(hx),7.))<.62){vec2 q=vec2(fract(hx)-.5,y);float r=q.y<.98?abs(q.x):length(q-vec2(0,.98));if(q.y>.25&&r<.36){md=r>.31?1.25:r>.275?.45:-1.;if(r<=.275)alb*=.40;}if(q.y>.98&&abs(q.x)<.055&&r>.29&&r<.43){md=1.6;gd=1.;}}
  if(md>=0.){alb=mix(tr,au,gd)*md*(.75+.5*bnd(vn(vec2(hx,y)*13.),3.));N=normalize(mix(nn,N,.3));}}
 vec3 c;if(tp>.5){float edge=1.-smoothstep(.35,.95,textureLod(uOcc,w.xz/64.,1.).r);vec3 E=max(max(lm(w.xz+vec2(.8,0)),lm(w.xz-vec2(.8,0))),max(lm(w.xz+vec2(0,.8)),lm(w.xz-vec2(0,.8))));c=alb*(E*.20*edge+uAmb*(.25+edge*1.2))*(.4+.8*max(dot(N,normalize(vec3(.2,.8,.4))),0.));
  // filo claro donde el muro se asoma a la sala
  ivec2 ce=ivec2(floor(w.xz));vec2 f=fract(w.xz);float dd=9.;if(texelFetch(uOcc,ce+ivec2(1,0),0).r<.9)dd=min(dd,1.-f.x);if(texelFetch(uOcc,ce-ivec2(1,0),0).r<.9)dd=min(dd,f.x);if(texelFetch(uOcc,ce+ivec2(0,1),0).r<.9)dd=min(dd,1.-f.y);if(texelFetch(uOcc,ce-ivec2(0,1),0).r<.9)dd=min(dd,f.y);
  if(dd<.09)c=tr*(E*.95+uAmb*3.);else if(dd<.15)c*=.25;else if(dd<.24)c=tr*.5*(E*.7+uAmb*2.);}
 else{float ao=mix(.30,1.,smoothstep(0.,.7,w.y))*mix(1.,.72,smoothstep(1.2,1.9,w.y));float df=.25+1.*max(dot(N,D),0.);float hz=mix(1.15,.62,smoothstep(.2,2.,w.y));vec3 Hh=normalize(D+V);c=alb*(L*df*hz+uAmb*2.)*ao+au*gd*L*.35+L*pow(max(dot(N,Hh),0.),26.)*.22*ao;}
 vec3 ec=uB==2?vec3(1.3,.24,.03):vec3(.8,.5,.2);c+=ec*a.a*(tp>.5?.12:.5)*(.7+.3*sin(uT*1.2+w.x+w.z));
 o=vec4(c,1.);gb=vec4(N.x*.5+.5,N.y*.5+.5,.25,1.);}`,
    ],

    mesh: [
      `in vec3 p,n;in vec4 c;in vec2 bt;in vec3 pv;in vec4 i0,i1,i2,i3;uniform mat4 uVP;uniform float uT;uniform vec2 uPx;flat out float sid;out vec3 w,nn,vc;out float em,hgt;flat out vec4 fx;flat out vec3 tint;out float tw;out vec3 lp;
void rx(inout vec3 q,float a){float s=sin(a),k=cos(a);q=vec3(q.x,k*q.y-s*q.z,s*q.y+k*q.z);}
void ry(inout vec3 q,float a){float s=sin(a),k=cos(a);q=vec3(k*q.x+s*q.z,q.y,-s*q.x+k*q.z);}
void rz(inout vec3 q,float a){float s=sin(a),k=cos(a);q=vec3(k*q.x-s*q.y,s*q.x+k*q.y,q.z);}
void main(){vec3 q=p,m=n;float ph=floor(i1.y/.7854+.5)*.7854,at=floor(i1.z*4.+.5)*.25,an=floor(i1.x/.3927+.5)*.3927;int b=int(bt.x+.5);float s=sin(ph);
 if(b>0){q-=pv;float a=0.;
  if(b==1)a=s*.75;else if(b==2)a=-s*.75;else if(b==3)a=-s*.55-at*.9;else if(b==4)a=s*.38-at*2.3;else if(b==5)a=sin(ph*.5)*.07+at*.18;else if(b==7)a=-at*1.9;
  if(b==6){float k=clamp(pv.y-p.y,0.,2.);q.z+=(-.10-abs(s)*.10+sin(uT*2.6+p.y*4.+p.x*3.)*.07)*k*(pv.z<0.?1.6:.5);q.x+=sin(uT*2.1+p.y*3.)*.05*k;}
  else if(b==8){float g=ph*1.4+pv.x*9.+pv.z*5.;float sd=sign(pv.x);ry(q,sin(g)*.32);ry(m,sin(g)*.32);rz(q,max(cos(g),0.)*.30*sd);q.y+=0.;}
  else if(b==9){float g=uT*1.1+pv.y*3.;ry(q,g);ry(m,g);q.y+=sin(uT*2.+pv.x*5.)*.05;}
  else if(b==10){float g=sin(uT*3.+pv.x*4.)*.10+1.;q*=g;}
  else{rx(q,a);rx(m,a);}
  q+=pv;}
 if(b!=1&&b!=2&&b!=8)q.y+=abs(s)*.035;
 rx(q,i3.z);rx(m,i3.z);if(i3.y>0.&&i3.z>1.)q.y+=.12;
 ry(q,an);ry(m,an);w=q*i0.w+vec3(floor(i0.x/uPx.x+.5)*uPx.x,i0.y,floor(i0.z/uPx.y+.5)*uPx.y);sid=.5+.49*fract(sin(dot(i0.xz,vec2(12.9898,78.233)))*43758.5453);nn=m;vc=c.rgb;em=c.a;hgt=q.y;tint=i2.rgb;tw=bt.y;fx=vec4(i1.w,i2.w,i3.x,i3.y);lp=p;gl_Position=uVP*vec4(w,1);}`,
      `in vec3 w,nn,vc,lp;in float em,hgt,tw;flat in vec4 fx;flat in vec3 tint;flat in float sid;uniform float uEm;layout(location=0)out vec4 o;layout(location=1)out vec4 gb;${LIT}${NOISE}
void main(){float dz=fx.w;float nz=0.;if(dz>0.){nz=fbm(lp.xy*7.+lp.z*5.);if(nz<dz*.95)discard;}
 vec3 N=normalize(nn),V=normalize(uEye-w);float gr=fbm(lp.xy*11.+lp.zx*8.),g2=vn(lp.xy*34.+lp.z*21.);vec3 alb=mix(vc,vc*tint*1.55,tw);
 // tonos planos: sombra fría, medio, luz cálida y brillo; nada de grano, que en píxel solo ensucia
 float au=step(.34,vc.r)*step(vc.b*2.,vc.r)*step(tw,.5)*step(em,.05),fe=step(.26,vc.r)*step(vc.r,.80)*step(abs(vc.r-vc.b),.06)*step(tw,.5)*step(em,.05);
 alb=mix(vec3(lum(alb)),alb,1.08)*vec3(1.03,.98,.92);alb*=.88+.24*step(.52,gr)*(1.-au);
 vec3 L=lm(w.xz);float ll=lum(L);L=mix(vec3(ll),L,.62)*min(1.,.80/max(ll,.01));ll=min(ll,.80);vec3 D=ldir(w.xz,.75);
 vec3 key=normalize(vec3(uP.x-w.x,1.7,uP.z-w.z+.6));float hero=smoothstep(.6,.2,length(uP.xz-w.xz));if(tw>.5&&hero>.5&&em<.05){vec2 bq=vec2(atan(lp.x,lp.z)*1.9,lp.y*5.2);bq.x+=.5*mod(floor(bq.y),2.);vec2 z=abs(fract(bq)-.5);alb=mix(alb,alb*1.55+vec3(.05,.03,.0),step(z.x+z.y,.24));}key=normalize(mix(key,vec3(-.55,.75,.6),hero));
 float df=mix(dot(N,D),dot(N,key),.55)*.62+.38+by4()*.05;float tn=df<.30?.18:df<.52?.44:df<.76?.82:1.24;
 // el oro y el acero no se sombrean: reflejan. Franja oscura en el horizonte y un golpe de luz encima
 float rf=dot(reflect(-V,N),normalize(vec3(-.35,.85,.35)));if(au>.5)tn=rf>.80?2.3:rf>.35?1.35:rf>-.05?.42:.85;else if(fe>.5)tn=rf>.84?1.9:rf>.40?1.05:rf>.0?.34:.62;
 float fr=pow(1.-max(dot(N,V),0.),2.8);vec3 Hh=normalize(key+V);float sp=step(.955,dot(N,Hh));
 float gao=mix(.45,1.,smoothstep(-.05,.6,hgt));
 vec3 hue=mix(vec3(.60,.74,1.46),vec3(1.14,1.,.80),smoothstep(.2,.8,tn));
 vec3 c=alb*(L*tn*1.12*hue+uAmb*(2.4+N.y)+vec3(.030,.034,.048)*(.5+tn))*gao+(alb*.8+.12)*L*sp*.55+uRim*step(.42,fr)*step(-.2,N.y)*(.05+ll*.46)*(1.+.6*(1.-hero));
 vec3 glow=mix(vc,tint,step(.5,tw));c+=glow*em*uEm*(2.0+.5*sin(uT*5.+w.x*3.));c+=alb*fx.y*.7+tint*fx.y*fr*2.2;
 if(fx.z>1.5){float sm=fbm(w.xy*3.+vec2(0,-uT*1.6));c=vec3(.004,.005,.009)+vec3(.20,.30,.52)*pow(fr,.8)*(.35+.9*sm)+em*vec3(1.7,2.0,2.6)*step(.3,em);}
 else if(fx.z>0.){vec3 ic=vec3(.42,.66,.85);c=mix(c,ic*(L*.6+.05)+ic*fr*.7+smoothstep(.62,.7,gr)*.25,fx.z*.72);}
 c=c*(1.+fx.x*.6)+vec3(.13,.09,.06)*fx.x;
 if(dz>0.)c+=vec3(2.6,.6,.10)*smoothstep(.07,.0,nz-dz*.95)*step(.02,dz);
 o=vec4(c,1.);gb=vec4(normalize(nn).x*.5+.5,normalize(nn).y*.5+.5,sid,1.);}`,
    ],

    ground: [
      `in vec2 p;in vec4 a,b,c;uniform mat4 uVP;uniform vec3 uP;out vec2 u;flat out vec4 C;flat out vec2 K;out vec3 w;void main(){vec2 q=p*a.zw;float r=b.x;vec2 ce=a.xy;if(b.y<.5&&a.z==a.w){vec2 d=ce-uP.xz;float l=length(d);if(l>.05){float st=min(l*.16,.75);q.x*=1.+st;r=atan(d.y,d.x);ce+=d/l*a.z*st*.9;}}float s=sin(r),k=cos(r);q=vec2(k*q.x-s*q.y,s*q.x+k*q.y);u=p;C=c;K=b.yz;w=vec3(ce.x+q.x,.02,ce.y+q.y);gl_Position=uVP*vec4(w,1);}`,
      `in vec2 u;in vec3 w;flat in vec4 C;flat in vec2 K;out vec4 o;uniform int uB;${LIT}${NOISE}${GLASS}
float ring(float r,float c,float s){return smoothstep(s,0.,abs(r-c));}
void main(){int k=int(K.x+.5);float t=K.y,r=length(u),a=atan(u.y,u.x);vec3 c=vec3(0);float al=0.;
 if(k==0){al=smoothstep(1.,.15,r)*C.a;}
 else if(k==3){float n=fbm(w.xz*3.5)+fbm(u*2.+C.r*9.)*.6;float m=smoothstep(.95,.80,r+n*.62);float dr=smoothstep(.72,.78,vn(w.xz*7.))*smoothstep(1.,.8,r);m=max(m,dr*.8);vec3 D=ldir(w.xz,.6);vec3 V=normalize(uEye-w);vec3 N=normalize(vec3((vn(w.xz*6.)-.5)*.6,1.,(vn(w.zx*6.)-.5)*.6));c=(C.rgb*(lm(w.xz)*(1.-.8*shd(w.xz))*.42+uAmb)+lm(w.xz)*pow(max(dot(N,normalize(D+V)),0.),50.)*.22)*m*C.a;al=m*C.a*.88;}
 else if(k==14){vec2 q=u;float bx=max(abs(q.x)-.93,abs(q.y)-.96);if(bx>0.)discard;float b2=max(abs(q.x)-.76,abs(q.y)-.86);float ln=smoothstep(.035,.0,abs(b2));float cx=max(abs(q.x)-.05,abs(q.y+.30)-.42),cy=max(abs(q.x)-.27,abs(q.y+.42)-.045);float cr=smoothstep(.02,-.01,min(cx,cy));float sk=length((q-vec2(0,.34))*vec2(1.9,1.15));float ey=smoothstep(.1,.05,length((vec2(abs(q.x),q.y)-vec2(.085,.34))*vec2(2.,1.2)));float sd=smoothstep(.34,.28,sk)*(1.-ey);float tx=step(.52,q.y)*step(q.y,.78)*step(abs(q.x),.55)*step(.45,fract(q.y*15.))*step(.35,vn(vec2(q.x*22.,floor(q.y*15.)*7.+C.r*9.)));float rel=max(max(ln,cr),max(sd,tx*.6));float ck=smoothstep(.035,.0,abs(vn(q*2.2+C.r*30.)-.5))*.8;float g=fbm(w.xz*3.)*.6+vn(w.xz*17.)*.25;vec3 N=normalize(vec3((g-.4)*.6-rel*q.x*.4,1.,(g-.4)*.5+rel*.45));vec3 L=lm(w.xz)*(1.-.86*shd(w.xz));vec3 al2=vec3(.115,.108,.098)*(.5+g*1.3)*(1.+rel*.75)*(1.-ck*.75)*smoothstep(0.,-.045,bx);c=al2*(L*(.15+1.1*max(dot(N,ldir(w.xz,.6)),0.))+uAmb*1.6);al=1.;}
 else if(k==15){if(r<1.){vec4 g=glass(u);float ed=smoothstep(1.,.7,r);c=g.rgb*g.a*C.rgb*(.30+.10*sin(uT*.7))*(.65+.7*bnd(fbm(w.xz*1.7),4.))+C.rgb*ed*.012;}}
 else if(k==16){vec2 hs=vec2(.95,1.5);float ex=(1.-abs(u.x))*hs.x,ey=(1.-abs(u.y))*hs.y;float e=min(ex,ey);vec2 q=u*hs;
  vec3 rd=vec3(.30,.022,.026),dk=vec3(.115,.010,.018),au=vec3(.55,.34,.10);vec2 m=vec2(q.x/.42,q.y/.5);m.x+=.5*mod(floor(m.y),2.);vec2 f=fract(m)-.5;float fl=length(f*vec2(1.,1.15)),fa=atan(f.y,f.x);float pt=step(fl,.17+.14*abs(cos(fa*2.)))*(1.-step(fl,.07))+step(abs(abs(f.x)+abs(f.y)-.5),.035);
  c=mix(rd,rd*1.75,pt);if(e<.24)c=dk;if(e<.21&&e>.17)c=au;if(e<.17)c=mix(dk,au*.75,step(length(vec2(fract((ex<ey?q.y:q.x)*5.)-.5,(e-.115)*5.)),.26));if(e<.06)c=au;
  float fg=step(ey,.05);if(fg>.5){c=au*.8;if(fract(w.x*9.)<.45)discard;}
  float wn=fbm(w.xz*1.6+4.);if(wn>.70&&fbm(w.xz*7.)>.42)discard;c*=mix(1.,.45,smoothstep(.50,.72,wn))*(.8+.4*bnd(vn(w.xz*9.),2.));
  vec3 L=band(lm(w.xz)*(1.-.86*shd(w.xz)));c=c*(L*1.05+uAmb*2.);al=1.;}
 else if(k==17){if(r>1.)discard;float sg=a*16./6.28318;float st=abs(fract(sg)-.5)*2.;float sun=step(r,.36+.34*(1.-st));float ha=step(.5,fract(sg));vec3 A=uB==1?vec3(.20,.24,.27):uB==4?vec3(.17,.13,.24):vec3(.24,.13,.09),Bb=vec3(.42,.36,.27),au=vec3(.62,.40,.12);
  c=mix(A*.55,mix(Bb,A,ha),sun);if(r<.27)c=mix(A*.6,Bb,step(.5,fract(a*8./6.28318+.25*step(.16,r))));if(abs(r-.29)<.022||abs(r-.80)<.018||abs(r-.965)<.03)c=au;if(r>.82&&r<.935)c=mix(A*.5,Bb,step(.5,fract(a*32./6.28318)));if(r<.06)c=au;
  float ck=step(abs(vn(w.xz*1.7+C.r*9.)-.5),.022);c*=1.-ck*.7;float wn=fbm(w.xz*1.3+C.r*7.);al=step(wn,.66);c*=.7+.5*bnd(vn(w.xz*11.),2.);vec3 L=band(lm(w.xz)*(1.-.86*shd(w.xz)));float sp=pow(max(dot(normalize(vec3(0,1,0)),normalize(ldir(w.xz,.62)+normalize(uEye-w))),0.),30.);c=(c*.75*(L+uAmb*1.8)+L*bnd(sp,4.)*.12)*al;}
 else if(k==4){float n=fbm(u*3.+w.xz);float m=smoothstep(1.,.2,r+n*.4);al=m*.8*C.a;c=vec3(1.6,.4,.06)*smoothstep(.62,.72,fbm(w.xz*5.))*m*max(0.,1.-t*.6)*1.6;}
 else if(k==5){vec2 q=w.xz*1.9,qi=floor(q),qf=fract(q);float d1=9.,d2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),z=g+h22(qi+g)-qf;float d=dot(z,z);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}float e=smoothstep(.02,.16,sqrt(d2)-sqrt(d1));float m=smoothstep(1.,.82,r+vn(w.xz*5.)*.22);c=C.rgb*(.05+.34*(1.-e)+ring(r,.85,.1)*.5)*m*C.a*(.18+lum(lm(w.xz))*.75);al=m*C.a*.55;}
 else if(k==1){float e=ring(r,.965,.035);float f=smoothstep(t+.02,t-.02,r)*.30+ring(r,t,.05)*.7;float s=.5+.5*sin(a*12.+uT*4.);c=C.rgb*(e*1.8+f*(.6+.4*fbm(u*4.+uT))+ring(r,.86,.02)*s)*step(r,1.);al=.22*step(r,1.);}
 else if(k==2){float q=sqrt(t),e=floor(C.a+.5),R=q*.9,wd=.13*(1.-t)+.015,m;
  if(e==1.){float n=fbm(vec2(cos(a),sin(a))*2.6+vec2(0.,-t*3.));float rr=r+(n-.5)*.34;m=ring(rr,R,wd*1.5)+smoothstep(.55,.75,n)*ring(rr,R*.8,.16)*.8;}
  else if(e==2.){float h=mod(a+.5236,1.0472)-.5236;float rr=r*cos(h)*1.08;float sp=pow(1.-abs(h)/.5236,6.)*.16;m=ring(rr-sp*q,R,wd*.55)+ring(rr,R*.72,.018)*.8+step(abs(h),.03)*step(r,R)*(1.-t)*.6;}
  else if(e==3.){float s=floor(uT*24.);float z=vn(vec2(a*5.,s))*.6+vn(vec2(a*13.,s+9.))*.4;m=smoothstep(.035,.0,abs(r-R-(z-.5)*.26))*1.5+smoothstep(.022,.0,abs(r-R*.7-(z-.5)*.34))*step(.45,vn(vec2(a*3.,s+4.)));}
  else{float ch=step(.34,vn(vec2(a*6.,floor(r*9.))));m=ring(r,R,wd)*(.45+.55*ch)+ring(r,R*.66,.03)*.55+ring(r,R*.4,.02)*.3;}
  c=C.rgb*(m+smoothstep(q,q-.5,r)*step(r,q)*.10)*(1.-t)*1.15;}
 else if(k==6){float n=fbm(vec2(u.x*3.,w.x+w.z));float l=abs(u.y+(n-.5)*.8);float m=smoothstep(.16*(1.-abs(u.x)),0.,l)*step(abs(u.x),1.);float m2=smoothstep(.10,0.,abs(u.y*.8+u.x*.5+(n-.5)*.9))*smoothstep(1.,.5,r);m=max(m,m2);c=(C.rgb*.6+vec3(1.,.35,.1))*m*C.a*C.a*.42;al=m*min(C.a*2.,1.)*.95;}
 else if(k==7){float s=fbm(vec2(a*1.6+r*5.-uT*1.1,r*3.-uT*.5));float m=smoothstep(1.,.3,r);c=C.rgb*(m*s*.55+ring(r,.93,.03)*.9+ring(r,.78,.015)*step(.3,fract(a*3.82+uT*.2)));al=m*.25;}
 else if(k==8){float n=fbm(w.xz*3.+vec2(0,uT*2.));float m=smoothstep(1.,.2,r+(1.-n)*.6);c=C.rgb*m*(1.+n)*1.3;}
 else if(k==9){float aa=abs(a);float sp=1.45;float m=smoothstep(sp,.2,aa);if(C.a!=0.){float av=a*C.a,fr=mix(-sp,sp+.5,min(t*2.4,1.));m*=smoothstep(fr+.04,fr-.10,av)*smoothstep(fr-2.3,fr-.3,av);}float cr=smoothstep(.55+.35*(aa/sp),.93,r)*smoothstep(1.,.95,r);c=C.rgb*m*cr*(1.-t)*2.4+vec3(1.)*m*smoothstep(.90,.95,r)*smoothstep(.99,.96,r)*(1.-t);}
 else if(k==10){float m=ring(r,.95,.025)+ring(r,.72,.02);float tk=step(.72,r)*step(r,.95)*step(.80,fract(a*2.546));float st=ring(r*cos(mod(a,1.2566)-.6283),.40,.022)*step(r,.72);c=C.rgb*(m+tk*.7+st)*.9;}
 else if(k==11){float m=ring(r,.86,.05)*(.55+.45*step(.18,fract(a*1.273+uT*.15)))+smoothstep(.9,.2,r)*.05;c=C.rgb*m*.42;}
 else if(k==13){float q=fract(u.x*3.-abs(u.y)*.6-t*3.);float m=smoothstep(1.,.86,abs(u.y));c=C.rgb*m*(.20+.6*smoothstep(.55,1.,q)+smoothstep(.80,.95,abs(u.y))*.8);al=.15*m;}
 if(al<.004&&dot(c,c)<.00002)discard;o=vec4(c,al);}`,
    ],

    fx: [
      `in vec2 p;in vec4 a,b,c,d;uniform mat4 uVP;uniform vec3 uEye,uR,uU;out vec2 u;out vec3 w;flat out vec4 C;flat out vec2 K;void main(){u=p;C=c;K=vec2(b.w,d.x);vec3 q=a.xyz;int k=int(b.w+.5);if(k==1||k==2||k==6){float t=p.y*.5+.5;vec3 dr=b.xyz;vec3 s=normalize(cross(dr,uEye-q)+1e-5);float wd=a.w*(k==1?1.:k==6?1.6:2.6);w=q+dr*(k==2?mix(-.04,1.04,t):t)+s*p.x*wd;}else if(k==11)w=q+vec3(p.x,p.y,0.)*a.w;else if(k==12)w=q+b.xyz*(p.y*.5+.5)+vec3(p.x*a.w*(1.+.35*(p.y*.5+.5)),0.,0.);else if(k==8)w=q+vec3(p.x*.98,p.y*1.12,0.)*a.w;else w=q+(uR*p.x+uU*p.y)*a.w;gl_Position=uVP*vec4(w,1);}`,
      `in vec2 u;in vec3 w;flat in vec4 C;flat in vec2 K;out vec4 o;uniform int uB;${LIT}${NOISE}${GLASS}
void main(){int k=int(K.x+.5);float t=K.y,r=length(u);vec3 c=vec3(0);float al=0.;
 if(k==0){float g=max(0.,1.-r);g=clamp(floor(g*6.+by4()*.9+.35)/6.,0.,1.);c=C.rgb*g*g*(1.+2.*g*g);}
 else if(k==1){float e=1.-abs(u.x);float l=u.y*.5+.5;c=C.rgb*e*e*l*2.2;}
 else if(k==2){float x=abs(u.x);c=C.rgb*(exp(-x*x*9.)*.55)+vec3(1.)*C.b*smoothstep(.16,.03,x)*.95;}
 else if(k==3){float n=fbm(u*1.6+t);float m=smoothstep(1.,.15,r+n*.5);al=m*C.a;c=(lm(w.xz)*.12+C.rgb*.6)*al;}
 else if(k==4){// llama dibujada: lenguas que suben a saltos, con núcleo claro y borde encendido
  float mc=max(C.r,max(C.g,C.b));vec3 H=mc*pow(C.rgb/max(mc,.001),vec3(1.45));float T=floor(uT*12.)/12.;vec2 q=u;q.y+=.35;q.x+=sin(q.y*3.4-T*7.+t*5.)*.16*max(q.y,0.);float n=fbm(vec2(q.x*2.6+t*3.7,q.y*1.7-T*2.6-t));float m=1.-length(vec2(q.x*(1.35+max(q.y,0.)*1.1),q.y*(q.y<0.?1.6:.78)))-(n-.42)*1.05;
  float lv=m>.62?3.:m>.36?2.:m>.12?1.:0.;if(lv<.5)discard;c=lv>2.5?mix(H,vec3(mc),.55)*1.25:lv>1.5?H*1.15:H*(H.b>H.r?vec3(.30,.42,.75):vec3(.75,.34,.22));al=clamp(mc*1.5,0.,1.)*.95;}
 else if(k==5){vec2 q=mat2(cos(t),sin(t),-sin(t),cos(t))*u;float m=step(max(abs(q.x)*1.3,abs(q.y+q.x*.4)),.72);if(m<.5||C.a<.05)discard;float li=.55+.5*q.y;c=C.rgb*(lm(w.xz)*1.25+uAmb*2.+max(C.b-.75,0.)*1.5)*li;al=1.;c*=min(C.a*1.5,1.);}
 else if(k==6){float x=1.-abs(u.x),y=u.y*.5+.5;float n=.6+.4*vn(vec2(u.x*2.,w.y*2.-uT*2.));c=C.rgb*(pow(x,3.)*.7+smoothstep(.75,1.,x)*.9)*pow(1.-y,1.4)*n*1.5;}
 else if(k==8){float q=length(u*vec2(1.15,.86));float a=atan(u.y,u.x);float s=fbm(vec2(a*1.3+q*4.-uT*.7,q*4.-uT*.9));float m=smoothstep(.98,.72,q);c=C.rgb*m*(s*s*1.5+.05)+vec3(.8,.92,1.)*m*smoothstep(.60,.8,s)*.45+C.rgb*smoothstep(.12,0.,abs(q-.86))*.7;al=m*.85;}
 else if(k==11){if(r>1.)discard;vec4 g=glass(u*.93);float fl=.85+.15*bnd(fbm(u*3.+vec2(uT*.05,0.)),3.);c=g.rgb*g.a*C.rgb*1.15*fl+g.rgb*g.a*pow(max(0.,1.-r),2.)*.5;al=1.;if(r>.915){vec3 L=lm(w.xz+vec2(0,.5));float st=step(.5,fract(atan(u.y,u.x)*2.5465));c=vec3(.50,.32,.10)*(L*(.6+.5*u.y+.35*st)+.03);}}
 else if(k==12){float x=abs(u.x),y=u.y*.5+.5;float ra=.55+.45*step(.42,vn(vec2(u.x*5.+3.,uT*.12)));float m=(1.-x)*(1.-y*.75)*ra;float q=floor(m*5.+.5+by4())/5.;c=C.rgb*max(q,0.)*.085;}
 else if(k==13){// nimbo: un rayo por vela encendida, como en las coronas de los santos
  float an=atan(u.x,u.y)/2.42,lit=C.a,full=step(14.5,lit);vec3 au=C.rgb*(1.+full*(.25+.15*sin(uT*5.)));
  if(abs(r-.43)<.045){float s=step(.5,fract(an*12.));c=au*(.55+.45*s)*step(.5,lit);al=step(.5,lit);}
  else if(abs(r-.33)<.022){c=au*.5*step(.5,lit);al=step(.5,lit)*.8;}
  else if(abs(an)<1.&&r>.50){float s=(an*.5+.5)*15.,id=floor(s),f=abs(fract(s)-.5)*2.,ln=mod(id,2.)<.5?.98:.76;if(id+.5<lit&&r<ln&&f<mix(.80,.16,(r-.50)/(ln-.50))){c=au*(r<.60?1.25:.85)*(f<.35?1.25:.75);al=1.;}}
  c+=C.rgb*max(0.,1.-r)*.10*min(lit/6.,1.);}
 else if(k==10){float g=step(r,1.);c=lm(w.xz)*vec3(1.,.92,.8)*g*C.a*C.a*.30;}
 else if(k==9){float m=smoothstep(1.,.9,r);float n=fbm(u*3.+vec2(t*2.,-t*3.));float e=smoothstep(.06,.0,abs(n-.48));float f=pow(clamp(r,0.,1.),3.);c=C.rgb*m*(.08+f*.95+n*.18)+vec3(.9)*e*m*.8;al=m*.35;}
 if(al<.004&&dot(c,c)<.00002)discard;o=vec4(c,al);}`,
    ],

    mist: [
      `in vec2 p;uniform mat4 uVP;uniform vec3 uFoc;uniform float uY;out vec3 w;void main(){w=vec3(uFoc.x+p.x*17.,uY,uFoc.z+p.y*15.);gl_Position=uVP*vec4(w,1);}`,
      `in vec3 w;uniform vec3 uFog;uniform float uY;out vec4 o;${LIT}${NOISE}
void main(){float n=fbm(w.xz*.42+vec2(uT*.07,-uT*.05)+uY*3.)*fbm(w.xz*.95-vec2(uT*.09,uT*.03)+uY);n=smoothstep(.13,.52,n);float hz=vn(vec2(w.x*.62+w.z*.36+uY*.5+uT*.02,7.))*.7+vn(vec2(w.x*1.7+w.z*.98-uT*.03,3.))*.3;n=n*.75+.35*n*step(.5,hz)+smoothstep(.52,.80,hz)*.62;vec3 L=lm(w.xz);o=vec4((uFog*(L*.60+.012)+uFog*uFog*.01)*n*.60,n*.06);}`,
    ],

    down: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uS;uniform vec2 uTx;uniform float uFirst;out vec4 o;vec3 s(vec2 d){vec3 c=texture(uS,v+d*uTx).rgb;return uFirst>.5?min(c,vec3(12.)):c;}
void main(){vec3 c=s(vec2(0))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.7,l);}o=vec4(c,1);}`,
    ],
    up: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uS;uniform vec2 uTx;out vec4 o;void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float k=(x==0?2.:1.)*(y==0?2.:1.);c+=texture(uS,v+vec2(x,y)*uTx).rgb*k;}o=vec4(c/16.,1);}`,
    ],
    comp: [
      `in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,
      `in vec2 v;uniform sampler2D uS,uBl,uG,uLut;uniform vec3 uGr,uTn;uniform vec2 uRes;uniform float uT,uHurt,uLow,uFade,uDes,uBri,uDk;uniform int uWn;uniform vec4 uWv[8];uniform vec2 uWe[8];out vec4 o;${DITH}${NOISE}
// cada onda empuja los píxeles enteros hacia fuera; el elemento decide el dibujo del frente
vec2 wave(vec2 p){vec2 s=vec2(0);for(int i=0;i<uWn;i++){vec4 w=uWv[i];vec2 d=(p-w.xy)*vec2(1.,uWe[i].y);float l=length(d);if(l<1.||l>w.z*1.5+12.)continue;float a=atan(d.y,d.x),e=uWe[i].x;
 if(e==1.)l+=(vn(vec2(a*3.,uT*9.))-.5)*w.z*.34;else if(e==2.)l*=cos(mod(a+.5236,1.0472)-.5236)*1.07;else if(e==3.)l+=(vn(vec2(a*9.,floor(uT*24.)))-.5)*w.z*.42;
 float k=(l-w.z)/(w.z*.16+3.);s+=normalize(d)*exp(-k*k)*w.w*(e==0.?cos(k*2.4):1.);}return s;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ivec2 mx=ivec2(uRes)-1,q=clamp(ivec2(gl_FragCoord.xy-wave(gl_FragCoord.xy)),ivec2(0),mx);vec3 c=min(texelFetch(uS,q,0).rgb,vec3(30.));
 // contorno de sprite: negro por fuera, aristas marcadas por dentro
 vec4 g=texelFetch(uG,q,0);float me=step(.45,g.b),lum=dot(c,vec3(.3,.59,.11));float edge=0.,top=0.;vec2 nd=vec2(0);
 for(int i=0;i<4;i++){ivec2 d=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1);vec4 h=texelFetch(uG,clamp(q+d,ivec2(0),mx),0);float hm=step(.45,h.b);if(hm>.5&&me<.5)edge=1.;else if(hm>.5&&me>.5&&abs(h.b-g.b)>.004&&g.b<h.b)edge=max(edge,.8);else if(me>.5&&abs(h.b-g.b)<=.004&&i==2)nd=g.rg-h.rg;if(me>.5&&hm<.5&&i==2)top=1.;}
 c*=mix(1.,mix(.10,1.,smoothstep(.7,2.2,lum)),edge);
 if(me>.5){float k=nd.y;c*=1.+clamp(k*1.6,-.45,.55)*step(.10,abs(k));}
 c*=1.+top*.55;c+=vec3(.012,.013,.018)*top;c+=texture(uBl,v).rgb*.24;
 // pan de oro: un píxel muy claro chispea en cruz un instante
 {float T=floor(uT*7.);for(int i=0;i<9;i++){int k=(i+1)/2;ivec2 d=i==0?ivec2(0):((i&1)==1?ivec2(k<3?k:k-2,0):ivec2(0,k<3?k:k-2))*(i>4?-1:1);ivec2 z=clamp(q+d,ivec2(0),mx);if(h21(vec2(z)+T*17.)<.9965)continue;vec3 s=min(texelFetch(uS,z,0).rgb,vec3(4.));float m=dot(s,vec3(.3,.59,.11));if(m>.62&&s.r>s.b*1.5)c+=vec3(1.5,1.2,.75)*(i==0?1.6:abs(d.x+d.y)==1?.9:.35);}}
 c*=uGr*uBri;
 // el brillo se comprime sin perder el tono: el fuego sigue naranja y solo el corazón llega a blanco
 float hm=max(c.r,max(c.g,c.b));if(hm>.9){vec3 hc=c*(.9+(hm-.9)/(1.+(hm-.9)*.75))/hm;c=mix(hc,c,smoothstep(4.,11.,hm));}
 c=aces(c);c=pow(c,vec3(.4545));c=mix(c,c*c*(3.-2.*c),.50);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.30-uDes*1.15);c*=mix(uTn,vec3(1.05,1.,.92),smoothstep(.02,.36,l));
 c=mix(c,vec3(l*.62,l*.78,l*1.15)+vec3(.004,.008,.022),uDk*.62*(1.-smoothstep(.45,.8,l)));
 vec2 dc=v-.5;float r=dot(dc,dc);c*=1.-smoothstep(.10,.55,r)*mix(.78,.95,uDk);c=mix(c,vec3(.42,.0,.02)*(.35+l),smoothstep(.06,.42,r)*(uHurt*.7+uLow*(.32+.14*sin(uT*5.))));
 c*=uFade;
 // paleta fija con tramado ordenado
 c=clamp(c+by4()*mix(.022,.050,smoothstep(.02,.3,l)),0.,1.);ivec3 k=ivec3(c*31.+.5);o=vec4(texelFetch(uLut,ivec2(k.b*32+k.r,k.g),0).rgb,1);}`,
    ],
  };

  function prog(k) {
    const [v, f] = SRC[k],
      p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, HEAD + s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(k + ' ' + (t === gl.VERTEX_SHADER ? 'VS ' : 'FS ') + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    const L = { p: 0, n: 1, c: 2, bt: 3, pv: 4, i0: 5, i1: 6, i2: 7, i3: 8 };
    for (const a in L) gl.bindAttribLocation(p, L[a], a);
    if (k === 'light' || k === 'rcemit' || k === 'ground' || k === 'fx') {
      gl.bindAttribLocation(p, 5, 'a');
      gl.bindAttribLocation(p, 6, 'b');
      if (k === 'ground' || k === 'fx') gl.bindAttribLocation(p, 7, 'c');
      if (k === 'fx') gl.bindAttribLocation(p, 8, 'd');
    }
    if (k === 'wall') gl.bindAttribLocation(p, 2, 't');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(k + ' link ' + gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const q = gl.getActiveUniform(p, i);
      u[q.name] = gl.getUniformLocation(p, q.name);
    }
    return { p, u };
  }
  const T = (w, h, o = {}) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, o.lv || 1, o.f || gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.lv ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wr = o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    return t;
  };
  const FB = (...ts) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (ts.length > 1) gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  };
  function use(k, extra) {
    const q = P[k];
    gl.useProgram(q.p);
    const u = q.u,
      s = (n, f, ...a) => {
        if (u[n]) gl[f](u[n], ...a);
      };
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp);
    s('uLMR', 'uniform4f', lmo[0], lmo[1], 1 / LM, 0);
    s('uEye', 'uniform3fv', eye);
    const b = BIO[Math.max(0, biome)];
    s('uAmb', 'uniform3fv', [b.amb[0] + 0.012 * dk, b.amb[1] + 0.018 * dk, b.amb[2] + 0.034 * dk]);
    s('uRim', 'uniform3fv', b.rim);
    s('uT', 'uniform1f', k === 'mesh' ? Math.floor(time * 10) / 10 : time);
    s('uPx', 'uniform2f', grid[0], grid[1]);
    s('uBo', 'uniform2i', bo[0], bo[1]);
    s('uEm', 'uniform1f', 1);
    s('uP', 'uniform3fv', pl);
    s('uFoc', 'uniform3fv', pl);
    s('uB', 'uniform1i', biome);
    s('uFog', 'uniform3fv', b.fog);
    s('uR', 'uniform3fv', right);
    s('uU', 'uniform3fv', up);
    let n = 0;
    const tx = (name, t) => {
      if (u[name]) {
        gl.activeTexture(gl.TEXTURE0 + n);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(u[name], n++);
      }
    };
    tx('uLM', F.lm.t);
    tx('uOcc', occTex);
    tx('uSh', F.sh.t);
    if (extra) extra(s, tx);
    return q;
  }
  let dbgV = 0,
    dk = 0,
    ecl = 0,
    rcL = null,
    rcT = 0,
    lmo = [0, 0],
    time = 0,
    pl = [0, 0, 0];

  function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return false;
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('OES_texture_float_linear');
    // sombra: la misma malla animada, aplastada contra el suelo desde la altura de la antorcha
    SRC.shadow = [
      SRC.mesh[0]
        .replace('uniform float uT;', 'uniform float uT;uniform vec4 uLMR;uniform vec3 uP;')
        .replace(
          'gl_Position=uVP*vec4(w,1);}',
          'float hy=min(max(w.y,0.),1.42);vec2 g=uP.xz+(w.xz-uP.xz)*(1.95/(1.95-hy));gl_Position=vec4((g-uLMR.xy)*uLMR.z*2.-1.,0.,1.);}',
        ),
      'flat in vec4 fx;out vec4 o;void main(){if(fx.w>.35||fx.z>1.5)discard;o=vec4(1.);}',
    ];
    for (const k in SRC) P[k] = prog(k);
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    ibuf = gl.createBuffer();
    F.q = gl.createVertexArray();
    gl.bindVertexArray(F.q);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    F.i = gl.createVertexArray();
    gl.bindVertexArray(F.i);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 5; i < 9; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    const f = hdr ? gl.RGBA16F : gl.RGBA8;
    F.lm = { t: T(lmN, lmN, { f }) };
    F.lm.f = FB(F.lm.t);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      hdr = false;
      F.lm.t = T(lmN, lmN);
      F.lm.f = FB(F.lm.t);
    }
    F.lut = T(1024, 32);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 32, gl.RGBA, gl.UNSIGNED_BYTE, PAL.lut());
    if (hdr) {
      F.sc = T(RN, RN, { f, lv: 6 });
      F.scf = FB(F.sc);
      F.rc = [0, 1].map(() => {
        const t = T(RN, RN, { f });
        return { t, f: FB(t) };
      });
    }
    F.sh = { t: T(1024, 1024, { f: gl.R8 }) };
    F.sh.f = FB(F.sh.t);
    occTex = T(N, N, { f: gl.R8, lv: 7 });
    const st = 15 * 4;
    MODELS.build().forEach((g, i) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
      let o = 0;
      [3, 3, 4, 2, 3].forEach((n, k) => {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribPointer(k, n, gl.FLOAT, false, st, o * 4);
        o += n;
      });
      for (let k = 5; k < 9; k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribDivisor(k, 1);
      }
      meshes[i] = { vao, n: g.length / 15 };
    });
    gl.bindVertexArray(null);
    return true;
  }
  // n = píxeles físicos que ocupa cada píxel del juego. Sobra uno por lado para el desplazamiento fino.
  let ppu = 32,
    css = { w: 1, h: 1, n: 1, d: 1 };
  function resize(w, h, dpr, n) {
    const nw = Math.ceil((w * dpr) / n) + 2,
      nh = Math.ceil((h * dpr) / n) + 2;
    css = { w, h, n, d: dpr };
    cv.style.width = (nw * n) / dpr + 'px';
    cv.style.height = (nh * n) / dpr + 'px';
    if (nw === W && nh === H) return;
    W = nw;
    H = nh;
    // píxeles por casilla: entero y par, elegido para ver unas 9 casillas de alto en apaisado y 9 de ancho en vertical
    const pu = Math.max(16, Math.round(Math.max(W < H ? W / 8.9 : H / 9.8, W / 21, H / 19) / 2) * 2);
    if (pu !== ppu || !tex.fa) {
      ppu = pu;
      if (biome >= 0) bake(biome);
    }
    cv.width = W;
    cv.height = H;
    if (F.rt) {
      gl.deleteTexture(F.rt);
      gl.deleteTexture(F.gt);
      gl.deleteFramebuffer(F.rf);
      gl.deleteRenderbuffer(F.dp);
      gl.deleteTexture(F.rx);
      gl.deleteFramebuffer(F.rxf);
      gl.deleteRenderbuffer(F.rxd);
      F.bl.forEach((b) => {
        gl.deleteTexture(b.t);
        gl.deleteFramebuffer(b.f);
      });
    }
    const f = hdr ? gl.RGBA16F : gl.RGBA8;
    F.rt = T(W, H, { f });
    F.gt = T(W, H);
    F.rf = FB(F.rt, F.gt);
    F.rx = T(W, H, { f });
    F.rxf = FB(F.rx);
    F.rxd = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, F.rxd);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, F.rxd);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.rf);
    F.dp = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, F.dp);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, F.dp);
    F.bl = [];
    let a = W,
      b = H;
    for (let i = 0; i < 5; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      const t = T(a, b, { f });
      F.bl.push({ t, f: FB(t), w: a, h: b });
    }
  }
  function bake(b) {
    gl.bindVertexArray(F.q);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(P.bake.p);
    gl.uniform1i(P.bake.u.uB, b);
    // las baldosas se hornean a la densidad exacta de la pantalla: un téxel, un píxel, sin mezclar tamaños
    for (const k in tex) gl.deleteTexture(tex[k]);
    for (const f of [F.bf, F.bw]) if (f) gl.deleteFramebuffer(f);
    const size = { f: [8 * ppu, 8 * ppu * Math.sin(PIT)], w: [4 * ppu, 4 * ppu * Math.cos(PIT)] };
    for (const k of ['fa', 'fn', 'wa', 'wn']) {
      tex[k] = T(...size[k[0]].map(Math.round), { rep: true });
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    }
    F.bf = FB(tex.fa, tex.fn);
    F.bw = FB(tex.wa, tex.wn);
    for (const [f, w, z] of [
      [F.bf, 0, size.f.map(Math.round)],
      [F.bw, 1, size.w.map(Math.round)],
    ]) {
      gl.viewport(0, 0, ...z);
      gl.uniform2f(P.bake.u.uRs, ...z);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.uniform1f(P.bake.u.uWall, w);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  // geometría de muros a partir de la rejilla
  function retNear(at, x, y) {
    const c = x - (x % 11) + 5;
    if (biome === 3) return false;
    for (let i = -2; i <= 2; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(c + i, y + j) === 1)) return false;
    return true;
  }
  function setMap(wall, b) {
    if (b !== biome) {
      biome = b;
      bake(b);
    }
    const oc = new Uint8Array(N * N),
      at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 1 : wall[y * N + x]);
    for (let i = 0; i < N * N; i++) oc[i] = wall[i] === 1 ? 255 : wall[i] === 2 ? 130 : 0;
    gl.bindTexture(gl.TEXTURE_2D, occTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, oc);
    gl.generateMipmap(gl.TEXTURE_2D);
    const v = [],
      HT = 1.95;
    colsB = [];
    banB = [];
    nicB = [];
    chaB = [];
    nicL = [];
    staB = [];
    canB = [];
    slaB = [];
    retB = [];
    winB = [];
    const q = (a, b, c, d, n, t) => {
      for (const p of [a, b, c, a, c, d]) v.push(...p, ...n, t);
    };
    const face = (x0, z0, x1, z1, n) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 3; j++) {
          const f = i / 2,
            g = (i + 1) / 2,
            y0 = (HT * j) / 3,
            y1 = (HT * (j + 1)) / 3,
            X = (k) => x0 + (x1 - x0) * k,
            Z = (k) => z0 + (z1 - z0) * k;
          q([X(f), y0, Z(f)], [X(g), y0, Z(g)], [X(g), y1, Z(g)], [X(f), y1, Z(f)], n, 0);
        }
    };
    const hs = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const meds = [],
      win = (x, y) => {
        if (biome === 3 || at(x, y) !== 1 || x % 6 !== 2 || hs(x + 3, y * 7) > 0.62) return false;
        for (let i = -1; i <= 1; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(x + i, y + j) === 1)) return false;
        for (let i = -4; i <= 4; i++) if ((x + i) % 11 === 5 && retNear(at, x + i, y)) return false;
        return true;
      };
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const w = at(x, y);
        // vidriera: rosetón en el muro, haz de luz y su dibujo caído en el suelo
        if (win(x, y)) {
          const c = [
            [1, 0.92, 0.85],
            [0.8, 0.95, 1.1],
            [1.1, 0.85, 0.7],
            [1, 1, 1],
            [1, 0.9, 1.1],
          ][biome];
          winB.push(x + 0.5, 1.05, y + 1.05, 0.8, 0, 0, 0, 11, ...c, 1, 0, 0, 0, 0);
          winB.push(x + 0.5, 1.7, y + 1.08, 0.72, 0.35, -1.66, 2.5, 12, ...c, 1, 0, 0, 0, 0);
          slaB.push(x + 0.85, y + 3.15, 0.98, 1.3, 0, 15, 0, 0, ...c, 1);
          nicL.push(
            x + 0.8,
            y + 2.8,
            3.6,
            0,
            ...[
              [0.34, 0.2, 0.27],
              [0.18, 0.28, 0.42],
              [0.42, 0.18, 0.08],
              [0, 0, 0],
              [0.32, 0.2, 0.42],
            ][biome],
            0,
          );
        }
        // medallón de mármoles en las salas abiertas
        if (!w && biome !== 3 && x % 8 === 4 && y % 7 === 3 && hs(x, y + 5) < 0.6) {
          let ok = true;
          for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) if (at(x + i, y + j)) ok = false;
          if (ok) {
            meds.push([x, y]);
            slaB.unshift(x + 0.5, y + 0.5, 1.95, 1.95, 0, 17, 1, 0, hs(x, y), 0, 0, 1);
            const c = [
              [1, 0.78, 0.5],
              [0.6, 0.84, 1.2],
              [1.2, 0.5, 0.2],
              [0, 0, 0],
              [0.8, 0.6, 1.2],
            ][biome];
            winB.push(x - 0.7, 3.4, y - 1.3, 0.85, 1.2, -3.4, 1.9, 12, ...c.map((q) => q * 1.5), 1, 0, 0, 0, 0);
            nicL.push(x + 0.5, y + 0.6, 4.2, 0, ...c.map((q) => q * 0.42), 0);
          }
        }
        if (w === 2) {
          colsB.push(x + 0.5, 0, y + 0.5, 1, hs(x, y) * 6, 0, 0, 0, 0.9, 0.88, 0.86, 0, 0, 0, 0, 0);
          continue;
        }
        if (!w) {
          // lápidas en el suelo abierto y candelabros en los rincones
          const op = (r) => {
            for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (at(x + i, y + j)) return false;
            return true;
          };
          if (
            biome !== 2 &&
            x % 4 === 1 &&
            y % 5 === 2 &&
            hs(x + 9, y) < 0.42 &&
            op(1) &&
            !meds.some((m) => Math.abs(m[0] - x) < 4 && Math.abs(m[1] - y) < 4)
          )
            slaB.push(x + 0.5, y + 0.5, 0.62, 1.02, (hs(y, x) - 0.5) * 0.3 + (hs(x, y + 3) < 0.3 ? 1.5708 : 0), 14, 0, 0, hs(x, y), 0, 0, 1);
          if (at(x, y - 1) === 1 && (at(x - 1, y) === 1) !== (at(x + 1, y) === 1) && !at(x, y + 1) && hs(x, y * 3) < 0.6) {
            const sx = at(x - 1, y) === 1 ? -0.12 : 0.12;
            canB.push(x + 0.5 + sx, 0, y + 0.36, 1, hs(x, y) * 6, 0, 0, 0, 0.8, 0.78, 0.74, 0, 0, 0, 0, 0);
            nicL.push(x + 0.5 + sx, y + 0.5, 5.2, 0, 1.0, 0.56, 0.25, 0);
          }
          continue;
        }
        let near = false;
        for (let j = -2; j <= 2 && !near; j++)
          for (let i = -2; i <= 2; i++)
            if (at(x + i, y + j) !== 1) {
              near = true;
              break;
            }
        if (!near) continue;
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) {
            const a = x + i / 2,
              c = y + j / 2;
            q([a, HT, c], [a + 0.5, HT, c], [a + 0.5, HT, c + 0.5], [a, HT, c + 0.5], [0, 1, 0], 1);
          }
        if (at(x, y + 1) !== 1) {
          face(x, y + 1, x + 1, y + 1, [0, 0, 1]);
          // retablo dorado donde haya cinco muros seguidos y sala delante
          let run = x % 11 === 5 && biome !== 3;
          for (let i = -2; i <= 2 && run; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(x + i, y + j) === 1)) run = false;
          if (run) {
            slaB.push(x + 0.5, y + 2.95, 0.95, 1.5, 0, 16, 1, 0, 1, 1, 1, 1);
            retB.push(x + 0.5, 0, y + 1.04, 1, 0, 0, 0, 0, 0.8, 0.78, 0.74, 0, 0, 0, 0, 0);
            for (const [a, b] of [
              [-0.9, 2.6],
              [0.9, 2.6],
              [0, 4.2],
            ])
              nicL.push(x + 0.5 + a, y + 1.7, b, 0, 0.8, 0.46, 0.2, 0);
          }
          const by = (n) => x % 11 >= 5 - n && x % 11 <= 5 + n && retNear(at, x, y);
          // colgaduras, nichos con cráneos y cadenas en los muros que miran a cámara
          if (
            at(x - 1, y) === 1 &&
            at(x + 1, y) === 1 &&
            !at(x - 1, y + 1) &&
            !at(x + 1, y + 1) &&
            x % 3 === 1 &&
            !by(2) &&
            !win(x, y) &&
            !win(x + 1, y) &&
            !win(x - 1, y)
          ) {
            const k = hs(x, y),
              put = (b, c) => b.push(x + 0.5, 0, y + 1.03, 1, 0, hs(y, x) * 6, 0, 0, ...c, 0, 0, 0, 0, 0);
            if (k < 0.2)
              put(
                banB,
                [
                  [0.42, 0.07, 0.06],
                  [0.3, 0.3, 0.32],
                  [0.32, 0.1, 0.04],
                  [0.2, 0.19, 0.1],
                  [0.17, 0.12, 0.2],
                ][biome],
              );
            else if (k < 0.5) {
              put(nicB, [0.85, 0.82, 0.76]);
              nicL.push(x + 0.5, y + 1.35, 3.1, 0, 0.62, 0.34, 0.15, 0);
            } else if (k < 0.68) put(chaB, [0.6, 0.55, 0.5]);
            else if (k < 0.86) {
              put(staB, [0.8, 0.77, 0.72]);
              for (const s of [-0.7, 0.7]) nicL.push(x + 0.5 + s, y + 1.4, 2.4, 0, 0.42, 0.23, 0.1, 0);
            }
          }
        }
        if (at(x, y - 1) !== 1) face(x + 1, y, x, y, [0, 0, -1]);
        if (at(x + 1, y) !== 1) face(x + 1, y + 1, x + 1, y, [1, 0, 0]);
        if (at(x - 1, y) !== 1) face(x, y, x, y + 1, [-1, 0, 0]);
      }
    if (!wallVAO) {
      wallVAO = gl.createVertexArray();
      F.wb = gl.createBuffer();
      gl.bindVertexArray(wallVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, F.wb);
      [
        [0, 3, 0],
        [1, 3, 3],
        [2, 1, 6],
      ].forEach(([l, n, o]) => {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o * 4);
      });
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, F.wb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    wallN = v.length / 7;
  }
  // cámara
  const FOV = 0.2,
    PIT = Math.asin(0.8125);
  let grid = [0.02, 0.02],
    bo = [0, 0],
    off = [0, 0];
  function camera(cx, cz, sh, zoom) {
    const asp = W / H,
      fov = FOV,
      pit = PIT,
      vh = (H / ppu) * zoom;
    const dist = vh / 2 / Math.tan(fov / 2);
    view.h = vh;
    view.w = view.h * asp;
    const gx = view.w / W,
      gz = view.h / H / Math.sin(pit),
      rx = cx + (Math.random() - 0.5) * sh * 0.5,
      rz = cz + (Math.random() - 0.5) * sh * 0.5 + (asp < 1 ? 0.9 : 0.35),
      tx = Math.round(rx / gx) * gx,
      tz = Math.round(rz / gz) * gz,
      ty = 0.4;
    grid = [gx, gz];
    bo = [((Math.round(tx / gx) % 4) + 4) % 4, ((-Math.round(tz / gz) % 4) + 4) % 4];
    // lo que sobra al clavar la cámara se devuelve moviendo el lienzo: desplazamiento suave, píxeles quietos
    const ox = -Math.round(((rx - tx) / gx) * css.n) - css.n,
      oy = -Math.round(((rz - tz) / gz) * css.n) - css.n;
    off = [ox / css.d, oy / css.d];
    cv.style.transform = `translate(${off[0]}px,${off[1]}px)`;
    eye = [tx, ty + Math.sin(pit) * dist, tz + Math.cos(pit) * dist];
    const f = [0, -Math.sin(pit), -Math.cos(pit)];
    right = [1, 0, 0];
    up = [0, Math.cos(pit), -Math.sin(pit)];
    const n = dist - 26,
      fa = dist + 34,
      t = 1 / Math.tan(fov / 2),
      A = (fa + n) / (n - fa),
      B = (2 * fa * n) / (n - fa),
      d = (v) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const V = [right[0], up[0], -f[0], 0, right[1], up[1], -f[1], 0, right[2], up[2], -f[2], 0, -d(right), -d(up), d(f), 1],
      Pm = [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, A, -1, 0, 0, B, 0];
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += Pm[k * 4 + r] * V[c * 4 + k];
        vp[c * 4 + r] = s;
      }
  }
  // de mundo a la rejilla de píxeles del juego (0..1)
  const raw = (x, y, z) => {
    const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w) * 0.5 + 0.5, 0.5 - ((vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w) * 0.5];
  };
  const project = (x, y, z) => {
    const [u, v] = raw(x, y, z);
    return [((u * W * css.n) / css.d + off[0]) / css.w, ((v * H * css.n) / css.d + off[1]) / css.h];
  };
  function unproject(u, v) {
    // rayo de pantalla contra el suelo (y=0.5)
    u = ((u * css.w - off[0]) * css.d) / css.n / W;
    v = ((v * css.h - off[1]) * css.d) / css.n / H;
    const t = Math.tan(FOV / 2),
      a = W / H,
      dx = (u * 2 - 1) * t * a,
      dy = (1 - v * 2) * t,
      pit = PIT,
      d = [dx, -Math.sin(pit) + up[1] * dy, -Math.cos(pit) + up[2] * dy],
      k = (0.5 - eye[1]) / d[1];
    return [eye[0] + d[0] * k, eye[2] + d[2] * k];
  }
  const inst = (data, stride, n) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    for (let i = 0; i < 4; i++) {
      if (i < n) {
        gl.enableVertexAttribArray(5 + i);
        gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, stride * 4, i * 16);
      } else {
        gl.disableVertexAttribArray(5 + i);
        gl.vertexAttrib4f(5 + i, 0, 0, 0, 0);
      }
    }
  };

  function render(get, t, hud, o) {
    if (biome < 0) return;
    time = t;
    pl = [hud[17], 0, hud[18]];
    dk = hud[41];
    ecl = hud[45];
    const cx = hud[26],
      cz = hud[27];
    camera(cx, cz, o.shake, o.zoom);
    const old = lmo;
    lmo = [Math.round((cx - LM / 2) / SNAP) * SNAP, Math.round((cz - LM / 2 - 0.5) / SNAP) * SNAP];
    let li = get(34);
    const nl = [];
    for (let i = 0; i < nicL.length; i += 8)
      if (Math.abs(nicL[i] - cx) < 15 && Math.abs(nicL[i + 1] - cz) < 14) {
        const k = (1 + Math.sin(t * 12 + i) * 0.08 + Math.sin(t * 29 + i * 3) * 0.05) * (1 - dk) * (1 - ecl);
        nl.push(nicL[i], nicL[i + 1], nicL[i + 2], 0, nicL[i + 4] * k, nicL[i + 5] * k, nicL[i + 6] * k, 0);
      }
    if (nl.length) {
      const a = new Float32Array(li.length + nl.length);
      a.set(li);
      a.set(nl, li.length);
      li = a;
    }
    // 1a. todo lo que no es la antorcha del héroe va a las cascadas: el coste no depende de cuántas luces haya
    const own = dk > 0.01 ? 16 : 8;
    let last = null;
    if (F.rc) {
      const go = (k, f, n, set) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, n, n);
        gl.useProgram(P[k].p);
        set(P[k].u);
      };
      const bind = (u, i, t) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(u, i);
      };
      if (!(o.tier > 1 && (rcT ^= 1))) {
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(F.q);
        go('rcwall', F.scf, RN, (u) => {
          bind(u.uOcc, 0, occTex);
          bind(u.uLM, 1, F.lm.t);
          gl.uniform4f(u.uLMR, lmo[0], lmo[1], 1 / LM, 0);
          gl.uniform4f(u.uOld, old[0], old[1], 1 / LM, 0);
          gl.uniform3fv(u.uAlb, BIO[biome].bounce);
        });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (li.length > own) {
          go('rcemit', F.scf, RN, (u) => gl.uniform4f(u.uLMR, lmo[0], lmo[1], 1 / LM, 0));
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
          gl.bindVertexArray(F.i);
          inst(li.subarray(own), 8, 2);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, li.length / 8 - own / 8);
          gl.disable(gl.BLEND);
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, F.sc);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindVertexArray(F.q);
        let up = F.rc[1];
        for (let i = 3; i >= 0; i--) {
          const to = up === F.rc[0] ? F.rc[1] : F.rc[0];
          go('rc', to.f, RN, (u) => {
            bind(u.uSc, 0, F.sc);
            bind(u.uUp, 1, up.t);
            gl.uniform1i(u.uI, i);
            gl.uniform1i(u.uTop, 3);
            gl.uniform1f(u.uN, RN);
            gl.uniform1f(u.uFogK, (0.3 * LM) / RN);
          });
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          up = to;
        }
        rcL = up;
      }
      last = { go, bind };
    }
    // 1. mapa de luz
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.lm.f);
    gl.viewport(0, 0, lmN, lmN);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (last && rcL) {
      gl.bindVertexArray(F.q);
      last.go('rcsum', F.lm.f, lmN, (u) => {
        last.bind(u.uUp, 0, rcL.t);
        gl.uniform1f(u.uN, RN);
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      li = li.subarray(0, own);
    }
    if (li.length) {
      use('light', (s, tx) => 0);
      const q = P.light;
      gl.useProgram(q.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, occTex);
      gl.uniform1i(q.u.uOcc, 0);
      gl.uniform4f(q.u.uLMR, lmo[0], lmo[1], 1 / LM, 0);
      gl.bindVertexArray(F.i);
      inst(li, 8, 2);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, li.length / 8);
    }
    const nr = (b) => {
        const r = [];
        for (let i = 0; i < b.length; i += 16)
          if (Math.abs(b[i] - cx) < 14 && Math.abs(b[i + 2] - cz) < 14) for (let k = 0; k < 16; k++) r.push(b[i + k]);
        return new Float32Array(r);
      },
      cols = nr(colsB),
      cand = nr(canB),
      dr = (i, d) => {
        if (!d.length) return;
        const m = meshes[i === 23 ? [23, 33, 34, 35, 36][biome] : i];
        if (emLoc) gl.uniform1f(emLoc, WARM.has(i) ? (1 - dk) * (1 - ecl) : 1);
        gl.bindVertexArray(m.vao);
        inst(d, 16, 4);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, d.length / 16);
      };
    let emLoc = null;
    const WARM = new Set([19, 22, 37, 39, 40, 41]);
    // 1b. sombras proyectadas
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.sh.f);
    gl.viewport(0, 0, 1024, 1024);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!(o.tier > 2) && dk < 0.98) {
      gl.disable(gl.BLEND);
      const q = P.shadow;
      gl.useProgram(q.p);
      gl.uniform4f(q.u.uLMR, lmo[0], lmo[1], 1 / LM, 0);
      gl.uniform3fv(q.u.uP, pl);
      gl.uniform1f(q.u.uT, Math.floor(t * 10) / 10);
      gl.uniform2f(q.u.uPx, grid[0], grid[1]);
      for (let i = 3; i < 28; i++) if (i !== 15 && i !== 20 && i !== 25) dr(i, get(i));
      dr(20, cols);
      dr(40, cand);
    }
    // 1c. reflejo: la misma escena del revés, solo donde puede haber agua
    const wet = !(o.tier > 0) && biome !== 2;
    if (wet) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.rxf);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (let i = 4; i < 8; i++) vp[i] *= -1;
      use('wall', (s, tx) => {
        tx('uA', tex.wa);
        tx('uN', tex.wn);
        s('uRo', 'uniform1f', BIO[biome].rough);
      });
      gl.bindVertexArray(wallVAO);
      gl.drawArrays(gl.TRIANGLES, 0, wallN);
      use('mesh');
      emLoc = P.mesh.u.uEm;
      for (let i = 0; i < 32; i++) dr(i, get(i));
      dr(20, cols);
      dr(40, cand);
      dr(37, nr(nicB));
      dr(32, nr(banB));
      dr(41, nr(retB));
      const fx = get(32);
      if (fx.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        use('fx');
        gl.bindVertexArray(F.i);
        inst(fx, 16, 4);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fx.length / 16);
      }
      for (let i = 4; i < 8; i++) vp[i] *= -1;
      emLoc = null;
    }
    // 2. escena
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.rf);
    const both = () => gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]),
      one = () => gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    both();
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    use('floor', (s, tx) => {
      tx('uA', tex.fa);
      tx('uN', tex.fn);
      tx('uRx', F.rx);
      s('uWa', 'uniform1f', wet ? 1 : 0);
    });
    gl.bindVertexArray(F.q);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    one();
    if (slaB.length) {
      use('ground');
      gl.bindVertexArray(F.i);
      inst(new Float32Array(slaB), 12, 3);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, slaB.length / 12);
    }
    const gr = get(33);
    if (gr.length) {
      use('ground');
      gl.bindVertexArray(F.i);
      inst(gr, 12, 3);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, gr.length / 12);
    }
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    both();
    use('wall', (s, tx) => {
      tx('uA', tex.wa);
      tx('uN', tex.wn);
      s('uRo', 'uniform1f', BIO[biome].rough);
    });
    gl.bindVertexArray(wallVAO);
    gl.drawArrays(gl.TRIANGLES, 0, wallN);
    use('mesh');
    emLoc = P.mesh.u.uEm;
    for (let i = 0; i < 32; i++) dr(i, get(i));
    dr(20, cols);
    dr(40, cand);
    dr(39, nr(staB));
    dr(32, nr(banB));
    dr(37, nr(nicB));
    dr(38, nr(chaB));
    dr(41, nr(retB));
    one();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(F.q);
    for (const y of o.tier > 1 ? [0.35] : [0.25, 0.7]) {
      use('mist', (s) => s('uY', 'uniform1f', y));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // motas de polvo que la luz enciende al pasar
    if (!(o.tier > 1)) {
      const n = 110,
        a = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) {
        const r = (k) => {
            const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
            return q - Math.floor(q);
          },
          wr = (v, c, w) => c - w / 2 + ((((v - c + w / 2) % w) + w) % w);
        a.set(
          [
            wr(r(1) * 18 + t * (r(4) - 0.5) * 0.5, pl[0], 18),
            0.2 + ((r(2) * 2.6 + t * 0.05 * (0.4 + r(5))) % 2.6),
            wr(r(3) * 16 + t * (r(6) - 0.5) * 0.4, pl[2], 16),
            0.018 + r(7) * 0.03,
            0,
            0,
            0,
            10,
            1,
            1,
            1,
            0.5 + 0.5 * Math.sin(t * (0.5 + r(8)) + i),
            0,
            0,
            0,
            0,
          ],
          i * 16,
        );
      }
      use('fx');
      gl.bindVertexArray(F.i);
      inst(a, 16, 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    const wi = nr(winB);
    if (wi.length) {
      const wk = Math.max(dk, ecl);
      if (wk > 0.01) for (let i = 0; i < wi.length; i += 16) for (let k = 0; k < 3; k++) wi[i + 8 + k] *= 1 - wk * 0.6;
      use('fx');
      gl.bindVertexArray(F.i);
      inst(wi, 16, 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, wi.length / 16);
    }
    const fx = get(32);
    if (fx.length) {
      use('fx');
      gl.bindVertexArray(F.i);
      inst(fx, 16, 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fx.length / 16);
    }
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    // 3. bloom + composición
    gl.bindVertexArray(F.q);
    const pass = (k, src, w, h, dst, e) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
      gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H);
      const q = P[k];
      gl.useProgram(q.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(q.u.uS, 0);
      if (q.u.uTx) gl.uniform2f(q.u.uTx, 1 / w, 1 / h);
      if (e) e(q.u);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    let s = F.rt,
      a = W,
      b = H;
    F.bl.forEach((d, i) => {
      pass('down', s, a, b, d, (u) => gl.uniform1f(u.uFirst, i ? 0 : 1));
      s = d.t;
      a = d.w;
      b = d.h;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = F.bl.length - 1; i > 0; i--) pass('up', F.bl[i].t, F.bl[i].w, F.bl[i].h, F.bl[i - 1]);
    gl.disable(gl.BLEND);
    pass('comp', F.rt, W, H, null, (u) => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, F.bl[0].t);
      gl.uniform1i(u.uBl, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, F.gt);
      gl.uniform1i(u.uG, 2);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, F.lut);
      gl.uniform1i(u.uLut, 3);
      gl.uniform2f(u.uRes, W, H);
      const wv = o.shake ? get(42) : [],
        a = new Float32Array(32),
        b = new Float32Array(16);
      let n = 0;
      for (let i = 0; i < wv.length && n < 8; i += 6) {
        const [x, z, r, k, s, el] = wv.slice ? wv.slice(i, i + 6) : [];
        const c = raw(x, 0, z),
          ex = raw(x + 1, 0, z),
          ez = raw(x, 0, z + 1),
          px = Math.abs(ex[0] - c[0]) * W,
          pz = Math.abs(ez[1] - c[1]) * H,
          q = Math.sqrt(k);
        a.set([c[0] * W, (1 - c[1]) * H, r * q * px, s * (1 - k) * (1 - k) * 7], n * 4);
        b.set([el, px / Math.max(pz, 1)], n * 2);
        n++;
      }
      gl.uniform1i(u.uWn, n);
      if (n) {
        gl.uniform4fv(u['uWv[0]'], a);
        gl.uniform2fv(u['uWe[0]'], b);
      }
      gl.uniform2i(u.uBo, bo[0], bo[1]);
      gl.uniform1f(u.uDk, dk);
      gl.uniform3fv(u.uGr, BIO[biome].grade);
      gl.uniform3fv(u.uTn, BIO[biome].shade);
      gl.uniform1f(u.uT, t % 100);
      gl.uniform1f(u.uBri, o.bri || 1.05);
      gl.uniform1f(u.uHurt, hud[15]);
      gl.uniform1f(u.uLow, hud[0] / hud[1] < 0.35 && !hud[19] ? 1 - hud[0] / hud[1] / 0.35 : 0);
      gl.uniform1f(u.uFade, o.fade);
      gl.uniform1f(u.uDes, hud[19] ? 0.85 : 0);
    });
    if (dbgV && F.rc) pass('dbg', [0, F.sc, F.rc[0].t, F.rc[1].t, F.lm.t][dbgV], 1, 1, null, (u) => gl.uniform1f(u.uAsp, W / H));
    gl.activeTexture(gl.TEXTURE0);
  }
  return {
    // 0 juego · 1 emisores y muros · 2 y 3 las dos últimas cascadas · 4 luz final
    debug: (n) => (dbgV = n ?? (dbgV + 1) % 5),
    init,
    resize,
    setMap,
    render,
    project,
    unproject,
    get size() {
      return [W, H];
    },
    get info() {
      return { hdr, W, H, n: css.n };
    },
    view,
  };
})();
