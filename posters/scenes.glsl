// The seven sets. Distances are in metres. m: 1 wood, 2 plaster, 3 brass, 4 steel, 5 fried dough, 6 wet road,
// 7 cloth, 8 seat, 9 paper, 10 painted door, 11 cardboard, 12 dark metal, 13 coffee
float box(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float cyl(vec3 p, float h, float r){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
float seg(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
void add(inout vec2 h, float d, float m){ if(d<h.x) h=vec2(d,m); }
float tumbler(vec3 p, float h, float r){ float R=r*(1.+.22*p.y/h); float o=cyl(p,h,R); float i=cyl(p-vec3(0,.012,0),h,R-.006); return max(o,-i)*.9; }

#if SCENE==0
// An open door, a strip of light, a key left on the floor.
const vec3 LC=vec3(.1,1.3,-2.6), LU=vec3(1.3,0,0), LV=vec3(0,1.3,0), LE=vec3(1.,.56,.22)*15.; const float FOG=.05;
const vec3 L2C=vec3(-3.,3.,4.), L2U=vec3(.6,0,0), L2V=vec3(0,.6,.3), L2E=vec3(.25,.42,.9)*4.;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.55,.42,3.9); ta=vec3(.05,.80,0.); zoom=2.0; focus=2.3; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.);
  float w=box(p-vec3(0,2.,0),vec3(5.,2.4,.09),.0); w=max(w,-box(p-vec3(0,1.,0),vec3(.48,1.12,.4),.0)); add(h,w,2.);
  float f=max(box(p-vec3(0,1.05,0),vec3(.56,1.14,.12),.01),-box(p-vec3(0,1.,0),vec3(.48,1.11,.4),.0)); add(h,f,10.);
  vec3 q=p-vec3(-.47,1.05,.1); q.xz=rot(-1.05)*q.xz; q.x-=.47; float d=box(q,vec3(.46,1.04,.022),.004);
  vec3 r=q; r.y=abs(r.y-.02)-.5; d=max(d,-box(r-vec3(0,0,.03),vec3(.3,.36,.018),.006)); d=max(d,-box(r+vec3(0,0,.03),vec3(.3,.36,.018),.006)); add(h,d,10.);
  add(h,min(length(q-vec3(.4,-.05,.05))-.03,length(q-vec3(.4,-.05,-.05))-.03),3.);
  vec3 k=p-vec3(.36,.022,2.0); k.xz=rot(.75)*k.xz; k*=2.2; vec2 t=vec2(length(k.xz)-.085,k.y); float key=length(t)-.02;
  key=min(key,seg(k,vec3(.1,0,0),vec3(.42,0,0),.018)); key=min(key,box(k-vec3(.36,0,.05),vec3(.017,.012,.05),.004)); key=min(key,box(k-vec3(.41,0,.06),vec3(.014,.012,.06),.004)); key=min(key,length(vec2(length(k.yz)-.018,k.x-.13))-.012); add(h,key/2.2,3.);
  return h; }
#elif SCENE==1
// The last vada on a steel plate, under a tea-stall bulb.
const vec3 LC=vec3(-.35,1.25,-.35), LU=vec3(.13,0,0), LV=vec3(0,0,.13), LE=vec3(1.,.6,.27)*44.; const float FOG=.06;
const vec3 L2C=vec3(1.6,.9,-1.8), L2U=vec3(.4,0,.2), L2V=vec3(0,.5,0), L2E=vec3(.12,.6,.5)*3.2;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.10,.50,1.05); ta=vec3(-.02,.10,-.04); zoom=2.5; focus=1.03; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.); add(h,p.z+3.4,12.);
  float r=length(p.xz); float pl=max(abs(p.y-.012-.05*smoothstep(.2,.27,r))-.004,r-.28); add(h,pl*.7,4.);
  vec3 q=p-vec3(0,.066,0); q.y*=1.12; float a=atan(q.z,q.x); vec2 t=vec2(length(q.xz)-.093-.005*sin(a*5.+1.),q.y); float v=length(t)-.05-.004*sin(a*3.);
  if(v<.03) v-=.007*(fbm(q*38.)-.5)+.004*(fbm(q*110.)-.5); add(h,v*.65,5.);
  vec3 g=p-vec3(-.37,.085,-.2); add(h,tumbler(g,.085,.042),4.); add(h,cyl(g-vec3(0,.045,0),.004,.043),13.);
  return h; }
