const editor=document.querySelector('#editor');const keyboard=document.querySelector('#keyboard');const count=document.querySelector('#count');const toast=document.querySelector('#toast');let shifted=false;let mobileSymbolLayer=false;let savedLanguage=localStorage.getItem('typingLanguage');let typingLanguage=['ksw','pwo','en'].includes(savedLanguage)?savedLanguage:'ksw';
// Mappings shared with the dedicated Type page to prevent keyboard-layout drift.
const rows=window.GLN_TYPING_LAYOUTS.ksw;
const englishRows=window.GLN_TYPING_LAYOUTS.en;
const pwoRows=window.GLN_TYPING_LAYOUTS.pwo;
function rowsForLanguage(language=typingLanguage){return language==='en'?englishRows:language==='pwo'?pwoRows:rows}
function mappingsForLanguage(language=typingLanguage){return rowsForLanguage(language).flat().flatMap(([key,normal,shift])=>[{key,value:normal,shift:false},{key,value:shift,shift:true}]).sort((a,b)=>b.value.length-a.value.length)}
const special=[['Backspace','Backspace','⌫'],[' ','Space','Space'],['Enter','Enter','↵ Enter']];
function isChromeOS(){return /\bCrOS\b/i.test(navigator.userAgent)}
function phoneKeyboard(){
  // A narrow desktop/Chromebook window is not a phone. ChromeOS split-screen can
  // easily fall below 720px wide, so never disable its hardware keyboard.
  if(isChromeOS())return false;
  const narrow=window.matchMedia('(max-width:720px)').matches;
  const coarse=window.matchMedia('(pointer:coarse)').matches;
  const ua=navigator.userAgent||'';
  const mobileUA=/Android|iPhone|iPod|Mobile/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
  return narrow&&(coarse||mobileUA)
}
function makePhoneControl(label,display,action){const b=document.createElement('button');b.type='button';b.className='key phone-control';b.dataset.code=label;b.innerHTML=`<small>${label}</small>${display}`;b.addEventListener('click',action);return b}
function makeDesktopControl(label,display,action,className=''){const b=makePhoneControl(label,display,action);b.classList.remove('phone-control');b.classList.add('modifier',...className.split(' ').filter(Boolean));return b}
function unifiedDesktopControl(label,display,action,className=''){
  const b=document.createElement('button');b.type='button';b.className='key modifier';
  if(className)b.classList.add(...className.split(' ').filter(Boolean));
  b.dataset.code=label;b.innerHTML=`<small>${label}</small>${display}`;b.addEventListener('click',action||(()=>{}));return b
}
function unifiedDesktopKey(label,char,value,onKey,expected){
  const b=document.createElement('button');b.type='button';b.className='key';b.dataset.code=label;b.dataset.value=value;
  b.innerHTML=`<small>${label==='Space'?'':label}</small>${char}`;
  if(expected?.key===label)b.classList.add('expected');
  b.addEventListener('click',()=>onKey?.(value,label));return b
}
function renderUnifiedDesktopKeyboard(box,{language=typingLanguage,shifted=false,expected=null,hintShift=false,onKey=()=>{},onBackspace=()=>{},onEnter=()=>{},onShift=null,onCaps=null,onTab=()=>{},layoutOverride=null}={}){
  const layout=layoutOverride||rowsForLanguage(language);box.classList.add('real-keyboard');
  const shiftAction=onShift?()=>onShift(!shifted):()=>{};
  const capsAction=onCaps?()=>onCaps(!shifted):shiftAction;
  layout.forEach((row,rowIndex)=>{
    const line=document.createElement('div');line.className=`key-row keyboard-row-${rowIndex}`;
    if(rowIndex===1)line.appendChild(unifiedDesktopControl('Tab','Tab',onTab,'tab-key'));
    if(rowIndex===2)line.appendChild(unifiedDesktopControl('Caps Lock','Caps',capsAction,'caps-key'));
    if(rowIndex===layout.length-1){const shift=unifiedDesktopControl('Shift','⇧ Shift',shiftAction,'shift-key');if(hintShift)shift.classList.add('shift-required','desktop-shift-hint');line.appendChild(shift)}
    row.forEach(([key,normal,shift])=>line.appendChild(unifiedDesktopKey(key,shifted?shift:normal,shifted?shift:normal,(value,mapped)=>onKey(value,mapped,shifted),expected)));
    if(rowIndex===0)line.appendChild(unifiedDesktopControl('Backspace','⌫ Backspace',onBackspace,'backspace-key'));
    if(rowIndex===2)line.appendChild(unifiedDesktopControl('Enter','↵ Enter',onEnter,'enter-key'));
    if(rowIndex===layout.length-1){const shift=unifiedDesktopControl('Shift','Shift ⇧',shiftAction,'shift-key');if(hintShift)shift.classList.add('shift-required','desktop-shift-hint');line.appendChild(shift)}
    box.appendChild(line)
  });
  const bottom=document.createElement('div');bottom.className='key-row phone-bottom-row keyboard-row-bottom';
  [['Ctrl','Ctrl'],['Alt','Alt']].forEach(([label,display])=>bottom.appendChild(unifiedDesktopControl(label,display,()=>{},'system-key')));
  const space=unifiedDesktopKey('Space','Space',' ',(value,mapped)=>onKey(value,mapped,false),expected);space.classList.add('wide','space');bottom.appendChild(space);
  [['Alt','Alt'],['Ctrl','Ctrl']].forEach(([label,display])=>bottom.appendChild(unifiedDesktopControl(label,display,()=>{},'system-key')));
  box.appendChild(bottom)
}
// Mobile layouts reuse the same physical key mappings as the desktop keyboard.
// English uses familiar QWERTY rows (Q–P, A–L, Z–M), with punctuation
// reachable through 123 instead of being placed ahead of the A row.
// S'gaw and Pwo keep their existing mobile rows and key positions.
function mobileKeyRows(layout){
  const [numbers,top,home,lower]=layout;
  if(layout===englishRows){
    // Keep digits together. Backquote and its shifted tilde move to row two.
    return {
      letters:[top.slice(0,10),home.slice(0,9),lower.slice(0,7)],
      symbols:[
        numbers.slice(1,11),
        [...numbers.slice(11),...top.slice(10),numbers[0]],
        [...home.slice(9),...lower.slice(7)]
      ]
    };
  }
  return {
    letters:[top.slice(0,11),home,lower.slice(0,9)],
    symbols:[numbers.slice(0,11),[...numbers.slice(11),...top.slice(11),...lower.slice(9)]]
  };
}
function makeMobileKey([code,normal,shift]){
  const value=shifted?shift:normal;
  const button=makeKey(code,value);
  button.setAttribute('aria-label',value+' (keyboard '+code+')');
  button.title=code;
  return button;
}
function addMobileRow(entries,{modifierRow=false,symbolRow=false}={}){
  const el=document.createElement('div');
  el.className='key-row native-key-row'+(symbolRow?' native-symbol-row':'');
  if(modifierRow){
    const shift=makePhoneControl('Shift','⇧',()=>setShift(!shifted));
    shift.classList.add('native-shift');
    shift.setAttribute('aria-label',shifted?'Turn Shift off':'Turn Shift on');
    shift.setAttribute('aria-pressed',String(shifted));
    el.appendChild(shift);
  }
  entries.forEach(entry=>el.appendChild(makeMobileKey(entry)));
  if(modifierRow){
    const back=makePhoneControl('Backspace','⌫',()=>insert('Backspace'));
    back.classList.add('native-backspace');
    back.setAttribute('aria-label','Backspace');
    el.appendChild(back);
  }
  if(typingLanguage==='en'){
    if(mobileSymbolLayer){
      el.style.gridTemplateColumns=`repeat(${el.childElementCount}, minmax(0, 1fr))`;
    }else{
      // Twenty half-key tracks keep all ten Q–P keys and the shorter rows
      // at one letter width. A–L and Z–M are centered between the edges.
      el.style.gridTemplateColumns='repeat(20, minmax(0, 1fr))';
      for(const key of el.children){
        key.style.gridColumn=key.classList.contains('phone-control')?'span 3':'span 2';
      }
      if(!modifierRow && entries.length===9)el.firstElementChild.style.gridColumn='2 / span 2';
    }
  }
  keyboard.appendChild(el);
}
function render(){
  keyboard.innerHTML='';
  const mobile=phoneKeyboard(),layout=rowsForLanguage();
  if(!mobile){
    keyboard.classList.remove('native-phone');
    renderUnifiedDesktopKeyboard(keyboard,{language:typingLanguage,shifted,onKey:value=>insert(value),onBackspace:()=>insert('Backspace'),onEnter:()=>insert('Enter'),onShift:on=>setShift(on),onCaps:on=>setShift(on),onTab:()=>insert('\t')});
    return;
  }
  keyboard.classList.remove('real-keyboard');
  keyboard.classList.add('native-phone');
  keyboard.dataset.mobileLayer=mobileSymbolLayer?'symbols':'letters';
  const {letters,symbols}=mobileKeyRows(layout);
  if(mobileSymbolLayer){
    addMobileRow(symbols[0]);
    if(typingLanguage==='en'){
      // All English punctuation lives on 123, with a working Shift/Backspace
      // row. No symbols or letter shortcuts are dropped.
      addMobileRow(symbols[1],{symbolRow:true});
      addMobileRow(symbols[2],{modifierRow:true,symbolRow:true});
    }else{
      addMobileRow(symbols[1],{modifierRow:true,symbolRow:true});
    }
  }else{
    addMobileRow(letters[0]);
    addMobileRow(letters[1]);
    addMobileRow(letters[2],{modifierRow:true});
  }
  const bottom=document.createElement('div');
  bottom.className='key-row native-phone-bottom phone-bottom-row';
  const layer=makePhoneControl('Symbols',mobileSymbolLayer?'ABC':'123',()=>{
    mobileSymbolLayer=!mobileSymbolLayer;render();
    if(phoneEditorInteracted)editor.focus({preventScroll:true});
  });
  layer.classList.add('native-layer-toggle');
  layer.setAttribute('aria-label',mobileSymbolLayer?'Show letters':'Show numbers and symbols');
  bottom.appendChild(layer);
  const space=makeKey('Space','space',' ');space.classList.add('wide','space');
  space.setAttribute('aria-label','Space');
  bottom.appendChild(space);
  const enter=makePhoneControl('Enter','↵',()=>insert('Enter'));
  enter.classList.add('native-enter');enter.setAttribute('aria-label','Enter');
  bottom.appendChild(enter);
  keyboard.appendChild(bottom);
}
function makeKey(label,char,value=char){const b=document.createElement('button');b.type='button';b.className='key';b.dataset.value=value;b.dataset.code=label;b.innerHTML=`<small>${label==='Space'?'':label}</small>${char}`;b.addEventListener('click',()=>insert(value));return b}
function previousTextBoundary(text,index){if(!index)return 0;if(typeof Intl.Segmenter==='function'){const segments=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text.slice(0,index))];return segments.length?segments[segments.length-1].index:0}const points=Array.from(text.slice(0,index));return index-(points.pop()||'').length}
function insert(value){const mobile=phoneKeyboard();if(!mobile)editor.focus();if(!mobile){if(value==='Backspace'){document.execCommand('delete');}else if(value==='Enter'){document.execCommand('insertText',false,'\n');}else{document.execCommand('insertText',false,value)}updateCount();saveRegularTypeDraft();return}// The phone editor remains editable with inputmode=none so iOS shows a caret.
// On-screen keys still use direct insertion at the current selection.
editor.focus({preventScroll:true});const start=editor.selectionStart??editor.value.length,end=editor.selectionEnd??start;let replacement=value==='Enter'?'\n':value,next=start;if(value==='Backspace'){const from=start===end?previousTextBoundary(editor.value,start):start;editor.value=editor.value.slice(0,from)+editor.value.slice(end);next=from}else{editor.value=editor.value.slice(0,start)+replacement+editor.value.slice(end);next=start+replacement.length}editor.setSelectionRange(next,next);
editor.dispatchEvent(new Event('input',{bubbles:true}));
// On the phone-only keyboard, Shift is a one-character modifier (like iOS).
// Keep it armed for navigation/deletion keys; return to Normal after a typed character.
if(shifted&&value!==''&&value!=='Backspace'&&value!=='Enter'&&value!==' '&&value!=='\t')setShift(false)
}
function updateCount(){const n=[...editor.value].length;count.textContent=`${n} ${n===1?'character':'characters'}`}
// The regular #type editor has one persistent draft. It is deliberately separate
// from the standalone Type Studio drafts and has no time-based expiration.
const REGULAR_TYPE_DRAFT_KEY='glnRegularTypeDraftV1';
let regularTypeSaveErrorShown=false;
function saveRegularTypeDraft(){
  try{
    localStorage.setItem(REGULAR_TYPE_DRAFT_KEY,editor.value);
    regularTypeSaveErrorShown=false;
  }catch(error){
    if(!regularTypeSaveErrorShown){
      regularTypeSaveErrorShown=true;
      showToast('Draft could not be saved on this device');
    }
  }
}
function restoreRegularTypeDraft(){
  try{
    const draft=localStorage.getItem(REGULAR_TYPE_DRAFT_KEY);
    if(draft!==null)editor.value=draft;
  }catch(error){ /* Storage may be restricted on some browsers. */ }
  updateCount();
}
// Save on normal input, as well as explicit edits from the on-screen keyboard.
// Also persist before the browser backgrounds or closes the page.
// A programmatic Clear bypasses the browser's native text undo stack.
// Keep one in-memory snapshot so Undo (or Cmd/Ctrl+Z) can reverse Clear.
// This does not change Type Studio or the regular editor's persisted draft.
let clearedEditorSnapshot=null;
function clearRegularTypeEditor(){
  if(!editor.value)return;
  clearedEditorSnapshot={text:editor.value,start:editor.selectionStart,end:editor.selectionEnd};
  editor.value='';
  updateCount();
  saveRegularTypeDraft();
  editor.focus();
  showToast('Text cleared — Undo to restore');
}
function undoRegularTypeEditor(){
  if(clearedEditorSnapshot){
    const snapshot=clearedEditorSnapshot;
    clearedEditorSnapshot=null;
    editor.value=snapshot.text;
    updateCount();
    saveRegularTypeDraft();
    editor.focus();
    try{editor.setSelectionRange(snapshot.start,snapshot.end)}catch(_error){}
    showToast('Text restored');
    return;
  }
  editor.focus();
  document.execCommand('undo');
  updateCount();
  saveRegularTypeDraft();
}
// Once new text is entered after Clear, let ordinary typing take precedence;
// don't unexpectedly replace the newly written text with an older draft.
editor.addEventListener('input',()=>{if(editor.value)clearedEditorSnapshot=null});
editor.addEventListener('input',saveRegularTypeDraft);
window.addEventListener('pagehide',saveRegularTypeDraft);
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')saveRegularTypeDraft();
});

