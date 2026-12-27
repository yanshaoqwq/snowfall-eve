'use strict';
// The same four corner bays are cut open in streetDoors for the real flats.
const loungeBays=4;
// Street façades use a local horizontal axis and outward depth. The same
// treatment wraps around the intersection instead of leaving blank side walls.
function facade(g,x,z,side,width,floors,type,sign,shop,venue) {
  const block=(u,out,w,d,h)=>g.block(x+(side?out*side:u),z+(side?-side*u:out),side?d:w,side?w:d,h);
  const box=(u,y,out,w,h,d,c,m=0)=>g.box(x+(side?out*side:u),y,z+(side?-side*u:out),side?d:w,h,side?w:d,c,m);
  const pane=(u,y,out,w,h,t,b,room)=>g.panel(x+(side?out*side:u),y,z+(side?-side*u:out),w,h,t,side,b,0,0,room);
  const cols=Math.round(width/(type===1?2.72:3.23)), bay=width/cols;
  const wall=type===1?0x61778a:0x8995a2;
  const tower=type===1 && floors>=9 && g.s.id===1;
  const flats=!!venue?.levels;
  const curtain=tower&&z< -21&&Math.abs(x)<56;
  const podium=venue?.officePodium;
  const office=!flats&&(type===1||podium);
  const frame=type===0?0x5b4a4b:type===1?0x526d80:0x6e7780;
  const plan=venue&&roomPlan(venue.kind,venue.id);
  const height=4.05+floors*3.12;
  let entrance;
  block(0,.06,width,.12,3.3);
  for(let i=0;i<cols;i++){
    const u=(i+.5)*bay-width/2;
    const kind=tower?(i%4===2?14:i%3===0?3:1):shop?(sign===6?14:sign===5?2:i%3===2?1:3):g.r()>.53?2:0;
    const entry=i===Math.trunc(cols/2);
    box(u,1.7,.035,bay-.12,3.27,.12,iron);
    // Keep the first display on each side of the door. Beyond it, masonry
    // and glazed bays repeat at different intervals for each business.
    const solidShop=solidBay(plan,i,Math.trunc(cols/2));
    if(solidShop){
      box(u,1.65,.108,bay-.24,2.82,.16,type===1?0x45556b:0x885345,wallFinish.brick);
      box(u,2.51,.215,bay-.32,.073,.12,0xffd39a,1);
    }else pane(u,1.65,.108,bay-.24,2.82,kind,tower?1.17:kind?.87:.72);
    if(entry){
      const door=bay*.69;
      const dx=x+(side?side*.66:u),dz=z+(side?-side*u:.66);
      const entryDoor=venue&&threshold(venue,dx,dz,side,side?0:1,door);
      if(entryDoor)Object.assign(entryDoor,{glass:true,recess:.449,top:2.61,canopy:curtain});
      function drawEntry(active){
        if(!active){
          box(u,.23,.26,bay,.23,.39,slate);
          box(u,.37,.26,bay,.10,.42,ice);
          return;
        }
        block(u,.106,door,.212,2.6);
        block(u,.265,.26,.13,1.4);
        for(const dir of [-1,1]){
          const start=g.data.n;
          // A single two-sided pane and its metal rails, with no opaque core.
          for(const y of [.075,2.56])box(u+dir*door/4,y,.148,door/2,.116,.11,iron);
          box(u+dir*(door*.5-.029),1.32,.148,.058,2.58,.11,iron);
          g.panel(x+(side?side*.211:u),1.32,z+(side?-side*u:.211),door-.12,2.38,kind===3?14:2,side,.92,dir);
          box(u+dir*.018,1.32,.24,.036,2.48,.091,iron);
          box(u+dir*.11,1.14,.306,.037,.52,.048,0x9f8865);
          entryDoor?.leaves.push({start,end:g.data.n,dir});
        }
        box(u,.049,.33,door+.18,.1,.63,slate);
        if(tower&&side!==-1){
          box(u,3.26,1.63,3*bay,.22,3.29,iron);
          box(u,3.41,1.67,3*bay+.08,.13,3.34,ice);
          box(u,3.21,3.292,3*bay,.084,.025,0xffdaa4,1);
          for(const dir of [-1,1]){
            const p=u+dir*bay*1.42;
            const anchor=(y,v)=>[x+(side?side*v:p),y,z+(side?-side*p:v)];
            g.rod(anchor(5.36,.21),anchor(3.39,3.01),.045,slate,6);
            g.point(...anchor(3.12,3.18),white,.19,.86);
          }
        }
      }
      if(entryDoor){entrance=entryDoor;entryDoor.draw=drawEntry}
      else drawEntry(true);
    }
    if(tower||kind===3||kind===2) {
      g.pool(x+(side?side*1.2:u),z+(side?-side*u:1.25),side?4.5:2.9,side?2.9:4.5,shop?'#ffb969':'#ffffdf',.50);
    }
    box(u,1.65,.122,.058,2.91,.06,iron);
    box(u,2.57,.125,bay,.074,.07,iron);
    box(u-bay*.5,1.72,.16,.15,3.33,.38,wall);
    if(tower)block(u-bay*.5,.315,.32,.63,4);
    else block(u-bay*.5,.175,.15,.35,3.38);
    if(!entry){
      // Keep the cap below the display floor and its miniature houses.
      box(u,.16,.26,bay,.32,.39,slate,wallFinish.stone);
      box(u,.37,.26,bay,.10,.42,ice);
      if(curtain){
        // Recess the glass behind a warm reveal and a deep display sill.
        // All parts fit in the depth of the existing structural columns.
        for(const dir of [-1,1]){
          box(u+dir*(bay/2-.101),1.69,.312,.059,2.65,.375,0x263f56);
          box(u+dir*(bay/2-.14),1.69,.338,.024,2.59,.037,0xffd49a,1);
        }
        box(u,.465,.332,bay-.22,.094,.45,0x754431);
        box(u,2.968,.33,bay-.21,.116,.43,0x283a48);
        box(u,2.901,.382,bay-.3,.027,.095,0xffcf89,1);
        if(i%3!==1){
          const point=(a,h,d)=>[x+(side?side*d:a),h,z+(side?-side*a:d)];
          // Snow-capped miniature village in the window, leaving eye level clear.
          for(let j=-1;j<=1;j++){
            const a=u+j*.543,h=.746+.084*((i+j+4)%3),v=.295+.042*j;
            box(a,(.506+h)/2,v,.375,h-.506,.198,[0xae5941,0x396565,0x975938][j+1]);
            for(const dir of [-1,1]){
              const ridge=point(a,h+.155,v+.121),edge=point(a+dir*.22,h,v+.121);
              const slope=dir*.576;
              g.face(ridge,edge,point(a+dir*.22,h,v-.114),point(a,h+.155,v-.114),ice,0,[side?0:slope,.817,side?-side*slope:0]);
              g.face(ridge,edge,point(a,h,v+.121),null,0x773b25,0,[side,0,side?0:1]);
              box(a+dir*.085,h-.122,v+.106,.075,.101,.014,0xffca68,1);
            }
            box(a,h-.089,v+.107,.056,.178,.018,0x58342c);
            if(j===0)box(a+.119,h+.143,v-.046,.059,.176,.066,0x874338);
          }
        }
      }
    }
    if(tower){
      // Recessed curtain wall between projecting fins and a lit cornice.
      const axis=u-.5*bay;
      const fin=flats?(i%2?.09:.27):curtain&&i%3!==0?.14:.44;
      box(axis,height*.5+2,.18+fin*.5,flats?.23:curtain?.106:.22,height-3.85,fin,flats?0x746258:curtain?0x37516a:0xb6b9b5);
      box(axis+.026,height*.5+2,.19+fin,.054,height-3.85,.023,flats?0xad9180:curtain?0x81bce0:0xe8e6d8);
      box(axis,2,.29,.32,4,.68,0xc5bba5);
      box(u,3.02,.86,bay-.07,.069,.155,0xffd595,1);
      box(u,height-.27,.36,bay,.115,.108,flats?0x938577:0x607c94);
      g.point(x+(side?side*.69:axis),3.97,z+(side?-side*axis:.69),white,.147,.57);
    }
    for(let f=0;f<floors;f++){
      const floor=4.05+f*3.12;
      const random=g.r();
      const tile=tower?(random<.28?1:random>.68?2:random<.35?14:0):
        random<(type===1?.48:.31)?(g.r()>.40?1:14):random>.87?2:0;
      const brightness=.61+g.r()*.48;
      const furnished=flats&&(side||i>=cols-loungeBays);
      const room=g.s.id===1&&floors>=4&&!furnished?
        upperRoom(x,z,f,i,flats?cols-loungeBays:cols,bay,office):null;
      // The first opening of each apartment reaches the balcony deck.
      // Remaining bays are windows above a solid knee wall.
      const balcony=type===0&&!podium&&room;
      const exit=balcony&&room.offset-bay*.5<=-room.span*.5+.001;
      // A balcony door has a threshold, no sill. Keep its walking line
      // free of pots, books, the sleeping cat and the blind pull.
      if(exit)room.ledge=0;
      const w=flats?bay-.24:podium?bay-.43:type===1?bay-.09:type===0?bay*.71:bay*.59;
      const h=flats?2.07:exit?2.13:podium?2.31:type===1?2.75:type===0?1.94:1.66;
      const y=floor+(flats?1.625:exit?1.375:1.46);
      box(u,y,.04,w+.15,h+.19,.15,iron);
      if(flats){
        // The street-facing return shares the lounge. Keep the exterior
        // sill, head and spandrel exactly at the cuts used by shopGlazing.
        const zone=side?apartmentZone((i-Math.trunc(cols/2))*bay):0;
        const power=apartmentLights[f][zone];
        // The bedrooms have solid headboard walls. Their privacy blinds
        // must never show a second, invented living room behind the wall.
        if(room){
          room.ledge=7;
          room.light=Math.max(.085,Math.min(.59,apartmentLights[f][0]*.61+apartmentLights[f][1]*.21));
        }
        pane(u,y,.139,w,h,power>.45?1:0,power>.45?power:.42+power,room);
        box(u,floor+.067,.15,bay,1.04,.207,0x514c51);
        box(u,floor+.458,.252,bay-.16,.103,.283,0x998776);
        box(u,floor+.534,.263,bay-.16,.057,.298,ice);
        box(u,y,.167,.05,h,.067,0x403d43);
        box(u,floor+2.12,.165,w,.046,.062,0x534848);
        // Opaque upper bedroom walls are screened with recessed blinds.
        if(!furnished){
          box(u,y+.91,.187,w,.214,.059,0x55515a);
          box(u,floor+.99,.19,w,.055,.069,0x655b5a);
        }
      }else if(curtain){
        pane(u,y,.139,bay-.055,2.79,tile,brightness,room);
        box(u,y,.185,.056,2.79,.09,0x192f43);
        box(u,floor-.02,.16,bay,.36,.18,0x203b55);
        if(f===1||f===floors-1)box(u,floor-.06,.29,bay,.063,.08,0x7b98ab);
      }else pane(u,y,.13,w,h,tile,brightness,room);
      if(tower&&f===0){
        if(!flats)box(u,4.18,.48,bay-.09,.073,.084,0xffc67b,1);
        const px=x+(side?side*.93:u),pz=z+(side?-side*u:.93);
        g.glow(px,3.74,pz,0xff8e42,4.3,.16);
        g.pool(px,pz,side?5:2.7,side?2.7:5,'#ffc069',.67);
      }
      if(curtain||flats)continue;
      // Metal bays share a jamb, while the apartment reveals stand apart.
      box(u-w*.5-.045,y,.17,.075,h+.12,.15,frame);
      if(type!==1||i===cols-1)box(u+w*.5+.045,y,.17,.075,h+.12,.15,frame);
      if(type===0&&!podium)box(u,y+h*.5+.05,.18,w+.13,.07,.2,ice);
      box(u+(exit?0:w*.13),y,.154,.062,h,.058,iron);
      if(exit){
        box(u+.11,floor+1.32,.212,.036,.34,.063,0xb8a387);
        box(u,floor+.318,.155,w+.15,.053,.305,iron);
      }else{
        if(type===1||f%2===0)box(u,y+h*.24,.154,w,.06,.054,iron);
        box(u,y-h*.5-.07,.19,w+.18,.13,.42,slate);
        box(u,y-h*.5+.012,.22,w+.18,.06,.41,ice);
      }
      if(podium){
        // Office piers continue through the lower storeys, with a solid
        // parapet in place of the neighbouring residential balconies.
        box(u-bay*.5+.075,y,.229,.263,3.12,.33,0x596576,wallFinish.stone);
        box(u,y-1.37,.178,bay-.16,.37,.265,0x36495a);
      }else if(type===0) {
        // Keep the slab attached, with its outer ends inside the corner posts.
        const edge=i===0?-1:i===cols-1?1:0;
        box(u-edge*.025,floor+.2,.52,bay-Math.abs(edge)*.05,.2,1.06,slate);
        box(u,floor+.59,.985,bay,.58,.089,0x56677a);
        box(u,floor+1.37,.985,bay,.055,.06,iron);
        box(u,floor+1.43,.985,bay,.065,.088,ice);
        box(u,floor+1.112,.984,bay,.476,.028,0x435365);
        for(let j=0;j<3;j++)box(u-bay/2+j*bay/3,floor+1.12,1.013,.038,.5,.054,iron);
        if(balcony?exit:i%3===0)box(u-bay/2+.054,floor+1.72,.51,.10,2.94,1.02,wall);
        if(i===cols-1)box(u+bay/2-.054,floor+1.72,.51,.10,2.94,1.02,wall);
      }
    }
  }
  // Inset the ends into the corner posts. Otherwise the end caps share
  // a plane with the perpendicular shell all the way up the block.
  box(0,3.61,.19,width-.08,.89,.39,iron);
  if(curtain){
    // A cantilevered glazed canopy spans the shop frontage. No columns or
    // new panes at street level, so the existing opening remains usable.
    box(0,3.45,1.44,width,.086,2.78,0x395a70);
    box(0,3.43,2.86,width,.125,.082,0xf8cb8d,1);
    box(0,3.58,2.79,width,.13,.24,ice);
    for(let j=0;j<=cols;j++){
      const u=j*bay-width/2;
      const at=(y,v)=>[x+(side?side*v:u),y,z+(side?-side*u:v)];
      box(u,3.52,1.44,.086,.12,2.75,slate);
      g.rod(at(4.62,.32),at(3.5,2.66),.037,0x83a4bc,5);
      for(const v of [.64,2.47])g.rod(at(3.33,v),at(3.33,v+.25),.054,0xffe1b5,6,.054,1);
      g.point(...at(3.32,2.56),0xffbf79,.136,.89);
    }
    for(const dir of [-1,1]){
      if(!flats){
        box(dir*(width/2-.52),height*.5+2,.75,.9,height-4,.48,0x344757);
        box(dir*(width/2-.52),height*.5+2,1.01,.064,height-4,.052,0x80a1b8);
      }
      const end=dir*(width/2-.09);
      box(end,height*.5,.23,.24,height,.66,0x193343);
      for(let j=0;j<floors;j++){
        const y=4.05+3.12*j;
        box(end-dir*.388,y,.583,1.218,.209,1.057,0x4e7489);
        box(end-dir*.388,y+.139,.583,1.25,.074,1.108,ice);
      }
    }
  }
  if(shop){
    const signboard=()=>{
      pane(0,3.62,.398,4.53,.81,sign,1);
      if(side&&!(tower&&side<0)){
        box(width*.37,3.16,1.17,.13,2.1,.84,iron);
        g.panel(x+side*1.17,3.16,z-side*width*.37+.075,.81,2.05,15);
      }
      for(let j=0;j<width*3;j++){
        const u=j/3-width/2;
        g.point(x+(side?.85*side:u),3.01+.07*Math.cos(u*3),z+(side?-side*u:.85),white,.028,.77);
      }
    };
    if(entrance)entrance.signboard=signboard;
    else signboard();
  }
  box(0,3.16,.51,width+.22,.16,1.05,slate);
  box(0,3.28,.79,width+.27,.13,.54,ice);
  for(let f=1;f<floors;f++){
    box(0,3.92+f*3.12,.03,width-.08,.14,.28,slate);
  }
  box(0,height,.17,width+.34,.32,.44,iron);
  box(0,height+.24,.18,width+.36,.21,.50,ice);
  for(let u of [-1,1])box((width/2-.12)*u,height/2,.18,.14,height,.2,wall);
}

