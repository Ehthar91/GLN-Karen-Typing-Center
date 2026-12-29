// GLN Tug of War V3. Match state lives in the existing classroom room.
// Rooms created before V3 default to one classic round.
function tugRoundMode(room){
  return ['timed','endurance'].includes(room?.roundMode)?room.roundMode:'classic';
}
function tugIsTimed(room){return tugRoundMode(room)==='timed'}
function tugBestOf(room){return [3,5].includes(room?.bestOf)?room.bestOf:1}
function tugReadFormat(){
  return {...tugCup.settings(),bestOf:Number(cq('#tugBestOf').value),roundMode:cq('#tugRoundMode').value,
    roundSeconds:Number(cq('#tugDuration').value)};
}
function tugFormatLabel(room,includeSeries=false){
  const mins=room.roundSeconds/60;
  const mode=tugIsTimed(room)?`Timed · ${mins} min`:tugRoundMode(room)==='endurance'?'Endurance':'Classic';
  const best=tugBestOf(room);
  const event=room.cup?room.cup.size+'-team tournament · ':'';
  return includeSeries?event+(best===1?'Single round':`Best of ${best}`)+' · '+mode:mode;
}
function tugUpdateFormat(){
  tugCup.setup();
  const format=tugReadFormat(),timed=tugIsTimed(format);
  cq('#tugDurationField').hidden=!timed;
  cq('#tugChallengeField').hidden=timed;
  cq('#tugChallengeCount').disabled=timed;
  const rules={
    classic:'Win by a lead of 5 average pulls, or by leading when everyone finishes.',
    timed:'The full list repeats until time runs out. The higher average wins.',
    endurance:'Everyone finishes the set. The higher average wins.'
  };
  const need=Math.ceil(format.bestOf/2);
  cq('#tugFormatHelp').textContent=rules[format.roundMode]+(need>1?
    ` First to ${need} wins. Ties earn no win. You start each new round.`:'');
}
function tugSeries(room){
  const history=Object.values(room?.roundHistory||{});
  const red=history.filter(r=>r.winner==='red').length;
  const blue=history.filter(r=>r.winner==='blue').length;
  const need=Math.ceil(tugBestOf(room)/2);
  return {red,blue,need,history,over:need===1?room.status==='finished'&&(!room.cup||room.winner!=='tie'):Math.max(red,blue)>=need};
}
function tugDraw(pool,count){
  const deck=[];
  while(pool.length && deck.length<count){
    const cycle=shuffledChallenges(pool,pool.length);
    deck.push(...cycle.slice(0,count-deck.length));
  }
  return deck;
}
function tugPromptAtIndex(){
  return customItems[customMode==='tug'&&tugIsTimed(tugRoom)?customIndex%customItems.length:customIndex];
}
// Use a display copy, never write expanded totals into the bounded legacy fields.
function tugDisplayRoom(room){
  if(!tugIsTimed(room)&&!room.powers)return room;
  const players={};
  for(const [id,p] of Object.entries(room.players||{})){
    players[id]={...p,index:p.timedIndex??p.index,score:(room.powers&&p.combo?.score!=null)?p.combo.score:(p.timedScore??p.score)};
  }
  return {...room,players};
}
function tugElapsed(room,now=tugNow()){
  const clock=room?.status==='paused'?room.pausedAt:room?.status==='finished'?room.finishedAt:now;
  return clock-(room?.startsAt||room?.startedAt||0)-(room?.pausedMs||0);
}
function tugExpired(room,now=tugNow()){
  return tugIsTimed(room)&&tugElapsed(room,now)>=room.roundSeconds*1000;
}
function tugClockText(seconds){
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
function tugRenderBar(room){
  const prefix=tugRole==='host'?'#tugHost':'#tugStudent';
  const get=key=>cq(prefix+key);
  const series=tugSeries(room),round=room.roundNumber||1;
  get('Bar').hidden=false;
  get('Wins').firstElementChild.textContent=teamLabel('red');
  get('Wins').lastElementChild.textContent=teamLabel('blue');
  get('Round').textContent=tugBestOf(room)>1?`Round ${round} · Best of ${room.bestOf}`:'Single round';
  get('Format').textContent=tugFormatLabel(room)+(series.need>1?` · First to ${series.need}`:'');
  if(room.cup)get('Round').textContent=tugCup.stage(room)+' · R'+round;
  get('Wins').hidden=series.need===1;
  get('Score').textContent=`${series.red} – ${series.blue}`;
  tugPaintClock(room);
}
function tugPaintClock(room){
  const el=cq(tugRole==='host'?'#tugHostClock':'#tugStudentClock');
  const elapsed=tugElapsed(room);
  const remaining=Math.max(0,Math.ceil(room.roundSeconds-Math.max(0,elapsed)/1000));
  const finished=room.status==='finished',paused=room.status==='paused';
  let text=tugIsTimed(room)?tugClockText(remaining):'Live';
  if(finished)text=tugSeries(room).over?'Final':'Round over';
  else if(paused)text=tugIsTimed(room)?'Paused · '+text:'Paused';
  else if(elapsed<0)text='Ready · '+Math.ceil(-elapsed/1000);
  if(el.textContent!==text)el.textContent=text;
  el.classList.toggle('urgent',tugIsTimed(room)&&!paused&&!finished&&remaining<=10);
}
function tugTick(){
  if(!['playing','paused'].includes(tugRoom?.status))return;
  if(tugCup.watching(tugRoom)){tugCup.clock(tugRoom);return}
  tugPaintClock(tugRoom);
  tugEffects.tick(tugRoom);
  if(tugRole==='player')tugPowers.tick();
  tugUpdateOverlay();
  if(tugRole==='host'){tugDashboardUI.tick();tugCheckEnd()}
}
function tugRoundOutcome(room,manual=false,now=tugNow()){
  if(!manual&&(room.status!=='playing'||tugElapsed(room,now)<0))return null;
  if(!manual&&tugIsTimed(room)&&!tugExpired(room,now))return null;
  const players=Object.values(room.players||{}).filter(p=>!p.lateJoin&&(!room.scoredRoster||room.scoredRoster.includes(p.id)));
  const complete=manual||tugIsTimed(room)||players.every(p=>p.finished);
  return tugOutcome(players,complete,room);
}
function tugCheckEnd(){
  if(!tugActionPending&&tugRole==='host'&&tugRoundOutcome(tugRoom))tugHostAction('finish');
}
function tugResetPlayers(room,start){
  // Carry one qualifying percentage into the next round or same-room replay.
  // A new player has no prior result. No input text or name is copied.
  if(room.status==='finished')tugRecognition.carry(room);
  for(const p of Object.values(room.players||{})){
    Object.assign(p,{score:0,index:0,correctChars:0,attemptedChars:0,errors:0,wpm:0,accuracy:0,
      finished:false,finishedAt:0,lateJoin:false,roundStartedAt:start});
    delete p.awardStats;delete p.combo;delete p.timedScore;delete p.timedIndex;delete p.lastInputMs;
  }
}
function tugStartRound(room,now,next,advance=false){
  const roster=room.cup?tugCup.prepare(room,advance):Object.values(room.players||{});
  if(!roster)return;
  if(!room.cup&&(!['red','blue'].every(team=>roster.some(p=>p.team===team))||
     roster.some(p=>!['red','blue'].includes(p.team))))return;
  if(next){
    const pool=room.wordPool||room.items.map((text,i)=>({text,language:room.itemLanguages?.[i]||''}));
    const deck=tugDraw(pool,room.challengeCount||room.items.length);
    // Avoid an identical order when a shuffle happens to repeat the previous set.
    if(deck.length>1&&deck.every((e,i)=>e.text===room.items[i]))deck.push(deck.shift());
    room.items=deck.map(e=>e.text);
    room.itemLanguages=deck.map(e=>e.language||'');
  }
  const start=Math.max(now,(room.startedAt||0)+1);
  tugResetPlayers(room,start);
  if(room.cup){
    tugCup.assignSides(room);
    if(advance)delete room.roundHistory;
  }
  return Object.assign(room,{status:'playing',winner:'',roundNumber:next&&!advance?(room.roundNumber||1)+1:1,
    startedAt:start,startsAt:start+3500,pausedAt:0,pausedMs:0,finishedAt:0,scoredRoster:roster.map(p=>p.id)});
}
// Atomic compare-and-update keeps a retry, double click, or second host tab
// from awarding a second win or resetting a newer round.
function tugTransition(raw,action,expected,now){
  if(!raw||raw.hostUid!==expected.uid||raw.status!==expected.status||
     (raw.startedAt||0)!==expected.start||(raw.finishedAt||0)!==expected.end)return;
  const room={...raw,players:Object.fromEntries(Object.entries(raw.players||{}).map(([id,p])=>[id,{...p}]))};
  if(action==='start'&&room.status==='waiting')return tugStartRound(room,now,false);
  if(room.status==='finished'){
    if(action==='next'&&!tugSeries(room).over)return tugStartRound(room,now,true);
    if(action==='advance'&&room.cup&&tugSeries(room).over&&!tugCup.champion(room))return tugStartRound(room,now,true,true);
    if(action!=='replay'||(room.cup&&!tugCup.champion(room)))return;
    tugResetPlayers(room,0);
    if(room.cup)tugCup.restart(room);
    delete room.roundHistory;delete room.scoredRoster;
    return Object.assign(room,{status:'waiting',winner:'',startedAt:0,startsAt:0,pausedAt:0,pausedMs:0,finishedAt:0,roundNumber:1});
  }
  if(!['playing','paused'].includes(room.status))return;
  if(action==='pause'){
    if(tugExpired(room,now))return;
    if(room.status==='paused'){
      room.pausedMs=(room.pausedMs||0)+Math.max(0,now-room.pausedAt);
      room.status='playing';room.pausedAt=0;
    }else{room.status='paused';room.pausedAt=now}
    return room;
  }
  if(!['finish','end'].includes(action))return;
  const outcome=tugRoundOutcome(tugDisplayRoom(room),action==='end',now);
  if(!outcome)return;
  const {winner,stats}=outcome;
  const history=Object.values(room.roundHistory||{});
  history.push({winner,red:stats.red.avg,blue:stats.blue.avg});
  // Close in-flight player writes before publishing a final score.
  for(const p of Object.values(room.players))p.roundStartedAt=0;
  Object.assign(room,{status:'finished',winner,finishedAt:now,roundHistory:history});
  if(room.cup&&tugSeries(room).over)tugCup.record(room,stats);
  return room;
}
async function tugHostAction(action){
  if(tugRole!=='host'||!tugRoom||tugActionPending)return;
  const code=tugCode,room=tugRoom;
  const expected={uid:currentUser.uid,status:room.status,start:room.startedAt||0,end:room.finishedAt||0};
  tugActionPending=true;
  try{
    const result=await fb.runTransaction(tugRoomRef(code),raw=>tugTransition(raw,action,expected,tugNow()),{applyLocally:false});
    if(!result.committed&&code===tugCode&&action!=='finish')showToast('Room changed. Check the current round.');
    if(result.committed&&['start','next','replay','advance'].includes(action)&&code===tugCode){
      customStage.scrollTop=0;
      if(!document.fullscreenElement)customStage.scrollIntoView({block:'start'});
    }
  }catch(error){
    if(code===tugCode)showToast('Room update failed. Check your connection.');
    if(action==='finish')await new Promise(resolve=>setTimeout(resolve,2500));
  }finally{if(code===tugCode)tugActionPending=false}
}
function tugResultTitle(room,winner){
  const series=tugSeries(room);
  if(room.cup)return tugCup.title(room);
  if(winner==='tie')return series.over?'It’s a tie!':'Round tied · No win awarded';
  if(tugBestOf(room)===1)return teamLabel(winner)+' wins!';
  return series.over?`${teamLabel(winner)} wins the match ${Math.max(series.red,series.blue)}–${Math.min(series.red,series.blue)}!`:
    `${teamLabel(winner)} wins round ${room.roundNumber}!`;
}
function tugShowRoundResult(room){
  const series=tugSeries(room);
  cq('#tugTeacherStatus').textContent=series.over?'Match complete':`Round ${room.roundNumber} complete · Same room and teams`;
  const next=cq('#tugNextRound');
  next.hidden=series.over;
  next.textContent=`Start round ${(room.roundNumber||1)+1} →`;
  cq('#tugPlayAgain').hidden=!series.over;
  cq('#tugPlayAgain').textContent=tugBestOf(room)>1?'New match · Same room':'↻ Play again';
  if(room.cup)tugCup.hostResult(room);
  const list=cq('#tugRoundHistory');
  list.replaceChildren();
  if(series.need>1)series.history.forEach((result,i)=>{
    const chip=document.createElement('span');
    chip.className='tug-round-chip '+result.winner;
    chip.textContent=`R${i+1} · ${result.winner==='tie'?'Tie':teamLabel(result.winner,room)} · ${result.red.toFixed(1)}–${result.blue.toFixed(1)}`;
    list.appendChild(chip);
  });
}
