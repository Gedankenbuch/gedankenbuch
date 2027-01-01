// The lock screen backgrounds, each one fragment shader.

export const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'

// R: canvas size, T: seconds, C: colours (see palettes.ts)
const HEAD = `precision highp float;
uniform vec2 R;uniform float T;uniform vec3 C[12];uniform float N;uniform vec4 S,M;uniform vec3 Z;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// one level of fine random grain, only to keep the soft gradients from banding
float grain(vec2 p){return hash(p)+hash(p+71.7)-1.;}
vec2 dir(vec2 i){float a=6.2832*hash(i);return vec2(cos(a),sin(a));}
float noise(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 float a=dot(dir(i),f),b=dot(dir(i+vec2(1,0)),f-vec2(1,0)),c=dot(dir(i+vec2(0,1)),f-vec2(0,1)),d=dot(dir(i+vec2(1,1)),f-vec2(1,1));
 return .5+.7*mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 p){mat2 m=mat2(1.6,1.2,-1.2,1.6);return .57*noise(p)+.29*noise(m*p+9.2)+.14*noise(m*m*p+4.7);}
`
// Matte discs that slide over each other while the light wanders. The look follows two
// pictures by Martin Martz that the lock screen used to show:
// https://unsplash.com/photos/a-close-up-of-a-cell-phone-on-a-yellow-background-7Q1MbjO5fto
// https://unsplash.com/photos/a-dark-blue-and-orange-background-with-circles-OR8DEvVhym0
// C: 0-1 ground, 2-3 / 4-5 / 6-7 disc gradients, 8 shadow, 9 rim
export const DISCS =
  HEAD +
  `
vec3 disc(vec3 col,vec2 p,vec2 c,float r,vec3 a,vec3 b,vec2 L,float spin,float px){
 vec2 q=(p-c)/r;float d=length(q);
 vec2 s=(p-c+L*r*.20)/r;
 float sh=(1.-smoothstep(.72,1.30,length(s)))*.62;
 float contact=(1.-smoothstep(.96,1.12,length((p-c+L*r*.05)/r)))*.35;
 col=mix(col,C[8],clamp(sh+contact,0.,.8));
 vec2 g=vec2(cos(spin),sin(spin));
 float k=smoothstep(-.95,.95,dot(q,g)+.18*sin(q.x*1.7+q.y*1.3+spin*2.));
 vec3 m=mix(a,b,k);
 float face=dot(q,L);
 m=mix(m,C[9],smoothstep(.55,1.,d)*smoothstep(-.1,1.,face)*.38);
 m=mix(m,C[8],smoothstep(.35,1.1,-face)*.22);
 float line=smoothstep(1.-5.*px/r,1.-1.5*px/r,d)*(.25+.75*smoothstep(-.3,.9,face));
 m=mix(m,C[9],line*.7);
 return mix(col,m,1.-smoothstep(1.-1.5*px/r,1.,d));}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y),e=.5*R/min(R.x,R.y);
 float px=1./min(R.x,R.y),S=length(e),la=.85+.35*sin(T*.11);
 vec2 L=vec2(cos(la),sin(la));
 float k=dot(p/S,L)*.6+.5+.10*sin(T*.07+p.y*1.4);
 vec3 col=mix(C[0],C[1],smoothstep(0.,1.,k));
 vec2 c1=e*vec2(.62,.70)+S*.075*vec2(sin(T*.13),cos(T*.10));
 vec2 c2=e*vec2(-.72,-.20)+S*.065*vec2(cos(T*.09+1.),sin(T*.12));
 vec2 c3=e*vec2(.86,-.52)+S*.085*vec2(sin(T*.10+2.),sin(T*.14+.6));
 col=disc(col,p,c1,S*.33,C[2],C[3],L,2.3+.5*sin(T*.08),px);
 col=disc(col,p,c2,S*.68,C[4],C[5],L,.9+.45*sin(T*.07+1.),px);
 col=disc(col,p,c3,S*.40,C[6],C[7],L,.7+.6*sin(T*.09+2.),px);
 col+=grain(gl_FragCoord.xy)*.012;
 gl_FragColor=vec4(col,1.);}`