// Blind walls along the service lanes. A stair bay on the office blocks
// and brick piers on the apartments leave the actual shop glazing alone.
function serviceWall(g,x,z,nx,nz,length,floors,office){
  const h=4.05+floors*3.12;
  const at=(u,y,out)=>[x+nz*u+nx*out,y,z-nx*u+nz*out];
  const box=(u,y,out,w,t,d,c,m=0)=>g.box(...at(u,y,out),nx?d:w,t,nx?w:d,c,m);
  const trim=office?0x506a7c:0x684942;
  const bays=Math.max(3,Math.round(length/(office?4.1:5.1))),bay=length/bays;
  const stair=(Math.floor(bays*.5)+.5)*bay-length*.5;
  box(0,.44,.07,length,.88,.16,slate,wallFinish.stone);
  box(0,.92,.093,length+.08,.08,.21,ice);
  box(0,h-.27,.096,length+.1,.24,.24,iron);
  for(let i=0;i<=bays;i++){
    const u=(i/bays-.5)*(length-.32);
    box(u,h*.5,.064,office?.14:.31,h-.5,.15,trim,office?0:wallFinish.brick);
  }
  // Shallow louvred grilles at street level, under projecting snow caps.
  for(const edge of [-1,1]){
    const u=edge*(length-bay)*.5;
    box(u,2.09,.045,1.74,1.17,.105,iron);
    for(let i=0;i<6;i++)box(u,1.64+i*.18,.122,1.59,.06,.084,trim);
    box(u,2.73,.107,1.9,.095,.20,ice);
  }
  const pipe=Math.sign(nx||nz)*(length/2-.53);
  g.rod(at(pipe,.18,.145),at(pipe,h-.29,.145),.064,iron,7);
  box(stair,(h+3.86)*.5,.06,bay*.70,h-3.86,.14,iron);
  for(let f=0;f<floors;f++){
    const y=3.86+f*3.12;
    box(0,y,.083,length,.128,.19,office?0x758895:slate);
    if(!office||!f)box(0,y+.101,.104,length,.074,.23,ice);
    box(pipe,y,.157,.184,.13,.178,slate);
    // Frosted stair glass follows the half-landings. It has no view into
    // a playable room and must not compete for the planar shop reflection.
    for(const dir of [-1,1]){
      const u=stair+dir*bay*.158,v=y+1.59+dir*.36;
      const warm=(f+Math.round(x+z)+dir)%3===0;
      const c=warm?0xc48e5f:office?0x49708a:0x46576b;
      const w=bay*.141;
      g.face(at(u-w,v-.81,.139),at(u+w,v-.81,.139),at(u+w,v+.81,.139),at(u-w,v+.81,.139),c,warm?1:0);
      box(u,v-.85,.146,2*w+.07,.076,.092,trim);
    }
  }
}