let phoneEditorInteracted=false;
editor.addEventListener('focus',()=>{if(phoneKeyboard())phoneEditorInteracted=true});
function setShift(on){shifted=on;document.querySelector('#normalMode').classList.toggle('active',!on);document.querySelector('#shiftMode').classList.toggle('active',on);render();if(phoneKeyboard()&&phoneEditorInteracted&&!document.querySelector('#typeView').hidden)editor.focus({preventScroll:true})}
document.querySelector('#normalMode').onclick=()=>setShift(false);document.querySelector('#shiftMode').onclick=()=>setShift(true);
function physicalKey(e){if(e.code.startsWith('Key'))return e.code.slice(3).toLowerCase();if(e.code.startsWith('Digit'))return e.code.slice(5);return({Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'}[e.code]||e.key.toLowerCase())}
editor.addEventListener('input',updateCount);editor.addEventListener('keydown',e=>{if(clearedEditorSnapshot&&(e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='z'){e.preventDefault();undoRegularTypeEditor();return}if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='Shift'){setShift(true);return}const key=physicalKey(e),match=rowsForLanguage().flat().find(([mapped])=>mapped===key);if(match){if(typingLanguage!=='en'){e.preventDefault();insert(e.shiftKey?match[2]:match[1])}flashKey(match[0])}});editor.addEventListener('keyup',e=>{if(e.key==='Shift')setShift(false)});
function flashKey(code){const b=[...document.querySelectorAll('.key')].find(k=>k.dataset.code===code);if(b){b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),110)}}
document.querySelector('#copy').onclick=async()=>{if(!editor.value){showToast('Type something first');return}try{await navigator.clipboard.writeText(editor.value)}catch{editor.select();document.execCommand('copy')}document.querySelector('#copyText').textContent='Copied';showToast('Copied to clipboard');setTimeout(()=>document.querySelector('#copyText').textContent='Copy text',1400)};
document.querySelector('#clear').onclick=clearRegularTypeEditor;document.querySelector('#selectAll').onclick=()=>{editor.focus();editor.select()};document.querySelector('#undo').onclick=undoRegularTypeEditor;document.querySelector('#toggleGuide').onclick=()=>{const g=document.querySelector('#guide');g.hidden=!g.hidden};
function showToast(message){toast.textContent=message;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),1600)}
function languageName(){return typingLanguage==='en'?'English':typingLanguage==='pwo'?'Pwo Karen':'S’gaw Karen'}
function languageTag(){return typingLanguage==='en'?'en':typingLanguage==='pwo'?'kjp':'ksw'}
function updateLanguageInterface(){const english=typingLanguage==='en',pwo=typingLanguage==='pwo',name=languageName();document.querySelector('#languageKaren').classList.toggle('active',typingLanguage==='ksw');document.querySelector('#languagePwo').classList.toggle('active',pwo);document.querySelector('#languageEnglish').classList.toggle('active',english);document.querySelector('#typeEyebrow').textContent=english?'ENGLISH · QWERTY':pwo?'PWO KAREN · EASTERN PWO':'S’GAW KAREN · ကညီကျိာ်';document.querySelector('#editor-title').textContent=`Type in ${name}`;document.querySelector('#typeHint').textContent=english?'Standard QWERTY layout — use your keyboard or tap below.':pwo?'Keyman Eastern Pwo Karen layout — use your English keyboard or tap below.':'KarenKNU layout — use your English keyboard or tap below.';document.querySelector('#guide').textContent=english?'This is the standard English QWERTY layout. Press Shift for capital letters and symbols.':pwo?'This is the Keyman Eastern Pwo Karen 1.1 layout. Each key shows its English shortcut. Press Shift for the second layer.':'This is the KarenKNU S’gaw Karen layout. Each key shows its English shortcut. Press Shift for the second layer.';document.querySelector('#gamesEyebrow').textContent=`${name.toUpperCase()} TYPING GAMES`;document.querySelector('#gamesHint').textContent=`Practice ${name} while building speed and accuracy.`;document.querySelector('#practiceEyebrow').textContent=`${name.toUpperCase()} TYPING PRACTICE`;document.querySelector('[data-game="sprint"] small').textContent=`Type as many ${name} words as you can in 45 seconds.`;document.querySelector('[data-game="rain"] small').textContent=`Type each ${name} word before it reaches the bottom.`;editor.lang=languageTag();editor.placeholder=english?'Type here…':pwo?'Type Pwo Karen here…':'ဒိလီၤလံာ်ဖဲအံၤ...';setShift(false);render()}
function setTypingLanguage(language){mobileSymbolLayer=false;typingLanguage=['ksw','pwo','en'].includes(language)?language:'ksw';localStorage.setItem('typingLanguage',typingLanguage);updateLanguageInterface();window.dispatchEvent(new CustomEvent('typinglanguagechange',{detail:{language:typingLanguage}}));if(!document.querySelector('#typeView').hidden)editor.focus()}
function configurePhoneEditor(){const mobile=phoneKeyboard();document.body.classList.toggle('desktop-keyboard-ui',!mobile);editor.readOnly=false;editor.inputMode=mobile?'none':'text';editor.setAttribute('aria-label',mobile?'Editable text area. Use the on-screen keyboard below.':'Typing text editor')}
document.querySelector('#languageKaren').onclick=()=>setTypingLanguage('ksw');document.querySelector('#languagePwo').onclick=()=>setTypingLanguage('pwo');document.querySelector('#languageEnglish').onclick=()=>setTypingLanguage('en');configurePhoneEditor();updateLanguageInterface();restoreRegularTypeDraft();
window.addEventListener('resize',()=>{configurePhoneEditor();render()});