#elif SCENE==2
// A closed door at midnight. Someone is standing behind it.
const vec3 LC=vec3(0,.75,-1.7), LU=vec3(1.2,0,0), LV=vec3(0,.75,0), LE=vec3(1.,.2,.07)*34.; const float FOG=.11;
const vec3 L2C=vec3(-2.6,3.1,3.2), L2U=vec3(.5,0,.2), L2V=vec3(0,.5,0), L2E=vec3(.3,.45,.8)*9.;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.25,.30,3.1); ta=vec3(0,.72,0); zoom=1.95; focus=3.0; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.);
  float w=box(p-vec3(0,2.,0),vec3(5.,2.4,.09),.0); w=max(w,-box(p-vec3(0,1.,0),vec3(.52,1.12,.4),.0)); add(h,w,2.);
  float d=box(p-vec3(0,1.09,0),vec3(.508,1.035,.025),.004); vec3 r=p; r.y=abs(r.y-1.12)-.5; d=max(d,-box(r-vec3(0,0,.032),vec3(.34,.37,.02),.008));
  d=max(d,-min(length(p.xy-vec2(.41,.985))-.012,box(p-vec3(.41,.96,0),vec3(.006,.026,.2),.0))); add(h,d,10.);
  add(h,min(length(p-vec3(.41,1.06,.07))-.03,box(p-vec3(.41,1.01,.027),vec3(.028,.095,.004),.002)),3.);
  add(h,min(seg(p,vec3(-.13,.03,-.22),vec3(-.12,1.,-.26),.062),seg(p,vec3(.13,.03,-.22),vec3(.12,1.,-.26),.062)),12.);
  return h; }
#elif SCENE==3
// Tram lines in the rain, one headlamp, one umbrella left on the road.
const vec3 LC=vec3(-.35,1.35,-9.), LU=vec3(.24,0,0), LV=vec3(0,.24,0), LE=vec3(1.,.74,.42)*620.; const float FOG=.06;
const vec3 L2C=vec3(3.6,4.4,.6), L2U=vec3(.4,0,0), L2V=vec3(0,0,.4), L2E=vec3(.3,.6,.85)*60.;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.35,.60,3.6); ta=vec3(.18,.78,-1.5); zoom=1.7; focus=3.3; }
vec2 map(vec3 p){ float n=fbm(vec3(p.xz*1.7,2.)); vec2 h=vec2(p.y+.018*smoothstep(.42,.62,n)-.004*fbm(vec3(p.xz*30.,1.))*smoothstep(.62,.4,n),6.);
  float x=abs(p.x+.35)-.55; add(h,max(abs(x)-.035,abs(p.y)-.012),4.);
  vec3 b=p; float s=sign(b.x); b.x=abs(b.x)-5.4; add(h,box(b-vec3(0,3.,-6.),vec3(2.2,3.+s*.5,12.),.0),12.);
  vec3 q=p-vec3(.62,.34,.35); q.xz=rot(-.5)*q.xz; q.xy=rot(-1.18)*q.xy; float a=atan(q.z,q.x); float k=6.2831/8.; float c=abs(mod(a,k)-k*.5)/(k*.5);
  float R=length(q*vec3(1.,1.35,1.)); float dome=max(abs(R-.62+.03*(1.-c)*smoothstep(.2,.6,length(q.xz)))-.006,-q.y+.05); add(h,dome*.6,7.);
  add(h,min(seg(q,vec3(0,-.42,0),vec3(0,.55,0),.009),length(vec2(length((q-vec3(.05,-.42,0)).xy)-.05,q.z))-.011+step(-.42,q.y)*.2),12.);
  add(h,min(seg(p,vec3(2.2,0,-4.),vec3(2.2,4.4,-4.),.05),seg(p,vec3(-2.7,0,-6.5),vec3(-2.7,4.4,-6.5),.05)),12.);
  return h; }
