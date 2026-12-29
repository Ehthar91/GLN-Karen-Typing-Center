// GLN Tug V3.3. Personal rewards are part of each player's atomic progress
// update. Teamwork is a derived team-average bonus, never a repeated write.
const tugPowers=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const empty=()=>({run:0,best:0,hotUntil:0,shield:false,extra:0,saved:0});
  let state=empty(),rules=null,eventUntil=0;
  const now=()=>Math.max(0,Math.floor(tugElapsed(tugRoom)));
  function label(id,value){
    const el=$(id);
    if(el.textContent!==value)el.textContent=value;
    el.hidden=!value;
  }
  function settings(){
    if(!$('tpOn').checked)return {};
    return {powers:{
      power:$('tpPower').checked,hot:$('tpHot').checked,
      shield:$('tpShield').checked&&$('tugScoringMode').value!=='classic',
      team:$('tpTeam').checked
    }};
  }
  function controls(){
    const enabled=$('tpOn').checked;
    $('tpOptions').hidden=!enabled;
    $('tpOn').setAttribute('aria-expanded',String(enabled));
    const classic=$('tugScoringMode').value==='classic';
    $('tpShield').disabled=classic;
    $('tpShieldHint').textContent=classic?'Available with Accuracy or Balanced scoring.':
      'After 10 in a row, block one penalty. Mistakes still break the streak.';
    const n=Number($('tugChallengeCount').value),r=settings().powers;
    const min=r?.shield?11:r?.hot?6:r?.power?3:0;
    label('tpLengthHint',enabled&&$('tugRoundMode').value!=='timed'&&min>n?
      `Choose at least ${min} prompts to use all selected bonuses in one round.`:'');
  }
  for(const id of ['tpOn','tpPower','tpShield','tpHot','tpTeam','tugScoringMode','tugRoundMode','tugChallengeCount']){
    $(id).addEventListener('change',controls);
  }
  $('tugChallengeCount').addEventListener('input',controls);
  controls();
  function lobby(room){
    const r=room?.powers;
    const lines=['Perfect streaks'];
    if(r?.power)lines.push('⚡ 3 in a row → +1 pull');
    if(r?.hot)lines.push('🔥 5 in a row → 2× for 5s');
    if(r?.shield)lines.push('🛡️ 10 in a row → shield');
    if(r?.team)lines.push('🤝 Everyone completes one → +1 team average');
    label('tpLobby',r?lines.join('   ·   '):'');
  }
  function clear(){
    rules=null;state=empty();eventUntil=0;
    for(const id of ['tpStudent','tpTeacher','tpLobby','tpWinners','tpEvent'])$(id).hidden=true;
  }
  function begin(room,me){
    rules=room.powers||null;eventUntil=0;
    state=empty();
    for(const key of Object.keys(state))if(me.combo?.[key]!=null)state[key]=me.combo[key];
    $('tpStudent').hidden=!rules;
    $('tpEvent').hidden=true;
  }
  function snapshot(score,misses){return {...state,score,misses}}
  function note(message,at){
    eventUntil=message?at+1800:0;
    label('tpEvent',message);
  }
  function complete(earned,perfect){
    if(!rules)return earned;
    const at=now();
    if(!perfect){state.run=0;state.hotUntil=0;tick();return earned}
    state.run++;
    state.best=Math.max(state.best,state.run);
    // Hot streak only doubles normal points on subsequent prompts.
    const extraHot=rules.hot&&at<state.hotUntil?earned:0;
    const extraPower=rules.power&&state.run%3===0?1:0;
    const events=[];
    if(extraPower)events.push('⚡ +1 pull');
    if(extraHot)events.push(`🔥 +${extraHot} bonus`);
    if(rules.hot&&state.run%5===0)state.hotUntil=at+5000;
    if(rules.shield&&state.run%10===0)state.shield=true;
    state.extra+=extraPower+extraHot;
    note(events.join(' · '),at);tick();
    return earned+extraHot+extraPower;
  }
  function miss(penalty){
    if(!rules)return penalty;
    const lost=state.run;
    state.run=0;state.hotUntil=0;
    const protectedPulls=rules.shield&&state.shield&&penalty>0;
    if(protectedPulls){state.shield=false;state.saved+=penalty}
    note(protectedPulls?'🛡️ Penalty blocked':lost?'Streak reset':'',now());
    tick();
    return protectedPulls?0:penalty;
  }
  function tick(){
    if(!rules||$('tpStudent').hidden||customLive.hidden)return;
    const at=now(),seconds=Math.ceil((state.hotUntil-at)/1000);
    label('tpRun',`Streak ${state.run}`);
    label('tpBest',`Best ${state.best}`);
    label('tpFire',seconds>0?`🔥 2× · ${seconds}s`:'');
    $('tpGuard').hidden=!state.shield;
    if(at>=eventUntil)$('tpEvent').hidden=true;
    const targets=[];
    if(rules.power)targets.push([3-state.run%3,'+1 pull']);
    if(rules.hot)targets.push([5-state.run%5,'2× pulls']);
    if(rules.shield&&!state.shield)targets.push([10-state.run%10,'shield']);
    targets.sort((a,b)=>a[0]-b[0]);
    const goal=targets[0];
    label('tpGoal',goal?`${goal[0]} more for ${goal[1]}`:'');
  }
  function student(room,team){
    if(!rules)return;
    const practice=room.players?.[tugPlayerId]?.lateJoin;
    const count=team.players.filter(p=>p.index>0).length;
    label('tpGroup',rules.team&&!practice?(team.teamwork?'🤝 Team +1':`🤝 ${count}/${team.players.length} started pulling`):'');
    tick();
  }
  function teacher(room,stats){
    if(!room.powers){$('tpTeacher').hidden=true;return}
    const lines=['Streaks on'];
    if(room.powers.power)lines.push('⚡ Power Pull');
    if(room.powers.hot)lines.push('🔥 Hot Streak');
    if(room.powers.shield)lines.push('🛡️ Shield');
    if(room.powers.team){
      for(const [team,name] of [[stats.red,'A'],[stats.blue,'B']]){
        const count=team.players.filter(p=>p.index>0).length;
        lines.push(`🤝 Team ${name} `+(team.teamwork?'+1 avg':`${count}/${team.players.length}`));
      }
    }
    label('tpTeacher',lines.join('  ·  '));
  }
  function card(card,p){
    let el=card.querySelector('.tp-card');
    if(!tugRoom?.powers){el?.remove();return}
    if(!el){
      el=document.createElement('small');el.className='tp-card';
      card.querySelector('.tug-score-info').appendChild(el);
    }
    const c=p.combo||empty();
    el.textContent=`Streak ${c.run} · Best ${c.best}`+(c.shield?' 🛡️':'');
  }
  function winners(room,players){
    const best=Math.max(0,...players.map(p=>p.combo?.best||0));
    const names=players.filter(p=>p.combo?.best===best).map(p=>p.name);
    label('tpWinners',room.powers&&best?`Longest streak · ${best} in a row · ${names.join(', ')}`:'');
  }
  function summary(c){
    return ` Best streak: ${c?.best||0}. Bonus pulls: ${c?.extra||0}.`+(c?.saved?` Shield saved ${c.saved}.`:'');
  }
  function csv(rows,room){
    const players=Object.values(room.players||{}),stats=tugTeamStats(players,room);
    rows[0].push('Best streak','Bonus pulls (included)','Pulls saved by shield','Team average bonus (once per team)');
    players.forEach((p,i)=>{
      const c=p.combo||empty(),t=stats[p.team];
      rows[i+1].push(c.best,c.extra,c.saved,t?.teamwork&&t.players.includes(p)?1:0);
    });
  }
  return {settings,lobby,clear,begin,snapshot,complete,miss,tick,student,teacher,card,winners,summary,csv};
})();
