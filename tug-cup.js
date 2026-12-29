// GLN Tug V3.6. Tournament team IDs stay fixed. Only the two teams on the
// rope get a red/blue side and a writeable round timestamp for this match.
const tugCup=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const names=['','Falcons','Tigers','Wolves','Sharks','Ravens','Lions','Bears','Cobras'];
  const list=r=>Object.values(r.players||{});
  const results=c=>Object.values(c.results||[]);
  const team=i=>names[i]||'Pending';
  const el=(tag,cls,value)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!=null)node.textContent=value;
    return node;
  };
  const set=(node,value)=>{if(node.textContent!==value)node.textContent=value};
  const keyFor=r=>JSON.stringify([r.createdAt,r.cup?.version||0,list(r).map(p=>[p.id,p.joinedAt]).sort()]);
  const range=n=>Array.from({length:n},(_,i)=>i+1);
  function settings(){
    const size=Number($('tcSize').value);
    return [4,8].includes(size)?{cup:{size,current:0}}:{};
  }
  function setup(){
    const c=settings().cup;
    $('tcStandard').hidden=!!c;
    $('tcHelp').hidden=!c;
    if(c)$('tcHelp').textContent=`At least ${c.size} students · ${c.size-1} matches. Teams are assigned automatically. Adjust them in the lobby. Each match uses the settings above. Winners advance, ties replay and everyone else watches.`;
  }
  // Breadth-first order. A slot in a later stage is the winner of exactly
  // one earlier match. A tie adds a round to that match, never a new slot.
  function games(c){
    const done=results(c),all=[];
    let ids=range(c.size);
    while(ids.length>1){
      const count=ids.length/2,step=count===1?'Final':count===2?'Semifinal':'Quarterfinal';
      const next=[];
      for(let j=0;j<count;j++){
        const i=all.length,res=done[i];
        const title=step+(count>1?' '+(j+1):'');
        all.push({i,step,title,red:ids[2*j],blue:ids[2*j+1],res});
        next.push(res?.winner||0);
      }
      ids=next;
    }
    return all;
  }
  const game=r=>games(r.cup)[r.cup.current];
  const stage=r=>game(r).title;
  const champion=r=>r?.cup&&results(r.cup)[r.cup.size-2]?.winner;
  const label=(r,side)=>r?.cup&&r.status!=='waiting'&&['red','blue'].includes(side)?team(game(r)[side]):'';
  const members=r=>!r.cup||r.status==='waiting'?list(r):list(r).filter(p=>r.scoredRoster?.includes(p.id));
  const watching=r=>!!r?.cup&&r.status!=='waiting'&&tugRole==='player'&&!r.scoredRoster?.includes(tugPlayerId);
  function seatsFor(r,shuffle=false){
    const people=list(r).sort((a,b)=>a.joinedAt-b.joinedAt||(a.id<b.id?-1:a.id>b.id?1:0));
    const slots=range(r.cup.size),counts=slots.map(()=>0),seats={};
    if(shuffle){
      for(let i=people.length-1;i>0;i--){
        const k=Math.floor(Math.random()*(i+1));[people[i],people[k]]=[people[k],people[i]];
      }
    }else{
      for(const p of people){
        const id=r.cup.seats?.[p.id];
        if(slots.includes(id)){seats[p.id]=id;counts[id-1]++}
      }
    }
    for(const p of people){
      if(Object.hasOwn(seats,p.id))continue;
      const j=counts.indexOf(Math.min(...counts));seats[p.id]=j+1;counts[j]++;
    }
    return seats;
  }
  function prepare(r,advance){
    const c={...r.cup};
    if(![4,8].includes(c.size))return;
    if(r.status==='waiting'){
      c.seats=seatsFor(r);
      if(!range(c.size).every(id=>Object.values(c.seats).includes(id)))return;
    }
    if(advance)c.current++;
    const g=games(c)[c.current];
    if(!g||!g.red||!g.blue||g.res)return;
    const people=list(r).filter(p=>[g.red,g.blue].includes(c.seats[p.id]));
    if(![g.red,g.blue].every(id=>people.some(p=>c.seats[p.id]===id)))return;
    r.cup=c;
    return people;
  }
  function assignSides(r){
    const g=game(r);
    for(const p of list(r)){
      const slot=r.cup.seats[p.id];
      p.team=slot===g.red?'red':slot===g.blue?'blue':'unassigned';
      if(p.team==='unassigned')p.roundStartedAt=0;
    }
  }
  function record(r,stats){
    const g=game(r),done=results(r.cup),series=tugSeries(r);
    if(g.i!==done.length||!['red','blue'].includes(r.winner))return;
    done.push({winner:g[r.winner],red:series.need>1?series.red:stats.red.avg,
      blue:series.need>1?series.blue:stats.blue.avg,rounds:series.history.length});
    r.cup={...r.cup,results:done};
  }
  function restart(r){
    r.cup={size:r.cup.size,current:0,seats:seatsFor(r),version:(r.cup.version||0)+1};
    for(const p of list(r))p.team='unassigned';
  }
  function title(r){
    if(champion(r))return team(champion(r))+' win the tournament!';
    if(r.winner==='tie')return 'Round tied · Replay this matchup';
    const name=label(r,r.winner);
    return game(r).res?name+' advance!':name+' win round '+r.roundNumber+'!';
  }
  function liveInfo(r){
    const n=members(r).length;
    return `${stage(r)} · ${n} playing · ${list(r).length-n} watching · ${r.status==='paused'?'Paused':tugFormatLabel(r)}`;
  }
  function follow(r){
    const all=games(r.cup),g=all[r.cup.current],me=r.cup.seats?.[tugPlayerId];
    if(champion(r))return me===champion(r)?'Your team won the championship!':'Champion · '+team(champion(r));
    if(!me)return 'Spectator · Join the next tournament to play.';
    if(all.some(m=>m.res&&[m.red,m.blue].includes(me)&&m.res.winner!==me))
      return team(me)+' are out. Stay to watch the remaining matches.';
    const next=all.find(m=>!m.res&&[m.red,m.blue].includes(me));
    if(next?.i===g.i)return team(me)+' · Stay ready for the next round.';
    return team(me)+' · '+(next?'Your next match is '+(next.step==='Final'?'the final':next.title.toLowerCase())+'.':'Waiting for the next matchup.');
  }
  $('tcExport').onclick=()=>{
    const r=tugRoom;
    if(tugRole!=='host'||!r?.cup||r.status!=='finished')return;
    const series=tugBestOf(r)>1;
    const rows=[['Match','Stage','Red side','Blue side','Score type','Red score','Blue score','Rounds played','Winner','Status']];
    for(const g of games(r.cup)){
      const m=g.res;
      rows.push([g.i+1,g.title,g.red?team(g.red):'TBD',g.blue?team(g.blue):'TBD',
        series?'Rounds won':'Deciding round average pulls',
        m?(series?m.red:m.red.toFixed(2)):'',m?(series?m.blue:m.blue.toFixed(2)):'',
        m?.rounds??'',m?team(m.winner):'',m?(g.step==='Final'?'Champion':'Complete'):g.i===r.cup.current?'In progress':'Upcoming']);
    }
    const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(tugCSVCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const link=el('a');link.download='tug-'+tugCode+'-bracket.csv';link.href=URL.createObjectURL(blob);
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  function hostResult(r){
    $('tcExport').hidden=false;
    set($('tugExportResults'),'Round CSV');
    const next=$('tugNextRound'),replay=$('tugPlayAgain');
    const all=games(r.cup),g=all[r.cup.current],up=all[g.i+1];
    const won=champion(r);
    $('tugTeacherStatus').textContent=g.title+' · '+title(r);
    replay.hidden=!won;replay.textContent='New tournament · Same room';
    next.hidden=!!won;
    if(!won)next.textContent=g.res?'Start '+up.title.toLowerCase()+' →':
      r.winner==='tie'?'Replay tied round →':'Start round '+(r.roundNumber+1)+' →';
    $('tcFinal').hidden=false;
    board($('tcFinal'),r);
  }
  function recap(r){
    const root=$('tcRecap');root.hidden=false;
    board(root,r,follow(r));
  }
  // The host updates only a waiting lobby. A stale browser cannot change
  // a locked bracket or silently undo a newer team edit.
  async function edit(kind,uid,to){
    if(tugRole!=='host'||!tugRoom?.cup||tugRoom.status!=='waiting'||tugActionPending)return;
    const code=tugCode,stamp=keyFor(tugRoom),host=currentUser.uid;
    const seats=seatsFor(tugRoom,kind==='shuffle');
    if(kind==='move')seats[uid]=to;
    if(kind==='remove')delete seats[uid];
    tugActionPending=true;
    try{
      const result=await fb.runTransaction(tugRoomRef(code),raw=>{
        if(!raw?.cup||raw.hostUid!==host||raw.status!=='waiting'||keyFor(raw)!==stamp)return;
        const players={...raw.players};
        if(kind==='remove')delete players[uid];
        return {...raw,players,cup:{...raw.cup,seats,version:(raw.cup.version||0)+1}};
      },{applyLocally:false});
      if(!result.committed&&tugCode===code)showToast('Teams changed. Please try again.');
    }catch{if(tugCode===code)showToast('Could not update teams. Check the connection.')}
    finally{if(tugCode===code){tugActionPending=false;if(tugRoom?.cup&&tugRoom.status==='waiting')lobby(tugRoom)}}
  }
  $('tcShuffle').onclick=()=>edit('shuffle');
  function lobby(r){
    const host=tugRole==='host',c=r.cup,seats=seatsFor(r),players=list(r);
    const root=$('tcLobby');root.hidden=false;
    $('tugLobbyTeams').hidden=true;
    updateTugJoined('#tugPlayerCount',players);
    for(const id of ['tugSmartTeams','tugBalanceTeams','tugUndoTeams'])$(id).hidden=true;
    $('tcShuffle').hidden=!host;$('tcShuffle').disabled=players.length<2;
    const missing=c.size-new Set(Object.values(seats)).size;
    $('tugLobbyTitle').textContent=host?c.size+'-team tournament':'Your team · '+team(seats[tugPlayerId]);
    $('tugTeamCounts').textContent=`${c.size-missing} of ${c.size} teams ready`;
    $('startTugRoom').disabled=!!missing;
    $('startTugRoom').textContent='Start tournament';
    $('tugLobbyHint').textContent=host?(players.length<c.size?'Waiting for '+(c.size-players.length)+' more to join.':
      missing?'Move a player to each empty team or shuffle teams.':'Review the teams below. Starting locks the bracket.'):'Watch this screen for your turn. The teacher starts each match.';
    const grid=el('div','tc-roster');
    for(const id of range(c.size)){
      const panel=el('section','tc-squad');
      const group=players.filter(p=>seats[p.id]===id);
      const head=el('h4');head.append(mark(id),el('span','',team(id)),el('b','',group.length));panel.append(head);
      if(!group.length)panel.append(el('div','tc-empty','Waiting for a player'));
      for(const p of group){
        const row=el('div','tc-person'+(p.id===tugPlayerId?' tc-me':''));
        const info=el('div');info.append(el('b','',p.name+(p.id===tugPlayerId?' · You':'')));
        if(host)tugDashboardUI.chip(info,p);
        row.append(info);
        if(host){
          const pick=el('select');pick.setAttribute('aria-label','Team for '+p.name);
          for(const j of range(c.size))pick.add(new Option(team(j),String(j),false,id===j));
          pick.onchange=()=>edit('move',p.id,Number(pick.value));
          const remove=el('button','','×');remove.type='button';remove.setAttribute('aria-label','Remove '+p.name);
          remove.onclick=()=>edit('remove',p.id);row.append(pick,remove);
        }
        panel.append(row);
      }
      grid.append(panel);
    }
    const preview=el('div');board(preview,r);
    root.replaceChildren(grid,preview);
  }
  function mark(id){
    const node=el('i','tc-mark',id||'·');
    node.dataset.seed=id||0;
    return node;
  }
  function board(root,r,note){
    const c=r.cup,all=games(c),won=champion(r);
    const pending=all.find(m=>!m.res);
    const bar=el('header','tc-bar');
    const heading=el('div');
    heading.append(el('small','',won?'TOURNAMENT CHAMPION':'SINGLE ELIMINATION'),
      el('h3','',won?'🏆 '+team(won):'Tournament bracket'));
    bar.append(heading,el('b','tc-counter',results(c).length+' / '+(c.size-1)+' matches'));
    const tree=el('div','tc-tree');
    const stages=[...new Set(all.map(m=>m.step))];
    for(const step of stages){
      const col=el('section','tc-col');
      col.append(el('h4','',step==='Final'?'Championship':step+'s'));
      const stack=el('div','tc-stack');
      for(const m of all.filter(x=>x.step===step)){
        const active=m.i===c.current&&['playing','paused'].includes(r.status);
        const focus=m===pending;
        const cell=el('article','tc-game'+(focus?' tc-focus':''));
        const top=el('div','tc-top');
        const status=m.res?'Complete':active?(r.status==='playing'?'Live':'Paused'):
          focus?(r.winner==='tie'?'Replay':'Up next'):'';
        top.append(el('span','','Match '+(m.i+1)),el('b','',status));cell.append(top);
        for(const [index,side] of ['red','blue'].entries()){
          const id=m[side],winner=m.res?.winner===id;
          const line=el('div','tc-side'+(winner?' tc-win':'')+(!id?' tc-pending':''));
          const from=2*(m.i-c.size/2)+index+1;
          const value=m.res?(tugBestOf(r)>1?String(m.res[side]):Number(m.res[side]).toFixed(1)):'';
          line.append(mark(id),el('span','',id?team(id):'Winner of '+from),el('b','',(winner?'✓ ':'')+value));
          cell.append(line);
        }
        stack.append(cell);
      }
      col.append(stack);tree.append(col);
    }
    const foot=el('div','tc-foot',note||(won?'Tournament complete':pending.title+' · '+team(pending.red)+' vs '+team(pending.blue)));
    const legend=el('small','tc-legend',tugBestOf(r)>1?'Scores show rounds won in each match.':'Scores show average pulls in the deciding round.');
    root.replaceChildren(bar,tree,foot,legend);
  }
  function clock(r){
    const ms=tugElapsed(r);
    let status=r.status==='finished'?'Finished':r.status==='paused'?'Paused':ms<0?'Ready · '+Math.ceil(-ms/1000):
      tugIsTimed(r)?tugClockText(Math.max(0,Math.ceil(r.roundSeconds-ms/1000))):'Live';
    set($('tcWatchClock'),status);
  }
  function spectate(r){
    tugClassStarted=false;
    for(const id of ['tugLobby','tugTeacherLive','customGameLive','customGameResults','tugClassSetup','customGameSetup','tugRoundOverlay'])$(id).hidden=true;
    $('tcWatch').hidden=false;
    const done=r.status==='finished',stats=tugTeamStats(members(r),r);
    set($('tcWatchStage'),stage(r)+' · Round '+r.roundNumber+' · Room '+tugCode);
    set($('tcWatchTitle'),done?title(r):label(r,'red')+' vs '+label(r,'blue'));
    set($('tcWatchNote'),follow(r));
    set($('tcWatchRed'),label(r,'red')+'  '+stats.red.avg.toFixed(1));
    set($('tcWatchBlue'),label(r,'blue')+'  '+stats.blue.avg.toFixed(1));
    const wins=tugSeries(r);
    const series=wins.need>1?' · Rounds won '+wins.red+'–'+wins.blue:'';
    set($('tcWatchInfo'),'Average pulls'+series+' · '+(done?'Round complete':liveInfo(r)));
    clock(r);
  }
  let last='';
  function observe(r){
    const active=!!r.cup&&r.status!=='waiting';
    const key=JSON.stringify([tugCode,r.startedAt,r.status,r.cup?.current,r.finishedAt]);
    if(key===last)return;
    last=key;
    $('tcWatch').hidden=true;$('tcRecap').hidden=true;$('tcFinal').hidden=true;
    $('tcLive').hidden=!(active&&tugRole==='host'&&r.status!=='finished');
    if(!active)return;
    if(tugRole==='player'&&r.status==='playing'&&r.startedAt!==Number($('tcWatch').dataset.round)){
      $('tcWatch').dataset.round=String(r.startedAt);
      customStage.scrollTop=0;
      if(!document.fullscreenElement&&!customStage.hidden&&customStage.getBoundingClientRect().top<0)customStage.scrollIntoView({block:'start',behavior:'instant'});
    }
    if(watching(r)){
      customLive.hidden=true;tugEffects.close();tugPowers.clear();
      board($('tcWatchBoard'),r);
    }else if(tugRole==='host'){
      set($('tugTeacherLive').querySelector('.tug-teacher-head h2'),stage(r));
      for(const side of ['red','blue']){
        set($('tugTeacherArena').querySelector('.'+side+'>span'),label(r,side).toUpperCase());
        set($('tugDashboard').querySelector('.td-'+side+' b'),label(r,side));
      }
      if(!$('tcLive').hidden)board($('tcLiveBoard'),r);
    }
  }
  function clear(){
    last='';
    for(const id of ['tcLobby','tcWatch','tcLive','tcRecap','tcFinal','tcShuffle'])$(id).hidden=true;
    $('tugLobbyTeams').hidden=false;$('tcLive').open=false;
    set($('startTugRoom'),'Start Tug of War');
    $('tcExport').hidden=true;set($('tugExportResults'),'Download CSV');
    set($('tugTeacherLive').querySelector('.tug-teacher-head h2'),'Team battle');
    for(const side of ['red','blue']){
      const normal=side==='red'?'Team A':'Team B';
      set($('tugTeacherArena').querySelector('.'+side+'>span'),normal.toUpperCase());
      set($('tugDashboard').querySelector('.td-'+side+' b'),normal);
    }
  }
  return {settings,setup,games,stage,champion,label,members,watching,prepare,assignSides,
    record,restart,title,liveInfo,hostResult,recap,lobby,clock,spectate,observe,clear};
})();