// Ink-wash hills with mist moving between them.
// C: 0 sky top, 1 sky low, 2 mist, 3 far ink, 4 near ink, 7 sun, 8 sun glow, 9 moon, 10 moon glow
// N: 0 by day to 1 at night. S: sun x, y, unused, warmth near the horizon. M: moon x, y, phase (0 new, .5 full), tilt
export const HILLS =
  HEAD +
  `
// long rounded swells, with a gentle second one so the line never repeats
float ridge(float x,float s,float f){return .5+.30*sin(x*f*2.3+s)+.17*sin(x*f*4.1+s*2.3+.8*sin(x*f*1.3+s))+.05*sin(x*f*9.7+s*3.1);}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y),e=.5*R/min(R.x,R.y);
 float y=gl_FragCoord.y/R.y,px=1./min(R.x,R.y);
 vec3 col=mix(C[1],C[0],smoothstep(.30,1.05,y));

 float sr=.095,low=1.-smoothstep(.35,.95,y);
 col=mix(col,vec3(1.,.60,.40),S.w*low*.42);
 vec2 sc=vec2(S.x*e.x,(S.y*2.-1.)*e.y),mc=vec2(M.x*e.x,(M.y*2.-1.)*e.y);
 float sd=length(p-sc),md=length(p-mc),up=smoothstep(.30,.46,S.y),mup=smoothstep(.30,.46,M.y)*N;
 col=mix(col,C[8],exp(-max(sd-sr,0.)*3.6)*(.40+.04*sin(T*.25))*up);
 vec3 sun=mix(C[7],vec3(.96,.42,.26),S.w*.55);
 col=mix(col,sun,(1.-smoothstep(sr-1.2*px,sr+1.2*px,sd))*.94*step(.2,S.y));
 // the moon: the lit part follows the real phase, the rest is barely there
 float lit=.5-.5*cos(6.28318*M.z);
 col=mix(col,C[10],exp(-max(md-sr,0.)*3.6)*.42*lit*mup);
 vec2 q=(p-mc)/sr;float ct=cos(M.w),st=sin(M.w);q=vec2(ct*q.x+st*q.y,-st*q.x+ct*q.y);
 float side=M.z<.5?1.:-1.,edge=cos(6.28318*M.z)*sqrt(max(0.,1.-q.y*q.y));
 float bright=smoothstep(-.035,.035,q.x*side-edge);
 vec3 moon=mix(mix(col,C[9],.10),mix(C[9],C[0],.12*smoothstep(1.,-1.,q.x*side)),bright);
 col=mix(col,moon,(1.-smoothstep(sr-1.2*px,sr+1.2*px,md))*mup*.97);
 // two wide veils of thin cloud
 float cl=fbm(vec2(p.x*.75-T*.010,p.y*2.1+4.));
 col=mix(col,C[2],smoothstep(.45,.85,cl)*.30*(1.-.45*N));
 if(N>.01){vec2 g=gl_FragCoord.xy/min(R.x,R.y)*26.,i=floor(g);float r=hash(i);
  vec2 o=vec2(hash(i+3.1),hash(i+7.7))*.7+.15;float tw=.55+.45*sin(T*(.5+r)+r*40.);
  col+=N*step(.90,r)*(1.-smoothstep(.0,.055,length(fract(g)-o)))*tw*smoothstep(.45,.8,y)*(.95-.35*lit*mup)*(1.-mup*(1.-smoothstep(sr,sr*1.6,md)));}
 for(int i=0;i<5;i++){float k=float(i)/4.,s=3.7+float(i)*11.3;
  float x=p.x+T*.0022*(.3+k);
  float h=mix(.45,.06,pow(k,.9))+mix(.15,.13,k)*(ridge(x,s,mix(1.25,.75,k))-.3);
  float below=h-y;
  float a=smoothstep(0.,2.2*px+.003*(1.-k),below);
  float m=fbm(vec2(p.x*1.0-T*(.018+.012*k)+s,p.y*2.8+s+T*.006));
  float ink=exp(-max(below,0.)*mix(7.5,3.4,k))*mix(1.1,.62,smoothstep(.35,.75,m));
  vec3 c=mix(C[2],mix(C[3],C[4],k*k),clamp(ink,0.,1.));
  col=mix(col,c,a);
  float veil=smoothstep(.40,.78,m)*exp(-pow((y-h+.05)*11.,2.))*.6*(1.-.5*k);
  col=mix(col,C[2],veil);}
 col+=grain(gl_FragCoord.xy)*.006;
 gl_FragColor=vec4(col,1.);}`

// Still water with ink dissolving in it, and a ripple where a drop falls from the feather.
// C: 0-1 water, 2-3 ink clouds, 4 ripple shadow, 5 ripple light. Z: ripple x, y (0 to 1, from the
// bottom left) and its age in seconds, below 0 for none
export const ZEN =
  HEAD +
  `
void main(){
 float u=min(R.x,R.y);vec2 p=(gl_FragCoord.xy-.5*R)/u,e=.5*R/u;
 vec2 c=(Z.xy-.5)*R/u,o=p-c;float d=length(o);
 float push=0.;
 if(Z.z>=0.){float age=Z.z,front=.02+age*.115,w=.05+age*.012;
  float x=(d-front)/w;
  push=sin(x*2.6)*exp(-x*x*.55)*exp(-age*.26)*(1.-smoothstep(10.,12.8,age))*smoothstep(0.,.35,age);}
 vec2 n=o/max(d,.001);
 vec3 col=mix(C[1],C[0],smoothstep(-.1,1.1,gl_FragCoord.y/R.y+.12*p.x));
 vec2 q=mat2(.8,.6,-.6,.8)*p*.62+n*push*.02;
 vec2 warp=vec2(fbm(q+vec2(T*.013,1.7)),fbm(q+vec2(5.2,-T*.011)))-.5;
 float a=fbm(q+warp*1.1+vec2(-T*.008,T*.006));
 float b=fbm(q*.8-warp*.9+vec2(9.1,T*.009));
 // the clouds gather towards the edges and leave the middle calm
 float edge=smoothstep(.15,1.05,length(p/e));
 col=mix(col,C[2],smoothstep(.36,.80,a)*mix(.25,.80,edge));
 col=mix(col,C[3],smoothstep(.42,.84,b)*mix(.15,.65,edge));
 float light=push*dot(n,normalize(vec2(.5,.85)));
 col=mix(col,C[5],clamp(light,0.,1.)*.75);
 col=mix(col,C[4],clamp(-light,0.,1.)*.45);
 col+=grain(gl_FragCoord.xy)*.006;
 gl_FragColor=vec4(col,1.);}`
