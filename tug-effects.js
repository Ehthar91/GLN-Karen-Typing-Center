// GLN Tug V3.4. This layer observes play and never writes to the game clock,
// score, roster or round history. All audio is local, opt-in and non-musical.
const tugEffects=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const stage=$('customGameStage'),controls=$('tfControls'),sound=$('tfSound'),motion=$('tfMotion');
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const Audio=window.AudioContext||window.webkitAudioContext;
  let audio,bus,enabled=false,allowed=false,animate=!media.matches,round=null,lastSound=-Infinity;
  const host=()=>tugRole==='host';
  const visible=()=>!document.hidden&&!stage.hidden&&!gamesView.hidden;
  function text(el,value){if(el.textContent!==value)el.textContent=value}
  function motionUI(){
    stage.classList.toggle('tf-still',!controls.hidden&&!animate);
    motion.setAttribute('aria-pressed',String(animate));
    text(motion.firstElementChild,animate?'Motion on':'Motion off');
    motion.title=animate?'Reduce motion on this screen':'Enable animations on this screen';
  }
  media.addEventListener?.('change',()=>{animate=!media.matches;motionUI()});
  motion.onclick=e=>{
    animate=!animate;motionUI();
    if(e.detail)motion.blur();
  };
  function soundUI(){
    sound.disabled=!allowed||!Audio;
    sound.setAttribute('aria-pressed',String(enabled));
    text(sound.querySelector('span'),enabled?'Sound on':'Sound off');
    sound.title=!allowed?'Student sound is off for this room':!Audio?'Audio unavailable':
      enabled?'Mute this device':'Play effects on this device';
    sound.setAttribute('aria-label',allowed?'Sound on this device':sound.title);
  }
  function quiet(){
    if(bus){bus.disconnect();bus=null}
  }
  function mute(){
    enabled=false;quiet();soundUI();
    if(audio?.state==='running')audio.suspend().catch(()=>{});
  }
  // Short, softly enveloped impacts, sweeps and a double whistle.
  // Route all nodes through one disconnectable bus for immediate mute.
  function cue(kind){
    if(!enabled||!allowed||!visible()||audio?.state!=='running')return;
    const t=audio.currentTime;
    if((kind==='pull'||kind==='lead')&&t-lastSound<.32)return;
    lastSound=t;
    if(!bus){bus=audio.createGain();bus.gain.value=.56;bus.connect(audio.destination)}
    function hit(from,to,duration,level,offset=0,wave='sine'){
      const at=t+offset,o=audio.createOscillator(),gain=audio.createGain();
      o.type=wave;
      o.frequency.setValueAtTime(from,at);
      o.frequency.exponentialRampToValueAtTime(to,at+duration);
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(level,at+.006);
      gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
      o.connect(gain);gain.connect(bus);
      o.start(at);o.stop(at+duration+.01);
    }
    switch(kind){
      case 'tick':hit(790,660,.105,.15);break;
      case 'go':hit(960,1360,.32,.14);hit(195,70,.23,.19);break;
      case 'time':hit(415,240,.12,.13,0,'triangle');break;
      case 'lead':hit(340,740,.2,.11);break;
      case 'pull':hit(275,106,.095,.105,0,'triangle');break;
      case 'bonus':hit(390,1080,.19,.14);break;
      case 'shield':hit(1420,1030,.24,.085);hit(240,110,.14,.12);break;
      case 'finish':hit(1250,1090,.17,.13);hit(1280,920,.42,.13,.18);break;
    }
  }
  sound.onclick=async e=>{
    if(e.detail)sound.blur();
    if(!allowed||enabled){mute();return}
    try{
      audio??=new Audio();
      enabled=true;soundUI();
      if(audio.state!=='running')await audio.resume();
      if(enabled&&audio.state==='running')cue('tick');
      else mute();
    }catch{mute();sound.title='Could not start audio. Click to retry.'}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet()});
  function reset(){
    round=null;
    for(const id of ['tugHostBar','tugStudentBar']){
      const bar=$(id);bar.classList.remove('tf-time','tf-final');
      bar.style.removeProperty('--tf-left');
    }
    $('tfHostCall').hidden=true;
    for(const el of stage.querySelectorAll('.tf-hit,.tf-block,.tf-pop,.tf-boost')){
      el.classList.remove('tf-hit','tf-block','tf-pop','tf-boost');
    }
  }
  function close(){
    controls.hidden=true;allowed=false;mute();reset();motionUI();
    if(audio){audio.close().catch(()=>{});audio=null}
    lastSound=-Infinity;
  }
  function flash(el,cls,duration=500){
    if(!el||!animate||!visible())return;
    clearTimeout(el._tfTimeout);
    el.classList.remove('tf-hit','tf-block','tf-pop','tf-boost');
    // Keep high-frequency team updates from continually restarting the pulse.
    if(el._tfFrame)cancelAnimationFrame(el._tfFrame);
    el._tfFrame=requestAnimationFrame(()=>{
      el._tfFrame=0;
      if(!round||!animate||round.status!=='playing')return;
      el.classList.add(cls);
      el._tfTimeout=setTimeout(()=>el.classList.remove(cls),duration);
    });
  }
  function room(r){
    controls.hidden=false;
    const canPlay=host()||r.studentSound===true;
    if(allowed!==canPlay){allowed=canPlay;if(!allowed)mute()}
    soundUI();motionUI();
    if(r.status==='waiting'){if(round)reset();return}
    if(!round||round.id!==r.startedAt){
      reset();quiet();
      round={id:r.startedAt,status:r.status,prev:null,clock:null,leader:'',call:'',until:0,lastLead:-Infinity};
    }
    if(round.status!==r.status){
      if(r.status==='paused')quiet();
      if(r.status==='finished'){quiet();cue('finish')}
      round.status=r.status;
    }
    tick(r);
  }
  function callout(r,elapsed){
    const tag=host()?$('tfHostCall'):$('tugPlayerStatus');
    let tone='',msg='';
    if(r.status==='paused')msg='Paused';
    else if(r.status==='finished')msg='';
    else if(elapsed<0)msg=elapsed < -3000?'Get ready':String(Math.ceil(-elapsed/1000));
    else if(tugIsTimed(r)&&elapsed>=r.roundSeconds*1000)msg='Time’s up';
    else if(elapsed<850){msg='GO!';tone='go'}
    else if(round.prev){
      const team=round.prev.side,lead=round.prev.gap;
      const name=team==='red'?'Team A':'Team B';
      tone=team;
      if(elapsed<round.until&&round.call&&team===round.call)msg=name+' takes the lead!';
      else if(!team)msg='Even pull';
      else if(tugRoundMode(r)==='classic'&&lead>=TUG_WIN_LEAD-1&&lead<TUG_WIN_LEAD)
        msg=name+' · '+format(TUG_WIN_LEAD-lead)+' avg to win';
      else msg=name+' leads by '+format(lead);
    }
    if(tag.textContent!==msg){
      text(tag,msg);
      if(msg==='GO!'||msg.includes('takes the lead'))flash(tag,'tf-pop');
    }
    if(tag.dataset.side!==tone)tag.dataset.side=tone;
    if(tag.hidden===!!msg)tag.hidden=!msg;
  }
  function format(n){return n<.05?'<0.1':n.toFixed(1)}
  function tick(r){
    if(!round||round.id!==r.startedAt)return;
    const elapsed=tugElapsed(r),timed=tugIsTimed(r);
    const remaining=timed?Math.ceil(r.roundSeconds-elapsed/1000):Infinity;
    const bar=$(host()?'tugHostBar':'tugStudentBar');
    const active=r.status==='playing';
    const stageTime=elapsed<0?Math.ceil(-elapsed/1000):0;
    const key=stageTime?'c'+stageTime:remaining<=10?'t'+Math.max(0,remaining):'live';
    if(active&&key!==round.clock){
      if(stageTime>0&&stageTime<=3){
        cue('tick');flash($(host()?'tugHostClock':'tugRoundOverlayText'),'tf-pop');
      }else if(!stageTime&&round.clock?.startsWith('c')&&elapsed<850)cue('go');
      else if(remaining>0&&remaining<=3&&round.clock!==null)cue('time');
      round.clock=key;
    }
    bar.classList.toggle('tf-time',timed&&r.status!=='finished');
    bar.classList.toggle('tf-final',active&&remaining<=10&&remaining>0);
    if(timed)bar.style.setProperty('--tf-left',String(Math.min(1,Math.max(0,1-elapsed/(r.roundSeconds*1000)))));
    callout(r,elapsed);
  }
  function score(r,stats){
    if(!round)return;
    const elapsed=tugElapsed(r);
    const diff=stats.red.avg-stats.blue.avg,gap=Math.abs(diff);
    const side=gap<.001?'':diff>0?'red':'blue';
    const prev=round.prev,live=r.status==='playing'&&elapsed>=0&&!tugExpired(r);
    for(const team of ['red','blue']){
      const avg=stats[team].avg;
      const el=host()?$(team==='red'?'tugTeacherRedScore':'tugTeacherBlueScore'):
        stage.querySelector('#tugWorld .tug-player-team.'+team+'>span');
      if(!host())text(el,(team==='red'?'TEAM A':'TEAM B')+' · '+avg.toFixed(1)+' avg');
      if(live&&prev&&avg>prev[team]&&!el.classList.contains('tf-hit'))flash(el,'tf-hit');
    }
    if(side&&live&&round.leader&&side!==round.leader&&elapsed-round.lastLead>1800){
      round.call=side;round.until=elapsed+1500;round.lastLead=elapsed;
      if(host())cue('lead');
    }
    if(side)round.leader=side;
    if(side!==round.call)round.call='';
    round.prev={red:stats.red.avg,blue:stats.blue.avg,gap,side};
    callout(r,elapsed);
  }
  function pull(gain,base){
    const bonus=gain>base;
    flash($('customScore'),bonus?'tf-boost':'tf-hit');
    cue(bonus?'bonus':'pull');
    if(bonus)flash($('tpEvent'),'tf-pop');
  }
  function shield(){flash($('customScore'),'tf-block');cue('shield')}
  return {room,score,tick,close,pull,shield};
})();