function building(g,sign,x,z,w,d,floors,type,front,shop) {
  if(type===4){
    residentialRow(g,x,z,w,d);
    return;
  }
  let venue;
  if(g.s.id===1){
    const home=x<0&&Math.abs(z+35.5)<.01,cafe=x<0&&Math.abs(z+61.9)<.01;
    if(cafe)sign=4;
    const kind=home?'home':cafe?'cafe':shop?shopTypes[sign-4]:['gifts','tea','toys','inn'][g.buildings.length%4];
    venue=address(g,x,z,kind,w,d);
    if(home){shop=false;venue.levels=[0,...Array.from({length:floors},(_,i)=>4.05+i*3.12)]}
  }
  const stepped=g.s.id===1&&z< -73&&z> -94&&Math.abs(x)<55;
  if(stepped)venue.officePodium=true;
  const h=4.05+floors*3.12;
  const color=[0x56687e,0x34475a,0x635b5d,0x83909b,0,0x4a3338][type];
  g.buildingShell(x,z,w,h,d,color,type===1||stepped?wallFinish.stone:wallFinish.brick);
  if(venue){
    const side=Math.sign(x);
    // Stop blind service walls just short of the glazed elevations. Their
    // coplanar corner faces used to flicker when the camera crossed a turn.
    const office=stepped||type===1&&!venue.levels;
    serviceWall(g,x+side*w/2,z,side,0,Math.max(1,d-.22),floors,office);
    if(z<0)serviceWall(g,x,z-d/2,0,-1,Math.max(1,w-.22),floors,office);
  }
  g.box(x,h+.19,z,w+.38,.42,d+.38,ice);
  if(!stepped&&!(type===1&&floors>=9&&z<0)){
    g.box(x+w*.13,h+.88,z,w*.28,1.45,d*.38,slate);
    g.box(x+w*.13,h+1.67,z,w*.28+.14,.15,d*.38+.15,ice);
  }
  if(type===1&&floors>=9&&g.s.id===1&&z<0&&!stepped){
    // Recessed mechanical floor and a staggered luminous crown.
    const sx=x+Math.sign(x)*1.67,sz=z-.53;
    g.box(sx,h+1.83,sz,w-6,3.31,d-4,0x263f55);
    g.box(sx,h+3.61,sz,w-5.73,.24,d-3.74,ice);
    for(let j=0;j<5;j++){
      g.box(sx,h+.71+j*.52,sz,w-5.84,.153,d-3.84,j===4?0x7894ac:0x456783);
    }
    for(let k=0;k<3;k++){
      g.box(sx-3.2+k*3.21,h+4.38,sz,2.62,1.53,3.93,slate);
      g.box(sx-3.2+k*3.21,h+5.18,sz,2.73,.19,4.12,ice);
    }
  }
  // Two stepped office towers close the long perspective beyond the shops.
  if(stepped){
    const levels=x<0?10:6,top=h+.45+levels*3.27;
    g.box(x,h+.32,z,w-.83,.64,d-.83,0x34475a);
    g.box(x,h+.67,z,w-.67,.08,d-.67,ice);
    g.box(x,(h+top)/2,z,w-1.8,top-h,d-1.8,0x152d48);
    for(let j=0;j<levels;j++){
      const y=h+2.07+j*3.27;
      // Continue the floor plates around the block. On the service
      // elevations a solid core takes the place of the central offices.
      for(const [nx,nz] of [[0,1],[-Math.sign(x),0],[0,-1],[Math.sign(x),0]]){
        const span=(nx?d:w)-1.8,n=Math.round((span+1.8)/(type===1?2.72:3.23)),bay=span/n;
        const px=x+nx*(w/2-.88),pz=z+nz*(d/2-.88);
        const utility=nz<0||nx===Math.sign(x);
        // Each service elevation is two independent wings. The central
        // solid core occupies one bay on odd rows and two on even rows.
        const wing=utility?Math.floor((n-1)/2):n;
        for(let k=0;k<n;k++){
          const u=(k+.5)*bay-span/2;
          const dx=px+nz*u,dz=pz-nx*u;
          if(k>=wing&&k<n-wing){
            if(!j)g.box(dx+nx*.09,(top+h)/2,dz+nz*.09,nx?.26:bay,top-h,nx?bay:.26,0x45596d,wallFinish.stone);
            continue;
          }
          const first=k<wing?0:n-wing;
          const room=upperRoom(px+nz*first*bay,pz-nx*first*bay,j,k-first,wing,bay,true);
          g.panel(dx,y,dz,(nz<0?-1:1)*(bay-.14),2.84,2,nx,1,0,0,room);
          if(!j){
            const axis=u-bay*.5+.018;
            g.box(px+nz*axis+nx*.073,(top+h)/2,pz-nx*axis+nz*.073,nx?.23:.115,top-h,nx?.115:.23,0x537085);
          }
        }
      }
      g.box(x,y+1.53,z,w-1.49,.19,d-1.49,j%4?0x486780:0x708b9f);
    }
    g.box(x,top+.25,z,w-1.2,.5,d-1.2,ice);
    g.box(x,top+1.55,z,w*.64,2.3,d*.72,slate);
    for(let j=0;j<3;j++)g.box(x,top+.9+j*.76,z,w*.65,.11,d*.73,0x84a0b6);
    g.rod([x,top+2,z],[x,top+8,z],.14,iron,6,.045);
    g.point(x,top+8,z,0xff3838,.21,1.3);
  }
  if(floors>=3&&!stepped&&type!==1){
    g.rod([x,h,z],[x,h+4,z],.038,iron);
    for(let j=0;j<4;j++)g.box(x,h+3+j*.25,z,1.34-j*.18,.035,.04,iron);
  }
  facade(g,x-Math.sign(x)*w/2,z,-Math.sign(x),d,floors,type,sign,shop,venue);
  if(front)facade(g,x,z+d*.5,0,w,floors,type,sign,shop,venue);
  else {
    // The rear elevation is visible from the crossing and northern walk.
    // Keep the original window positions, then add a shallow plinth, lintels,
    // corner piers, and floor courses so the shell is not a blank rectangle.
    const rear=z+d*.5+.08, trim=type===0?0x56677a:type===1?0x8095a5:0x6b6d77;
    g.box(x,.37,rear,w+.22,.74,.18,slate,wallFinish.stone);
    g.box(x,.78,rear,w+.34,.08,.24,ice);
    for(let f=0;f<=floors;f++)
      g.box(x,3.86+f*3.12,rear,w+.16,.095,.16,trim);
    for(const edge of [-1,1]){
      g.box(x+edge*(w/2-.11),h*.5,rear,.2,h-.76,.2,color);
      for(let f=0;f<floors;f++)
        g.box(x+edge*(w/2-.2),5.1+f*3.12,rear+.09,.18,1.82,.16,ice);
    }
    for(let j=0;j<3;j++)for(let k=0;k<floors+1;k++){
      const px=x+(j-1)*w*.27,py=1.9+3.12*k;
      const room=g.s.id===1&&k>0?upperRoom(px,rear,k-1,0,1,w*.27):null;
      g.panel(px,py,z+d/2+.02,w*.13,1.95,g.r()>.8?1:0,0,.74,0,0,room);
      g.windowFrame(px,py,z+d/2,0,1,w*.13,1.95,trim);
    }
    g.box(x,h+.08,rear,w+.34,.18,.26,iron);
    g.box(x,h+.19,rear,w+.4,.1,.31,ice);
  }
  if(type===5) {
    const sx=x-Math.sign(x)*w/2;
    const inner=Math.sign(x);
    for(let i=0;i<4;i++){
      const p=z+((i+.5)/4-.5)*d;
      g.box(sx-inner*1.32,1.72,p,.11,3.42,.13,0x72393e);
      g.block(sx-inner*1.32,p,.11,.13,3.43);
      g.box(sx-inner*.7,3.54,p,1.44,.24,d/4-.035,0x9b3943);
      g.box(sx-inner*.70,3.72,p,1.47,.13,d/4+.08,ice);
      g.box(sx-inner*1.41,3.40,p,.08,.16,d/4,0xffb56b,1);
      g.panel(sx-inner*.23,5.67,p,1.06,2.18,15,-inner);
    }
  }
  if(z>0){
    const far=z-d/2;
    if(venue){
      timberDoor(g,venue,x,far-.66,0,-1,.42,1.38,1.86,2.76);
    }
    for(let j=-1;j<=1;j++){
      const sx=x+j*w*.31;
      g.box(sx,1.59,far-.051,w*.29,2.82,.14,iron);
      g.block(sx,far-.065,w*.29,.13,3);
      g.panel(sx,1.6,far-.13,w*.29-.22,2.55,shop?3:j===0?2:0,0,.83);
      g.box(sx,1.6,far-.18,.095,2.68,.11,iron);
      for(let k=0;k<floors;k++){
        const room=venue&&floors>=4?upperRoom(sx,far,k,0,1,w*.27,type===1):null;
        g.panel(sx,5.46+3.12*k,far-.03,-w*.16,1.75,(k+j)%3===0?1:0,0,.8,0,0,room);
        g.box(sx,4.59+3.12*k,far-.17,w*.18,.16,.38,ice);
      }
    }
    g.box(x,3.61,far-.27,w,1,.62,slate);
    g.box(x,4.13,far-.47,w+.14,.14,.64,ice);
    g.box(x,3.1,far-.56,w,.11,.09,0xffdda8,1);
  }
  g.block(x,z,w,d,h);
}

