// Millimetres of relief, diffuse pigment (0..255), and polished fraction.
// All stamps are drawn here. U wraps around a vessel, V runs down its wall.
const tau=Math.PI*2,{sin,cos,abs,hypot,sqrt,exp,max,min}=Math;
const fract=x=>x-Math.floor(x);
const clamp=x=>min(1,max(0,x));
const mix=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*t);
const tint=(a,t)=>a.map(c=>c*t);
const gray=t=>[t,t,t];
const bell=x=>exp(-x*x);
const line=(x,width)=>bell(x/width);
const blend=(a,b,t)=>a+(b-a)*t;
function hash(x,y){
  let n=Math.imul(x,1597334677)^Math.imul(y,3812015801);
  n=Math.imul(n^(n>>>16),2246822519);
  return ((n^(n>>>13))>>>0)/4294967296;
}
function noise(u,v,w,h=w){
  const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y);
  const a=(i+w)%w,b=(a+1)%w,tx=fract(x),ty=fract(y);
  const fx=tx*tx*(3-2*tx),fy=ty*ty*(3-2*ty);
  return blend(blend(hash(a,j),hash(b,j),fx),blend(hash(a,j+1),hash(b,j+1),fx),fy)-.5;
}
function speck(u,v){
  return noise(u,v,117,75)*.45+noise(u,v,306,173)*.55;
}
const gold=[224,165,78],ivory=[252,235,198];
function stamp(w,h,body){
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w*2}" height="${h*2}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}
function repeat(n,fn){return Array.from({length:n},(_,i)=>fn(i)).join('')}
function star(x,y,s,fill){
  return `<path fill="${fill}" transform="translate(${x} ${y}) scale(${s})" d="M0 -1L.17 -.19L.74 -.63L.24 -.07L1 0L.16 .15L0 1L-.16 .15L-1 0L-.24 -.07L-.74 -.63L-.17 -.19Z"/>`;
}
function snow(x,y,r,color){
  return `<g stroke="${color}" stroke-width="1.4" fill="none" stroke-linecap="round" transform="translate(${x} ${y}) scale(${r/15})">
    ${repeat(6,i=>`<path transform="rotate(${60*i})" d="M0 0V-15 M-3 -11L0 -8L3 -11 M-4 -8L0 -5L4 -8"/>`)}</g>`;
}
function holly(x,y,s){
  return `<g transform="translate(${x} ${y}) scale(${s})">
  ${repeat(2,i=>`<g transform="scale(${i?-1:1} 1) rotate(${i?10:-6})">
    <path d="M0 0Q9 -3 9 -13Q16 -9 21 -21Q27 -17 40 -26Q34 -16 40 -12Q27 -10 30 -3Q18 -8 17 1Q11 -3 0 0" fill="${i?'#265950':'#346954'}"/>
    <path d="M0 0Q19 -10 35 -21M16 -9L18 -15M22 -13L30 -12" fill="none" stroke="#dbb574" stroke-width="1.1"/>
    <path d="M5 4Q24 17 43 3Q35 14 29 14Q18 17 5 4" fill="#719175"/>
  </g>`)}
  ${repeat(3,i=>`<g transform="translate(${(i-1)*6} ${i===1?8:-1})">
    <circle r="5.7" fill="#872032"/><circle r="4.8" cy="-1" fill="#ca3735"/><circle r="1.5" cx="-2" cy="-3" fill="#ffaf7a"/></g>`)}
  </g>`;
}
const chinaArt=stamp(496,112,repeat(4,i=>`<g transform="translate(${i*124} 0)">
  ${holly(62,54,.94)}${star(10,53,7,'#c48734')}${star(114,53,7,'#c48734')}
  <path d="M19 60 Q62 105 105 60" stroke="#b7833b" stroke-width="1.55" fill="none"/>
  ${repeat(5,j=>`<circle cx="${36+j*13}" cy="${84-(j-2)**2*2}" r="1.7" fill="#a97432"/>`)}
  </g>`));
