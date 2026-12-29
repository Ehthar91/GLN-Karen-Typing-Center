// GLN Tug V3.1. Only the teacher sees proposals. A transaction publishes
// team assignments after confirmation. No skill ratings are sent to the room.
const tugBalance=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const dialog=$('tugTeamPreview');
  const storageKey='glnTugLastRoundV31';
  let last=null,proposal=null,undoState=null,busy=false;
  const rows=room=>Object.values(room?.players||{});
  const roomKey=room=>JSON.stringify([tugCode,room.hostUid,room.createdAt||0]);
  const rosterKey=room=>JSON.stringify([
    roomKey(room),room.status,room.startedAt||0,room.finishedAt||0,
    rows(room).map(p=>[p.id,p.joinedAt,p.name,p.team]).sort((a,b)=>a[0].localeCompare(b[0]))
  ]);
  const eligible=room=>!room?.cup&&tugRole==='host'&&room?.hostUid===currentUser?.uid&&
    (room.status==='waiting'||(room.status==='finished'&&tugSeries(room).over));
  const assignments=players=>new Map(players.map(p=>[p.id,p.team]));
  function remember(room){
    // Use only scored attempts from the most recent round of this room.
    // Keep no names. A remove/rejoin with a different timestamp is a new player.
    const samples=rows(room).filter(p=>!p.lateJoin&&p.attemptedChars>0&&
      (!room.scoredRoster||room.scoredRoster.includes(p.id)))
      .map(p=>[p.id,{joined:p.joinedAt,metrics:[p.score,p.wpm,p.accuracy].map(n=>Math.max(0,Number(n)||0))}]);
    last={key:roomKey(room),samples};
    try{sessionStorage.setItem(storageKey,JSON.stringify(last))}catch{}
  }
  function samplesFor(room){
    if(!last){try{last=JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{}}
    return new Map(last?.key===roomKey(room)&&Array.isArray(last.samples)?last.samples:[]);
  }
  function shuffle(list){
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  function propose(players,samples){
    const known=[],unknown=[];
    for(const p of players){
      const record=samples.get(p.id);
      if(record&&record.joined===p.joinedAt)known.push({p,v:record.metrics});
      else unknown.push(p);
    }
    const size=Math.ceil(players.length/2);
    if(known.length<2){
      const order=shuffle(players);
      return {used:0,teams:new Map(order.map((p,i)=>[p.id,i<size?'red':'blue']))};
    }
    // Compare team averages, as the game scores by average pulls. Scale
    // each component separately so a high WPM cannot overwhelm accuracy.
    const weights=[.5,.3,.2];
    const scale=weights.map((_,i)=>Math.max(1,...known.map(x=>x.v[i])));
    const sum=list=>weights.map((_,k)=>list.reduce((v,x)=>v+x.v[k],0));
    const total=sum(known);
    const count=Math.ceil(known.length/2),other=known.length-count;
    const cost=a=>weights.reduce((v,w,k)=>{
      const gap=(a[k]/count-(total[k]-a[k])/other)/scale[k];
      return v+w*gap*gap;
    },0);
    // Keep measured players and newcomers spread across both teams.
    // Try several splits and improve each with pair swaps. A similar
    // existing split is also a candidate, to avoid worsening a close game.
    let best=null,loss=Infinity;
    const current=known.filter(x=>x.p.team==='red');
    const hasSplit=known.every(x=>['red','blue'].includes(x.p.team))&&
      [count,other].includes(current.length);
    for(let trial=0;trial<24;trial++){
      const order=trial===0&&hasSplit
        ?known.slice().sort((x,y)=>(x.p.team===y.p.team?0:x.p.team===(current.length===count?'red':'blue')?-1:1))
        :shuffle(known);
      let head=sum(order.slice(0,count)),value=cost(head);
      for(let step=0;step<known.length;step++){
        let swap=null;
        for(let i=0;i<count;i++)for(let j=count;j<order.length;j++){
          const after=head.map((n,k)=>n-order[i].v[k]+order[j].v[k]);
          const score=cost(after);
          if(score<value-1e-12){value=score;swap={i,j,after}}
        }
        if(!swap)break;
        const {i,j,after}=swap;
        [order[i],order[j]]=[order[j],order[i]];
        head=after;
      }
      if(value<loss-1e-12||(Math.abs(value-loss)<1e-12&&Math.random()<.5)){
        loss=value;best=order;
      }
    }
    const teams=new Map(best.map((x,i)=>[x.p.id,i<count?'red':'blue']));
    shuffle(unknown).forEach((p,i)=>teams.set(p.id,i<size-count?'red':'blue'));
    // Keep the orientation with fewer side changes.
    const placed=players.filter(p=>['red','blue'].includes(p.team));
    if(placed.filter(p=>teams.get(p.id)!==p.team).length>placed.length/2){
      for(const [id,t] of teams)teams.set(id,t==='red'?'blue':'red');
    }
    return {used:known.length,teams};
  }
  function updateUndo(room){
    if(undoState&&(!room||rosterKey(room)!==undoState.key))undoState=null;
    $('tugUndoTeams').hidden=!undoState||!eligible(room)||room.status!=='waiting';
  }
  function observe(room){
    const allowed=eligible(room);
    if(allowed&&room.status==='finished')remember(room);
    $('tugSmartRematch').hidden=!(allowed&&room.status==='finished'&&rows(room).length>=2);
    updateUndo(room);
    if(!dialog.open||busy)return;
    if(!allowed||room.status!==proposal?.status){dialog.close();return}
    if(rosterKey(room)!==proposal.key)stale();
  }
  function stale(){
    $('tbMessage').textContent='The roster changed. Refresh to see the current teams.';
    $('tbApply').disabled=true;
    $('tbRefresh').textContent='Refresh';
  }
  function preview(){
    if(!eligible(tugRoom)||busy||tugActionPending)return;
    const players=rows(tugRoom);
    if(players.length<2){dialog.close();showToast('Wait for at least two players.');return}
    const samples=samplesFor(tugRoom);
    const previous=dialog.open&&proposal?.key===rosterKey(tugRoom)?proposal.teams:assignments(players);
    let {used,teams}=propose(players,samples);
    // Avoid returning an identical random split when enough players have joined.
    if(!used&&players.length>2){
      for(let attempt=0;attempt<8;attempt++){
        const same=players.filter(p=>previous.get(p.id)===teams.get(p.id)).length;
        if(same>0&&same<players.length)break;
        teams=propose(players,samples).teams;
      }
    }
    const rematch=tugRoom.status==='finished';
    proposal={teams,key:rosterKey(tugRoom),status:tugRoom.status};
    $('tugPreviewTitle').textContent=rematch?'Smart rematch':'Smart balance';
    $('tugPreviewHelp').textContent=used?
      `Using pulls, typing speed and accuracy from the last round for ${used} of ${players.length} players.`+
      (used<players.length?' Other players are split evenly.':''):
      'No comparable round yet. Players are shuffled into two teams of equal or nearly equal size.';
    for(const [team,side] of [['red','A'],['blue','B']]){
      const group=players.filter(p=>teams.get(p.id)===team).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
      $('tbCount'+side).textContent=String(group.length);
      const names=$('tbNames'+side);
      names.replaceChildren();
      for(const p of group){
        const li=document.createElement('li');
        li.textContent=p.name;
        if(p.team!==team){
          const from=document.createElement('small');
          from.textContent=p.team==='unassigned'?'New':p.team==='red'?'From A':'From B';
          li.appendChild(from);
        }
        names.appendChild(li);
      }
    }
    const moved=players.filter(p=>teams.get(p.id)!==p.team).length;
    $('tbNote').textContent=(moved?`${moved} assignment${moved===1?'':'s'} will change. `:'Current teams are already balanced. ')+
      (rematch?'Applying clears results. Download the CSV first if needed.':
        'You can adjust individual players before starting.');
    const unchanged=dialog.open&&players.every(p=>teams.get(p.id)===previous.get(p.id));
    $('tbMessage').textContent=unchanged?'This split is still the closest match found.':'';
    $('tbApply').textContent=rematch?'Apply & return to lobby':'Apply teams';
    $('tbApply').disabled=!rematch&&!moved;
    $('tbRefresh').textContent='Reshuffle';
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('.tb-body').scrollTop=0;
  }
  async function commit(plan,restore=false){
    if(!plan||busy||tugActionPending||!eligible(tugRoom))return;
    if(rosterKey(tugRoom)!==plan.key){if(dialog.open)stale();return}
    const room=tugRoom,code=tugCode,prior=assignments(rows(room));
    const rematch=room.status==='finished';
    const expected={uid:currentUser.uid,status:room.status,start:room.startedAt||0,end:room.finishedAt||0};
    busy=true;tugActionPending=true;
    for(const id of ['tbCancel','tbRefresh','tbApply'])$(id).disabled=true;
    try{
      const result=await fb.runTransaction(tugRoomRef(code),raw=>{
        if(!raw||raw.hostUid!==expected.uid||rosterKey(raw)!==plan.key)return;
        // Team changes and the rematch reset must commit together.
        const next=rematch?tugTransition(raw,'replay',expected,tugNow()):{...raw,players:{...raw.players}};
        if(!next)return;
        for(const [id,p] of Object.entries(next.players)){
          const team=plan.teams.get(id);
          if(!['red','blue','unassigned'].includes(team))return;
          next.players[id]={...p,team};
        }
        return next;
      },{applyLocally:false});
      if(code!==tugCode||tugRole!=='host')return;
      if(!result.committed){
        if(dialog.open)stale();else showToast('Roster changed. Please try again.');
        return;
      }
      const updated=result.snapshot.val();
      undoState=restore?null:{key:rosterKey(updated),teams:prior};
      updateUndo(tugRoom);
      if(dialog.open)dialog.close();
      if(rematch){
        customStage.scrollTop=0;
        if(!document.fullscreenElement)customStage.scrollIntoView({block:'start'});
      }
      showToast(restore?'Previous teams restored':'Teams updated');
    }catch(error){
      if(dialog.open){
        $('tbMessage').textContent='Could not save teams. Check the connection and try again.';
        $('tbApply').disabled=false;
      }else showToast('Could not update teams. Check the connection.');
    }finally{
      busy=false;
      if(code===tugCode)tugActionPending=false;
      $('tbCancel').disabled=$('tbRefresh').disabled=false;
      if(dialog.open&&tugRoom)observe(tugRoom);
    }
  }
  function even(){
    if(!eligible(tugRoom)||tugRoom.status!=='waiting')return;
    const list=rows(tugRoom).sort((a,b)=>(a.joinedAt||0)-(b.joinedAt||0));
    if(list.length<2)return;
    return commit({key:rosterKey(tugRoom),teams:new Map(list.map((p,i)=>[p.id,i%2?'blue':'red']))});
  }
  function close(forget){
    if(dialog.open)dialog.close();
    proposal=undoState=null;
    $('tugUndoTeams').hidden=$('tugSmartTeams').hidden=$('tugSmartRematch').hidden=true;
    if(forget){last=null;try{sessionStorage.removeItem(storageKey)}catch{}}
  }
  $('tbRefresh').onclick=preview;
  $('tbApply').onclick=()=>commit(proposal);
  $('tbCancel').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  return {observe,close,preview,even,undo:()=>commit(undoState,true)};
})();