// A house row has a separate exterior shell and individual thresholds.
function residentialRow(g,x,z,w,d){
  const side=Math.sign(x),front=x-side*w/2;
  const homes=Math.max(2,Math.floor(d/6.2));
  for(let i=0;i<homes;i++){
    const span=d/homes;
    const zz=z-d/2+(i+.5)*span;
    const width=8.9+g.r()*3.8, depth=span-.7;
    const h=5.2+g.r()*1.3;
    const color=[0x777162,0x5a6873,0x797d7e,0x615856][i%4];
    const cx=front+side*(width*.5+.52+g.r()*1.3);
    const facadeX=cx-side*width*.5;
    g.buildingShell(cx,zz,width,h,depth,color,wallFinish.cedar);
    // Neighbours share a .70 m gap. Keep both fascias inside the roof.
    const a=cx-width*.5-.35,b=cx+width*.5+.35,t=zz-depth*.5-.33,f=zz+depth*.5+.33;
    const spine=h+2.06;
    g.face([a,h,t],[b,h,t],[b,spine,zz],[a,spine,zz],ice,0,[0,.88,-.47]);
    g.face([a,spine,zz],[b,spine,zz],[b,h,f],[a,h,f],ice,0,[0,.88,.47]);
    for(const dir of [-1,1]){
      const xx=cx+dir*width*.5,beam=xx+dir*.09;
      g.face([xx,h,t],[xx,h,f],[xx,spine,zz],null,color,wallFinish.cedar,[dir,0,0]);
      // The tie beam runs along the gable, perpendicular to the ridge.
      g.box(beam,h-.09,zz,.18,.18,depth+.60,iron);
      g.box(beam,h+.038,zz,.21,.076,depth+.62,ice);
      g.box(beam,h+.96,zz,.15,1.88,.145,0x684737);
      for(const edge of [-1,1])
        g.rod([beam,h+.08,zz+edge*(depth*.5+.09)],[beam,spine-.14,zz],.075,0x684737,5);
    }
    g.box(cx,h-.095,t+.075,width+.7,.19,.15,iron);
    g.box(cx,h-.095,f-.075,width+.7,.19,.15,iron);
    for(const dir of [-1,1]){
      const end=zz+dir*(depth*.5+.036);
      for(let j=-1;j<=1;j++){
        const windowX=cx+j*width*.27;
        g.box(windowX,4.13,end,1.08,1.35,.11,iron);
        g.panel(windowX,4.13,end+dir*.08,.91,1.17,(i+j+4)%3===0?1:0,0,.74);
        g.windowFrame(windowX,4.13,end,0,dir,.91,1.17,0x684737);
      }
      g.box(cx,2.8,end,width+.04,.10,.14,slate);
      g.panel(cx+width*.22,1.52,end+dir*.032,1.47,1.65,14,0,.72);
    }
    const door=zz-depth*.23,lower=zz+depth*.16;
    g.panel(facadeX-side*.024,1.18,door,1.04,2.3,11,-side,.79);
    g.panel(facadeX-side*.041,1.76,lower,1.73,1.62,i%3===0?2:14,-side,.79);
    g.panel(facadeX-side*.041,4.26,zz,1.64,1.32,i%3===2?0:1,-side,.75);
    g.windowFrame(facadeX,4.26,zz,-side,0,1.64,1.32,0x684737);
    g.windowFrame(facadeX,1.76,lower,-side,0,1.73,1.62,0x684737);
    for(const edge of [-1,1])
      g.box(facadeX-side*.081,1.33,door+edge*.58,.17,2.38,.116,0x684737);
    for(const y of [2.97,5.24]){
      g.box(facadeX-side*.057,y,zz,.19,.14,depth,slate);
      g.box(facadeX-side*.074,y+.11,zz,.205,.09,depth,ice);
    }
    g.box(facadeX-side*.49,.125,door,1.07,.25,1.54,slate);
    g.box(facadeX-side*.52,.255,door,1.12,.07,1.58,ice);
    g.box(facadeX-side*.46,2.79,door,1.14,.16,1.69,iron);
    g.box(facadeX-side*.49,2.93,door,1.18,.16,1.73,ice);
    g.point(facadeX-side*.9,2.48,door-.62,0xffbc8a,.15,1);
    g.pool(facadeX-side*1.3,lower,3.13,2.3,'#ffc689',.48);
    g.block(cx,zz,width+.088,depth+.13,h+1.2);
    g.shadow(facadeX,zz,2.8,depth*.62);
  }
}

function street(g){
  const s=g.s;
  for(let side of [-1,1]){
    let end=-s.setback;
    const plan=side===-1?s.left:s.right;
    for(const [i,[type,floors,len,offset,at]] of plan.entries()){
      if(at!==undefined)end=-at;
      const w=s.widths[type===1?1:0];
      const cx=side*(s.edge+s.sidewalk+w/2+offset),cz=end-len*.5;
      building(g,(i+(side<0?0:2)+s.id)%4+4,cx,cz,w,len,floors,type,true,i===0||type===2||type===5);
      end-=len+2.4;
    }
    for(const dir of [-1,1]){
      for(let j=0;j<(s.id===1?3:4);j++){
        const type=s.id===0?(dir>0?4:0):s.id===1?(j%2?0:1):5;
        const floor=s.id===1?4+j%3:2+j%2;
        const w=j===0?18:20, d=25;
        const gap=dir<0&&s.id===1?6.8:0;
        const xx=side*(s.edge+s.sidewalk+w*.5+j*21.8+dir*.32+gap);
        const zz=dir*(s.setback+d*.5+1.8+(j===2?3.1:0));
        if(dir>0||j>0)building(g,4+j,xx,zz,w,d,floor,type,dir<0,s.id===2||j<2);
      }
      if(dir>0)for(let j=0;j<2;j++){
        const type=s.id===0?4:s.id===1?1:2;
        building(g,5,side*(s.edge+s.sidewalk+10),61+j*18,20,16,s.id===1?6-j:2,type,true,s.id!==0);
      }
    }
    // The glass district connects to actual side streets behind the shops.
    if(s.id===1)continue;
    // Rooftops and warm apartment lights beyond the playable blocks.
    for(let j=0;j<28;j++){
      const x=side*(s.edge+s.sidewalk+19+g.r()*58),z=j<9?-104-g.r()*51:58+g.r()*24;
      const h=g.r()*17+(s.id===1?19:9);
      g.box(x,h/2,z,10,h,8,slate);
      for(let k=0;k<24;k++){
        const y=2+Math.floor(g.r()*(h-3)/2.9)*2.9;
        g.box(x+Math.floor(g.r()*5)*1.8-3.8,y,z+(j<9?4.07:-4.07),1.28,.98,.09,0xd7b698,1);
      }
    }
  }
}

// A fluted copper cupola above a lantern with a window on each facet.
function cupola(g,x,y,z,r){
  const ring=(height,radius,i)=>{
    const a=tau*(i+.5)/16;
    return [x+Math.sin(a)*r*radius,y+r*height,z+Math.cos(a)*r*radius];
  };
  const profile=[
    [0,1.12,ice],[.17,.92,0xe3e9ee],[.42,.76,0xa2b5c2],[1.56,.76,0xb5bcc4],
    [1.7,.98,ice],[1.84,.91,0x326258],[2.12,1,0x347066],[2.52,.91,0x306057],
    [2.9,.53,0x589085],[3.24,.15,0x48766d],[3.47,.07,0xb49868]
  ];
  for(let i=0;i<16;i++){
    for(let j=1;j<profile.length;j++){
      const [h1,r1]=profile[j-1],[h2,r2,color]=profile[j];
      const a=ring(h1,r1,i),b=ring(h2,r2,i);
      g.face(a,ring(h1,r1,i+1),ring(h2,r2,i+1),b,color);
      if(j>5){
        g.rod(a,b,i%2?.027:.048,i%2?0x183f43:0x94a9a7,5);
        // Wind-blown powder catches the leeward seams, leaving the metal visible.
        if(j>=8&&i>=2&&i<8)g.rod(ring(h1,r1+.017,i),ring(h2,r2+.017,i),.078,ice,5,.042);
      }
      if(j===7||j===9)g.rod(b,ring(h2,r2,i+1),.055,ice,5);
    }
    if(i%2) {
      const window=(t,s)=>ring(t,.765,i+s);
      g.face(window(.6,.12),window(.6,.88),window(1.4,.88),window(1.4,.12),0xffe7b9,1);
      g.rod(ring(.4,.77,i),ring(1.57,.77,i),.09,ice,6);
      // Split the lantern glass into two readable panes. These narrow
      // mullions stay inside the existing reveal and add almost no distant
      // geometry, while a side view no longer reads as one flat light card.
      g.rod(window(.61,.5),window(1.39,.5),.041,0xbac2c9,5);
      g.rod(window(.99,.15),window(.99,.85),.035,0xbac2c9,5);
      // Return the splayed jambs to the drum, with a projecting snowy sill.
      for(const u of [.12,.88]){
        const v=u<.5?.062:.938;
        g.face(window(.6,u),window(1.4,u),ring(1.46,.823,i+v),ring(.54,.823,i+v),0x83929d);
      }
      for(const [h,v,c] of [[.6,.54,ice],[1.4,1.46,slate]]){
        g.face(window(h,.12),window(h,.88),ring(v,.823,i+.938),ring(v,.823,i+.062),c);
        g.rod(ring(v,.823,i+.062),ring(v,.823,i+.938),.052,h<1?ice:0xced2cc,5);
      }
    }
  }
  g.box(x,y+r*3.79,z,.081,r*1.04,.081,white,1);
  g.box(x,y+r*3.91,z,r*.57,.071,.077,white,1);
}

