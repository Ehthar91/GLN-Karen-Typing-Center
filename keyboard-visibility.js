/* GLN Keyboard Visibility — 2026-12-28
   Toggles ONLY visual keyboard containers. It does not modify input mappings,
   editor values, mobile rendering, or physical-keyboard handlers.
   Applies to the main GLN website, not the separate /type/ Type Studio. */
(() => {
  'use strict';
  const keyboardIds = [
    'keyboard', 'practiceKeyboard', 'gameKeyboard',
    'customGameKeyboard', 'raceKeyboard', 'quizKeyboard'
  ];
  const prefix = 'gln.keyboard.hidden.v1.';
  const css = document.createElement('style');
  css.id = 'gln-keyboard-visibility-style';
  css.textContent = `
    ${keyboardIds.map(id => '#' + id + '.gln-keyboard-hidden').join(',\n    ')} {
      display: none !important;
    }
    .gln-keyboard-visibility-bar {display:flex;justify-content:flex-end;align-items:center;margin:8px 0 10px;gap:8px;}
    .gln-keyboard-visibility-button {
      font:inherit; font-weight:650; font-size:clamp(12px,.85vw,14px);
      padding:7px 12px; border:1px solid var(--border, #b9c9d9);
      border-radius:9px; color:inherit; background:var(--card,#f3f6fa);
      cursor:pointer; white-space:nowrap; line-height:1.35;
    }
    .gln-keyboard-visibility-button:hover {filter:brightness(.96);}
    /* Gaming RGB: match the site's dark glass controls; Classic Light stays unchanged. */
    body.theme-rgb .gln-keyboard-visibility-button {
      color:#e7f2ff !important;
      background:linear-gradient(180deg,#193653,#0c1a31) !important;
      border:1px solid #337caa !important;
      box-shadow:inset 0 1px 0 rgba(150,220,255,.15),0 0 10px rgba(0,177,255,.12) !important;
    }
    body.theme-rgb .gln-keyboard-visibility-button:hover {
      background:linear-gradient(180deg,#224c70,#122642) !important;
      border-color:#6ad2ff !important;
    }
    body.theme-rgb .gln-keyboard-visibility-button:active {
      background:#153657 !important;
    }

    .gln-keyboard-visibility-button:focus-visible {outline:3px solid #277eda;outline-offset:2px;}
    .keyboard-top .gln-keyboard-visibility-button {margin-left:auto;}
    @media (max-width:600px) {
      .keyboard-top {flex-wrap:wrap;}
      .gln-keyboard-visibility-button {font-size:12px;padding:7px 9px;}
    }
  `;
  document.head.appendChild(css);

  function getSaved(id) {
    try { return window.localStorage.getItem(prefix + id) === '1'; }
    catch (_) { return false; }
  }
  function save(id, hidden) {
    try { window.localStorage.setItem(prefix + id, hidden ? '1' : '0'); }
    catch (_) { /* Still works without local storage. */ }
  }
  function setup(id) {
    const keyboard = document.getElementById(id);
    if (!keyboard || keyboard.dataset.glnVisibilityReady === '1') return;
    keyboard.dataset.glnVisibilityReady = '1';
    const card = keyboard.closest('.keyboard-card');
    const toolbar = card && card.querySelector('.keyboard-top');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gln-keyboard-visibility-button';
    button.setAttribute('aria-controls', id);
    button.setAttribute('aria-label', 'Hide on-screen keyboard');
    if (toolbar) {
      toolbar.appendChild(button);
    } else {
      const bar = document.createElement('div');
      bar.className = 'gln-keyboard-visibility-bar';
      bar.appendChild(button);
      keyboard.parentNode.insertBefore(bar, keyboard);
    }
    function setHidden(hidden, persist) {
      keyboard.classList.toggle('gln-keyboard-hidden', hidden);
      button.textContent = hidden ? '⌨ Show keyboard' : '⌨ Hide keyboard';
      button.setAttribute('aria-expanded', String(!hidden));
      button.setAttribute('aria-label', hidden ? 'Show on-screen keyboard' : 'Hide on-screen keyboard');
      if (persist) save(id, hidden);
    }
    button.addEventListener('click', () => {
      setHidden(!keyboard.classList.contains('gln-keyboard-hidden'), true);
    });
    setHidden(getSaved(id), false);
  }
  function init() { keyboardIds.forEach(setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