// Regular Type: optional distraction-free desktop workspace. No editor data,
// keyboard mapping, autosave key or Type Studio behavior is changed by this UI.
(function installTypeFocusMode(){
  const typeView=document.querySelector('#typeView');
  const actions=typeView?.querySelector('.type-heading-actions');
  if(!typeView||!actions||actions.querySelector('.type-focus-button'))return;

  const button=document.createElement('button');
  button.type='button';
  button.className='type-focus-button';
  button.setAttribute('aria-label','Enter distraction-free focus mode');
  button.setAttribute('aria-pressed','false');
  button.textContent='⛶ Focus Mode';
  actions.appendChild(button);

  function setFocusMode(enabled){
    const active=Boolean(enabled)&&window.matchMedia('(min-width:900px)').matches&&!typeView.hidden;
    document.body.classList.toggle('type-focus-mode',active);
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',active?'Exit distraction-free focus mode':'Enter distraction-free focus mode');
    button.textContent=active?'↙ Exit Focus':'⛶ Focus Mode';
    if(active){ window.scrollTo({top:0,behavior:'instant'}); }
  }
  button.addEventListener('click',()=>setFocusMode(!document.body.classList.contains('type-focus-mode')));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&document.body.classList.contains('type-focus-mode')){
      setFocusMode(false);
    }
  });
  window.addEventListener('resize',()=>{
    if(document.body.classList.contains('type-focus-mode')&&window.innerWidth<900)setFocusMode(false);
  });
  window.addEventListener('hashchange',()=>{
    if(location.hash&&location.hash!=='#type')setFocusMode(false);
  });
})();