const plumArt=stamp(496,112,repeat(2,i=>`<g transform="translate(${248*i} 0)">
  <path d="M8 87Q82 31 121 57T238 18 M54 62L73 24L87 18 M152 63L196 83L212 80" fill="none" stroke="#203b45" stroke-width="3"/>
  ${[[44,66],[74,29],[110,55],[175,57],[201,81],[219,33]].map(([x,y],k)=>`<g transform="translate(${x} ${y}) scale(${k%2?.8:1.1})">
    ${repeat(5,j=>`<ellipse cy="-8" rx="5.5" ry="8.2" transform="rotate(${j*72+k*17})" fill="${j%2?'#f5d9a8':'#fff3d5'}"/>`)}
    <circle r="4" fill="#c97143"/>${star(0,0,6,'#ffbc4e')}</g>`).join('')}
  </g>`));
// Hand-letter the small label. Font substitution on a build machine would
// move the lines or lose accents at this size.
const lettering={
  A:'M0 10L3.5 0L7 10M1.3 6H5.7',B:'M0 0H4Q7 0 7 2.5T4 5H0H4Q7 5 7 7.5T4 10H0Z',
  C:'M7 2Q6 0 3.5 0Q0 0 0 5T3.5 10Q6 10 7 8',D:'M0 0H3Q7 0 7 5T3 10H0Z',
  E:'M7 0H0V10H7M0 5H5',F:'M7 0H0V10M0 5H5',
  I:'M1 0H6M3.5 0V10M1 10H6',K:'M0 0V10M7 0L0 6M3.5 3L7 10',L:'M0 0V10H7',
  N:'M0 10V0L7 10V0',O:'M3.5 0Q0 0 0 5T3.5 10T7 5T3.5 0Z',
  R:'M0 10V0H4Q7 0 7 2.5T4 5H0M3 5L7 10',T:'M0 0H7M3.5 0V10',
  U:'M0 0V7Q0 10 3.5 10T7 7V0',W:'M0 0L1 10L3.5 4L6 10L7 0',
  Y:'M0 0L3.5 5V10M3.5 5L7 0',2:'M0 2Q1 0 3.5 0Q7 0 7 2.5T0 10H7',5:'M7 0H1V5Q7 3 7 7Q7 11 0 9',
  '°':'M2 0A2 2 0 1 1 1.99 0','·':'M3 5H4'
};
function title(text,y,scale,spacing){
  const offset=120-(spacing*(text.length-1)+7*scale)/2;
  return [...text].map((c,i)=>{
    const path=c==='Ë'?lettering.E+'M1 -2H1.4M5.6 -2H6':lettering[c];
    return path?`<path transform="translate(${offset+i*spacing} ${y}) scale(${scale})" d="${path}"/>`:'';
  }).join('');
}
// A curved paper seal with a snowy roasting house, a bean, and brass rules.
const labelArt=stamp(240,240,`<rect width="240" height="240" fill="#fae5b5"/>
  <g stroke="#764029" fill="none"><rect x="7" y="7" width="226" height="226" stroke-width="3"/>
  <rect x="12" y="12" width="216" height="216" stroke-width="1.5" rx="13"/>
  <path d="M22 67H79 M161 67H218 M23 181H90 M150 181H217 M70 212H170"/></g>
  <g stroke="#562e22" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" fill="none">
    ${title('YUKIAKARI',23,1.72,19.5)}${title('COFFEE',49,.92,15)}
    ${title('NOËL BLEND',152,1.74,19)}${title('WINTER · N° 25',192,.98,12)}
  </g>
  <ellipse cx="120" cy="106" rx="62" ry="37" fill="#265249" stroke="#b67836" stroke-width="4"/>
  <path d="M63 114L98 83L118 105L146 86L175 116Q129 161 63 114" fill="#678271"/>
  <path d="M77 102L98 83L109 96L100 92L93 99L90 95Z M134 95L146 86L155 96L146 92Z" fill="#f9eac3"/>
  ${[80,90,152,162].map((x,i)=>`<path transform="translate(${x} ${i===1||i===2?127:122})" fill="#153b34" d="M-9 0L-4 -10H-7L-3 -17H-5L0 -32L5 -17H3L7 -10H4L9 0"/>`).join('')}
  <path d="M59 115Q84 110 119 123T181 114Q170 140 120 142T59 115" fill="#f8e5b5"/>
  <path d="M102 126V112L119 98L138 112V126Z" fill="#993b29"/><path d="M97 113L119 96L143 113" stroke="#fff1c9" stroke-width="5" fill="none"/>
  <path d="M111 117H116V122H111Z M125 117H130V122H125Z" fill="#ffcf69"/>
  ${snow(36,108,13,'#974431')}${snow(204,108,13,'#974431')}${star(120,83,9,'#f4c56f')}
  <g transform="translate(120 181) rotate(-26)"><ellipse rx="11" ry="6" fill="#74402a"/>
  <path d="M-11 0C1 -5 -1 5 11 0" stroke="#ffda92" stroke-width="1.4" fill="none"/></g>`);

