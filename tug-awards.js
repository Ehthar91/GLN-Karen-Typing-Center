// GLN Tug V3.5. One results calculation for the projector, personal recap and CSV.
// Prompt counters ride along with normal progress. They never affect pulls.
const tugRecognition=(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(tag,cls,value)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!=null)node.textContent=value;
    return node;
  };
  const blank=()=>({clean:0,run:0,best:0,recovery:0});
  let stats=blank(),shown='';
  function begin(me){
    stats=blank();
    for(const k in stats)stats[k]=Number(me.awardStats?.[k])||0;
    $('taPersonal').hidden=true;
  }
  function miss(){stats.run=0}
  function complete(perfect,errors){
    if(!perfect){miss();return}
    stats.clean++;
    stats.run++;
    stats.best=Math.max(stats.best,stats.run);
    if(errors>0)stats.recovery=Math.max(stats.recovery,stats.run);
  }
  function snapshot(misses){return {...stats,misses}}
  function scored(r,p){
    return !!p&&!p.lateJoin&&['red','blue'].includes(p.team)&&
      (!r.scoredRoster||r.scoredRoster.includes(p.id));
  }
  const attempts=p=>Number(p.attemptedChars)>0&&Number(p.correctChars)>0;
  const accurate=(r,p)=>scored(r,p)&&attempts(p)&&p.index>=tugAccuracyMinPrompts(r);
  const accuracy=p=>Math.max(0,Math.min(100,Number(p.accuracy)||0));
  const pct=n=>Number(n.toFixed(1))+'%';
  const change=n=>(n>0?'+':'')+Number(n.toFixed(1))+' pp';
  const word=(n,noun)=>n+' '+noun+(n===1?'':'s');
  function carry(room){
    const previous=tugDisplayRoom(room);
    for(const [id,p] of Object.entries(room.players||{})){
      if(room.cup&&!room.scoredRoster?.includes(id))continue;
      const sample=previous.players[id];
      if(accurate(previous,sample))p.priorAccuracy=accuracy(sample);
      else delete p.priorAccuracy;
    }
  }
  function calculate(room){
    const records=tugCup.members(room).map(p=>{
      const active=scored(room,p),n=Number(p.index)||0;
      const clean=p.awardStats?.clean??(n===0?0:null);
      const best=p.awardStats?.best??p.combo?.best??(n===0?0:null);
      const recovery=p.awardStats?.recovery??(n===0?0:null);
      const qualified=accurate(room,p);
      const delta=qualified&&Number.isFinite(p.priorAccuracy)?
        Math.round((accuracy(p)-p.priorAccuracy)*10)/10:null;
      return {p,active,n,clean,best,recovery,qualified,delta,awards:[]};
    });
    const pool=records.filter(x=>x.active&&x.n>0&&attempts(x.p));
    const cards=[],rules=[];
    const min=word(tugAccuracyMinPrompts(room),'prompt');
    function award(key,title,hint,value,format){
      rules.push([title,hint]);
      const scores=pool.map(x=>[x,value(x)]);
      const high=Math.max(0,...scores.map(pair=>pair[1]));
      if(!high)return;
      const winners=scores.filter(pair=>pair[1]===high).map(pair=>pair[0])
        .sort((a,b)=>a.p.name.localeCompare(b.p.name,undefined,{numeric:true})||a.p.id.localeCompare(b.p.id));
      const card={key,title,hint,winners,metric:format(high)};
      cards.push(card);
      for(const row of winners)row.awards.push(card);
    }
    award('speed','Top Typist','Highest words per minute after completing a prompt.',
      x=>Number(x.p.wpm)||0,n=>n.toFixed(1)+' WPM');
    award('target','Highest Accuracy','Highest typing accuracy after at least '+min+'.',
      x=>x.qualified?accuracy(x.p):0,pct);
    award('pull','Most Team Pulls','Most individual pulls across both teams.',
      x=>Number(x.p.score)||0,n=>word(n,'pull'));
    award('red',teamLabel('red',room)+' MVP','Most pulls on '+teamLabel('red',room)+'.',
      x=>x.p.team==='red'?Number(x.p.score)||0:0,n=>word(n,'pull'));
    award('blue',teamLabel('blue',room)+' MVP','Most pulls on '+teamLabel('blue',room)+'.',
      x=>x.p.team==='blue'?Number(x.p.score)||0:0,n=>word(n,'pull'));
    award('perfect','Perfect Accuracy','Every key correct and at least '+min+' completed.',
      x=>x.qualified&&x.p.errors===0&&x.p.correctChars===x.p.attemptedChars?100:0,pct);
    award('streak','Longest Perfect Streak','Most consecutive prompts without a wrong key.',
      x=>x.best||0,n=>n+' in a row');
    award('steady','Most Consistent','Highest share of perfect prompts among students who completed at least 3 prompts.',
      x=>x.n>=3&&x.clean!=null?x.clean/x.n:0,n=>pct(n*100)+' perfect');
    award('recover','Best Comeback','Longest run of at least 2 perfect prompts after a mistake.',
      x=>x.recovery>=2?x.recovery:0,n=>n+' in a row');
    award('gain','Most Improved','Largest gain in accuracy over the previous round in this room. Complete at least '+min+' in each round. Gains are measured in percentage points (pp).',
      x=>x.delta??0,change);
    return {records,cards,rules};
  }
  // Simple line icons stay legible in print and use the same colors on both screens.
  const paths={
    speed:'M14 2 4 14h7l-1 8 10-12h-7z',
    target:'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12 22 2m-5 1v4h4',
    pull:'M3 9h18M3 15h18M7 9l-3 6m8-6-3 6m8-6-3 6m8-6-3 6',
    red:'M5 4h14v4a7 7 0 0 1-14 0zM5 6H2v1q0 5 5 5m12-6h3v1q0 5-5 5M12 15v5m-5 1h10',
    perfect:'M12 2 21 6v5q0 7-9 11Q3 18 3 11V6zM8 11l3 3 5-6',
    streak:'M12 2q2 6-4 9l-2-3C-1 24 24 27 20 11l-2 2Q18 6 12 2Z',
    steady:'M2 12h4l3-7 5 14 4-10 2 3h2',
    recover:'M3 7l5 5 5-5M8 12V8a6 6 0 1 1 12 0v5a7 7 0 0 1-7 7H6',
    gain:'M3 18 10 11l4 4 8-10m-7 0h7v7'
  };
  function icon(key){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',paths[key]||paths.red);svg.append(path);return svg;
  }
  function badge(card,personal){
    const box=el('article','ta-badge ta-'+card.key);
    const head=el('div','ta-label');
    head.append(icon(card.key),el('h4','',card.title));
    box.append(head,el('strong','ta-value',card.metric));
    if(personal){
      box.append(el('small','',card.hint));
      return box;
    }
    const names=el('div','ta-names');
    box.append(el('small','ta-print-count',word(card.winners.length,'winner')));
    if(card.key==='streak')names.id='tpWinners';
    const extra=el('details','ta-more');
    extra.append(el('summary'));
    card.winners.forEach(({p},i)=>{
      const item=el('span','ta-name ta-'+p.team,p.name);
      item.append(el('small','',tugRoom?.cup?teamLabel(p.team):p.team==='red'?'A':'B'));
      if(i<3||card.winners.length<=4)names.append(item);
      else extra.append(item);
    });
    if(card.winners.length>4){
      extra.firstChild.textContent='Show '+(card.winners.length-3)+' more';
      extra.addEventListener('toggle',()=>{extra.firstChild.textContent=extra.open?'Show fewer':'Show '+(card.winners.length-3)+' more'});
      names.append(extra);
    }
    box.append(names);
    return box;
  }
  function toggle(open){
    $('taReport').hidden=!open;
    $('taToggle').setAttribute('aria-expanded',String(open));
    $('taToggle').textContent=open?'Hide student report':'Show student report';
  }
  $('taToggle').onclick=()=>toggle($('taReport').hidden);
  function teacher(room){
    // Ignore connection-only updates to preserve open lists and keyboard focus.
    const key=JSON.stringify([tugCode,room.cup?.current,room.startedAt,room.finishedAt,room.roundNumber]);
    if(key===shown)return;
    const {records,cards,rules}=calculate(room);
    shown=key;
    toggle(false);$('taRules').open=false;
    const n=records.filter(x=>x.awards.length).length;
    $('taTitle').textContent='Round '+(room.roundNumber||1)+' awards';
    $('taCount').textContent=word(n,'student')+' recognized';
    $('taEmpty').hidden=!!cards.length;
    $('taEmpty').textContent='No qualifying prompts this round. Complete a prompt to earn an award.';
    $('tugAwards').replaceChildren(...cards.map(c=>badge(c,false)));
    $('taRuleList').replaceChildren(...rules.map(([title,hint])=>{
      const li=el('li');li.append(el('b','',title+' '),hint);return li;
    }),el('li','','Tied students share the award. Practice-only players are excluded. A perfect prompt has no wrong keys.'));
    $('taCaption').textContent='Round '+(room.roundNumber||1)+' student report';
    $('taRows').replaceChildren(...records.sort((a,b)=>a.p.name.localeCompare(b.p.name,undefined,{numeric:true})).map(x=>{
      const {p,n,active,clean,best,delta,awards}=x;
      const row=el('tr');
      const cells=[p.name,teamLabel(p.team),p.score,n,clean??'—',best??'—',
        p.attemptedChars?Number(p.wpm).toFixed(1):'—',p.attemptedChars?pct(accuracy(p)):'—',
        delta==null?'—':change(delta),active?awards.map(c=>c.title).join(', ')||'—':'Practice only'];
      cells.forEach((v,i)=>row.append(el(i?'td':'th',i===8&&delta>0?'ta-up':'',v)));
      return row;
    }));
  }
  function student(room,me){
    const root=$('taPersonal');root.hidden=true;
    const x=calculate(room).records.find(row=>row.p.id===me?.id);
    if(!x)return;
    const grid=el('div','ta-stats');
    for(const [label,value] of [['Prompts',x.n],['Perfect',x.clean??'—'],['Best streak',x.best??'—'],['WPM',me.attemptedChars?Number(me.wpm).toFixed(1):'—']]){
      const cell=el('div');cell.append(el('b','',value),el('span','',label));grid.append(cell);
    }
    root.replaceChildren(el('h3','',x.active?'Your round':'Your practice'),grid);
    if(x.delta!=null){
      const trend=x.delta===0?'Accuracy stayed the same.':
        'Accuracy '+(x.delta>0?'rose':'fell')+' by '+word(Math.abs(x.delta),'percentage point')+'.';
      root.append(el('p',x.delta>0?'ta-up':'',trend+' Previous round '+pct(me.priorAccuracy)+'.'));
    }
    if(x.awards.length){
      const list=el('div','ta-grid');list.append(...x.awards.map(c=>badge(c,true)));
      root.append(el('h3','',word(x.awards.length,'award')+' earned'),list);
    }else{
      const tip=!x.active?'Join before the next round starts to earn awards.':
        !x.n?'Finish a prompt to get on the board.':
        x.clean===0?'Slow down and aim for one prompt with no wrong keys.':
        'Next goal · '+word((x.best||0)+1,'perfect prompt')+' in a row.';
      root.append(el('p','ta-tip',tip));
    }
    root.hidden=false;
  }
  function csv(rows,room){
    const {records}=calculate(room);
    const header=['Perfect prompts','Perfect prompts %','Best streak after mistake','Previous accuracy %','Accuracy change (pp)','Awards'];
    if(!room.powers)header.unshift('Best streak');
    rows[0].push(...header);
    records.forEach(({p,n,clean,best,recovery,delta,awards,active},i)=>{
      const row=rows[i+1];
      if(!p.attemptedChars){row[4]='';row[5]=''}
      row[7]=active?'No':'Yes';
      if(!room.powers)row.push(best??'');
      row.push(clean??'',n&&clean!=null?Number((clean/n*100).toFixed(1)):'',recovery??'',
        active?p.priorAccuracy??'':'',delta??'',awards.map(a=>a.title).join(', '));
    });
  }
  function clear(){
    stats=blank();shown='';$('taPersonal').hidden=true;
    for(const id of ['taPersonal','taRows','tugAwards'])$(id).replaceChildren();
  }
  return {begin,miss,complete,snapshot,scored,carry,calculate,teacher,student,csv,clear};
})();