function church(g,x,z,h,chapels=false){
  const stone=chapels?0xd5e0ea:0x7c8590,trim=chapels?0xf3f6ff:0xbac2c9;
  const box=(u,y,o,w,t,d,c,m)=>g.box(x+u,y,z+o,w,t,d,c,m);
  const rod=(a,b,r,c)=>g.rod([x+a[0],a[1],z+a[2]],[x+b[0],b[1],z+b[2]],r,c);
  const light=(u,y,o,c,size,p)=>g.point(x+u,y,z+o,c,size,p);
  const pane=(u,y,o,w,t,id)=>g.panel(x+u,y,z+o,w,t,id);
  const venue=g.s.id===1&&address(g,x,z,chapels?'church':'clock',chapels?20:14.6,chapels?34:18);
  const nave=chapels?10:7.3,depth=chapels?31.5:15.4;
  box(0,4.33,-depth/2,nave*2,8.66,depth,stone,wallFinish.stone);
  g.block(x,z-depth/2,nave*2,depth,8.66);
  // Keep the stone courses below the sills and above the arched glass.
  for(const side of [-1,1]){
    const wallX=x+side*(nave+.09),wallZ=z-depth/2;
    for(const y of [.82,2.43,8.25])
      g.box(wallX,y,wallZ,.18,.105,depth-.44,trim);
    g.box(x+side*(nave+.14),4.35,z-depth+.21,.28,7.7,.34,stone);
  }
  const rear=z-depth-.10;
  g.box(x,.68,rear,nave*2,.28,.22,trim);
  for(const y of [1.56,7.68,8.38])g.box(x,y,rear,nave*2,.11,.21,trim);
  for(const side of [-1,1])g.box(x+side*(nave-.38),4.34,rear,.26,7.76,.22,stone);
  g.block(x,z-.64,5.10,5.47,h*.684);
  g.shadow(x,z,12,5);
  for(const side of [-1,1]){
    const a=side*nave;
    if(chapels){
      const u=side*10.58;
      box(u,4.85,-3.11,3.92,9.7,6.32,stone,wallFinish.stone);
      g.block(x+u,z-3.1,4.24,6.81,9.7);
      // Low hip roofs leave the silhouette to the belfry and crossing dome.
      for(const dir of [-1,1]){
        const peak=[x+u,11.82,z-3.11],a=x+u+dir*2.36;
        g.face([a,9.74,z+.51],[a,9.74,z-6.73],peak,null,ice,0,[dir*.66,.75,0]);
        const k=z-3.11+dir*3.62;
        g.face([x+u-2.36,9.74,k],[x+u+2.36,9.74,k],peak,null,ice,0,[0,.86,dir*.51]);
        const sx=x+u+side*1.99;
        g.panel(sx,5.04,z-3.11+dir*1.46,1.63,4.01,9,side);
      }
      for(const y of [.6,2.44,7.77,9.49]){
        box(u,y,-3.1,4.12,.32,6.76,slate);
        box(u,y+.21,-3.1,4.24,.14,6.81,ice);
      }
      pane(u,5,.08,1.73,4.19,9);
      for(const dir of [-1,1])box(u+dir*1.1,4.49,.19,.28,3.63,.37,trim);
      for(let i=0;i<14;i++){
        const arc=t=>[u+1.1*Math.cos(t),6.3+1.1*Math.sin(t),.19];
        rod(arc(i*tau/28),arc((i+1)*tau/28),.156,trim);
      }
      g.pool(x+u,z+.78,4.18,5.1,'#ffda96',.72);
      g.drift(x+u,-.03,z+.27,2.53,.68,1.27);
    }
    // Sloped snow-covered roof, buttresses and stained-glass side aisles.
    g.face([x+a,8.6,z],[x,13.5,z],[x,8.6,z],null,stone,wallFinish.stone,[0,0,1]);
    g.face([x+a*1.05,8.78,z+.48],[x,13.92,z+.48],[x,13.92,z-depth-.4],[x+a*1.05,8.78,z-depth-.4],ice,0,[side*.62,.81,0]);
    rod([a*1.05,8.64,.48],[0,13.78,.48],.21,trim);
    g.face([x+a,8.6,z-depth],[x,13.5,z-depth],[x,8.6,z-depth],null,stone,wallFinish.stone,[0,0,-1]);
    if(chapels){
      for(let j=0;j<3;j++){
        const u=side*(1.8+2.8*j);
        g.panel(x+u,4.58,z-depth-.04,1.94,5.62,9);
        for(const dir of [-1,1])box(u+dir*1.09,3.93,-depth-.086,.17,4.54,.21,trim);
        const arch=t=>[u+1.09*Math.cos(t),6.2+1.29*Math.sin(t),-depth-.12];
        for(let k=0;k<10;k++)rod(arch(k*Math.PI/10),arch((k+1)*Math.PI/10),.094,trim);
      }
      box(side*7.94,4.12,.04,1.8,8.24,.24,slate);
    }
    for(let j=0;j<(chapels?8:4);j++){
      const o=-1.7-3.9*j;
      g.panel(x+a+side*.04,5,z+o,1.72,4.77,9,side);
      box(a,3.65,o-1.66,.75,7.3,.71,slate);
      g.block(x+a,z+o-1.66,.75,.71,7.3);
    }
    for(let u of [3.55,4.95,6.35]){
      box(u*side,2.79,.09,1.23,.24,.3,trim);
      pane(u*side,5.18,.04,1.14,4.65,9);
      light(u*side,5,.12,0xffb469,.41,.37);
      g.pool(x+u*side,z+.48,2.24,4.28,'#ffbb6b',.43);
    }
    for(let i=0;i<2;i++)box(side*(4.25+i*1.4),5,.061,.114,5.18,.14,trim);
    box(side*5.14,2.38,.048,4.59,.15,.20,trim);
    box(side*5.14,.48,.17,4.59,.96,.36,slate);
    box(side*5.14,1.02,.18,4.67,.13,.40,ice);
    g.drift(x+side*5.14,-.02,z+.49,2.78,.42,.79);
    box(a,4.33,.14,.63,8.66,.93,slate);box(a,8.76,.14,.78,.24,1.04,ice);
    box(a,3.3,.69,.46,6.6,.48,stone);
    g.block(x+side*5.14,z+.19,4.67,.38,1.09);
    g.block(x+a,z+.30,.63,1.26,8.66);
  }
  if(chapels){
    const trees=Object.assign(Object.create(g),{r:randomSource(269)});
    cupola(g,x,13.31,z-22.8,2.98);
    // Distinct copper lanterns along the roof ridge and lit side arches.
    for(const side of [-1,1]){
      const end=x+side*10.73,mid=z-22.8;
      // Transverse nave: half-round tympanum, divided rose and recessed arcade.
      g.box(end-side*.82,5.65,mid,1.58,11.3,7.36,stone,wallFinish.stone);
      for(const dir of [-1,1]){
        const k=mid+dir*3.98;
        g.face([end+side*.24,11.3,k],[end+side*.24,14.35,mid],[x,14.35,mid],[x,11.3,k],ice,0,[0,.8,dir*.6]);
        g.face([end,11.22,k],[end,14.35,mid],[end,11.22,mid],null,stone,0,[side,0,0]);
        g.rod([end,11.26,k],[end,14.35,mid],.135,trim);
      }
      g.panel(end+side*.04,10.01,mid,2.51,2.51,10,side);
      // Carved rose window with a recessed inner ring and eight stone petals.
      const rose=(a,r,depth)=>[end+side*depth,10.01+Math.sin(a)*r,mid+Math.cos(a)*r];
      for(let n=0;n<32;n++){
        const a=tau*n/32,b=a+tau/32;
        g.face(rose(a,1.25,.052),rose(b,1.25,.052),rose(b,1.25,.318),rose(a,1.25,.318),slate);
        g.face(rose(a,1.25,.318),rose(b,1.25,.318),rose(b,1.49,.318),rose(a,1.49,.318),n%2?trim:stone,0,[side,0,0]);
        g.face(rose(a,1.49,.318),rose(b,1.49,.318),rose(b,1.49,0),rose(a,1.49,0),n<16?ice:slate);
        for(const r of [.29,1.24,1.42])g.rod(rose(a,r,.13),rose(b,r,.13),r>1.3?.091:.05,r>1.3?trim:slate,5);
        if(n%4===0)for(const dir of [-1,1]){
          g.rod(rose(a,.29,.12),rose(a+dir*.31,.82,.12),.039,trim,5);
          g.rod(rose(a+dir*.31,.82,.12),rose(a,1.24,.12),.039,trim,5);
        }
      }
      for(let j=-7;j<=7;j++)g.box(end+side*.2,8.22,mid+j*.49,.42,.47,.23,slate);
      for(let i=-1;i<=1;i++){
        const k=mid+2.29*i;
        // Match the luminous arch to the crown of its carved surround.
        g.panel(end+side*.04,5.19,k,1.43,5.29,9,side);
        for(const dir of [-1,1]){
          const pillar=k+dir*.897;
          g.box(end+side*.14,4.11,pillar,.35,6.15,.291,trim);
          g.box(end+side*.183,4.82,k+dir*.742,.28,4.47,.07,slate);
          for(const y of [1.17,2.38,6.87,7.09])g.box(end+side*.176,y,pillar,.482,.157,.369,stone);
        }
        g.box(end+side*.18,2.489,k,.52,.162,1.69,slate);
        g.box(end+side*.23,2.601,k,.53,.085,1.71,ice);
        g.box(end+side*.069,4.71,k,.085,4.19,.066,iron);
        g.box(end+side*.071,5.4,k,.09,.053,1.44,iron);
        for(const s of [-1,1]){
          g.rod([end+side*.109,6.85,k],[end+side*.109,7.41,k+s*.52],.036,iron,5);
        }
        for(let j=0;j<12;j++){
          const curve=(n,r,v)=>[end+side*v,7.1+r*Math.sin(n*Math.PI/12),k+r*Math.cos(n*Math.PI/12)];
          g.face(curve(j,.744,.045),curve(j+1,.744,.045),curve(j+1,.744,.321),curve(j,.744,.321),slate);
          g.face(curve(j,.744,.321),curve(j+1,.744,.321),curve(j+1,1.036,.321),curve(j,1.036,.321),j%2?trim:stone,0,[side,0,0]);
          g.rod(curve(j,1.036,.27),curve(j+1,1.036,.27),.069,j>=2&&j<=9?ice:trim,5);
        }
      }
      g.block(end-side*.72,mid,1.98,7.4,11.3);
      for(const y of [.67,2.15,8.56,11.24])g.box(end+side*.08,y,mid,.45,.18,7.62,trim);
      g.drift(end+side*.25,-.06,mid,1.05,.65,4.15);
      for(let j=0;j<8;j++){
        const o=-1.7-3.9*j,a=side*(nave+.14);
        // Corbels and stepped plinths tie the aisle buttresses to the roof.
        const pillar=side*nave;
        for(const [h,w,t,d] of [[.44,1.19,.88,1.12],[.96,1.04,.16,.95],[7.42,.91,.31,.84],[7.83,1.02,.51,.73],[8.29,1.19,.41,.71],[8.55,1.22,.11,.76]]){
          box(pillar,h,o-1.66,w,t,d,h>8.5?ice:h>7?trim:slate);
        }
        const arc=t=>[a,7.06+.94*Math.sin(t),o+.94*Math.cos(t)];
        for(let n=0;n<9;n++)rod(arc(n*Math.PI/9),arc((n+1)*Math.PI/9),.095,trim);
        rod([a,2.6,o],[a,7.89,o],.052,slate);
        light(a+side*.1,3.23,o,0xffb556,.133,.71);
      }
    }
    for(const side of [-1,1]){
      // Snow over the arched stone surrounds, above a fan of lit tracery.
      for(const u of [3.55,4.95,6.35]){
        const arc=t=>[side*u+.61*Math.cos(t),7.18+.61*Math.sin(t),.17];
        for(let j=0;j<10;j++){
          rod(arc(j*Math.PI/10),arc((j+1)*Math.PI/10),.082,j>1&&j<8?ice:slate);
          if(j%2)rod([side*u,7.18,.17],arc(j*Math.PI/10),.025,iron);
        }
        box(side*u,5.04,.16,.052,4.3,.075,slate);
        box(side*u,6.39,.16,1.12,.058,.08,slate);
      }
      winterTree(trees,x+side*10.6,z+12,12.7,false);
      for(let j=0;j<5;j++){
        const px=x+side*(3.65+j*.19),pz=z+5+j*3.2;
        g.drift(px,-.08,pz,.7,.51,.65);
        g.point(px,.42,pz,0xffb351,.16,.92);
        g.pool(px,pz,1.78,1.9,'#ffd180',.68);
      }
    }
  }
  const b=chapels?14.53:h*.684;
  box(0,b*.50,-.68,5.10,b,5.45,chapels?0xafbccb:0x576277,wallFinish.stone);
  for(const v of [4.84,9.25,b]){
    box(0,v,-.68,5.56,.32,5.85,slate);
    box(0,v+.22,-.68,5.76,.16,5.94,ice);
  }
  box(0,b-(chapels?.62:.29),-.68,5.56,.27,5.85,slate);
  if(!chapels){
    box(0,b-3.91,-.68,5.56,.20,5.85,slate);
    box(0,b-3.78,-.68,5.76,.06,5.94,ice);
  }
  for(const side of [-1,1]){
    const u=2.38*side;
    g.block(x+u,z+2.26,.65,1.06,6.5);
    g.block(x+side*1.67,z+2.23,.2,.34,3.54);
    box(u,b*.5,2.08,.53,b,.69,trim);
    box(u,3.25,2.46,.62,6.5,.46,slate);
    box(u,6.58,2.46,.72,.22,.56,ice);
    if(!chapels){
      box(u,b+.55,2.08,.53,1.11,.58,trim);
      g.rod([x+u,b+1,z+2.08],[x+u,b+2.48,z+2.08],.45,iron,8,.015);
      if(side===1)for(let j=0;j<3;j++)pane((j-1)*1.13,(9.58+b-4.02)*.5,2.072,.92,b-13.6,9);
    }else{
      pane(side*1.07,11.75,2.072,1.02,3.82,9);
      g.panel(x+side*2.59,11.72,z-.68,2.46,3.65,9,side);
    }
    for(let v=0;v<9;v++)box(u,.6+v*.65,2.723,.65,.15,.13,trim);
    for(let i=0;i<36;i++){
      const xx=side*i*.207;
      light(xx,13.58-i*.137,.67,colors[i%7],.068,1.12);
    }
    rod([0,4.46,2.98],[side*2.23,3.46,2.98],.15,ice);
    g.face([x,4.46,z+2.98],[x+side*2.23,3.46,z+2.98],[x+side*2.23,3.46,z+2.04],[x,4.46,z+2.04],ice,0,[side*.45,.89,0]);
    box(side*1.67,1.69,2.23,.2,3.38,.34,iron);
    box(side*1.73,1.63,2.49,.27,3.26,.24,slate);
    for(const y of [.15,3.16])box(side*1.73,y,2.49,.38,.22,.35,trim);
    box(side*1.95,2.43,2.89,.255,.53,.22,white,1);
    box(side*1.95,2.76,2.89,.34,.14,.36,iron);
    box(side*1.95,2.12,2.89,.30,.10,.32,iron);
    light(side*1.95,2.46,3.07,0xffb453,.23,1.22);
    for(let j=0;j<5;j++){
      box(side*(2.36+.03*j),3.66+j*.42,2.53,.84,.059,.34,trim);
    }
  }
  if(venue)hallDoor(g,venue,x,z+2.49);
  else pane(0,1.98,2.094,3.15,3.35,11);
  pane(0,7.08,2.09,3.45,3.45,10);
  if(chapels)g.roseFrame(x,7.08,z+2.09,1.725,trim,0xd2ae73,slate);
  light(0,7.08,2.19,white,.6,.40);
  for(let j=0;j<32;j++){
    const t=tau*j/32;
    light(Math.sin(t)*1.74,7.08+1.74*Math.cos(t),2.12,white,.05,.84);
  }
  for(let j=0;j<3;j++)box(0,.011+j*.022,2.94-j*.26,4.66-j*.22,.022,1.1,ice);
  for(let j=0;j<=26;j++){
    const f=j/26;
    light(-2.17+f*4.34,4.28-Math.abs(f-.5)*2,3.02,colors[j%7],.078,1.18);
  }
  g.pool(x,z+3.5,5.2,5.75,'#ffb56a',.82);
  if(chapels){
    // An open octagonal belfry. The bell and clapper can be seen through
    // the paired columns and the arch spandrels from both streets.
    const axis=z-.68,ring=(i,r,y)=>[x+r*Math.cos((i+.5)*tau/8),y,axis+r*Math.sin((i+.5)*tau/8)];
    for(let i=0;i<8;i++){
      const p=ring(i,2.48,b+.22),q=ring(i+1,2.48,b+.22);
      g.rod(p,ring(i,2.48,19.38),.294,trim,8,.231);
      for(const y of [14.89,15.21,17.99,18.21])g.rod(ring(i,2.48,y),ring(i,2.48,y+.13),.36,ice,8);
      for(const y of [14.99,15.83])g.rod(ring(i,2.52,y),ring(i+1,2.52,y),.061,slate,6);
      for(let k=1;k<6;k++){
        const a=p.map((v,j)=>v+(q[j]-v)*k/6);
        g.rod([a[0],14.99,a[2]],[a[0],15.83,a[2]],.031,iron,5);
      }
      const arch=(n,top,inset=0)=>{
        const t=.5-.5*Math.cos(n*Math.PI/12);
        const a=(i+1)*tau/8;
        return [p[0]+(q[0]-p[0])*t-inset*Math.cos(a),
          top?19.48:18.02+.93*Math.sin(n*Math.PI/12),p[2]+(q[2]-p[2])*t-inset*Math.sin(a)];
      };
      for(let n=0;n<12;n++){
        g.face(arch(n),arch(n+1),arch(n+1,true),arch(n,true),stone);
        g.face(arch(n),arch(n+1),arch(n+1,false,.32),arch(n,false,.32),n%2?0x687787:slate);
        g.rod(arch(n),arch(n+1),.094,trim,5);
      }
      const profile=[[19.35,2.93,trim],[19.66,2.93,ice],[20.1,2.03,0x467668],[20.55,1.97,0x408173],[21.08,2.16,ice],[26.9,.34,0x356556],[h,.11,0xc39950]];
      for(let j=1;j<profile.length;j++){
        const [a,r]=profile[j-1],[c,s,color]=profile[j];
        g.face(ring(i,r,a),ring(i+1,r,a),ring(i+1,s,c),ring(i,s,c),color,0,[Math.cos((i+1)*tau/8),.32,Math.sin((i+1)*tau/8)]);
        g.rod(ring(i,r,a),ring(i,s,c),.05,ice,4);
      }
    }
    // A hollow flare around the clapper, raised casting bands and a timber
    // yoke suspended from the two sides of the belfry.
    const rim=[[16.46,.57],[15.83,.986,0x724729],[15.75,1.13,0xdeb872],
      [15.86,1.125,0xc49a59],[16.04,.928,0xb98f50],[16.11,.917,0xebbb66],
      [16.44,.68,0xb98f50],[17.37,.585,0xa2713d],[17.42,.63,0xe4b672],
      [17.51,.613,0xd4a052],[17.74,.52,0xb98f50],[17.88,.15,0xa8753e]];
    for(let j=1;j<rim.length;j++){
      const [y,r]=rim[j-1],[t,s,c]=rim[j];
      g.rod([x,y,axis],[x,t,axis],r,c,20,s);
    }
    g.rod([x,15.25,axis],[x,17.94,axis],.068,iron,8);
    for(const [y,r,t,s] of [[15.18,.046,15.32,.197],[15.32,.197,15.52,.069]])
      g.rod([x,y,axis],[x,t,axis],r,0x8e643c,10,s);
    box(0,18.07,-.68,4.56,.354,.428,0x694737);
    for(const s of [-1,1]){
      box(s*.38,18.07,-.68,.103,.394,.466,iron);
      box(s*2.26,17.828,-.68,.28,.144,1.956,slate);
      rod([s*.38,17.91,-.68],[s*.176,17.78,-.68],.062,iron);
      rod([s*2.21,18.19,-.68],[s*1.26,19.42,-.68],.105,0x664436);
    }
    box(0,h+.71,-.68,.119,2.04,.119,white,1);
    for(const [y,w] of [[h+1.27,.68],[h+.76,1.33]])rod([-.32*w,y,-.68-.38*w],[.32*w,y,-.68+.38*w],.068,white);
    g.glow(x+1.55,16.5,axis,0xffbe64,5,.23);
    return;
  }
  // Clock and eight-sided spire with raised metal ribs.
  // The atlas supplies the face. All hands use the same local time.
  for(const side of [0,-1,1]){
    const cx=x+side*2.59,cy=b-2.1,cz=z+(side?-.68:2.08);
    g.panel(cx,cy,cz,3.17,3.17,8,side);
    g.dials.push({x:cx,y:cy,z:cz,nx:side,nz:side?0:1});
    const rim=(angle,r,out)=>{
      const u=r*Math.cos(angle);
      return [cx+(side?side*out:u),cy+r*Math.sin(angle),cz+(side?-side*u:out)];
    };
    for(let j=0;j<32;j++){
      const a=tau*j/32,c=tau*(j+1)/32;
      g.face(rim(a,1.64,-.05),rim(c,1.64,-.05),rim(c,1.61,.09),rim(a,1.61,.09),slate);
      g.face(rim(a,1.61,.09),rim(c,1.61,.09),rim(c,1.52,.015),rim(a,1.52,.015),0xc79c60);
    }
  }
  light(0,b-2.1,2.19,white,.35,.35);
  for(let i=0;i<8;i++){
    const at=t=>[Math.cos(t)*3.05,b+.15,-.68+Math.sin(t)*3.05];
    const p=at(i*tau/8),q=at((i+1)*tau/8);
    const apex=[x,h,z-.68];
    g.face([x+p[0],p[1],z+p[2]],[x+q[0],q[1],z+q[2]],apex,null,i%2?0x243547:0x354758);
    rod(p,[0,h,-.68],.085,i%2?slate:ice);
  }
  box(0,h+.75,-.68,.15,2.13,.14,white,1);
  box(0,h+1.12,-.68,1.25,.13,.14,white,1);
  light(0,h+1.12,-.49,white,.31,1);
}