function porcelain(u,v,ink,blue){
  const p=speck(u,v),a=ink[3]/255;
  const flutes=(1-cos(tau*32*u))*.5*clamp((v-.58)*6);
  const band=line(v-.092,.056)+line(v-.956,.031);
  const edge=line(v-.036,.012)+line(v-.156,.012)+line(v-.903,.011);
  const base=blue?[59,137,139]:[251,237,212];
  const mottle=blue?.14*noise(u,v,31,5):0;
  let color=mix(base,blue?[28,63,82]:[24,84,73],clamp(band*1.6));
  color=mix(color,gold,clamp(edge*1.35));
  color=mix(color,ink,a);
  return [flutes*1.08+.19*a+.17*edge-.12*band+.045*p,
    tint(color,.995-.13*flutes-.14*v**4+.038*p+mottle),.62+.23*edge-.15*a];
}

export const sculpts={
  china:{section:[[22,52],[41,63],[104,78],[123,81],[151,84]],svg:chinaArt,
    carve:(u,v,ink)=>porcelain(u,v,ink,false)},
  plum:{section:[[13,94],[32,94],[71,130],[105,139],[120,138],[135,134],[188,91],[210,71],[225,71]],
    svg:plumArt,carve:(u,v,ink)=>porcelain(u,v,ink,true)},
  ironware:{section:[[26,96],[39,124],[85,151],[118,154],[124,154],[158,146],[195,114]],carve(u,v){
    // Raised arare studs in staggered rows, with a brass waist.
    const row=v*9,dx=fract(u*42+.5*(Math.floor(row)%2))-.5,dy=fract(row)-.5;
    const d=hypot(dx,dy),keep=clamp((abs(v-.416)-.042)*34);
    const bead=max(0,1-(d/.365)**2)**1.4*keep;
    const seam=line(v-.416,.018),rim=line(v-.416,.042);
    const p=speck(u,v);
    return [bead*3.65+seam*1.2-.62*rim+.49*p,gray(215+37*bead-59*rim+38*p-50*v**4),.36+bead*.17+.34*seam];
  }},
  chased:{section:[[66,111],[90,103],[114,89],[131,64],[143,36]],carve(u,v){
    const p=speck(u,v),t=u*tau*18;
    const bead=bell((fract(36*u)-.5)*5)*line(v-.845,.042);
    const rim=line(v-.76,.015)+line(v-.925,.014)+line(v-.108,.013);
    const scroll=line(v-.458-.185*cos(t),.025)+line(v-.458+.185*cos(t),.025);
    const cut=clamp(scroll*.94+rim+line(v-.165,.007)+line(v-.715,.007));
    const petal=sin(t)**2*bell((v-.456)*8);
    const z=.48*bead+.47*petal-.37*cut+.024*p;
    const burnish=.96+.018*p+.019*sin(410*v)+.035*noise(u,v,16,4)-.17*v**7;
    return [z,tint(mix([235,168,74],[104,49,20],cut*.84),burnish+.18*bead+.1*petal),.93-.36*cut];
  }},
  clay:{section:[[18,93],[164,125]],carve(u,v){
    const p=speck(u,v),grain=noise(u,v,3,136);
    const wave=abs(fract(u*18)-.5)*2;
    const edge=line(v-.045,.02)+line(v-.31,.022);
    const slip=line(v-.105-.139*wave,.017)+edge;
    const fleck=clamp((p-.29)*11);
    const m=1+.11*p+.1*grain+.1*noise(u,v,22,7)-.23*fleck-.27*bell(v*15)-.29*v**7;
    return [.53*p+.4*grain-.65*slip+.27*sin(tau*v*13),
      tint(mix([193,93,60],[250,202,133],clamp(slip)),m),.14+.22*slip];
  }},
  beaker:{section:[[69,97],[180,97],[190,97],[195,97],[230,97]],carve(u,v){
    const p=speck(u,v),surface=.221+.01*noise(u,v,26,5)+.013*p;
    const crema=clamp(1-(v-surface)*9);
    const brew=mix([70,29,17],[222,141,72],crema*.83+.09*sin(v*17));
    const glint=line(v-surface,.017);
    const cup=v<surface?[141,149,147]:brew;
    return [.023*p+.28*glint,tint(mix(cup,[255,214,156],glint),.98+.04*p-.31*v**7),.73];
  }},
  label:{width:147,height:160,svg:labelArt,carve(u,v,ink){
    const p=speck(u,v),print=clamp((202-ink[1])/100);
    return [.04*p-.08*print,tint([...ink],1+.058*p+.023*noise(u,v,11,11)-.095*(2*v-1)**8),.17+.1*print];
  }},
};

