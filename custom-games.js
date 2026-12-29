const customStage=document.querySelector('#customGameStage');
const customSetup=document.querySelector('#customGameSetup');
const customLive=document.querySelector('#customGameLive');
const customResults=document.querySelector('#customGameResults');
const customListKey='glnCustomGameListsV1';
const cq=s=>document.querySelector(s);

const tugAvatars=[
  {key:'headband-boy',name:'Headband Boy'},
  {key:'ponytail-girl',name:'Ponytail Girl'},
  {key:'curly-student',name:'Curly-Hair Student'},
  {key:'glasses-boy',name:'Glasses Boy'},
  {key:'cap-boy',name:'Cap Boy'},
  {key:'hoodie-girl',name:'Hoodie Girl'},
  {key:'sporty-girl',name:'Sporty Girl'},
  {key:'blue-hoodie-student',name:'Blue-Hoodie Student'}
];
const TUG_CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TUG_WIN_LEAD=5;

let customMode='adventure';
let customItems=[];
let customIndex=0;
let customScore=0;
let customLives=3;
let customValue='';
let customDifficultyMode='medium',customKeyboardShifted=false;
let customLanguage=typingLanguage;
let tugPlayerKeyboardLanguage='ksw';
let tugPlayerKeyboardMode='ksw';
const tugLanguageAuto=window.GLN_GAME_LANGUAGE_AUTO;
let tugPhysicalShiftHeld=false;

let tugCode='';
let tugRole='';
let tugPlayerId='';
let tugPlayerName='';
let tugAvatarIndex=0;
let tugSelectedTeam='';
let tugTeam='';
let tugRoom=null;
let tugUnsubscribe=null;
let tugClassStarted=false;
let tugActionPending=false;
let tugPromptStartedAt=0;
let tugPromptErrors=0;
let tugPromptPauseBase=0;
let tugCorrectChars=0;
let tugAttemptedChars=0;
let tugErrors=0;
let tugGameStartedAt=0;
let tugPreviewToken=0;
let tugLastScores={};
let tugRoundTicker=null;
let tugOffsetUnsubscribe=null;
let tugServerOffset=0;
const TUG_RECOVERY_KEY='glnTugRecoveryV2';
const TUG_LISTS_KEY='glnTugSavedListsV2';
function tugSavedLists(){try{return JSON.parse(localStorage.getItem(TUG_LISTS_KEY)||'{}')||{}}catch{return{}}}
function refreshTugSavedLists(){const select=cq('#tugSavedList');if(!select)return;const current=select.value;select.replaceChildren(new Option('Choose a saved vocabulary list…',''));Object.keys(tugSavedLists()).sort().forEach(name=>select.add(new Option(name,name)));if(tugSavedLists()[current])select.value=current}
function tugSaveRecovery(){if(tugCode&&tugRole)sessionStorage.setItem(TUG_RECOVERY_KEY,JSON.stringify({code:tugCode,role:tugRole,uid:currentUser?.uid||'',name:tugPlayerName,index:customIndex,value:customValue,round:tugRoom?.startedAt||0,correct:tugCorrectChars,attempted:tugAttemptedChars,errors:tugErrors,promptErrors:tugPromptErrors}))}
function tugGetRecovery(){try{return JSON.parse(sessionStorage.getItem(TUG_RECOVERY_KEY)||'null')}catch{return null}}
function tugMode(room=tugRoom){return ['classic','accuracy','balanced'].includes(room?.scoringMode)?room.scoringMode:'classic'}
function tugPenalty(room=tugRoom){const n=Number(room?.wrongKeyPenalty);return [1,2,3].includes(n)?n:1}
function tugNow(){return Date.now()+tugServerOffset}
function tugCanType(){return customMode!=='tug'||(tugRoom?.status==='playing'&&tugElapsed(tugRoom)>=0&&!tugExpired(tugRoom)&&!Boolean(tugRoom?.players?.[tugPlayerId]?.finished))}
function tugPausedMilliseconds(room=tugRoom){return Math.max(0,Number(room?.pausedMs)||0)+(room?.status==='paused'?Math.max(0,tugNow()-(Number(room.pausedAt)||tugNow())):0)}
function tugUpdateOverlay(){
  const overlay=cq('#tugRoundOverlay');if(!overlay)return;
  const active=customMode==='tug'&&tugRole==='player'&&!customLive.hidden;
  if(!active){overlay.hidden=true;return}
  const seconds=Math.ceil(-tugElapsed(tugRoom)/1000);
  const expired=tugExpired(tugRoom);
  const paused=tugRoom?.status==='paused';
  overlay.hidden=!(paused||expired||seconds>0);
  if(expired){cq('#tugRoundOverlayText').textContent="Time’s up";cq('#tugRoundOverlayHint').textContent="Waiting for round results";return}
  if(!overlay.hidden){cq('#tugRoundOverlayText').textContent=paused?'PAUSED':seconds>3?'GET READY':String(seconds);cq('#tugRoundOverlayHint').textContent=paused?'Teacher paused the game':'Type when the countdown reaches GO'}
}
function tugSyncScoringHelp(){const mode=cq('#tugScoringMode')?.value||'classic';const row=cq('#tugPenaltyRow');if(row)row.hidden=mode==='classic';const note=cq('#tugScoringHelp');if(note)note.textContent=mode==='classic'?'Each correct prompt earns 1 pull. Fast, error-free typing earns a bonus pull.':mode==='accuracy'?'Clean typing pulls harder. Every wrong key removes earned pulls (down to zero), without a maximum penalty cap.':'Speed and precision both count. Wrong keys undo earned pulls; fast, error-free words earn a bonus.'}
cq('#tugScoringMode')?.addEventListener('change',tugSyncScoringHelp);
cq('#tugSavedList')?.addEventListener('change',()=>{const value=tugSavedLists()[cq('#tugSavedList').value];if(value)cq('#tugWordsInput').value=value});
cq('#tugSaveList')?.addEventListener('click',()=>{const value=cq('#tugWordsInput').value.trim();if(!value)return tugError('Add vocabulary before saving.');const name=prompt('Name this Tug of War list:',`Tug List ${Object.keys(tugSavedLists()).length+1}`);if(!name?.trim())return;const lists=tugSavedLists(),key=name.trim().slice(0,40);lists[key]=value;localStorage.setItem(TUG_LISTS_KEY,JSON.stringify(lists));refreshTugSavedLists();cq('#tugSavedList').value=key;showToast('Tug of War list saved')});
cq('#tugDeleteList')?.addEventListener('click',()=>{const key=cq('#tugSavedList').value;if(!key)return;const lists=tugSavedLists();delete lists[key];localStorage.setItem(TUG_LISTS_KEY,JSON.stringify(lists));refreshTugSavedLists();showToast('Tug of War list deleted')});