// One fixed street entrance per building keeps the same furniture layout for all visitors.
const shopTypes=['cafe','books','flowers','bakery'];
const venueNames={home:'高层公寓',cafe:'街角咖啡馆',books:'北星书店',flowers:'冬青花店',bakery:'冬日面包房',
  gifts:'圣诞礼品店',tea:'雪夜茶室',inn:'雪松旅馆',church:'教堂',clock:'钟塔礼堂',toys:'玩具铺'};
function address(g,x,z,kind,w=14.6,depth=18){
  const id=kind==='home'?3:kind==='church'?5:x<0&&Math.abs(z+61.9)<.01&&kind==='cafe'?4:6+g.buildings.length;
  const building={id,x,z,w,depth,kind,name:venueNames[kind],doors:[]};
  g.buildings.push(building);
  return building;
}
function threshold(building,x,z,nx,nz,span){
  const d={x,z,nx,nz,span,leaves:[],angle:Math.atan2(nx,nz),id:building.id,kind:building.kind,name:building.name};
  if(!['home','clock','church'].includes(building.kind))d.signboard=g=>shopSign(g,d);
  building.doors.push(d);
  return d;
}
// Coordinates along the actual entrance face, with depth measured outward
// from its masonry. A north-facing sign needs the opposite reading order.
function shopFront(g,d){
  const inset=d.recess===.397?.44:.66;
  const at=(u,y,v)=>[d.x+d.nz*u+d.nx*(v-inset),y,d.z-d.nx*u+d.nz*(v-inset)];
  const box=(u,y,v,w,h,t,c,m=0)=>g.box(...at(u,y,v),d.nx?t:w,h,d.nx?w:t,c,m);
  const sign=(u,y,v,w,h,strip)=>g.panel(...at(u,y,v),d.nz<0?-w:w,h,13,d.nx,1.07,0,strip);
  return {at,box,sign,inset};
}
function shopSign(g,d){
  const {box,sign,inset}=shopFront(g,d);
  const row={gifts:2,cafe:4,tea:6,inn:7,toys:8}[d.kind];
  if(row==null)return;
  const v=d.canopy?3.36:inset===.44?.36:d.glass?.48:.7;
  const h=inset===.44?3.35:3.65;
  const wood=d.kind==='inn'?0x673933:0x493533;
  box(0,h,v-.082,3.68,.724,.184,wood);
  sign(0,h,v+.026,3.51,.628,row);
  box(0,h+.392,v-.067,3.79,.088,.287,ice);
  for(const s of [-1,1]){
    box(s*1.61,h,v*.5,.087,.135,v,iron);
    box(s*1.793,h,v+.022,.054,.669,.042,0xe1b368);
  }
}
function shopThreshold(g,d){
  const {at,box,sign,inset}=shopFront(g,d);
  const s=d.id%2?1:-1;
  const u=s*Math.min(Math.abs(s<0?d.left:d.right)-.79,d.span+.86);
  const menu=['cafe','tea','bakery'].includes(d.kind);
  // Mount the board and sill decorations within the existing reveal. The
  // leaves have their full travel even in the narrowest cedar storefront.
  const v=inset-.106;
  const oak=0x6a402f;
  const y=menu?1.52:1.89,w=menu?1.17:.781;
  for(const k of [-1,1]){
    box(u+k*w*.34,2.72,v/2,.033,.057,v,iron);
    box(u+k*w*.34,(y+2.72)/2,v,.017,2.72-y,.019,0xcb9c58);
  }
  box(u,y,v,w+.091,.395,.067,oak);
  sign(u,y,v+.044,w,.314,menu?d.kind==='bakery'?11:10:9);
  const x=-u,height=inset===.44?.91:.5;
  box(x,height-.059,v-.123,1.37,.118,.384,oak);
  box(x,height+.026,v-.112,1.406,.054,.39,ice);
  if(d.kind==='gifts'||d.kind==='toys'||d.kind==='books'){
    for(const k of [-1,1]){
      const a=x+k*.262,b=k<0?.342:.459;
      box(a,height+.053+b*.5,v-.066,b,b,.31,k<0?0x922f41:0x2e6259);
      box(a,height+.053+b*.5,v-.066,.061,b+.008,.321,white);
      box(a,height+.053+b*.5,v-.066,b+.006,.049,.327,white);
    }
  }else{
    const stem=at(x,height+.052,v-.065),top=at(x,height+.33,v-.065);
    g.rod(stem,top,.126,0x9d503b,7,.188);
    for(const k of [-1,0,1]){
      const py=height+.335+(k?0:.095);
      // Overlap the three sprays at the lip of the pot. Each snow cap
      // descends into the branches instead of floating above a solid dome.
      const crown=at(x+k*.215,height+.541+(k?0:.122),v-.067);
      const base=at(x+k*.114,height+.27,v-.064);
      let last;
      for(let i=0;i<=7;i++){
        const j=i%7,a=tau*j/7+.43*k,u=Math.cos(a),out=Math.sin(a);
        const b=x+k*.215;
        const low=at(b+.223*u,py+.025+.048*(j%2),v-.065+.17*out);
        const rim=at(b+.158*u,py+.137+.037*Math.cos(3*a),v-.065+.132*out);
        if(last){
          g.face(last.low,base,low,null,0x153f38);
          g.face(last.low,low,rim,last.rim,j%2?0x297254:0x20584b);
          g.face(last.rim,rim,crown,null,ice);
        }
        last={low,rim};
      }
      g.point(...at(x+k*.215,py+.116,v+.093),0xff8762,.049,1.1);
    }
  }
}