#elif SCENE==4
// An empty bus in low sun, one ticket on the seat.
const vec3 LC=vec3(5.2,3.0,-2.6), LU=vec3(0,0,1.0), LV=vec3(.45,.8,0), LE=vec3(1.,.58,.24)*150.; const float FOG=.10;
const vec3 L2C=vec3(-1.0,2.1,3.4), L2U=vec3(.5,0,0), L2V=vec3(0,0,.4), L2E=vec3(.4,.5,.75)*.7;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.02,1.30,2.3); ta=vec3(.22,.86,-1.2); zoom=1.45; focus=1.9; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,12.); add(h,box(p-vec3(0,2.29,0),vec3(1.28,.04,9.),.0),2.); add(h,p.z+6.2,2.);
  vec3 w=p; w.z=mod(w.z+.5,1.15)-.575; float side=abs(abs(p.x)-1.25)-.03; side=max(side,-box(vec3(abs(p.x)-1.25,p.y-1.45,w.z),vec3(.2,.38,.5),.05)); add(h,side,2.);
  vec3 q=p; q.x=abs(q.x)-.77; float id=clamp(floor((q.z+.45)/.9+.5),-6.,1.); q.z-=id*.9-.45; 
  float s=box(q-vec3(0,.46,.0),vec3(.41,.055,.22),.045); vec3 b=q-vec3(0,.80,-.24); b.yz=rot(.16)*b.yz; s=min(s,box(b,vec3(.41,.33,.04),.04)); add(h,s,8.);
  add(h,box(q-vec3(0,.2,0),vec3(.03,.2,.16),.01),4.); add(h,seg(b,vec3(-.38,.37,0),vec3(.38,.37,0),.014),4.);
  vec3 g=p; g.x=abs(g.x)-.36; g.z=mod(g.z+.9,1.8)-.9; add(h,length(g.xz)-.016,4.); add(h,length(vec2(abs(p.x)-.36,p.y-1.98))-.015,4.);
  vec3 t=p-vec3(.56,.521,.5); t.xz=rot(.4)*t.xz; t.y-=.02*t.x*t.x*40.*.2; add(h,box(t,vec3(.095,.0015,.05),.001),9.);
  return h; }
#elif SCENE==5
// Moonlight, an empty chair, and coffee that someone has just made.
const vec3 LC=vec3(-4.63,3.36,.41), LU=vec3(.0,0,.38), LV=vec3(.25,.3,0), LE=vec3(.42,.6,1.)*420.; const float FOG=.10;
const vec3 L2C=vec3(1.7,.75,-.9), L2U=vec3(.07,0,0), L2V=vec3(0,.07,0), L2E=vec3(1.,.5,.18)*9.;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.45,1.0,3.6); ta=vec3(-.05,.78,-.6); zoom=2.1; focus=3.6; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.); add(h,p.z+1.75,2.);
  float w=abs(p.x+2.)-.06; float hole=box(p-vec3(-2.,1.75,-.15),vec3(.3,.72,.62),.0); vec2 g=abs(vec2(mod(p.y-1.75+.24,.48)-.24,mod(p.z+.15+.205,.41)-.205)); hole=max(hole,-(min(abs(g.x-.24),abs(g.y-.205))-.02)); w=max(w,-hole); add(h,w,2.);
  vec3 q=p-vec3(-.12,0,-.55); q.xz=rot(-.45)*q.xz; float s=box(q-vec3(0,.46,0),vec3(.23,.02,.22),.012); vec3 l=vec3(abs(q.x)-.2,q.y,q.z);
  s=min(s,seg(l,vec3(0,0,.2),vec3(0,.45,.19),.019)); s=min(s,seg(l,vec3(0,0,-.23),vec3(0,1.08,-.27),.02)); vec3 b=q-vec3(0,1.04,-.265); s=min(s,box(b,vec3(.22,.05,.014),.012)); s=min(s,box(q-vec3(0,.62,-.245),vec3(.2,.02,.012),.008));
  vec3 e=q; e.x=abs(abs(e.x)-.07)-.035; s=min(s,seg(e,vec3(0,.62,-.245),vec3(0,1.02,-.263),.0085)); s=min(s,seg(l,vec3(0,.2,.2),vec3(0,.2,-.24),.011)); add(h,s*.9,1.);
  vec3 t=p-vec3(.62,0,-.3); float tb=cyl(t-vec3(0,.6,0),.016,.27); tb=min(tb,seg(t,vec3(0,.0,0),vec3(0,.6,0),.024)); tb=min(tb,cyl(t-vec3(0,.015,0),.015,.17)); add(h,tb,1.);
  add(h,tumbler(t-vec3(0,.69,0),.07,.036),4.); add(h,cyl(t-vec3(0,.735,0),.004,.036),13.); add(h,max(cyl(t-vec3(0,.632,0),.018,.075),-cyl(t-vec3(0,.64,0),.018,.07)),4.);
  return h; }