// Pour the milk in nested strokes, then pull through the centre.
const rosetta=stamp(240,240,`<g fill="#fff3d5" transform="rotate(-12 120 120)">
  ${repeat(7,i=>`<g transform="translate(120 ${178-15*i}) scale(${1.06-i*.102} ${1.05-i*.082})">
    ${repeat(2,j=>`<path transform="scale(${j?-1:1} 1)" d="M0 9C-16 -7 -42 7 -65 -34Q-72 -45 -72 -50C-82 -20 -51 11 -22 9Q-11 9 0 13"/>`)}
  </g>`)}
  <path d="M120 86C113 77 84 59 101 46Q112 36 120 50Q130 35 141 47C155 63 126 78 120 86Z"/>
  <path d="M120 58 Q111 113 120 211Q125 198 125 155Q122 86 120 58"/>
</g>`);

function drink(u,v,ink){
  const x=2*u-1,y=2*v-1,r=hypot(x,y);
  const p=speck(u,v),cloud=noise(u,v,13,13),m=r+.055*cloud+.024*p;
  const edge=line(m-.91,.077),bubble=clamp((p-.217)*12)*edge;
  let color=ink?mix([124,55,23],[220,141,67],.26+.67*edge+.39*cloud+.15*sin(43*m)):
    mix([104,43,18],[203,121,44],.47+.25*r+.2*cloud);
  const foam=ink?ink[3]/255:0;
  color=mix(color,ivory,foam);
  return [.55*foam+.45*edge+.12*p-.66*bubble,
    tint(color,1+.074*p+.28*bubble-.26*line(r-1,.045)),ink?.36-.18*foam:.63];
}

function hide(u,v,belt){
  const p=speck(u,v),wrinkle=noise(u,v,51,30),pores=abs(wrinkle+p*.29);
  const d=min(u,1-u),t=belt?d:min(d,min(v,1-v)*.58);
  const fold=belt?.135:.034;
  const holes=line(t-fold,belt?.036:.006);
  const across=belt?fract(v*26):fract((t===d?v*36:u*60));
  const thread=holes*clamp(3.2-8*abs(across-.5));
  const crease=line(t-fold*.54,belt?.02:.006);
  const leather=gray(224+32*p+38*pores-69*holes-65*crease-45*bell(t*50));
  return [p*.18+pores*.34-.48*crease-.28*holes+.61*thread,
    mix(leather,[255,214,162],thread),.29+.16*p-.14*holes];
}