// The brass pulls are part of each tagged leaf. The folded strip has a
// real return at both ends, seen in profile when the door slides aside.
function timberPull(g,d,side){
  const {at,inset}=shopFront(g,d);
  const point=(u,y,z)=>at(side*d.span*.068+u,y,inset-d.recess+z);
  let last;
  for(const [y,z] of [[.845,.002],[.864,.072],[.898,.092],[1.14,.092],[1.174,.072],[1.193,.002]]){
    const row=[point(-.021,y,z),point(-.012,y,z+.014),point(.021,y,z),point(.013,y,z-.016)];
    if(last)for(let j=0;j<4;j++){
      const k=(j+1)%4;
      g.face(last[j],last[k],row[k],row[j],[0xffda8d,0xcf904e,0x80502e,0x926039][j],j===0?1:0);
    }
    last=row;
  }
}

// Build only on the accessible elevation. The two lanterns hang outboard
// of the open leaves. Nothing here changes door tags or walkable bounds.
function dressEntrance(g,d){
  const {at,inset}=shopFront(g,d);
  const p=(u,y,v)=>at(u,y,inset+v);
  const half=d.span*.5,timber=!d.glass;
  const ribbon={books:0x315083,tea:0x286558,home:0x36557b,flowers:0xb43a56,
    bakery:0xb44928,inn:0x704364}[d.kind]||0xac243b;
  const bronze=0xe5ac5c,brass=0xffdf98;
  const front=[d.nx,0,d.nz];
  // Bevel the exposed faces of the stone, then set an inlaid runner flush
  // with the tread. The inner edge meets the room cut at +4 cm.
  const step=inset===.44?.205:d.glass?.109:.092,edge=half+.19;
  let last;
  for(const [width,y,v,c] of [[edge-.039,step,.038],[edge-.039,step,.426,0x718093],
    [edge,step-.035,.461,0xa3b3c0],[edge,.002,.461,slate]]){
    const row=[p(-width,y,v),p(width,y,v)];
    if(last)g.face(last[0],row[0],row[1],last[1],c,wallFinish.stone);
    last=row;
  }
  for(const side of [-1,1]){
    const end=(y,v,offset=0)=>p(side*(edge-offset),y,v);
    g.face(end(.002,-.06),end(.002,.461),end(step-.035,.461),end(step-.035,-.06),slate);
    g.face(end(step-.035,-.06),end(step-.035,.461),end(step,.426,.039),end(step,.038,.039),0x92a2ae);
  }
  const mat=(u,v,h=0)=>p(u,step+.005+h,v);
  const w=half*.79;
  for(const [a,b,h,c] of [[w,.41,0,ribbon],[w-.038,.385,.004,bronze],[w-.053,.369,.007,ribbon]]){
    g.face(mat(-a,.045,h),mat(-a,b,h),mat(a,b,h),mat(a,.045,h),c);
  }
  for(const i of [-1,0,1]){
    const u=i*.158,r=i?.045:.083;
    g.face(mat(u-r,.211,.01),mat(u,.211+r,.01),mat(u+r,.211,.01),mat(u,.211-r,.01),brass);
  }

  // Twinned swags with a scalloped snow line and pointed fir tips. Depth
  // is measured from the door, so the cap meets both types of lintel.
  const reach=half+.322,depth=timber?.516:.43;
  const height=timber?3.117:2.956;
  last=null;
  for(let i=0;i<=12;i++){
    const t=i/6-1,u=t*reach;
    const y=height+.056*Math.cos(t*tau)+.012*Math.sin(i*9+d.id);
    const z=depth+.036*Math.sin(i*4+d.id);
    const row=[p(u,y-.087,z-.191),p(u,y-.141,z-.027),p(u,y+.014-.025*(i%2),z+.042),
      p(u,y+.062,z+.023),p(u,y+.101+.019*Math.cos(i*4.1),z-.183)];
    if(last){
      g.face(last[0],row[0],row[1],last[1],0x123d35);
      g.face(last[1],row[1],row[2],last[2],i%2?0x276950:0x1b5445);
      g.face(last[2],row[2],row[3],last[3],0xaac6df);
      g.face(last[3],row[3],row[4],last[4],ice);
      const tip=p(u-reach/12,y-.197,z+.047);
      g.face(last[2],tip,row[2],null,i%2?0x387c52:0x246448,0,front);
      g.point(...p(u-reach/12,y-.116,z+.061),i%3?0xffca67:0xff4351,.049,1.3);
    }
    last=row;
  }
  // Fold each loop over its own tail. The bright centre is a brass clasp.
  const bow=(u,h,z)=>p(u,height+.039+h,depth+.109+z);
  for(const s of [-1,1]){
    const a=bow(s*.018,-.032,.048),b=bow(s*.029,.035,.049);
    const c=bow(s*.216,.112,0),e=bow(s*.23,-.074,0),fold=bow(s*.165,.012,.081);
    g.face(a,b,c,fold,ribbon,1);
    g.face(a,fold,e,null,ribbon,0,front);
    g.face(fold,c,e,null,0x632134);
    g.face(a,b,bow(s*.17,-.182,.036),bow(s*.092,-.216,.039),ribbon,1);
  }
  g.face(bow(-.064,0,.069),bow(0,.069,.081),bow(.064,0,.069),bow(0,-.069,.081),brass,1);
  for(const side of [-1,1]){
    const x=side*(half+.221),z=.314;
    const section=(w,h)=>[p(x-w,h,z+w),p(x+w,h,z+w),p(x+w,h,z-w),p(x-w,h,z-w)];
    let ring;
    for(const [w,h,c,lit=false] of [[.016,1.905],[.129,1.996,iron],[.112,2.04,bronze],
      [.146,2.344,0xffd682,true],[.17,2.38,iron],[.028,2.512,0x845334],[.018,height-.057,0x725039]]){
      const next=section(w,h);
      if(ring)for(let j=0;j<4;j++){
        const k=(j+1)%4;
        g.face(ring[j],ring[k],next[k],next[j],lit&&j%2?0xffa451:c,lit?1:0);
      }
      ring=next;
    }
    for(const k of [-1,1]){
      const a=x+k*.109,b=x+k*.143;
      g.face(p(a-.014,2.036,z+.117),p(a+.014,2.036,z+.117),p(b+.014,2.348,z+.151),p(b-.014,2.348,z+.151),iron);
    }
    g.point(...p(x,2.201,z+.169),0xffc074,.137,.88);
    g.glow(...p(x,2.213,z+.18),0xff983f,1.64,.24);
    if(side<0)continue;
    // A small enamel number hangs from the right finial. Read left to
    // right in the local facade frame, including north-facing cottages.
    const plate=(u,h,v)=>p(x+u,1.737+h,z+v);
    g.rod(plate(0,.091,0),plate(0,.178,0),.015,bronze,4);
    g.box(...plate(0,0,0),d.nx?.042:.381,.216,d.nx?.381:.042,bronze);
    g.face(plate(-.176,-.094,.023),plate(.176,-.094,.023),
      plate(.176,.094,.023),plate(-.176,.094,.023),0x173344,1,front);
    const address=String(d.id).padStart(3,'0');
    for(let i=0;i<3;i++){
      const digit=(a,b)=>g.vertex(plate((i-1.5+a)*.094,(.5-b)*.154,.026),front,0xffffff,
        .25+(Number(address[i])+.052+.896*a)*.025,.75+.25*(boardRows-.94+.88*b)/boardRows,2);
      digit(0,0);digit(0,1);digit(1,1);
      if(!g.indexQuad()){digit(0,0);digit(1,1)}
      digit(1,0);
    }
  }
}

