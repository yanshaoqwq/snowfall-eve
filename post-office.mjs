import postboxes from './postboxes.js';

export const mailLifetime=7*86400000;

// The random browser key is only used to look up the sender's own cards.
export function postOffice({cards=[],save=()=>{}}={}){
  function prune(now){
    const live=cards.filter(c=>c.at+mailLifetime>now);
    if(live.length!==cards.length){cards=live;save(cards)}
  }
  function nearby(s,box){
    const a=s.pose,b=postboxes[box];
    return Number.isInteger(box)&&b&&a?.scene===1&&!a.base&&!s.game&&Math.hypot(a.x-b.x,a.z-b.z)<=3.65;
  }
  function send(s,event){
    if(s.readyState!==1)return;
    if(!nearby(s,s.mailBox))s.mailBox=undefined;
    const own=[],counts=postboxes.map(()=>0),street=[];
    for(const {owner,...card} of cards){
      if(owner===s.mailKey)own.push(card);
      else if(!card.reply){
        counts[card.box]++;
        if(card.box===s.mailBox)street.push(card);
      }
    }
    s.send(JSON.stringify({type:'mail',event,own,counts,street,box:s.mailBox}));
  }
  function receive(s,p,now){
    if(!s.pose)return;
    if(p.action==='hello'){
      if(s.mailKey||typeof p.key!=='string'||!/^[a-f0-9]{32}$/.test(p.key))return;
      s.mailKey=p.key;
    }
    if(!s.mailKey)return;
    prune(now);
    if(p.action==='hello')return send(s);
    if(p.action==='open'){
      s.mailBox=nearby(s,p.box)?p.box:undefined;
      return send(s);
    }
    const card=cards.find(c=>c.id===p.id);
    let event;
    if(p.action==='remove'){
      if(!card||card.owner!==s.mailKey)return send(s,'changed');
      cards.splice(cards.indexOf(card),1);
      event='removed';
    }else{
      if(!['send','reply'].includes(p.action))return;
      if(!nearby(s,p.box)||p.box!==s.mailBox)return send(s,'far');
      if(now<(s.mailAt||0))return send(s,'slow');
      const text=typeof p.text==='string'?p.text.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').trim():'';
      if(!text||text.length>80)return send(s,'invalid');
      if(p.action==='send'){
        if(cards.filter(c=>c.owner===s.mailKey).length>=6)return send(s,'limit');
        if(cards.length>=120||cards.filter(c=>c.box===p.box&&!c.reply).length>=20)return send(s,'full');
        cards.push({id:crypto.randomUUID(),box:p.box,text,owner:s.mailKey,at:now});
        event='sent';
      }else{
        if(!card||card.box!==p.box||card.owner===s.mailKey||card.reply)return send(s,'changed');
        card.reply=text;
        card.at=now;
        event='replied';
      }
      s.mailAt=now+4000;
    }
    save(cards);
    for(const peer of s.room.members){
      if(!peer.mailKey)continue;
      send(peer,peer===s?event:event==='replied'&&peer.mailKey===card.owner?'received':undefined);
    }
  }
  return {receive,prune};
}