Object.assign(sculpts,{
  latte:{width:148,height:148,svg:rosetta,carve:drink},
  tea:{width:148,height:148,carve:(u,v)=>drink(u,v)},
  croissant:{width:426,height:341,carve(u,v){
    const p=speck(u,v),s=-cos(tau*v),n=noise(u,v,22,11);
    const q=u*6+.105*cos(tau*v)+.09*n+.021*p;
    const lip=fract(q),f=fract(q*6+.27*n+.12*p);
    const fold=.94*bell((lip-.10)*9)-.46*bell((lip-.97)*15);
    const flakes=(1-f)**3-.6*bell((f-.87)*9);
    const m=clamp(.58+.24*s-.28*abs(2*u-1)+.2*n+.27*p);
    const hue=mix([117,44,17],[234,143,45],m);
    const c=mix(hue,[255,213,125],clamp(fold*.72+flakes*.4+.12));
    return [1.7*fold+.65*flakes+.46*p+.76*n,tint(c,.96+.17*p),.19+.23*m];
  }},
  cinnamon:{width:194,height:194,carve(u,v){
    const a=u*2-1,b=v*2-1,r=hypot(a,b),p=speck(u,v);
    const spiral=fract(3.25*r-Math.atan2(b,a)/tau+.03*noise(u,v,10)+.022*p);
    const roll=sin(spiral*Math.PI),glaze=fract(2.28*b+.52*a+.124*sin(7*a)+.03*p);
    const syrup=bell((glaze-.5)*11)*clamp(6-6*r);
    const c=mix([100,43,23],[243,164,75],roll**.85);
    return [5*roll+2.7*syrup+.57*p,tint(mix(c,ivory,syrup),1+.17*p),.29+.26*syrup];
  }},
  leather:{width:710,height:410,carve:(u,v)=>hide(u,v,false)},
  strap:{width:54,height:356,carve:(u,v)=>hide(u,v,true)},
  leaf:{width:84,height:184,carve(u,v){
    const x=2*abs(u-.5),p=speck(u,v),mid=line(x,.029);
    const side=fract(v*9+2*x-.54*x*x+.05*noise(u,v,8,23));
    const vein=bell((side-.5)*13)*(1-x);
    return [.68*mid+.24*vein+.047*p+.18*sin(tau*side),
      gray(206+48*mid+28*vein-32*x+25*p+35*(1-v)+32*noise(u,v,5,11)),.31-.14*x];
  }},
  sponge:{width:194,height:45,carve(u,v){
    const p=speck(u,v),pores=clamp((noise(u,v,71,15)+p*.6-.16)*4.9);
    const crust=clamp(1-v*14)+clamp(1-(1-v)*18);
    return [-1.06*pores+.38*p,tint(mix([251,193,111],[177,91,35],crust*.78),1-.24*pores+.19*p),.06];
  }},
  berry:{section:[[0,19],[23,36],[67,29],[77,8]],carve(u,v){
    const p=speck(u,v),j=v*7;
    const x=fract(u*17+Math.floor(j)*.5)-.5,y=fract(j)-.5;
    const socket=bell(x*5)*bell(y*3.4);
    const seed=bell(x*10)*bell(y*5.7);
    const fruit=mix([159,14,32],[252,67,47],.23+.67*v+.18*p);
    return [-1.45*socket+1.66*seed+.17*p,tint(mix(fruit,[255,217,109],seed),1-.35*socket+.041*p),.42+.17*p];
  }},
  saucer:{width:240,height:240,carve(u,v){
    const r=2*hypot(u-.5,v-.5),a=Math.atan2(v-.5,u-.5);
    const edge=line(r-.937,.016)+line(r-.682,.009);
    const scallop=bell((r-.832-.039*cos(20*a))*80);
    const bead=bell((r-.84)*66)*max(0,cos(20*a))**3;
    let c=mix([253,238,216],[29,93,81],clamp(1-abs(r-.943)*13));
    c=mix(c,gold,clamp(edge+.89*scallop+.63*bead));
    return [.26*edge+.19*scallop+.42*bead,tint(c,1-.34*bell((r-.49)*9)),.53+.31*edge];
  }},
  metal:{width:216,height:80,carve(u,v){
    const p=noise(u,v,6,80),q=speck(u,v);
    return [.016*p+.01*q,gray(235+14*p+8*q-36*(2*v-1)**8),.88+.09*p];
  }},
  wood:{width:280,height:91,carve(u,v){
    const p=speck(u,v),q=noise(u,v,5,6);
    const grain=fract(v*19+q*2.7+sin(tau*u*2)*.27+.22*p);
    return [.07*grain+.045*p,gray(210+38*grain+38*p+27*q-33*bell(grain*5)),.26+.14*grain];
  }},
  glaze:{width:90,height:90,carve(u,v){
    const p=speck(u,v);
    return [.022*p,gray(250+8*p-18*(2*v-1)**8),.6+.035*p];
  }},
  ganache:{width:164,height:158,carve(u,v){
    const p=speck(u,v),stripe=fract(5*u+v+.13*sin(tau*v)+.009*p);
    const curl=bell((stripe-.5)*16);
    return [.94*curl+.085*p,mix([65,24,17],[196,105,58],curl),.47+.09*curl];
  }},
  crust:{width:280,height:125,carve(u,v){
    const p=speck(u,v),flour=clamp((p+noise(u,v,8,6)-.11)*3.4);
    return [.68*p+.09*flour,gray(226+p*52+flour*22-44*v**5),.18+.09*p];
  }}
});