#elif SCENE==7
// An empty stage: one hard light from above, one chair, a curtain that is only just there.
const vec3 LC=vec3(-.9,6.2,.7), LU=vec3(.17,0,0), LV=vec3(0,0,.17), LE=vec3(1.,.80,.55)*900.; const float FOG=.055;
const vec3 L2C=vec3(3.6,3.4,-1.6), L2U=vec3(.3,0,.2), L2V=vec3(0,.3,0), L2E=vec3(.8,.18,.12)*22.;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(.5,.72,5.0); ta=vec3(.05,1.12,-.4); zoom=1.6; focus=5.0; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,1.); float c=p.z+3.+.16*sin(p.x*7.+.6*sin(p.x*2.3))+.05*sin(p.x*19.); add(h,c*.55,7.);
  vec3 g=p-vec3(-.9,4.6,.7); float sh=max(abs(length(g.xz)-1.0-.0*g.y)-.02,abs(g.y-1.2)-.25); add(h,sh,12.);
  vec3 q=p-vec3(0,0,-.1); q.xz=rot(.6)*q.xz; float s=box(q-vec3(0,.46,0),vec3(.23,.02,.22),.012); vec3 l=vec3(abs(q.x)-.2,q.y,q.z);
  s=min(s,seg(l,vec3(0,0,.2),vec3(0,.45,.19),.019)); s=min(s,seg(l,vec3(0,0,-.23),vec3(0,1.0,-.27),.02)); s=min(s,box(q-vec3(0,.92,-.265),vec3(.22,.09,.014),.012)); s=min(s,box(q-vec3(0,.66,-.25),vec3(.2,.02,.012),.008)); s=min(s,seg(l,vec3(0,.2,.2),vec3(0,.2,-.24),.011)); add(h,s*.9,1.);
  vec3 b=q-vec3(.02,.482,.03); b.xz=rot(.3)*b.xz; add(h,box(b,vec3(.105,.005,.145),.002),9.);
  return h; }
#else
// Sun through office blinds, a packed box on the desk.
const vec3 LC=vec3(5.,2.9,.52), LU=vec3(0,0,.5), LV=vec3(.3,.42,0), LE=vec3(1.,.67,.36)*330.; const float FOG=.028;
const vec3 L2C=vec3(-2.6,2.6,2.6), L2U=vec3(.6,0,.4), L2V=vec3(0,.6,0), L2E=vec3(.3,.5,.7)*1.3;
void camera(out vec3 ro,out vec3 ta,out float zoom,out float focus){ ro=vec3(-.35,1.30,3.0); ta=vec3(.02,.98,-.4); zoom=1.95; focus=3.0; }
vec2 map(vec3 p){ vec2 h=vec2(p.y,12.); add(h,p.z+1.5,2.);
  float w=abs(p.x-2.1)-.05; w=max(w,-box(p-vec3(2.1,1.75,.1),vec3(.4,.85,1.25),.0)); add(h,w,2.);
  if(abs(p.z-.1)<1.3&&abs(p.y-1.75)<.9||p.x>1.6){ vec3 b=p-vec3(1.98,1.75,.1); float n=clamp(floor(b.y/.105+.5),-8.,8.); b.y-=n*.105; b.xy=rot(.45)*b.xy; add(h,box(b,vec3(.042,.002,1.3),.001)*.8,2.); }
  add(h,box(p-vec3(0,.74,-.25),vec3(1.05,.022,.5),.006),1.); add(h,min(box(p-vec3(-.95,.36,-.25),vec3(.025,.36,.45),.004),box(p-vec3(.95,.36,-.25),vec3(.025,.36,.45),.004)),1.);
  vec3 q=p-vec3(.05,.905,-.2); q.xz=rot(.38)*q.xz; float c=box(q,vec3(.25,.145,.18),.003); c=max(c,-box(q-vec3(0,.02,0),vec3(.243,.15,.173),.0));
  vec3 f=q-vec3(-.25,.145,0); f.xy=rot(-.55)*f.xy; c=min(c,box(f-vec3(-.09,0,0),vec3(.09,.002,.178),.001)); f=q-vec3(0,.145,.18); f.yz=rot(.95)*f.yz; c=min(c,box(f-vec3(0,0,.075),vec3(.245,.002,.075),.001)); add(h,c,11.);
  vec3 r=q-vec3(.09,.17,-.05); r.xy=rot(-.2)*r.xy; add(h,box(r,vec3(.1,.13,.008),.003),12.); add(h,box(r-vec3(0,0,.006),vec3(.086,.116,.004),.001),9.); vec3 m=q-vec3(-.12,.15,.03); m.xy=rot(.25)*m.xy; add(h,cyl(m,.11,.012),12.); add(h,cyl(m-vec3(.03,.0,-.05),.1,.006),3.);
  vec3 s=p-vec3(-.45,0,-1.); s.xz=rot(.5)*s.xz; float ch=min(box(s-vec3(0,.92,-.2),vec3(.23,.3,.03),.03),box(s-vec3(0,.5,0),vec3(.24,.04,.23),.03)); ch=min(ch,seg(s,vec3(0,.05,0),vec3(0,.5,0),.025)); add(h,ch,8.);
  return h; }
#endif