function customLists(){try{return JSON.parse(localStorage.getItem(customListKey)||'{}')}catch{return{}}}
function writeCustomLists(value){localStorage.setItem(customListKey,JSON.stringify(value))}
function parseCustomItems(value){return String(value||'').split(/\r?\n|,/).map(v=>v.trim().replace(/\s+/g,' ')).filter(Boolean)}
// In Tug of War, keep commas inside complete sentences. Single-line comma lists still work.
function parseTugItems(value){
  const text=String(value||'').trim();
  const parts=/[\r\n]/.test(text)?text.split(/\r?\n/):text.split(',');
  return parts.map(v=>v.trim().replace(/\s+/g,' ')).filter(Boolean);
}
function refreshCustomLists(){
  const menu=cq('#customSavedList');
  const current=menu.value;
  const lists=customLists();
  menu.innerHTML='<option value="">Choose a saved list…</option>';
  Object.keys(lists).sort().forEach(name=>menu.add(new Option(name,name)));
  if(lists[current])menu.value=current;
}
function normalizeTugLanguage(language){return ['ksw','pwo','en'].includes(language)?language:'ksw'}
function tugLanguageName(language){return {ksw:'Sgaw Karen',pwo:'Pwo Karen',en:'English'}[normalizeTugLanguage(language)]}
function languageTagFor(language){return language==='en'?'en':language==='pwo'?'kjp':'ksw'}
// A Tug of War room has ONE host-selected language for all students, regardless
// of the language their browser was using before joining.
function customGameLanguage(){
  if(customMode==='tug'){
    if(tugRole==='player')return normalizeTugLanguage(tugPlayerKeyboardLanguage);
    if(tugRole==='host')return normalizeTugLanguage(tugRoom?.language||customLanguage);
    return normalizeTugLanguage(cq('#tugLanguage')?.value||typingLanguage);
  }
  return typingLanguage;
}
function tugUpdateRoomLanguage(language){
  const selected=normalizeTugLanguage(language),label=tugLanguageName(selected);
  ['#tugLobbyLanguage','#tugTeacherLanguage'].forEach(selector=>{
    const badge=cq(selector);if(badge)badge.textContent=`Keyboard: ${label}`;
  });
  const playerLabel=cq('#tugPlayerLanguage');
  if(playerLabel)playerLabel.textContent=`Practice text: ${label}`;
}
function tugSyncHeaderLanguage(language){
  const selected=normalizeTugLanguage(language);
  customLanguage=selected;
  tugUpdateRoomLanguage(selected);
  if(typingLanguage!==selected&&typeof setTypingLanguage==='function')setTypingLanguage(selected);
}
// Quiz-style local keyboard selection; this never changes the shared room language
// or the words/scoring stored in Firebase. Students can switch mid-prompt.
function setTugPlayerKeyboardLanguage(language){
  if(tugRole!=='player'||customMode!=='tug'||customLive.hidden)return;
  if(!['auto','ksw','pwo','en'].includes(language))return;
  tugPlayerKeyboardMode=language;
  if(language!=='auto')tugPlayerKeyboardLanguage=language;
  if(language!=='auto'){const badge=cq('#tugPlayerLanguage');if(badge)badge.textContent=`Keyboard: ${tugLanguageName(language)} (manual)`;}
  customKeyboardShifted=false;
  tugPhysicalShiftHeld=false;
  renderCustomKeyboard();
}
document.querySelectorAll('[data-tug-keyboard]').forEach(button=>{
  button.addEventListener('click',()=>setTugPlayerKeyboardLanguage(button.dataset.tugKeyboard));
});
function updateTugKeyboardSwitcher(){
  const toolbar=cq('#tugKeyboardToolbar');
  if(!toolbar)return;
  const active=customMode==='tug'&&tugRole==='player'&&!customLive.hidden;
  toolbar.hidden=!active;
  if(!active)return;
  if(tugPlayerKeyboardMode!=='auto'){const badge=cq('#tugPlayerLanguage');if(badge)badge.textContent=`Keyboard: ${tugLanguageName(tugPlayerKeyboardLanguage)} (manual)`;}
  toolbar.querySelectorAll('[data-tug-keyboard]').forEach(button=>{
    const selected=button.dataset.tugKeyboard===tugPlayerKeyboardMode;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}
function tugAutoResolveKeyboard(){
  if(customMode!=='tug'||tugRole!=='player'||tugPlayerKeyboardMode!=='auto')return;
  const target=tugPromptAtIndex()||'';
  const forced=tugRoom?.itemLanguages?.[customIndex%customItems.length];
  const lang=forced&&['ksw','pwo','en'].includes(forced)?forced:tugLanguageAuto.at(target,customValue.length,tugRoom?.language||customLanguage);
  tugPlayerKeyboardLanguage=lang;
  const badge=cq('#tugPlayerLanguage');
  if(badge)badge.textContent=`Auto keyboard: ${tugLanguageName(lang)}`;
}
function tugUpdateDraftLanguage(){
  const lang=normalizeTugLanguage(cq('#tugLanguage').value);
  cq('#tugWordsInput').lang=languageTagFor(lang);
  const note=cq('#tugLanguageNote');
  if(note)note.textContent=cq('#tugHostAuto').checked?`Auto enabled: students begin with language detection. Ambiguous Karen words use ${tugLanguageName(lang)}. Optional tags: [sgaw], [pwo], [en].`:`Fixed keyboard by default: ${tugLanguageName(lang)}. Students can choose another keyboard or Auto during the game.`;
}
cq('#tugLanguage').addEventListener('change',tugUpdateDraftLanguage);
cq('#tugHostAuto').addEventListener('change',tugUpdateDraftLanguage);
function normalizeTugDifficulty(value){const mode=String(value||'medium').toLowerCase();return mode==='normal'?'medium':(['easy','medium','hard'].includes(mode)?mode:'medium')}
function customDifficulty(){return customMode==='tug'&&tugRole==='player'?normalizeTugDifficulty(customDifficultyMode):cq('#customDifficulty').value}
function shuffledChallenges(source,count){
  const items=Array.from({length:count},(_,i)=>source[i%source.length]);
  for(let i=items.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
  return items;
}
function textUnits(value){return Array.from(String(value||'')).length}

function tugRoomRef(code){return fb.ref(db,`tugRooms/${code}`)}
function tugPlayerRef(code,uid){return fb.ref(db,`tugRooms/${code}/players/${uid}`)}
function makeTugCode(){return Array.from({length:5},()=>TUG_CODE_CHARS[Math.floor(Math.random()*TUG_CODE_CHARS.length)]).join('')}
function tugError(message){cq('#tugClassError').textContent=message||''}
function teamLabel(team){return team==='red'?'Team A':team==='blue'?'Team B':'Unassigned'}
function teamDot(team){return team==='red'?'Ⓐ':team==='blue'?'Ⓑ':'○'}
function speedBonusWpm(){return customDifficulty()==='easy'?20:customDifficulty()==='hard'?40:30}
function tugAvatarData(index){return tugAvatars[((Number(index)||0)%tugAvatars.length+tugAvatars.length)%tugAvatars.length]}
function tugAvatarSrc(index,team='neutral'){
  const data=tugAvatarData(index);
  return `tug-avatar-${data.key}.webp`;
}
function tugAvatarPose(player,base='idle'){if(base!=='pull')return base;if(player?.finished)return'hold';return'pull'}
function tugConsumeScoreBursts(players){
  const bursts={},next={};
  players.forEach(player=>{
    const score=Number(player?.score)||0;
    const previous=Number(tugLastScores[player.id])||0;
    if(score>previous&&Object.hasOwn(tugLastScores,player.id)&&tugRoom.status==='playing')bursts[player.id]=score-previous;
    next[player.id]=score;
  });
  tugLastScores=next;
  return bursts;
}
// Visual-only effects: tied to Firebase scores, never used for gameplay decisions.
// Preserve the prior totals on the arena element to avoid replaying effects on
// unrelated room updates (accuracy, WPM, player metadata, etc.).
function tugClearVisualEffects(arena){
  if(!arena)return;
  clearTimeout(arena._tugImpactTimer);
  clearTimeout(arena._tugRecoilTimer);
  clearTimeout(arena._tugVictoryTimer);
  arena.classList.remove('tug-impact-red','tug-impact-blue','tug-recoil-red','tug-recoil-blue','tug-victory-red','tug-victory-blue','tug-victory-tie');
  arena.querySelector('.tug-celebration-layer')?.remove();
  delete arena.dataset.tugVictoryKey;
}
function tugAnimateScoreChange(arena,room,players){
  if(!arena||!room)return;
  const roundKey=`${tugCode}:${room.startedAt||0}`;
  const stats=tugTeamStats(players);
  const red=stats.red.total,blue=stats.blue.total;
  if(arena.dataset.tugRoundKey!==roundKey){
    tugClearVisualEffects(arena);
    arena.dataset.tugRoundKey=roundKey;
    arena.dataset.tugRedTotal=String(red);
    arena.dataset.tugBlueTotal=String(blue);
    return;
  }
  const redGain=Math.max(0,red-Number(arena.dataset.tugRedTotal||0));
  const blueGain=Math.max(0,blue-Number(arena.dataset.tugBlueTotal||0));
  const redLoss=Math.max(0,Number(arena.dataset.tugRedTotal||0)-red);
  const blueLoss=Math.max(0,Number(arena.dataset.tugBlueTotal||0)-blue);
  arena.dataset.tugRedTotal=String(red);
  arena.dataset.tugBlueTotal=String(blue);
  if(!redGain&&!blueGain){if(redLoss||blueLoss){const team=redLoss>blueLoss?'red':'blue';arena.classList.remove('tug-recoil-red','tug-recoil-blue');void arena.offsetWidth;arena.classList.add('tug-recoil-'+team);clearTimeout(arena._tugRecoilTimer);arena._tugRecoilTimer=setTimeout(()=>arena.classList.remove('tug-recoil-red','tug-recoil-blue'),400)}return;}
  // When the two sides score simultaneously, show the team with the stronger
  // burst. Neither team is favored when the bursts are equal.
  const direction=redGain>blueGain?'red':blueGain>redGain?'blue':'';
  if(!direction)return;
  clearTimeout(arena._tugImpactTimer);
  arena.classList.remove('tug-impact-red','tug-impact-blue');
  void arena.offsetWidth; // Restart only the small effect, not the game UI.
  arena.classList.add(`tug-impact-${direction}`);
  arena._tugImpactTimer=setTimeout(()=>arena.classList.remove('tug-impact-red','tug-impact-blue'),760);
}
function tugMakeConfetti(parent){
  const pieces=document.createElement('div');
  pieces.className='tug-celebration-confetti';
  pieces.setAttribute('aria-hidden','true');
  for(let i=0;i<22;i++){
    const piece=document.createElement('i');
    piece.style.setProperty('--tug-x',`${(i*37+9)%96}%`);
    piece.style.setProperty('--tug-delay',`${((i*7)%13)*0.075}s`);
    piece.style.setProperty('--tug-drift',`${((i*23)%120)-60}px`);
    piece.style.setProperty('--tug-spin',`${(i%2?1:-1)*(260+i*19)}deg`);
    piece.style.setProperty('--tug-color', ['#f9cd52','#5bd9e4','#fc7999','#a89bfa','#7ae5ae'][i%5]);
    pieces.appendChild(piece);
  }
  parent.appendChild(pieces);
}
function tugCelebrateArena(arena,room,winner){
  if(!arena)return;
  const key=`${tugCode}:${room?.startedAt||0}:${room?.finishedAt||0}:${winner}`;
  if(arena.dataset.tugVictoryKey===key)return;
  tugClearVisualEffects(arena);
  arena.dataset.tugVictoryKey=key;
  arena.classList.add(`tug-victory-${['red','blue'].includes(winner)?winner:'tie'}`);
  const layer=document.createElement('div');
  layer.className='tug-celebration-layer';
  layer.setAttribute('aria-hidden','true');
  const banner=document.createElement('div');
  banner.className='tug-celebration-banner';
  const icon=document.createElement('span');icon.textContent=winner==='tie'?'🤝':'🏆';
  const heading=document.createElement('strong');
  heading.textContent=winner==='tie'?'IT’S A TIE!':`${teamLabel(winner).toUpperCase()} WINS!`;
  if(tugBestOf(room)>1)heading.textContent=tugResultTitle(room,winner);
  banner.append(icon,heading);layer.appendChild(banner);
  tugMakeConfetti(layer);
  arena.appendChild(layer);
  arena._tugVictoryTimer=setTimeout(()=>{layer.remove()},4200);
}
function tugCelebratePlayerResult(result,room,winner,myTeam){
  if(!result)return;
  const key=`${tugCode}:${room?.startedAt||0}:${room?.finishedAt||0}:${winner}`;
  if(result.dataset.tugVictoryKey===key)return;
  result.querySelector('.tug-celebration-confetti')?.remove();
  result.dataset.tugVictoryKey=key;
  result.classList.add('tug-result-finish');
  result.classList.toggle('tug-result-won',winner===myTeam);
  result.classList.toggle('tug-result-tie',winner==='tie');
  tugMakeConfetti(result);
  clearTimeout(result._tugVictoryTimer);
  result._tugVictoryTimer=setTimeout(()=>result.querySelector('.tug-celebration-confetti')?.remove(),4200);
}
function renderTugAvatarFigure(playerOrIndex,options={}){
  const player=typeof playerOrIndex==='object'&&playerOrIndex?playerOrIndex:{avatar:playerOrIndex,name:options.name||''};
  const avatarIndex=((Number(player.avatar)||0)%tugAvatars.length+tugAvatars.length)%tugAvatars.length;
  const data=tugAvatarData(avatarIndex);
  const team=options.team||player.team||'';
  const facing=options.facing||((team==='blue'||options.side==='blue')?'left':'right');
  const state=options.state||'idle';
  const root=document.createElement(options.tag||'div');
  root.className=['tug-character',team?`team-${team}`:'',`facing-${facing}`,`state-${state}`,options.compact?'compact':'',options.mini?'mini':'',options.highlight?'is-me':'',options.pulse?`pulse-${options.pulse}`:''].filter(Boolean).join(' ');
  root.setAttribute('aria-label',player.name?`${player.name} avatar: ${data.name}`:data.name);
  if(options.showName){
    const name=document.createElement('span');
    name.className='tug-character-name';
    name.textContent=player.name||data.name;
    root.appendChild(name);
  }
  const stage=document.createElement('span');
  stage.className='tug-character-stage';
  const img=document.createElement('img');
  img.className='tug-avatar-art';
  img.alt='';
  img.decoding='async';
  img.loading='lazy';
  img.src=tugAvatarSrc(avatarIndex,team||'neutral');
  img.onerror=()=>{
    if(!img.dataset.pngFallback){img.dataset.pngFallback='1';img.src=`tug-avatar-${data.key}.png`;return}
    img.hidden=true;
    stage.classList.add('asset-missing');
    if(!stage.querySelector('.tug-avatar-fallback')){
      const fallback=document.createElement('span');
      fallback.className='tug-avatar-fallback';
      fallback.textContent=data.name.split(/\s+/).map(word=>word[0]).slice(0,2).join('');
      stage.appendChild(fallback);
    }
  };
  stage.appendChild(img);
  if(options.pulse){
    const pop=document.createElement('b');
    pop.className='tug-character-pop';
    pop.textContent=options.gain>1?`+${options.gain} PULLS`:'+1 PULL';
    stage.appendChild(pop);
  }
  root.appendChild(stage);
  if(options.caption){
    const meta=document.createElement('span');
    meta.className='tug-character-meta';
    meta.textContent=options.caption;
    root.appendChild(meta);
  }
  return root;
}
// Keep existing avatar elements across Firebase updates; avoid reloading each image.
function updateTugAvatarNode(node,player,options={}){
  const team=options.team||player.team||'';
  const state=options.state||'idle';
  node.classList.toggle('state-pull',state==='pull');
  node.classList.toggle('state-hold',state==='hold');
  node.classList.toggle('state-idle',state==='idle');
  node.classList.toggle('state-ready',state==='ready');
  node.classList.toggle('is-me',!!options.highlight);
  const label=node.querySelector('.tug-character-name');
  if(label&&label.textContent!==player.name)label.textContent=player.name||'';
  const caption=node.querySelector('.tug-character-meta');
  if(caption&&caption.textContent!==options.caption)caption.textContent=options.caption||'';
  if(options.pulse){
    node.classList.remove('pulse-pull','pulse-power');
    // Flush just this scored avatar's animation, not the entire arena.
    void node.offsetWidth;
    node.classList.add(`pulse-${options.pulse}`);
    node.querySelector('.tug-character-pop')?.remove();
    const pop=document.createElement('b');pop.className='tug-character-pop';
    pop.textContent=options.gain>1?`+${options.gain} PULLS`:'+1 PULL';
    node.querySelector('.tug-character-stage')?.appendChild(pop);
    clearTimeout(node._tugPulseTimer);
    node._tugPulseTimer=setTimeout(()=>{node.classList.remove('pulse-pull','pulse-power');pop.remove()},1000);
  }
}
function updateTugAvatarList(container,players,team,options={}){
  if(!container.hasAttribute('aria-label')){
    container.setAttribute('role','group');
    container.setAttribute('aria-label',teamLabel(team)+' players');
    container.tabIndex=0;
  }
  const members=players.filter(p=>p.team===team).sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0));
  const existing=new Map(Array.from(container.children).filter(el=>el.dataset.playerId).map(el=>[el.dataset.playerId,el]));
  members.forEach((player,index)=>{
    const id=String(player.id||player.name);
    const config={team,state:tugAvatarPose(player,'pull'),facing:team==='red'?'right':'left',showName:true,caption:`${Number(player.score)||0} pulls`,highlight:!!options.highlight&&player.id===tugPlayerId,gain:options.pulses?.[player.id],pulse:options.pulses?.[player.id]>1?'power':options.pulses?.[player.id]?'pull':null};
    let node=existing.get(id);
    if(!node||node.dataset.avatarIndex!==String(player.avatar)){
      if(node)node.remove();
      node=renderTugAvatarFigure(player,{...config,pulse:null});
      node.dataset.playerId=id;
      node.dataset.avatarIndex=String(player.avatar);
    }
    updateTugAvatarNode(node,player,config);
    const before=container.children[index]||null;
    if(before!==node)container.insertBefore(node,before);
    existing.delete(id);
  });
  existing.forEach(node=>{clearTimeout(node._tugPulseTimer);node.remove()});
}
function renderTugAvatarPicker(){
  const box=cq('#tugAvatarPicker');
  box.innerHTML='';
  tugAvatars.forEach((avatar,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='tug-avatar-choice';
    button.setAttribute('role','radio');
    button.setAttribute('aria-label',avatar.name);
    button.onclick=()=>{tugAvatarIndex=index;renderTugAvatarPicker()};
    const selected=index===tugAvatarIndex;
    button.classList.toggle('selected',selected);
    button.setAttribute('aria-checked',selected?'true':'false');
    button.appendChild(renderTugAvatarFigure(index,{compact:true,state:selected?'ready':'idle',facing:'right'}));
    const label=document.createElement('span');
    label.className='tug-avatar-choice-label';
    label.textContent=avatar.name;
    button.appendChild(label);
    box.appendChild(button);
  });
}
function renderTugTeamChoice(){
  cq('#tugChooseRed').classList.toggle('selected',tugSelectedTeam==='red');
  cq('#tugChooseBlue').classList.toggle('selected',tugSelectedTeam==='blue');
}
cq('#tugChooseRed').onclick=()=>{if(!cq('#tugChooseRed').disabled){tugSelectedTeam='red';renderTugTeamChoice()}};
cq('#tugChooseBlue').onclick=()=>{if(!cq('#tugChooseBlue').disabled){tugSelectedTeam='blue';renderTugTeamChoice()}};

function closeTugRoom(forget=true){
  tugBalance.close(forget);tugPowers.clear();tugEffects.close();
  cq('#tugStudentBar').hidden=true;cq('#tugHostBar').hidden=true;
  if(tugUnsubscribe){tugUnsubscribe();tugUnsubscribe=null}
  tugDashboardUI.close();
  tugClearVisualEffects(cq('#tugTeacherArena'));
  tugClearVisualEffects(cq('#tugWorld'));
  [cq('#tugTeacherArena'),cq('#tugWorld')].forEach(arena=>{if(arena){delete arena.dataset.tugRoundKey;delete arena.dataset.tugRedTotal;delete arena.dataset.tugBlueTotal}});
  const result=cq('#customGameResults');
  if(result){result.classList.remove('tug-result-finish','tug-result-won','tug-result-tie');result.querySelector('.tug-celebration-confetti')?.remove();delete result.dataset.tugVictoryKey;clearTimeout(result._tugVictoryTimer)};
  clearInterval(tugRoundTicker);tugRoundTicker=null;if(tugOffsetUnsubscribe){tugOffsetUnsubscribe();tugOffsetUnsubscribe=null}if(forget)sessionStorage.removeItem(TUG_RECOVERY_KEY);tugRoom=null;tugClassStarted=false;tugActionPending=false;tugPlayerKeyboardLanguage='ksw';tugPlayerKeyboardMode='ksw';tugPhysicalShiftHeld=false;tugCode='';tugRole='';tugPlayerId='';tugPlayerName='';tugSelectedTeam='';tugTeam='';tugLastScores={};
}
function openCustomGame(mode){
  stopGame();
  if(typeof closeRace==='function')closeRace();
  closeTugRoom(false);
  customMode=mode;
  gameGrid.hidden=true;gameStage.hidden=true;
  const raceStage=cq('#raceStage');if(raceStage)raceStage.hidden=true;
  customStage.hidden=false;customLive.hidden=true;customResults.hidden=true;
  cq('#tugLobby').hidden=true;cq('#tugTeacherLive').hidden=true;
  const adventure=mode==='adventure';
  cq('#customGameTitle').textContent=adventure?'Typing Adventure':'Typing Tug of War';
  cq('#customGameIcon').textContent=adventure?'🧭':'🪢';
  cq('#customRestart').hidden=!adventure;
  if(adventure){
    cq('#tugClassSetup').hidden=true;customSetup.hidden=false;
    cq('#customSetupTitle').textContent='Build a Typing Adventure';
    cq('#customStartGame').textContent='Start adventure';
    cq('#customWordsInput').lang=languageTag();
    if(!cq('#customWordsInput').value)cq('#customWordsInput').value=activeGameWords().join('\n');
    customError('');refreshCustomLists();
  }else{
    customSetup.hidden=true;cq('#tugClassSetup').hidden=false;tugError('');
    cq('#tugConnection').textContent='Connecting…';refreshTugSavedLists();tugSyncScoringHelp();
    cq('#tugLanguage').value=normalizeTugLanguage(typingLanguage);cq('#tugHostAuto').checked=false;tugUpdateDraftLanguage();
    cq('#tugCodeInput').value='';cq('#tugNameInput').value='';
    cq('#tugTeamField').hidden=true;cq('#tugJoinTeamNote').textContent='Enter a room code to see how teams are assigned.';
    tugAvatarIndex=0;tugSelectedTeam='';renderTugAvatarPicker();renderTugTeamChoice();
    initRaceFirebase().then(async()=>{cq('#tugConnection').textContent='Online';await tugTryRestore()}).catch(()=>cq('#tugConnection').textContent='Offline');
  }
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('[data-game="adventure"],[data-game="tug"]').forEach(card=>card.onclick=()=>openCustomGame(card.dataset.game));

function resetCustomSetup(){stopCustomGame();customSetup.hidden=false;customLive.hidden=true;customResults.hidden=true}
cq('#customBackGames').onclick=()=>{stopCustomGame();closeTugRoom();customStage.hidden=true;gameGrid.hidden=false};
cq('#customRestart').onclick=resetCustomSetup;
cq('#customNewList').onclick=resetCustomSetup;
cq('#customPlayAgain').onclick=()=>beginCustomGame();
cq('#customSavedList').onchange=e=>{const value=customLists()[e.target.value];if(value)cq('#customWordsInput').value=value};
cq('#customSaveList').onclick=()=>{
  const value=cq('#customWordsInput').value;
  if(!parseCustomItems(value).length)return customError('Add words or sentences first.');
  const name=prompt('Name this list:',`Game List ${Object.keys(customLists()).length+1}`);
  if(!name?.trim())return;
  const lists=customLists(),clean=name.trim().slice(0,40);
  lists[clean]=value;writeCustomLists(lists);refreshCustomLists();cq('#customSavedList').value=clean;showToast('Game list saved');
};
cq('#customDeleteList').onclick=()=>{const name=cq('#customSavedList').value;if(!name)return;const lists=customLists();delete lists[name];writeCustomLists(lists);refreshCustomLists();showToast('Saved list deleted')};
function customError(message){cq('#customGameError').textContent=message}
cq('#customStartGame').onclick=beginCustomGame;

function beginCustomGame(){
  const source=parseCustomItems(cq('#customWordsInput').value);
  if(!source.length)return customError('Add at least one word or sentence.');
  const count=Math.max(1,Math.min(50,Number(cq('#customChallengeCount').value)||10));
  customMode='adventure';customItems=shuffledChallenges(source,count);customIndex=0;customScore=0;customLives=3;customValue='';
  cq('#tugPlayerLanguage').hidden=true;
  customLanguage=typingLanguage;customDifficultyMode=cq('#customDifficulty').value;
  customSetup.hidden=true;customResults.hidden=true;cq('#customResultActions').hidden=false;customLive.hidden=false;
  cq('#adventureWorld').hidden=false;cq('#tugWorld').hidden=true;
  cq('#customStatusLabel').textContent='Checkpoint';cq('#customLifeLabel').textContent='Stars';
  nextCustomChallenge();
}
function stopCustomGame(){/* Tug of War has no countdown animation to cancel. */}
function nextCustomChallenge(){
  if(customMode==='adventure'&&(customIndex>=customItems.length||customLives<=0))return finishCustomGame();
  if(customMode==='tug'&&!tugIsTimed(tugRoom)&&customIndex>=customItems.length)return finishCustomGame();
  customValue='';
  cq('#customTyped').textContent='';cq('#customTyped').className='custom-typed';
  cq('#customRound').textContent=customMode==='tug'&&tugIsTimed(tugRoom)?String(customIndex+1):`${Math.min(customIndex+1,customItems.length)} / ${customItems.length}`;
  cq('#customScore').textContent=customScore;
  if(customMode==='adventure'){
    cq('#customLives').className='';cq('#customLives').textContent='★'.repeat(customLives)+'☆'.repeat(3-customLives);
    cq('#adventurePlayer').style.left=`${(customIndex/customItems.length)*100}%`;
  }else{
    cq('#customLives').textContent=tugTeam==='red'?'A':'B';
    cq('#customLives').className=tugTeam==='red'?'team-red-text':'team-blue-text';
    tugPromptStartedAt=performance.now()+Math.max(0,-tugElapsed(tugRoom));tugPromptPauseBase=tugPausedMilliseconds();tugPromptErrors=0;tugSaveRecovery();
  }
  renderCustomTarget();renderCustomKeyboard();
}
function renderCustomTarget(){
  const target=tugPromptAtIndex()||'';
  const box=cq('#customTarget'),done=document.createElement('span'),current=document.createElement('span');
  done.className='done';done.textContent=target.slice(0,customValue.length);
  current.className='current';current.textContent=target.slice(customValue.length,customValue.length+1)||' ';
  box.replaceChildren(done,current,document.createTextNode(target.slice(customValue.length+1)));
}
function customExpected(){
  const target=tugPromptAtIndex()||'';
  if(target[customValue.length]===' ')return{key:'Space',value:' ',shift:false};
  return mappingsForLanguage(customGameLanguage()).find(m=>target.startsWith(m.value,customValue.length))||null;
}
function customControl(label,action,active=false){const b=document.createElement('button');b.type='button';b.className='key wide game-control';b.textContent=label;b.onclick=action;if(active)b.classList.add('shift-required');return b}
function makeCustomTypeControl(label,display,action,className=''){
  const button=document.createElement('button');button.type='button';button.className='key modifier';
  if(className)button.classList.add(...className.split(' ').filter(Boolean));
  button.dataset.code=label;button.innerHTML=`<small>${label}</small>${display}`;button.onclick=action;return button
}
function makeCustomTypeKey(label,char,value=char){
  const button=document.createElement('button');button.type='button';button.className='key';button.dataset.code=label;button.dataset.value=value;
  button.innerHTML=`<small>${label==='Space'?'':label}</small>${char}`;button.onclick=()=>acceptCustomInput(value);return button
}
function setCustomKeyboardShift(on){customKeyboardShifted=!!on;renderCustomKeyboard()}
function renderMediumCustomKeyboard(box){
  const mobile=phoneKeyboard(),layout=rowsForLanguage(customGameLanguage()),shifted=customKeyboardShifted||tugPhysicalShiftHeld;
  if(!mobile){
    renderUnifiedDesktopKeyboard(box,{language:customGameLanguage(),shifted,onKey:value=>acceptCustomInput(value),onBackspace:customBackspace,onShift:on=>setCustomKeyboardShift(on),onCaps:on=>setCustomKeyboardShift(on)});return
  }
  box.classList.remove('real-keyboard');
  layout.forEach((row,rowIndex)=>{
    const line=document.createElement('div');line.className=`key-row keyboard-row-${rowIndex}`;
    if(rowIndex===layout.length-1)line.appendChild(makeCustomTypeControl('Shift','Shift',()=>setCustomKeyboardShift(!customKeyboardShifted),'shift-key'));
    row.forEach(([key,normal,shift])=>line.appendChild(makeCustomTypeKey(key,shifted?shift:normal,shifted?shift:normal)));
    if(rowIndex===layout.length-1)line.appendChild(makeCustomTypeControl('Backspace','⌫',customBackspace,'backspace-key'));box.appendChild(line)
  });
  const bottom=document.createElement('div');bottom.className='key-row phone-bottom-row keyboard-row-bottom';
  const space=makeCustomTypeKey('Space','Space',' ');space.classList.add('wide','space');bottom.appendChild(space);
  const enter=makeCustomTypeControl('Enter','↵',()=>{},'enter-key');enter.classList.add('wide');bottom.appendChild(enter);box.appendChild(bottom)
}
function renderEasyCustomKeyboard(box){
  const expected=customExpected(),needShift=expected?.shift||false,mobile=phoneKeyboard(),layout=rowsForLanguage(customGameLanguage()),lastRow=layout.length-1;
  if(!mobile){
    renderUnifiedDesktopKeyboard(box,{language:customGameLanguage(),shifted:needShift,expected,hintShift:needShift,onKey:value=>acceptCustomInput(value),onBackspace:customBackspace});return
  }
  box.classList.remove('real-keyboard');
  layout.forEach((row,rowIndex)=>{
    const line=document.createElement('div');line.className='key-row';
    row.forEach(([key,normal,shift])=>{const b=document.createElement('button');b.type='button';b.className='key';b.dataset.code=key;b.innerHTML=`<small>${key}</small>${needShift?shift:normal}`;if(expected?.key===key)b.classList.add('expected');b.onclick=()=>acceptCustomInput(needShift?shift:normal);line.appendChild(b)});
    box.appendChild(line)
  });
  const bottom=document.createElement('div');bottom.className='key-row';bottom.appendChild(customControl('Shift',()=>{},needShift));
  const space=customControl('Space',()=>acceptCustomInput(' '));space.classList.add('space');if(expected?.key==='Space')space.classList.add('expected');bottom.appendChild(space);
  bottom.appendChild(customControl('Shift',()=>{},needShift));box.appendChild(bottom)
}
function renderCustomKeyboard(){
  tugAutoResolveKeyboard();
  updateTugKeyboardSwitcher();
  const box=cq('#customGameKeyboard');box.innerHTML='';
  const mode=customMode==='tug'?normalizeTugDifficulty(customDifficulty()):customDifficulty();
  if(mode==='hard'){box.hidden=true;box.classList.remove('real-keyboard');return}
  box.hidden=false;
  if(customMode==='tug'&&mode==='medium'){renderMediumCustomKeyboard(box);return}
  renderEasyCustomKeyboard(box)
}
function customBackspace(){
  if(!customValue||!tugCanType())return;
  customValue=customValue.slice(0,previousTextBoundary(customValue,customValue.length));
  cq('#customTyped').textContent=customValue;renderCustomTarget();renderCustomKeyboard();if(customMode==='tug')tugSaveRecovery();
}
function currentTugAccuracy(){return tugAttemptedChars?Math.max(0,Math.min(100,(tugCorrectChars/tugAttemptedChars)*100)):0}
function currentTugWpm(){
  const elapsed=Math.max(1,(tugNow()-Math.max(tugGameStartedAt,Number(tugRoom?.startsAt)||0)-tugPausedMilliseconds())/1000);
  return Math.max(0,(tugCorrectChars/5)/(elapsed/60));
}
function syncTugPlayer(finished=false){
  if(tugRole!=='player'||!tugCode||!tugPlayerId||!fb||tugRoom?.status!=='playing')return Promise.resolve();
  const roundStartedAt=Number(tugRoom.startedAt)||0;
  const progress={lastInputMs:tugDashboardUI.mark(),score:Math.min(100,Math.max(0,customScore)),index:customIndex,finished:!!finished,finishedAt:finished?tugNow():0,
    correctChars:tugCorrectChars,attemptedChars:tugAttemptedChars,errors:tugErrors,
    wpm:Number(Math.min(500,currentTugWpm()).toFixed(1)),accuracy:Number(currentTugAccuracy().toFixed(1)),roundStartedAt};
  // The original database validates index <= 50 and score <= 100.
  // Keep the legacy fields bounded and store full timed totals alongside them.
  const timed=tugIsTimed(tugRoom);
  if(timed){
    progress.timedIndex=customIndex;progress.timedScore=customScore;
    progress.index=Math.min(50,customIndex);
  }
  if(tugRoom.powers)progress.combo=tugPowers.snapshot(customScore,tugPromptErrors);
  // A stale Chromebook write must never overwrite Race Again or a newer word.
  return fb.runTransaction(tugPlayerRef(tugCode,tugPlayerId),prior=>{
    if(!prior||Number(prior.roundStartedAt||0)!==roundStartedAt||prior.finished)return;
    const last=Number(timed?prior.timedIndex:prior.index)||0;
    const next=timed?progress.timedIndex:progress.index;
    if(last>next||(last===next&&(Number(prior.attemptedChars)||0)>progress.attemptedChars))return;
    return {...prior,...progress};
  },{applyLocally:false}).catch(()=>showToast('Could not sync pulls. Check your connection.'));
}
function acceptCustomInput(value){
  if(customLive.hidden||!tugPromptAtIndex()||!tugCanType())return;
  const remaining=tugPromptAtIndex().slice(customValue.length);
  const units=Math.max(1,textUnits(value));
  if(remaining.startsWith(value)){
    if(customMode==='tug'){tugAttemptedChars+=units;tugCorrectChars+=units}
    customValue+=value;cq('#customTyped').textContent=customValue;renderCustomTarget();if(customMode==='tug')tugSaveRecovery();
    if(customValue===tugPromptAtIndex()){
      if(customMode==='tug'){
        const elapsed=Math.max(.5,(performance.now()-tugPromptStartedAt-(tugPausedMilliseconds()-tugPromptPauseBase))/1000);
        const promptWpm=(textUnits(tugPromptAtIndex())/5)/(elapsed/60);
        const bonus=promptWpm>=speedBonusWpm()&&tugPromptErrors===0?1:0;
        const earned=tugMode()==='accuracy'?(tugPromptErrors===0?2:1):(1+bonus);
        const gain=tugPowers.complete(earned,tugPromptErrors===0);
        customScore+=gain;
        tugEffects.pull(gain,earned);
        customIndex++;tugPromptErrors=0;customValue='';
        tugSaveRecovery();syncTugPlayer(!tugIsTimed(tugRoom)&&customIndex>=customItems.length);nextCustomChallenge();
      }else{
        customScore++;customIndex++;nextCustomChallenge();
      }
    }else{
      if(customMode==='tug'&&tugDashboardUI.partialDue())syncTugPlayer(false);
      renderCustomKeyboard();
    }
  }else{
    const feedback=cq('#customTyped');feedback.classList.add('wrong');
    clearTimeout(feedback._wrongTimer);feedback._wrongTimer=setTimeout(()=>feedback.classList.remove('wrong'),300);
    if(customMode==='tug'){
      tugAttemptedChars+=units;tugErrors++;tugPromptErrors++;
      const penalty=tugMode()==='classic'?0:Math.min(customScore,tugPenalty());
      const loss=tugPowers.miss(penalty);
      customScore-=loss;
      if(penalty&&!loss)tugEffects.shield();
      cq('#customScore').textContent=customScore;
      tugSaveRecovery();syncTugPlayer(false);
    }
    else if(customDifficulty()==='hard'){customLives--;nextCustomChallenge()}
  }
}
function finishCustomGame(){
  customLive.hidden=true;customResults.hidden=false;
  if(tugRole==='player'&&customMode==='tug'){
    syncTugPlayer(true);cq('#customResultIcon').textContent='🪢';cq('#customResultTitle').textContent='Your pulling is complete!';
    cq('#customResultSummary').textContent=`You contributed ${customScore} pull point${customScore===1?'':'s'}. Waiting for the rest of the class.`;
    cq('#customResultActions').hidden=true;return;
  }
  const win=customLives>0;cq('#customResultIcon').textContent=win?'🏆':'🎯';
  cq('#customResultTitle').textContent=win?'Adventure complete!':'Adventure ended';
  cq('#customResultSummary').textContent=`You completed ${customScore} of ${customItems.length} challenges.`;
  cq('#customResultActions').hidden=false;
  const key=`glnBest_${typingLanguage}_adventure`;localStorage.setItem(key,Math.max(customScore,Number(localStorage.getItem(key)||0)));
}

function tugTeamStats(players,room=tugRoom){
  const eligible=room?.scoredRoster&&room.status!=='waiting'?players.filter(p=>room.scoredRoster.includes(p.id)&&!p.lateJoin):players.filter(p=>!p.lateJoin);
  const groups={red:eligible.filter(p=>p.team==='red'),blue:eligible.filter(p=>p.team==='blue')};
  const calc=list=>{
    const total=list.reduce((sum,p)=>sum+(Number(p.score)||0),0);
    // Derived once from the scored roster. Never add it to personal scores.
    const teamwork=!!room?.powers?.team&&list.length>0&&list.every(p=>Number(p.index)>0);
    return {players:list,total,teamwork,avg:list.length?total/list.length+Number(teamwork):0};
  };
  return{red:calc(groups.red),blue:calc(groups.blue)};
}
function tugRopePosition(players){
  const stats=tugTeamStats(players);
  const lead=stats.blue.avg-stats.red.avg;
  if(tugRoundMode(tugRoom)!=='classic')return 50+44*lead/(TUG_WIN_LEAD+Math.abs(lead));
  return Math.max(2,Math.min(98,50+(lead/TUG_WIN_LEAD)*48));
}
function tugOutcome(players,allFinished=false,room=tugRoom){
  const stats=tugTeamStats(players,room);
  if(!stats.red.players.length||!stats.blue.players.length)return null;
  const diff=stats.red.avg-stats.blue.avg;
  if(tugRoundMode(room)==='classic'&&diff>=TUG_WIN_LEAD)return{winner:'red',reason:'rope',stats};
  if(tugRoundMode(room)==='classic'&&diff<=-TUG_WIN_LEAD)return{winner:'blue',reason:'rope',stats};
  if(allFinished){
    if(Math.abs(diff)<.001)return{winner:'tie',reason:'complete',stats};
    return{winner:diff>0?'red':'blue',reason:'complete',stats};
  }
  return null;
}
function chooseBalancedTeam(players){
  const stats=tugTeamStats(players);
  if(stats.red.players.length<stats.blue.players.length)return'red';
  if(stats.blue.players.length<stats.red.players.length)return'blue';
  return Math.random()<.5?'red':'blue';
}

cq('#tugCreateForm').onsubmit=async event=>{
  event.preventDefault();tugError('');
  const annotatedSource=parseTugItems(cq('#tugWordsInput').value).map(text=>tugLanguageAuto.explicitEntry(text)).filter(entry=>entry.text);
  const source=annotatedSource;
  const selectedLanguage=normalizeTugLanguage(cq('#tugLanguage').value);
  const count=Math.max(1,Math.min(50,Number(cq('#tugChallengeCount').value)||10));
  try{
    if(!source.length)throw new Error('Paste at least one word or sentence.');
    await initRaceFirebase();
    let created=false,tries=0;
    while(!created&&tries<10){
      tries++;
      const code=makeTugCode(),ref=tugRoomRef(code),existing=await fb.get(ref);
      if(existing.exists())continue;
      const now=tugNow(),format=tugReadFormat();
      const challenges=tugDraw(source,format.roundMode==='timed'?source.length:count);
      const items=challenges.map(entry=>entry.text),itemLanguages=challenges.map(entry=>entry.language||'');
      await fb.set(ref,{hostUid:currentUser.uid,...format,...tugPowers.settings(),studentSound:cq('#tfAllow').checked,roundNumber:1,wordPool:source.map(e=>({text:e.text,language:e.language||''})),items,itemLanguages,difficulty:normalizeTugDifficulty(cq('#tugDifficulty').value),challengeCount:items.length,language:selectedLanguage,keyboardMode:cq('#tugHostAuto').checked?'auto':'manual',teamMode:cq('#tugTeamMode').value,scoringMode:cq('#tugScoringMode').value,wrongKeyPenalty:Number(cq('#tugPenalty').value)||1,winLead:TUG_WIN_LEAD,status:'waiting',winner:'',createdAt:now,expiresAt:now+14400000,startedAt:0,startsAt:0,pausedAt:0,pausedMs:0,finishedAt:0,players:{}});
      tugCode=code;created=true;
    }
    if(!created)throw new Error('Could not create a room. Please try again.');
    tugRole='host';tugPlayerId='';tugSyncHeaderLanguage(selectedLanguage);tugSaveRecovery();showTugLobby({players:[]});watchTugRoom();
  }catch(error){tugError(error.message||'Could not create the Tug of War room.')}
};

async function previewTugRoom(){
  const code=cq('#tugCodeInput').value.trim().toUpperCase();
  cq('#tugCodeInput').value=code;
  const token=++tugPreviewToken;
  tugSelectedTeam='';renderTugTeamChoice();cq('#tugTeamField').hidden=true;
  cq('#tugJoinLanguage').hidden=true;
  if(code.length!==5){cq('#tugJoinTeamNote').textContent='Enter a room code to see how teams are assigned.';return}
  try{
    await initRaceFirebase();const snap=await fb.get(tugRoomRef(code));if(token!==tugPreviewToken)return;
    if(!snap.exists()){cq('#tugJoinTeamNote').textContent='Room not found yet. Check the code.';return}
    const room=snap.val(),players=Object.values(room.players||{}),stats=tugTeamStats(players);
    cq('#tugJoinLanguage').textContent=`${tugFormatLabel(room,true)} · This room starts with the ${tugLanguageName(room.language)} keyboard. You can switch your own keyboard during play.`;
    cq('#tugJoinLanguage').hidden=false;
    if(room.teamMode==='choose'&&room.status==='waiting'){
      cq('#tugTeamField').hidden=false;
      const redBlocked=stats.red.players.length>stats.blue.players.length;
      const blueBlocked=stats.blue.players.length>stats.red.players.length;
      cq('#tugChooseRed').disabled=redBlocked;cq('#tugChooseBlue').disabled=blueBlocked;
      cq('#tugJoinTeamNote').textContent='Choose a team. The fuller team may be temporarily locked to keep teams balanced.';
    }else if(room.teamMode==='host')cq('#tugJoinTeamNote').textContent='The host will assign your team after you join.';
    else cq('#tugJoinTeamNote').textContent='You will be placed on a balanced random team when you join.';
  }catch{if(token===tugPreviewToken)cq('#tugJoinTeamNote').textContent='Could not check that room yet.'}
}
cq('#tugCodeInput').addEventListener('input',previewTugRoom);

cq('#tugJoinForm').onsubmit=async event=>{
  event.preventDefault();tugError('');
  const code=cq('#tugCodeInput').value.trim().toUpperCase();
  const rawName=typeof cleanName==='function'?cleanName(cq('#tugNameInput').value):String(cq('#tugNameInput').value||'').trim().replace(/\s+/g,' ').slice(0,24);
  try{
    if(!/^[A-Z2-9]{5}$/.test(code))throw new Error('Enter a valid five-character room code.');
    if(!rawName)throw new Error('Enter your name.');
    await initRaceFirebase();
    const snap=await fb.get(tugRoomRef(code));if(!snap.exists())throw new Error('Tug of War room not found. Check the code.');
    const room=snap.val();
    if(room.expiresAt&&room.expiresAt<Date.now())throw new Error('This Tug of War room has expired.');
    if(!['waiting','playing','paused'].includes(room.status))throw new Error('This Tug of War game is already finished.');
    const players=Object.values(room.players||{});
    if(players.length>=40)throw new Error('This room is full.');
    if(players.some(player=>String(player.name||'').toLowerCase()===rawName.toLowerCase()&&player.id!==currentUser.uid))throw new Error('That name is already in this room. Add an initial.');
    let team='unassigned';
    if(room.status!=='waiting')team=chooseBalancedTeam(players);
    else if(room.teamMode==='random')team=chooseBalancedTeam(players);
    else if(room.teamMode==='choose'){
      if(!['red','blue'].includes(tugSelectedTeam))throw new Error('Choose Team A or Team B.');
      const stats=tugTeamStats(players);
      if(tugSelectedTeam==='red'&&stats.red.players.length>stats.blue.players.length)throw new Error('Team A is full right now. Choose Team B.');
      if(tugSelectedTeam==='blue'&&stats.blue.players.length>stats.red.players.length)throw new Error('Team B is full right now. Choose Team A.');
      team=tugSelectedTeam;
    }
    tugCode=code;tugRole='player';tugPlayerId=currentUser.uid;tugPlayerName=rawName;tugTeam=team;tugSyncHeaderLanguage(room.language);
    const prior=room.players?.[currentUser.uid];const player=prior||{id:currentUser.uid,name:rawName,avatar:tugAvatarIndex,team,score:0,index:0,finished:false,joinedAt:Date.now(),finishedAt:0,correctChars:0,attemptedChars:0,errors:0,wpm:0,accuracy:0,roundStartedAt:room.status==='waiting'?0:(Number(room.startedAt)||0),lateJoin:room.status!=='waiting'};
    if(!prior)await fb.set(tugPlayerRef(code,currentUser.uid),player);
    tugSaveRecovery();showTugLobby({players:[...players.filter(p=>p.id!==currentUser.uid),player]});watchTugRoom();
  }catch(error){tugError(error.message||'Could not join the Tug of War room.')}
};

function showTugLobby(data){
  cq('#tugClassSetup').hidden=true;customSetup.hidden=true;customLive.hidden=true;customResults.hidden=true;cq('#tugTeacherLive').hidden=true;cq('#tugLobby').hidden=false;
  cq('#tugRoomCode').textContent=tugCode;
  tugPowers.lobby(tugRoom);
  cq('#tugLobbyFormat').textContent=tugFormatLabel(tugRoom||tugReadFormat(),true);
  tugUpdateRoomLanguage(tugRoom?.language||customLanguage);
  const host=tugRole==='host';
  cq('#startTugRoom').hidden=!host;cq('#tugBalanceTeams').hidden=!host;
  cq('#tugSmartTeams').hidden=!host;
  cq('#tugSmartTeams').disabled=(data.players||[]).length<2;
  cq('#tugBalanceTeams').disabled=(data.players||[]).length<2;
  cq('#tugLobbyTitle').textContent=host?'Waiting for players':tugTeam==='unassigned'?'You joined! Waiting for a team':'You joined '+teamLabel(tugTeam)+'!';
  cq('#tugLobbyHint').textContent=host?'Share the room code. Start when both teams are ready.':tugTeam==='unassigned'?'Your avatar is ready. The host will place you on a team.':'Your avatar is ready. Wait for the host to start.';
  renderTugLobbyPlayers(data.players||[]);
  tugDashboardUI.lobby(data.players||[]);
}
// Count the room roster, including unassigned players and late practice joins.
function updateTugJoined(selector,players){
  const node=cq(selector),label=`${players.length} joined`;
  if(node.textContent!==label)node.textContent=label;
}
function renderTugLobbyPlayers(players){
  const box=cq('#tugLobbyTeams');box.innerHTML='';
  updateTugJoined('#tugPlayerCount',players);
  const a=players.filter(p=>p.team==='red').length;
  const b=players.filter(p=>p.team==='blue').length;
  const waiting=players.length-a-b;
  const breakdown=`Team A ${a} · Team B ${b}`+(waiting?` · ${waiting} waiting`:'');
  if(cq('#tugTeamCounts').textContent!==breakdown)cq('#tugTeamCounts').textContent=breakdown;
  const groups=[['red','Team A'],['blue','Team B']];
  if(players.some(p=>p.team==='unassigned'))groups.push(['unassigned','Waiting for host']);
  groups.forEach(([team,title])=>{
    const panel=document.createElement('section');panel.className=`tug-lobby-team ${team}`;
    const heading=document.createElement('h3');const members=players.filter(p=>p.team===team);heading.textContent=`${teamDot(team)} ${title} · ${members.length}`;panel.appendChild(heading);
    const list=document.createElement('div');list.className='tug-player-chips';
    if(!members.length){const empty=document.createElement('span');empty.className='tug-empty-player';empty.textContent='No players yet';list.appendChild(empty)}
    members.sort((a,b)=>(a.joinedAt||0)-(b.joinedAt||0)).forEach(player=>{
      const chip=document.createElement('article');chip.className='tug-player-chip';
      chip.appendChild(renderTugAvatarFigure(player,{team:player.team,compact:true,mini:true,state:'idle',facing:player.team==='blue'?'left':'right'}));
      const info=document.createElement('div');info.className='tug-chip-info';
      const name=document.createElement('strong');name.textContent=player.name;
      const role=document.createElement('span');role.textContent=tugAvatarData(player.avatar).name;
      info.append(name,role);
      if(tugRole==='host')tugDashboardUI.chip(info,player);
      chip.appendChild(info);
      if(tugRole==='host'){
        const controls=document.createElement('span');controls.className='tug-chip-controls';
        ['red','blue'].forEach(nextTeam=>{const assign=document.createElement('button');assign.type='button';assign.className=`tug-mini-team ${nextTeam}`;assign.textContent=nextTeam==='red'?'A':'B';assign.title=`Move ${player.name} to ${teamLabel(nextTeam)}`;assign.disabled=player.team===nextTeam;assign.onclick=()=>fb.update(tugPlayerRef(tugCode,player.id),{team:nextTeam}).catch(()=>{});controls.appendChild(assign)});
        const remove=document.createElement('button');remove.type='button';remove.className='tug-remove-player';remove.textContent='×';remove.title=`Remove ${player.name}`;remove.onclick=()=>fb.remove(tugPlayerRef(tugCode,player.id)).catch(()=>{});controls.appendChild(remove);chip.appendChild(controls);
      }
      list.appendChild(chip);
    });
    panel.appendChild(list);box.appendChild(panel);
  });
  const stats=tugTeamStats(players),unassigned=players.filter(p=>!['red','blue'].includes(p.team)).length;
  cq('#startTugRoom').disabled=tugRole==='host'&&(!stats.red.players.length||!stats.blue.players.length||unassigned>0);
  if(tugRole==='host'){
    if(unassigned) cq('#tugLobbyHint').textContent='Assign every waiting player to Red or Blue before starting.';
    else if(!stats.red.players.length||!stats.blue.players.length)cq('#tugLobbyHint').textContent='Both Team A and Team B need at least one player.';
    else cq('#tugLobbyHint').textContent='Both teams are ready. Start when your class is ready.';
  }
}
cq('#copyTugCode').onclick=async()=>{try{await navigator.clipboard.writeText(tugCode);showToast('Tug of War code copied')}catch{showToast(`Tug of War code: ${tugCode}`)}};
cq('#startTugRoom').onclick=()=>tugHostAction('start');
cq('#tugNextRound').onclick=()=>tugHostAction('next');
cq('#tugPlayAgain').onclick=()=>tugHostAction('replay');
cq('#endTugRoom').onclick=()=>tugHostAction('end');
cq('#tugPauseRoom').onclick=()=>tugHostAction('pause');
for(const id of ['#tugBestOf','#tugRoundMode','#tugDuration'])cq(id).onchange=tugUpdateFormat;
tugUpdateFormat();

function watchTugRoom(){
  if(tugUnsubscribe)tugUnsubscribe();
  let dashboardConnected=false;
  if(!tugRoundTicker)tugRoundTicker=setInterval(tugTick,200);
  if(fb?.onValue&&!tugOffsetUnsubscribe){tugOffsetUnsubscribe=fb.onValue(fb.ref(db,'.info/serverTimeOffset'),snap=>{tugServerOffset=Number(snap.val())||0})}
  tugUnsubscribe=fb.onValue(tugRoomRef(tugCode),snap=>{
    if(!snap.exists()){dashboardConnected=false;tugDashboardUI.close();tugError('This Tug of War room is no longer available.');return}
    const previous=tugRoom;
    tugRoom=tugDisplayRoom(snap.val());
    tugBalance.observe(tugRoom);
    tugEffects.room(tugRoom);
    if(tugRole==='player'&&!tugRoom.players?.[tugPlayerId]){
      closeTugRoom();openCustomGame('tug');tugError('You are no longer in this room.');return;
    }
    // On restore, wait for the first roster snapshot before registering a
    // session so a cold player transaction has the current player record.
    if(!dashboardConnected){dashboardConnected=true;tugDashboardUI.connect()}
    if(previous?.startedAt!==tugRoom.startedAt){
      tugDashboardUI.resetRound();
      tugClassStarted=false;tugLastScores={};
      if(tugRoom.status==='playing'&&tugRole==='host')customStage.scrollTop=0;
    }
    cq('#tugConnection').textContent='Online';tugUpdateOverlay();
    if(tugRole==='host'||tugRole==='player')tugSyncHeaderLanguage(tugRoom.language);
    const players=Object.values(tugRoom.players||{});
    if(tugRoom.status==='waiting'){
      tugClassStarted=false;
      if(tugRole==='player'){const me=tugRoom.players?.[tugPlayerId];if(me)tugTeam=me.team}
      showTugLobby({players});return;
    }
    tugRenderBar(tugRoom);
    if(tugRoom.status==='playing'||tugRoom.status==='paused'){
      if(tugRole==='host'){
        renderTugTeacherLive(tugRoom,players);
        tugCheckEnd();
      }else if(tugRole==='player'){
        if(!tugClassStarted)beginTugPlayer(tugRoom);
        else updateTugPlayerArena(tugRoom,players);
      }
      return;
    }
    if(tugRoom.status==='finished'){
      tugClassStarted=false;
      if(tugRole==='host')renderTugTeacherResults(tugRoom,players);
      else renderTugPlayerFinished(tugRoom,players);
    }
  },()=>{cq('#tugConnection').textContent='Reconnecting…';tugDashboardUI.disconnected()});
}
function beginTugPlayer(room){
  const me=room.players?.[tugPlayerId];if(!me)return;
  tugClassStarted=true;customMode='tug';tugLastScores={};
  customResults.classList.remove('tug-result-finish','tug-result-won','tug-result-tie');
  customResults.querySelector('.tug-celebration-confetti')?.remove();delete customResults.dataset.tugVictoryKey;
  tugPlayerKeyboardLanguage=normalizeTugLanguage(room.language);tugPlayerKeyboardMode=room.keyboardMode==='auto'?'auto':tugPlayerKeyboardLanguage;tugPhysicalShiftHeld=false;
  customItems=Array.isArray(room.items)?room.items:Object.values(room.items||{});
  customIndex=Math.max(0,Math.min(tugIsTimed(room)?Number.MAX_SAFE_INTEGER:customItems.length,Number(me.index)||0));
  customScore=Number(me.score)||0;customValue='';customLanguage=normalizeTugLanguage(room.language);customDifficultyMode=normalizeTugDifficulty(room.difficulty);customKeyboardShifted=false;
  tugTeam=me.team;tugCorrectChars=Number(me.correctChars)||0;tugAttemptedChars=Number(me.attemptedChars)||0;tugErrors=Number(me.errors)||0;tugGameStartedAt=room.startedAt||tugNow();
  tugPowers.begin(room,me);
  const local=tugGetRecovery();
  const recovered=local?.code===tugCode&&local?.uid===tugPlayerId&&Number(local.round)===Number(room.startedAt)&&Number(local.index)===customIndex?local:null;
  if(recovered){customValue=String(recovered.value||'');tugCorrectChars=Math.max(tugCorrectChars,Number(recovered.correct)||0);tugAttemptedChars=Math.max(tugAttemptedChars,Number(recovered.attempted)||0);tugErrors=Math.max(tugErrors,Number(recovered.errors)||0);tugPromptErrors=Number(recovered.promptErrors)||0}
  cq('#tugLobby').hidden=true;cq('#tugClassSetup').hidden=true;cq('#tugTeacherLive').hidden=true;customResults.hidden=true;cq('#customResultActions').hidden=true;customLive.hidden=false;
  cq('#adventureWorld').hidden=true;cq('#tugWorld').hidden=false;cq('#customStatusLabel').textContent='Prompt';cq('#customLifeLabel').textContent='Team';
  cq('#customTarget').lang=languageTagFor(room.language);cq('#customTyped').lang=languageTagFor(room.language);
  tugUpdateRoomLanguage(customLanguage);cq('#tugPlayerLanguage').textContent=`Practice text: ${tugLanguageName(room.language)}`;cq('#tugPlayerLanguage').hidden=false;
  updateTugPlayerArena(room,Object.values(room.players||{}));nextCustomChallenge();
  if(!customLive.hidden){
    // A first-key mistake must survive a refresh even with an empty input.
    tugPromptErrors=Math.max(Number(recovered?.promptErrors)||0,Number(me.combo?.misses)||0);
    if(recovered?.value){
      customValue=String(recovered.value).slice(0,tugPromptAtIndex()?.length||0);
      cq('#customTyped').textContent=customValue;renderCustomTarget();renderCustomKeyboard();
    }
    tugSaveRecovery();
  }
  tugUpdateOverlay();
}
function updateTugAvatarRow(selector,players,team,pulseMap={}){
  updateTugAvatarList(cq(selector),players,team,{highlight:true,pulses:pulseMap});
}
function updateTugPlayerArena(room,players){
  const stats=tugTeamStats(players),position=tugRopePosition(players),pulseMap=tugConsumeScoreBursts(players);
  tugAnimateScoreChange(cq('#tugWorld'),room,players);
  cq('#tugPlayerRopeMarker').style.left=`${position}%`;
  updateTugAvatarRow('#tugRedAvatars',players,'red',pulseMap);updateTugAvatarRow('#tugBlueAvatars',players,'blue',pulseMap);
  const myStats=tugTeam==='red'?stats.red:stats.blue;
  const notice=cq('#tugPlayerFeedback');if(notice)notice.textContent=`${tugMode(room)==='classic'?'Classic Tug':tugMode(room)==='accuracy'?'Accuracy Tug':'Balanced Tug'} · ${tugErrors} mistake${tugErrors===1?'':'s'} · ${Math.round(currentTugAccuracy())}% accuracy${room.players?.[tugPlayerId]?.lateJoin?' · Practice only':''}`;
  tugPowers.student(room,myStats);
  tugEffects.score(room,stats);
}
function makeTugPlayerCard(player,total){
  const card=document.createElement('article');
  card.dataset.playerId=String(player.id||player.name);
  card.className=`tug-score-card ${player.team||''}`;
  const avatar=document.createElement('span');avatar.className='tug-score-avatar';
  avatar.appendChild(renderTugAvatarFigure(player,{team:player.team,compact:true,mini:true,state:player.finished?'hold':'ready',facing:player.team==='blue'?'left':'right'}));
  const info=document.createElement('div');info.className='tug-score-info';
  const name=document.createElement('strong');const progress=document.createElement('span');info.append(name,progress);
  const metrics=document.createElement('div');metrics.className='tug-score-metrics';
  const points=document.createElement('b');const speed=document.createElement('span');metrics.append(points,speed);
  const status=document.createElement('small');status.className='td-state';info.appendChild(status);
  const share=document.createElement('small');share.className='td-share';metrics.appendChild(share);
  card.append(avatar,info,metrics);
  updateTugPlayerCard(card,player,total);
  return card;
}
function tugProgressText(player,total){
  if(tugIsTimed(tugRoom))return `${player.index||0} completed`;
  if(player.finished)return'Finished';
  const current=Math.min(total,Math.max(0,Number(player.index)||0)+1);
  return `Prompt ${current} / ${total}`;
}
// A player who has not typed anything has NO measured accuracy. Older rooms
// may still contain accuracy:100 from their initial state, so check attempts.
function tugDisplayedAccuracy(player){
  return Number(player?.attemptedChars)>0?`${Math.max(0,Math.min(100,Number(player.accuracy)||0)).toFixed(0)}%`:'—';
}
// Accuracy honors work completed: three fully finished prompts in normal rounds.
// For a teacher-created 1- or 2-prompt round, finishing that shorter set qualifies.
function tugAccuracyMinPrompts(room){
  const count=Number(room?.challengeCount)||room?.items?.length||3;
  return Math.max(1,Math.min(3,count));
}
function tugAccuracyWinner(players,room){
  const minimum=tugAccuracyMinPrompts(room);
  return players.filter(player=>
    (Number(player.index)||0)>=minimum&&
    Number(player.attemptedChars)>0&&Number(player.correctChars)>0
  ).sort((a,b)=>
    (Number(b.accuracy)||0)-(Number(a.accuracy)||0)||
    (Number(b.index)||0)-(Number(a.index)||0)||
    (Number(b.correctChars)||0)-(Number(a.correctChars)||0)||
    (Number(b.wpm)||0)-(Number(a.wpm)||0)||
    String(a.name||'').localeCompare(String(b.name||''))
  )[0]||null;
}
function updateTugPlayerCard(card,player,total){
  card.classList.toggle('finished',!!player.finished);
  const [name,progress]=card.querySelector('.tug-score-info').children;
  name.textContent=player.name||'';
  progress.textContent=(player.lateJoin?'Practice only · ':'')+tugProgressText(player,total);
  const [points,speed]=card.querySelector('.tug-score-metrics').children;
  points.textContent=`${Number(player.score)||0} pulls`;
  speed.textContent=`${Number(player.wpm||0).toFixed(1)} WPM · ${tugDisplayedAccuracy(player)}`;
  tugPowers.card(card,player);
  const avatar=card.querySelector('.tug-character');
  if(avatar){
    avatar.classList.toggle('state-hold',!!player.finished);
    avatar.classList.toggle('state-ready',!player.finished);
  }
}
function renderTugScoreboard(players,total){
  const board=cq('#tugScoreboard');
  ['red','blue'].forEach(team=>{
    let column=Array.from(board.children).find(el=>el.dataset.team===team);
    if(!column){
      column=document.createElement('section');column.dataset.team=team;
      column.className=`tug-score-team ${team}`;
      column.appendChild(document.createElement('h3'));
      board.appendChild(column);
    }
    const members=players.filter(p=>p.team===team).sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0)||(Number(b.accuracy)||0)-(Number(a.accuracy)||0));
    column.firstElementChild.textContent=`${teamDot(team)} ${teamLabel(team)} · ${members.length}`;
    let empty=column.querySelector('.tug-score-empty');
    if(!members.length){
      if(!empty){empty=document.createElement('div');empty.className='tug-score-empty';column.appendChild(empty)}
      empty.textContent='No players';
    }else empty?.remove();
    const cards=new Map(Array.from(column.querySelectorAll(':scope > .tug-score-card')).map(el=>[el.dataset.playerId,el]));
    members.forEach((player,index)=>{
      const id=String(player.id||player.name);
      let card=cards.get(id);
      if(!card||card.dataset.avatarIndex!==String(player.avatar)){
        if(card)card.remove();
        card=makeTugPlayerCard(player,total);
        card.dataset.avatarIndex=String(player.avatar);
      }else updateTugPlayerCard(card,player,total);
      const before=column.children[index+1]||null;
      if(before!==card)column.insertBefore(card,before);
      cards.delete(id);
    });
    cards.forEach(el=>el.remove());
  });
  tugDashboardUI.render();
}
function renderTugTeacherArena(players){
  const stats=tugTeamStats(players),position=tugRopePosition(players),pulseMap=tugConsumeScoreBursts(players);
  tugPowers.teacher(tugRoom,stats);
  tugEffects.score(tugRoom,stats);
  tugAnimateScoreChange(cq('#tugTeacherArena'),tugRoom,players);
  cq('#tugTeacherRedScore').textContent=stats.red.avg.toFixed(1);cq('#tugTeacherBlueScore').textContent=stats.blue.avg.toFixed(1);cq('#tugTeacherRopeMarker').style.left=`${position}%`;
  updateTugAvatarList(cq('#tugTeacherRedAvatars'),stats.red.players,'red',{pulses:pulseMap});
  updateTugAvatarList(cq('#tugTeacherBlueAvatars'),stats.blue.players,'blue',{pulses:pulseMap});
}
function renderTugTeacherLive(room,players){
  cq('#tugClassSetup').hidden=true;cq('#tugLobby').hidden=true;customLive.hidden=true;customResults.hidden=true;cq('#tugTeacherLive').hidden=false;cq('#tugTeacherResults').hidden=true;cq('#endTugRoom').hidden=false;cq('#tugPauseRoom').hidden=false;cq('#tugPauseRoom').textContent=room.status==='paused'?'▶ Resume':'⏸ Pause';cq('#tugLiveCode').textContent=tugCode;
  cq('#endTugRoom').textContent=tugBestOf(room)>1?'End round':'End game';
  updateTugJoined('#tugLiveCount',players);
  const status=cq('#tugTeacherStatus');if(status)status.textContent=`${room.status==='paused'?'Paused':'Live'} · ${tugMode(room)==='classic'?'Classic':tugMode(room)==='accuracy'?'Accuracy':'Balanced'} Tug · ${players.filter(p=>p.lateJoin).length} practice-only late joins`;
  renderTugTeacherArena(players);renderTugScoreboard(players,room.challengeCount||room.items?.length||0);
}
function bestPlayer(players,key,secondary='score'){return players.slice().sort((a,b)=>(Number(b[key])||0)-(Number(a[key])||0)||(Number(b[secondary])||0)-(Number(a[secondary])||0))[0]}
function renderTugTeacherResults(room,players){
  updateTugJoined('#tugLiveCount',players);
  tugShowRoundResult(room);
  cq('#tugClassSetup').hidden=true;cq('#tugLobby').hidden=true;customLive.hidden=true;customResults.hidden=true;cq('#tugTeacherLive').hidden=false;cq('#endTugRoom').hidden=true;cq('#tugPauseRoom').hidden=true;cq('#tugTeacherResults').hidden=false;cq('#tugLiveCode').textContent=tugCode;
  renderTugTeacherArena(players);renderTugScoreboard(players,room.challengeCount||room.items?.length||0);
  const stats=tugTeamStats(players),winner=room.winner||tugOutcome(players,true)?.winner||'tie';
  tugCelebrateArena(cq('#tugTeacherArena'),room,winner);
  cq('#tugTeacherResultTitle').textContent=tugResultTitle(room,winner);
  cq('#tugTeacherSummary').textContent=`Team A: ${stats.red.avg.toFixed(1)} average pulls · Team B: ${stats.blue.avg.toFixed(1)} average pulls.`;
  const awards=cq('#tugAwards');awards.innerHTML='';
  const qualifying=players.filter(p=>!p.lateJoin&&(!room.scoredRoster||room.scoredRoster.includes(p.id)));
  tugPowers.winners(room,qualifying);
  const topSpeed=bestPlayer(qualifying.filter(p=>Number(p.index)>0&&Number(p.attemptedChars)>0&&Number(p.wpm)>0),'wpm');
  const topAccuracy=tugAccuracyWinner(qualifying,room);
  const topPull=bestPlayer(qualifying.filter(p=>Number(p.index)>0&&Number(p.score)>0),'score','accuracy');
  [['⚡','Top Typist',topSpeed,topSpeed?`${Number(topSpeed.wpm).toFixed(1)} WPM`:'Complete a prompt'],['🎯','Highest Accuracy',topAccuracy,topAccuracy?`${Number(topAccuracy.accuracy).toFixed(0)}%`:`Complete ${tugAccuracyMinPrompts(room)} prompt(s) to qualify`],['💪','Most Team Pulls',topPull,topPull?`${topPull.score} pulls`:'Earn a pull to qualify']].forEach(([icon,title,player,value])=>{const card=document.createElement('div');card.innerHTML=`<span>${icon}</span><strong>${title}</strong><b></b><small>${value}</small>`;card.querySelector('b').textContent=player?.name||'No qualifying player';awards.appendChild(card)});
}
function renderTugPlayerFinished(room,players){
  customLive.hidden=true;cq('#tugLobby').hidden=true;cq('#tugTeacherLive').hidden=true;customResults.hidden=false;cq('#customResultActions').hidden=true;
  const me=room.players?.[tugPlayerId],winner=room.winner||tugOutcome(players,true)?.winner||'tie',myTeam=me?.team||tugTeam,score=me?.score??customScore,accuracy=tugDisplayedAccuracy(me);
  const won=winner===myTeam,tie=winner==='tie';cq('#customResultIcon').textContent=tie?'🤝':won?'🏆':'🪢';
  cq('#customResultTitle').textContent=tugResultTitle(room,winner);
  cq('#customResultSummary').textContent=`You contributed ${score} pull point${score===1?'':'s'}. ${accuracy==='—'?'No typing activity recorded.':`${accuracy} accuracy.`}`;
  if(tugBestOf(room)>1){
    const series=tugSeries(room);
    cq('#customResultSummary').textContent+=` Team A ${series.red} – ${series.blue} Team B. `+
      (series.over?'Match complete!':'Stay in the room for the next round.');
  }
  if(room.powers)cq('#customResultSummary').textContent+=tugPowers.summary(me?.combo);
  tugCelebratePlayerResult(customResults,room,winner,myTeam);
}
cq('#tugNewRoom').onclick=()=>{closeTugRoom();openCustomGame('tug')};
cq('#tugBalanceTeams').onclick=()=>tugBalance.even();
cq('#tugSmartTeams').onclick=cq('#tugSmartRematch').onclick=()=>tugBalance.preview();
cq('#tugUndoTeams').onclick=()=>tugBalance.undo();
cq('#tugFullscreen').onclick=()=>{const stage=cq('#customGameStage');if(document.fullscreenElement===stage)document.exitFullscreen?.();else stage.requestFullscreen?.().catch(()=>{})};
function tugCSVCell(v){const t=String(v??'');return '"'+(/^[=+@-]/.test(t)?"'":'')+t.replaceAll('"','""')+'"'}
cq('#tugExportResults').onclick=()=>{
  if(tugRole!=='host'||!tugRoom||tugRoom.status!=='finished')return;
  const rows=[['Name','Team','Pull points','Words completed','WPM','Accuracy %','Mistakes','Practice only'],...Object.values(tugRoom.players||{}).map(p=>[p.name,teamLabel(p.team),p.score,p.index,p.wpm,p.accuracy,p.errors,p.lateJoin?'Yes':'No'])];
  if(tugRoom.powers)tugPowers.csv(rows,tugRoom);
  const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(tugCSVCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`tug-${tugCode}-round-${tugRoom.roundNumber||1}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
cq('#tugPrintResults').onclick=()=>{if(tugRole==='host'&&tugRoom?.status==='finished')window.print()};
async function tugTryRestore(){
  const saved=tugGetRecovery();if(!saved?.code||!saved.role||tugRole)return;
  try{
    const snap=await fb.get(tugRoomRef(saved.code));if(!snap.exists())return;
    const room=snap.val();if(room.expiresAt&&room.expiresAt<tugNow())return;
    if(saved.role==='host'&&room.hostUid!==currentUser.uid)return;
    if(saved.role==='player'&&!room.players?.[currentUser.uid])return;
    tugCode=saved.code;tugRole=saved.role;tugPlayerId=saved.role==='player'?currentUser.uid:'';tugPlayerName=saved.name||'';tugTeam=room.players?.[tugPlayerId]?.team||'';
    tugRoom=room;tugSyncHeaderLanguage(room.language);watchTugRoom();
  }catch(error){console.warn('Tug restore unavailable',error)}
}


document.addEventListener('keydown',e=>{
  if(e.target.closest?.('#tfControls')&&(e.key===' '||e.key==='Enter'))return;
  if(customStage.hidden||customLive.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Shift'){if(customMode==='tug'&&tugRole==='player'&&!tugPhysicalShiftHeld){tugPhysicalShiftHeld=true;if(normalizeTugDifficulty(customDifficulty())==='medium')renderCustomKeyboard()}return;}
  const key=physicalKey(e);
  if(key==='Backspace'){e.preventDefault();customBackspace();return}
  const match=rowsForLanguage(customGameLanguage()).flat().find(([mapped])=>mapped===key);
  if(match){e.preventDefault();acceptCustomInput(e.shiftKey?match[2]:match[1])}
  else if(e.key===' '){e.preventDefault();acceptCustomInput(' ')}
});
document.addEventListener('keyup',e=>{
  if(customStage.hidden||customLive.hidden||e.key!=='Shift')return;
  if(customMode==='tug'&&tugRole==='player'&&tugPhysicalShiftHeld!==!!e.shiftKey){tugPhysicalShiftHeld=!!e.shiftKey;if(normalizeTugDifficulty(customDifficulty())==='medium')renderCustomKeyboard()}
});
window.addEventListener('blur',()=>{
  if(tugPhysicalShiftHeld){tugPhysicalShiftHeld=false;if(customMode==='tug'&&tugRole==='player'&&!customLive.hidden)renderCustomKeyboard()}
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&tugPhysicalShiftHeld){tugPhysicalShiftHeld=false;if(customMode==='tug'&&tugRole==='player'&&!customLive.hidden)renderCustomKeyboard()}
});
window.addEventListener('typinglanguagechange',()=>{
  cq('#customWordsInput').lang=languageTag();
  if(customMode==='tug'&&['host','player'].includes(tugRole)&&!customStage.hidden&&!gamesView.hidden){
    const locked=normalizeTugLanguage(tugRoom?.language||customLanguage);
    if(typingLanguage!==locked){tugSyncHeaderLanguage(locked);return;}
    cq('#tugWordsInput').lang=languageTagFor(locked);
    cq('#customTarget').lang=languageTagFor(locked);
    cq('#customTyped').lang=languageTagFor(locked);
    return;
  }
  // While creating a room, the host's independent language selector wins.
  if(customMode==='tug'&&!cq('#tugClassSetup').hidden)tugUpdateDraftLanguage();
  if(customMode!=='tug'||!['host','player'].includes(tugRole)){
    cq('#customTarget').lang=languageTag();cq('#customTyped').lang=languageTag();
  }
});
