// GLN Tug V3.2. Presence is per connection, scores are per player.
// Only the teacher renders the dashboard. No extra collection or polling.
const tugDashboardUI=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const buttons=Array.from($('tdFilters').querySelectorAll('[data-td]'));
  const labels={online:'Online',offline:'Offline',unknown:'Connection unconfirmed',new:'Not started',idle:'Idle',done:'Finished'};
  let selected='',lastTick=-1,lastUpload=-Infinity,lastRoster='',networkDown=false;
  let unsubscribe=null,session=null,epoch=0;
  function text(el,value){
    const str=String(value);
    if(el.textContent!==str)el.textContent=str;
  }
  function presence(p){
    if(Object.keys(p.tugSessions||{}).length)return 'online';
    return p.presenceV32?'offline':'unknown';
  }
  // Arm server cleanup before publishing this tab. Closing one tab must
  // never remove another connection or overwrite a score transaction.
  async function retire(entry){
    if(!entry)return;
    try{
      await entry.api.remove(entry.ref);
      await entry.hook.cancel();
    }catch{ /* The registered disconnect cleanup remains in effect. */ }
  }
  async function register(api,code,uid,token){
    const ref=api.push(api.ref(db,`tugRooms/${code}/players/${uid}/tugSessions`));
    const entry={api,ref,hook:api.onDisconnect(ref)};
    session=entry;
    try{
      await entry.hook.remove();
      if(session!==entry||token!==epoch){await retire(entry);return}
      const result=await api.runTransaction(tugPlayerRef(code,uid),p=>{
        if(!p||p.id!==uid||session!==entry||token!==epoch)return;
        return {...p,presenceV32:true,tugSessions:{...p.tugSessions,[ref.key]:true}};
      },{applyLocally:false});
      if(!result.committed||session!==entry||token!==epoch)await retire(entry);
    }catch{
      if(session===entry&&token===epoch)showToast('Could not confirm your connection to the teacher.');
    }
  }
  function stop(){
    epoch++;
    if(unsubscribe)unsubscribe();
    unsubscribe=null;
    const prev=session;session=null;
    if(prev)retire(prev);
  }
  function connect(){
    stop();networkDown=false;
    const api=fb,uid=tugPlayerId,code=tugCode,token=epoch;
    if(!code||!api?.onValue||!api?.onDisconnect||!api?.push)return;
    unsubscribe=api.onValue(api.ref(db,'.info/connected'),snap=>{
      if(token!==epoch)return;
      networkDown=snap.val()!==true;
      if(tugRole==='host'){
        $('tdNetwork').hidden=!networkDown;
        if(tugRoom?.status==='waiting')lobby(Object.values(tugRoom.players||{}));
      }
      if(networkDown){session=null;return}
      if(tugRole==='player'&&uid&&!session)register(api,code,uid,token);
    });
  }
  function disconnected(){
    networkDown=true;
    if(tugRole==='host'){
      $('tdNetwork').hidden=false;
      if(tugRoom?.status==='waiting')lobby(Object.values(tugRoom.players||{}));
    }
  }
  function resetRound(){
    lastUpload=-Infinity;lastTick=-1;selected='';lastRoster='';
    $('tdDetail').hidden=true;
  }
  function close(){
    stop();resetRound();
    $('tugDashboard').hidden=true;$('tdLobbyPresence').hidden=true;
    $('tdNames').replaceChildren();networkDown=false;
  }
  // Track only elapsed active round time. Pauses and the GO countdown
  // do not age an entry. Long prompts publish progress at most every 3 s.
  function mark(){
    lastUpload=Math.max(0,Math.round(tugElapsed(tugRoom)));
    return lastUpload;
  }
  function partialDue(){return tugElapsed(tugRoom)-lastUpload>=3000}
  function lobby(players){
    const el=$('tdLobbyPresence');
    $('tugDashboard').hidden=true;
    el.hidden=tugRole!=='host';
    if(el.hidden)return;
    const online=players.filter(p=>presence(p)==='online').length;
    const offline=players.filter(p=>presence(p)==='offline').length;
    const unknown=players.length-online-offline;
    text(el,networkDown?'Reconnecting…':`${online} online · ${offline} offline`+(unknown?` · ${unknown} unconfirmed`:''));
  }
  function chip(info,p){
    const el=document.createElement('small');
    el.className='td-state';el.dataset.state=presence(p);
    el.textContent=labels[el.dataset.state];
    info.appendChild(el);
  }
  function teamReport(team,prefix){
    const measured=team.players.filter(p=>p.attemptedChars>0);
    const total=key=>measured.reduce((sum,p)=>sum+(Number(p[key])||0),0);
    const n=measured.length;
    const speed=n?(total('wpm')/n).toFixed(1):'—';
    const accuracy=n?Math.min(100,100*total('correctChars')/total('attemptedChars')).toFixed(1)+'%':'—';
    text($('td'+prefix+'Speed'),speed+' avg WPM');
    text($('td'+prefix+'Accuracy'),accuracy+' accuracy');
  }
  function showNames(list){
    $('tdDetail').hidden=!selected;
    if(!selected)return;
    const names=list.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    const stamp=JSON.stringify([selected,names.map(p=>[p.name,p.team])]);
    if(stamp===lastRoster)return;
    lastRoster=stamp;
    text($('tdDetailTitle'),labels[selected]+' · '+names.length);
    const box=$('tdNames');box.replaceChildren();
    if(!names.length)box.textContent='No students in this group.';
    for(const p of names){
      const el=document.createElement('span');
      el.textContent=p.name+' · '+teamLabel(p.team);
      box.appendChild(el);
    }
  }
  function render(){
    const room=tugRoom;
    if(tugRole!=='host'||!room||room.status==='waiting')return;
    const players=Object.values(room.players||{});
    const teams=tugTeamStats(players,room);
    const final=room.status==='finished',timed=tugIsTimed(room);
    const elapsed=tugElapsed(room),started=elapsed>=0;
    const idleMs=Number($('tdLimit').value)*1000;
    const groups={online:[],offline:[],unknown:[],new:[],idle:[],done:[]};
    const cards=new Map(Array.from($('tugScoreboard').querySelectorAll('[data-player-id]'),el=>[el.dataset.playerId,el]));
    $('tugDashboard').hidden=false;
    $('tdNetwork').hidden=!networkDown;
    $('tdLimitLabel').hidden=final;
    teamReport(teams.red,'Red');teamReport(teams.blue,'Blue');
    for(const p of players){
      const link=presence(p);
      groups[link].push(p);
      const measured=Number(p.attemptedChars)>0;
      const done=!!p.finished;
      const silent=Math.max(0,elapsed-Number(p.lastInputMs));
      const idle=link==='online'&&started&&!final&&!done&&measured&&
        Number.isFinite(silent)&&silent>=idleMs;
      if(done)groups.done.push(p);
      else if(started&&!measured)groups.new.push(p);
      if(idle)groups.idle.push(p);
      const card=cards.get(String(p.id));
      if(!card)continue;
      let state=link;
      if(link==='online'){
        if(done)state='done';
        else if(!started)state='ready';
        else if(!measured)state='new';
        else if(idle)state='idle';
        else if(final)state='played';
        else if(room.status==='paused')state='paused';
      }
      if(card.dataset.activity!==state)card.dataset.activity=state;
      const badge=card.querySelector('.td-state');
      if(badge.dataset.state!==state)badge.dataset.state=state;
      text(badge,idle?`Idle · ${Math.floor(silent/1000)}s`:labels[state]||
        ({ready:'Ready',played:'Played',paused:'Paused'}[state]||'Online'));
      const team=teams[p.team];
      const scored=team&&team.players.includes(p);
      const share=scored&&team.total>0?(100*(p.score||0)/team.total).toFixed(1)+'%':'—';
      text(card.querySelector('.td-share'),scored?share+' of team pulls':'Practice only');
    }
    for(const btn of buttons){
      const kind=btn.dataset.td;
      const hidden=(kind==='idle'&&final)||(kind==='done'&&timed)||(kind==='unknown'&&!groups.unknown.length);
      if(hidden&&kind===selected)selected='';
      btn.hidden=hidden;
      text(btn.querySelector('b'),groups[kind].length);
      btn.setAttribute('aria-pressed',String(kind===selected));
    }
    showNames(groups[selected]);
  }
  function tick(){
    if(tugRole!=='host'||tugRoom?.status!=='playing'||networkDown)return;
    const sec=Math.floor(tugElapsed(tugRoom)/1000);
    if(sec!==lastTick){lastTick=sec;render()}
  }
  for(const btn of buttons)btn.onclick=()=>{
    selected=selected===btn.dataset.td?'':btn.dataset.td;
    render();
  };
  $('tdDismiss').onclick=()=>{
    const previous=buttons.find(btn=>btn.dataset.td===selected);
    selected='';render();previous?.focus();
  };
  $('tdLimit').onchange=render;
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if(e.persisted&&tugCode&&tugRole)connect()});
  return {connect,close,resetRound,mark,partialDue,lobby,chip,render,tick,disconnected};
})();