function timberDoor(g,venue,x,z,nx,nz,recess,y,w,h,brightness=.91){
  const door=threshold(venue,x,z,nx,nz,w);
  Object.assign(door,{recess,top:y+h/2,height:h});
  door.draw=active=>{
    if(!active)return;
    for(const dir of [-1,1]){
      const start=g.data.n;
      g.panel(x-nx*recess,y,z-nz*recess,nz<0?-w:w,h,11,nx,brightness,dir);
      timberPull(g,door,dir);
      door.leaves.push({start,end:g.data.n,dir});
    }
  };
  return door;
}
function hallDoor(g,venue,x,z){
  const d=threshold(venue,x,z,0,1,3.15);
  Object.assign(d,{recess:.25,top:3.18,height:3.12});
  const walnut=0x733f32,oak=0x9c5e40,bronze=0xe1aa5c;
  const box=(u,y,v,w,h,t,color,mode)=>g.box(x+u,y,z+v,w,h,t,color,mode);
  // The fanlight and stone reveal stay above the swept volume of both leaves.
  box(0,3.25,-.025,3.64,.14,.56,slate);
  box(0,3.32,.24,3.62,.035,.052,bronze);
  const arc=(i,r,v)=>[x+1.56*r*Math.cos(i*Math.PI/16),3.345+.64*r*Math.sin(i*Math.PI/16),z+v];
  for(let i=0;i<16;i++){
    g.face(arc(0,0,.02),arc(i,1,.02),arc(i+1,1,.02),null,
      [0xe08450,0xffdb86,0x79a6bb,0xffedbf][i%4],1);
    g.rod(arc(i,1,.045),arc(i+1,1,.045),.054,bronze);
    g.rod(arc(0,0,.04),arc(i,1,.04),.022,iron);
  }
  d.draw=active=>{
    if(!active)return;
    for(const dir of [-1,1]){
      const start=g.data.n;
      box(dir*.786,1.626,-.25,1.567,3.10,.112,walnut);
      for(const face of [-1,1]){
        const v=t=>-.25+face*t;
        for(const u of [.09,.786,1.48])box(dir*u,1.626,v(.069),.125,3.10,.045,oak);
        for(const y of [.2,1.19,3.055])box(dir*.786,y,v(.069),1.55,.16,.052,oak);
        for(const u of [.44,1.132]){
          for(const [y,h] of [[.695,.69],[2.12,1.55]]){
            box(dir*u,y,v(.059),.51,h,.012,0x8b4934);
            for(const s of [-1,1]){
              box(dir*u+s*.26,y,v(.072),.024,h,.028,bronze);
              box(dir*u,y+s*h*.5,v(.072),.54,.024,.028,bronze);
            }
          }
          const diamond=(a,b,d=.081)=>[x+dir*u+a,2.12+b,z+v(d)];
          g.face(diamond(-.175,0),diamond(0,.46),diamond(.175,0),diamond(0,-.46),bronze);
          g.face(diamond(-.127,0,.086),diamond(0,.35,.086),diamond(.127,0,.086),diamond(0,-.35,.086),0x3d5366);
        }
        for(const y of [.39,1.36,2.85]){
          box(dir*1.31,y,v(.098),.498,.078,.027,iron);
          for(const u of [1.12,1.31,1.5])box(dir*u,y,v(.117),.039,.039,.02,bronze);
        }
        box(dir*.177,1.37,v(.143),.046,.52,.045,bronze);
        for(const y of [1.12,1.62])box(dir*.177,y,v(.1),.082,.076,.12,bronze);
      }
      d.leaves.push({start,end:g.data.n,dir});
    }
  };
}
function streetDoors(g){
  const clear=(x,z)=>Math.abs(x)<g.s.maxX&&z>g.s.far&&z<g.s.front&&
    !g.obstacles.some(([l,k,r,f])=>x>l&&x<r&&z>k&&z<f);
  for(const building of g.buildings){
    const prefer=d=>d.nx===-Math.sign(building.x)&&building.w>=11?2:d.nz?1:0;
    building.doors.sort((a,b)=>prefer(b)-prefer(a));
    for(const d of building.doors){
      const {x,z,nx,nz}=d;
      if(![.02,.35,.7,1,1.35].every(v=>clear(x+nx*v,z+nz*v)))continue;
      const span=nx?building.depth:building.w;
      // Local zero is the door centre, which can be a half bay off centre.
      const offset=(building.x-x)*nz-(building.z-z)*nx;
      d.left=offset-span/2+.32;
      d.right=offset+span/2-.32;
      d.width=Math.min(1,-d.left/5,d.right/5);
      d.depth=nx?building.w:building.depth;
      // The threshold is on the pavement, in front of the building footprint.
      d.back=d.depth+Math.abs((x-building.x)*nx+(z-building.z)*nz)-d.depth*.5;
      d.hall=building.kind==='church'||building.kind==='clock';
      d.length=d.hall?1:Math.min(1,d.back/12);
      if(building.levels){
        d.levels=building.levels;
        // The four bays around the plaza corner belong to the lounge.
        // Beyond them the bedrooms have solid headboard walls.
        const edge=d.depth-d.back;
        d.upperSide=[edge-loungeBays*d.depth/Math.round(d.depth/2.72),edge,d.left-.32-.139];
      }
      // Generate door hardware only after the accessible face is known.
      for(const face of building.doors){
        face.draw(face===d,face.nx===-nx&&face.nz===-nz);
        if(face===d)face.signboard?.(g);
        delete face.draw;
        delete face.signboard;
      }
      // Mark the two original facade leaves in the unused range of the UV
      // channel. Non-entrance panels remain part of the fixed facade.
      for(const {start,end,dir} of d.leaves){
        for(let j=start+9;j<end;j+=12)g.data.data[j]+=dir*2;
      }
      // Match the original ground-floor panes on this face, in door coordinates.
      // Only the part backed by the furnished room can transmit light.
      d.windows=[];
      d.rearWindows=[];
      const sides=[[],[]],plan=roomPlan(d.kind,d.id);
      for(const pane of g.windows){
        if(pane.leaf||pane.y>2.1)continue;
        const dx=pane.x-x,dz=pane.z-z,v=dx*nx+dz*nz,u=dx*nz-dz*nx;
        if(pane.alongX!==!!nx){
          // Store the return in the same physical units as the front. Its
          // horizontal interval runs along local depth, and u is the pane plane.
          if(!plan.count||pane.height<1.5)continue;
          const out=u<0?d.left-u:u-d.right;
          if(out<.32||out>.5)continue;
          const a=Math.max(-d.back+.66,v-pane.width*.5),b=Math.min(d.depth-d.back-.42,v+pane.width*.5);
          if(b-a>1.04)sides[Number(u>0)].push([a,b,Math.max(.52,pane.y-pane.height*.5),
            Math.min(2.96,pane.y+pane.height*.5),u]);
          continue;
        }
        // Match the actual back elevation. A blind wall gets no borrowed
        // light, and a service window never becomes a second shopfront.
        if(!d.hall&&Math.abs(v+d.back)<.16){
          const l=Math.max(d.left+.35,u-pane.width/2),r=Math.min(d.right-.35,u+pane.width/2);
          const top=Math.min(2.96,pane.y+pane.height/2);
          if(r-l>1.05&&top>2.33)d.rearWindows.push([l,r,top]);
        }
        if(v<-.69||v>-.29||Math.abs(u)<.2)continue;
        const l=Math.max(d.left+.05,u-pane.width/2),r=Math.min(d.right-.05,u+pane.width/2);
        if(r-l>.08)d.windows.push([l,r,pane.y-pane.height/2,pane.y+pane.height/2,v]);
      }
      const preferred=Number(plan.side>0);
      const side=sides[preferred].length?sides[preferred]:sides[1-preferred];
      d.sideWindows=side.sort((a,b)=>b[1]-a[1]).slice(0,Math.min(plan.count,12-d.windows.length));
      if(!d.hall&&d.kind!=='home')shopThreshold(g,d);
      g.entrances.push(d);
      g.block(x-nx*.054,z-nz*.054,nx?.052:1.89,nx?1.89:.052,2.62);
      if(!d.hall)dressEntrance(g,d);
      break;
    }
  }
}
