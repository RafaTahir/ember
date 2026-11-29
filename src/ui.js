const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
const CREAM = '#ffe6b8';

function make(tag, css, text) {
  const e = document.createElement(tag);
  Object.assign(e.style, css);
  if (text) e.textContent = text;
  document.body.appendChild(e);
  return e;
}

const overlay = (extra) => ({
  position: 'fixed', inset: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  color: CREAM, fontFamily: SERIF, textAlign: 'center', opacity: '0', pointerEvents: 'none', transition: 'opacity 1.4s ease', zIndex: '10',
  ...extra,
});

export function createUI({
  onToggleMute,
  onResume,
  onRestart,
  onReplayLullaby,
  onSetMusicVolume,
  onSetVoiceVolume,
  onToggleReducedMotion,
  onTriggerShine,
  onTriggerSpin,
  onTriggerZap,
  initialSettings = {},
}) {
  const whisper = make('div', {
    position: 'fixed', left: '0', right: '0', bottom: 'calc(12vh + env(safe-area-inset-bottom))', padding: '0 6vw', textAlign: 'center',
    color: CREAM, fontFamily: SERIF, fontStyle: 'italic', fontSize: 'clamp(1.05rem, 3vw, 1.7rem)', letterSpacing: '0.06em',
    opacity: '0', transition: 'opacity 1.4s ease', pointerEvents: 'none', textShadow: '0 0 18px rgba(255,160,70,0.6)',
  });
  whisper.setAttribute('aria-live', 'polite');

  const hintEl = make('div', {
    position: 'fixed', left: '0', right: '0', bottom: 'calc(21vh + env(safe-area-inset-bottom))', padding: '0 8vw', textAlign: 'center',
    color: 'rgba(255,230,184,0.75)', fontFamily: SANS, fontSize: 'clamp(0.7rem, 1.8vw, 0.9rem)', letterSpacing: '0.24em', textTransform: 'uppercase',
    opacity: '0', transition: 'opacity 1s ease', pointerEvents: 'none',
  });

  const controls = make('div', {
    position: 'fixed', top: 'calc(14px + env(safe-area-inset-top))', right: 'calc(14px + env(safe-area-inset-right))', zIndex: '20',
    display: 'flex', gap: '8px', opacity: '0', pointerEvents: 'none', transition: 'opacity 1.2s ease',
  });

  const btnStyle = {
    background: 'rgba(11,10,20,0.45)', color: CREAM, border: '1px solid rgba(255,230,184,0.35)', borderRadius: '999px',
    padding: '8px 14px', fontFamily: SANS, fontSize: '0.7rem', letterSpacing: '0.18em', textTransform: 'uppercase',
    cursor: 'pointer', touchAction: 'manipulation', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
  };

  const optionsBtn = document.createElement('button');
  Object.assign(optionsBtn.style, btnStyle);
  optionsBtn.textContent = 'options';
  optionsBtn.setAttribute('aria-label', 'Open settings');

  const muteBtn = document.createElement('button');
  Object.assign(muteBtn.style, btnStyle);
  muteBtn.textContent = 'sound on';
  muteBtn.setAttribute('aria-pressed', 'false');
  muteBtn.setAttribute('aria-label', 'Toggle sound');

  controls.append(optionsBtn, muteBtn);

  muteBtn.addEventListener('click', () => onToggleMute && onToggleMute());

  const shineBtn = make('button', {
    position: 'fixed', bottom: 'calc(20px + env(safe-area-inset-bottom))', right: 'calc(80px + env(safe-area-inset-right))',
    width: '54px', height: '54px', borderRadius: '50%',
    border: '1px solid rgba(255,210,122,0.6)',
    background: 'radial-gradient(circle at 35% 35%, rgba(255,180,80,0.45), rgba(18,14,28,0.85))',
    boxShadow: '0 0 16px rgba(255,160,60,0.35), inset 0 0 10px rgba(255,230,180,0.2)',
    backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0',
    opacity: '0', pointerEvents: 'none', transition: 'opacity 1.2s ease, transform 0.15s ease, filter 0.3s ease',
    zIndex: '20', touchAction: 'manipulation',
  });
  shineBtn.className = 'interactive';
  shineBtn.setAttribute('aria-label', 'Shine bottom field (Left click / F)');
  shineBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffe6b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="4" fill="rgba(255,200,100,0.6)"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/></svg>';
  shineBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    onTriggerShine && onTriggerShine();
  });

  const spinBtn = make('button', {
    position: 'fixed', bottom: 'calc(20px + env(safe-area-inset-bottom))', right: 'calc(18px + env(safe-area-inset-right))',
    width: '54px', height: '54px', borderRadius: '50%',
    border: '1px solid rgba(255,210,122,0.6)',
    background: 'radial-gradient(circle at 35% 35%, rgba(255,180,80,0.45), rgba(18,14,28,0.85))',
    boxShadow: '0 0 16px rgba(255,160,60,0.35), inset 0 0 10px rgba(255,230,180,0.2)',
    backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0',
    opacity: '0', pointerEvents: 'none', transition: 'opacity 1.2s ease, transform 0.15s ease, filter 0.3s ease',
    zIndex: '20', touchAction: 'manipulation',
  });
  spinBtn.className = 'interactive';
  spinBtn.setAttribute('aria-label', 'Spin lantern (Right click / E)');
  spinBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffe6b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';
  spinBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    onTriggerSpin && onTriggerSpin();
  });

  const coarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!coarse) {
    const shineKeyHint = document.createElement('span');
    Object.assign(shineKeyHint.style, {
      position: 'absolute', bottom: '-19px', fontFamily: SANS, fontSize: '0.52rem', letterSpacing: '0.1em',
      color: 'rgba(255,230,184,0.72)', textTransform: 'uppercase', whiteSpace: 'nowrap', pointerEvents: 'none',
    });
    shineKeyHint.textContent = 'L-Click · F';
    shineBtn.appendChild(shineKeyHint);

    const spinKeyHint = document.createElement('span');
    Object.assign(spinKeyHint.style, {
      position: 'absolute', bottom: '-19px', fontFamily: SANS, fontSize: '0.52rem', letterSpacing: '0.1em',
      color: 'rgba(255,230,184,0.72)', textTransform: 'uppercase', whiteSpace: 'nowrap', pointerEvents: 'none',
    });
    spinKeyHint.textContent = 'R-Click · E';
    spinBtn.appendChild(spinKeyHint);
  }

  const settingsEl = make('div', overlay({
    background: 'rgba(11,10,20,0.85)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', zIndex: '35', transition: 'opacity 0.3s ease',
    cursor: 'default',
  }));
  const settingsCard = document.createElement('div');
  Object.assign(settingsCard.style, {
    maxWidth: '380px', width: '85vw', padding: '28px 24px', background: 'rgba(22,18,36,0.7)',
    border: '1px solid rgba(255,230,184,0.3)', borderRadius: '18px', textAlign: 'left', boxSizing: 'border-box',
  });
  const settingsTitle = document.createElement('div');
  Object.assign(settingsTitle.style, { fontFamily: SERIF, fontSize: '1.6rem', letterSpacing: '0.08em', marginBottom: '20px', textAlign: 'center' });
  settingsTitle.textContent = 'Options';

  function createSlider(label, initialVal, onChange) {
    const row = document.createElement('div');
    Object.assign(row.style, { marginBottom: '18px', fontFamily: SANS });
    const header = document.createElement('div');
    Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', letterSpacing: '0.18em', textTransform: 'uppercase', opacity: '0.85', marginBottom: '8px' });
    const nameSpan = document.createElement('span');
    nameSpan.textContent = label;
    const valSpan = document.createElement('span');
    valSpan.textContent = Math.round(initialVal * 100) + '%';
    header.append(nameSpan, valSpan);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.05';
    slider.value = String(initialVal);
    Object.assign(slider.style, { width: '100%', accentColor: '#ffb04a', cursor: 'pointer' });
    slider.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      valSpan.textContent = Math.round(v * 100) + '%';
      onChange(v);
    });
    row.append(header, slider);
    return row;
  }

  const musicSlider = createSlider('Music volume', initialSettings.musicVol ?? 1.0, (v) => onSetMusicVolume && onSetMusicVolume(v));
  const voiceSlider = createSlider('Narration voice', initialSettings.voiceVol ?? 1.0, (v) => onSetVoiceVolume && onSetVoiceVolume(v));

  const motionRow = document.createElement('label');
  Object.assign(motionRow.style, { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '16px', marginBottom: '22px', fontFamily: SANS, fontSize: '0.72rem', letterSpacing: '0.14em', textTransform: 'uppercase', cursor: 'pointer', opacity: '0.9' });
  const motionCheck = document.createElement('input');
  motionCheck.type = 'checkbox';
  motionCheck.checked = Boolean(initialSettings.reducedMotion);
  motionCheck.style.accentColor = '#ffb04a';
  motionCheck.addEventListener('change', () => onToggleReducedMotion && onToggleReducedMotion(motionCheck.checked));
  const motionText = document.createElement('span');
  motionText.textContent = 'Reduced motion (calmer camera)';
  motionRow.append(motionCheck, motionText);

  const closeSettingsBtn = document.createElement('button');
  closeSettingsBtn.textContent = 'done';
  Object.assign(closeSettingsBtn.style, {
    width: '100%', padding: '10px', background: 'transparent', color: CREAM, border: '1px solid rgba(255,230,184,0.4)', borderRadius: '999px',
    fontFamily: SANS, fontSize: '0.75rem', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', touchAction: 'manipulation',
  });
  function closeSettings() {
    settingsEl.style.opacity = '0';
    settingsEl.style.pointerEvents = 'none';
  }
  closeSettingsBtn.addEventListener('click', closeSettings);
  settingsEl.addEventListener('click', (e) => {
    if (e.target === settingsEl) closeSettings();
  });
  optionsBtn.addEventListener('click', () => {
    settingsEl.style.opacity = '1';
    settingsEl.style.pointerEvents = 'auto';
  });

  settingsCard.append(settingsTitle, musicSlider, voiceSlider, motionRow, closeSettingsBtn);
  settingsEl.appendChild(settingsCard);

  const perfEl = make('div', {
    position: 'fixed', top: 'calc(14px + env(safe-area-inset-top))', left: 'calc(14px + env(safe-area-inset-left))', zIndex: '22',
    background: 'rgba(11,10,20,0.82)', border: '1px solid rgba(255,230,184,0.25)', borderRadius: '8px', padding: '8px 12px',
    fontFamily: MONO, fontSize: '11px', lineHeight: '1.45', color: CREAM, pointerEvents: 'none', display: 'none',
    boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
  });

  const pauseEl = make('div', overlay({ background: 'rgba(11,10,20,0.78)', transition: 'opacity 0.4s ease', cursor: 'pointer', zIndex: '30' }));
  pauseEl.innerHTML = '<div style="font-size:clamp(1.6rem,5vw,3rem);letter-spacing:0.14em">paused</div><div style="margin-top:1em;font-family:' + SANS + ';font-size:0.8rem;letter-spacing:0.22em;text-transform:uppercase;opacity:0.7">tap to continue</div>';
  pauseEl.addEventListener('click', () => onResume && onResume());

  const endEl = make('div', overlay({ background: 'radial-gradient(circle at 50% 60%, rgba(255,170,80,0.18), rgba(11,10,20,0.92) 70%)', zIndex: '25' }));
  const endTitle = document.createElement('div');
  Object.assign(endTitle.style, { fontSize: 'clamp(2.2rem, 8vw, 5rem)', letterSpacing: '0.12em', textShadow: '0 4px 24px rgba(0,0,0,0.9)' });
  endTitle.textContent = 'Ember Home';
  const endLine = document.createElement('div');
  Object.assign(endLine.style, { marginTop: '1.2em', fontStyle: 'italic', fontSize: 'clamp(1rem, 2.6vw, 1.5rem)', opacity: '0.9', padding: '0 8vw', textShadow: '0 2px 16px rgba(0,0,0,0.9)' });
  endLine.textContent = 'the light was never only yours. pass it on.';
  const endCount = document.createElement('div');
  Object.assign(endCount.style, {
    marginTop: '1.4em', fontFamily: SANS, fontSize: '0.78rem', letterSpacing: '0.22em', textTransform: 'uppercase', opacity: '0.85',
    lineHeight: '1.8', padding: '0 4vw', textShadow: '0 2px 12px rgba(0,0,0,0.95)',
  });

  const endStarRow = document.createElement('div');
  Object.assign(endStarRow.style, {
    display: 'flex', gap: 'clamp(6px, 1.2vw, 10px)', justifyContent: 'center', marginTop: '1.2em', marginBottom: '0.2em'
  });
  const endDots = [];
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('div');
    Object.assign(d.style, {
      position: 'relative', width: 'clamp(8px, 1.4vw, 12px)', height: 'clamp(8px, 1.4vw, 12px)', borderRadius: '50%', background: 'rgba(255,230,184,0.18)',
      transition: 'background 0.5s ease, box-shadow 0.5s ease, transform 0.35s ease',
    });
    endDots.push(d);
    endStarRow.appendChild(d);
  }

  const endActions = document.createElement('div');
  Object.assign(endActions.style, { display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '1.8em' });

  const replaySongBtn = document.createElement('button');
  replaySongBtn.textContent = 'listen to her lullaby';
  Object.assign(replaySongBtn.style, {
    background: 'rgba(255,230,184,0.15)', color: CREAM, border: '1px solid rgba(255,230,184,0.5)', borderRadius: '999px',
    padding: '12px 24px', fontFamily: SANS, fontSize: '0.76rem', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', touchAction: 'manipulation',
  });
  replaySongBtn.addEventListener('click', () => onReplayLullaby && onReplayLullaby());

  let shareText = '';
  const shareBtn = document.createElement('button');
  shareBtn.textContent = 'share lullaby';
  Object.assign(shareBtn.style, {
    background: 'transparent', color: CREAM, border: '1px solid rgba(255,230,184,0.4)', borderRadius: '999px',
    padding: '12px 24px', fontFamily: SANS, fontSize: '0.76rem', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', touchAction: 'manipulation',
  });
  shareBtn.addEventListener('click', () => {
    if (navigator.clipboard && shareText) {
      navigator.clipboard.writeText(shareText).then(() => {
        shareBtn.textContent = 'copied to clipboard!';
        setTimeout(() => { shareBtn.textContent = 'share lullaby'; }, 2200);
      }).catch(() => {});
    }
  });

  const restartBtn = document.createElement('button');
  restartBtn.textContent = 'carry it again';
  Object.assign(restartBtn.style, {
    background: 'transparent', color: CREAM, border: '1px solid rgba(255,230,184,0.4)', borderRadius: '999px',
    padding: '12px 24px', fontFamily: SANS, fontSize: '0.76rem', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', touchAction: 'manipulation',
  });
  restartBtn.addEventListener('click', () => onRestart && onRestart());

  endActions.append(replaySongBtn, shareBtn, restartBtn);
  endEl.append(endTitle, endLine, endCount, endStarRow, endActions);

  const starRow = make('div', {
    position: 'fixed', top: 'calc(18px + env(safe-area-inset-top))', left: '0', right: '0', display: 'flex', flexDirection: 'column', alignItems: 'center',
    gap: '6px', opacity: '0', transition: 'opacity 2s ease, top 0.3s ease', pointerEvents: 'none', zIndex: '15',
  });
  starRow.id = 'starRow';
  const starLabel = document.createElement('div');
  Object.assign(starLabel.style, { fontFamily: SANS, fontSize: '0.62rem', letterSpacing: '0.28em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.6)' });
  starLabel.textContent = 'her lullaby';
  const starDots = document.createElement('div');
  Object.assign(starDots.style, { display: 'flex', gap: 'clamp(5px, 1.2vw, 12px)' });
  const dots = [];
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('div');
    Object.assign(d.style, {
      width: 'clamp(6px, 1.1vw, 10px)', height: 'clamp(6px, 1.1vw, 10px)', borderRadius: '50%', background: 'rgba(255,230,184,0.18)',
      transition: 'background 1.2s ease, box-shadow 1.2s ease, transform 0.8s ease',
    });
    dots.push(d);
    starDots.appendChild(d);
  }
  const xpTrack = document.createElement('div');
  Object.assign(xpTrack.style, { width: 'clamp(110px, 20vw, 220px)', height: '3px', borderRadius: '2px', background: 'rgba(255,230,184,0.15)', overflow: 'hidden', marginTop: '2px' });
  const xpFill = document.createElement('div');
  Object.assign(xpFill.style, { width: '0%', height: '100%', background: 'linear-gradient(90deg,#ffb04a,#ffe6b8)', transition: 'width 0.6s ease' });
  xpTrack.appendChild(xpFill);
  const xpName = document.createElement('div');
  Object.assign(xpName.style, { fontFamily: SANS, fontSize: '0.58rem', letterSpacing: '0.26em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.55)' });
  xpName.textContent = 'ember';
  starRow.append(starLabel, starDots, xpTrack, xpName);

  const legend = make('div', {
    position: 'fixed', left: 'calc(14px + env(safe-area-inset-left))', top: 'calc(18px + env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', gap: '5px',
    fontFamily: SANS, fontSize: '0.58rem', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.7)',
    opacity: '0', transition: 'opacity 2s ease, top 0.3s ease', pointerEvents: 'none', zIndex: '15',
  });
  legend.id = 'legend';
  const banner = make('div', {
    position: 'fixed', left: '0', right: '0', top: '22vh', textAlign: 'center', fontFamily: SERIF, fontStyle: 'italic', color: CREAM,
    fontSize: 'clamp(1.4rem, 4.5vw, 2.6rem)', letterSpacing: '0.14em', opacity: '0', transition: 'opacity 1.2s ease, transform 2.4s ease',
    transform: 'translateY(8px)', pointerEvents: 'none', textShadow: '0 0 24px rgba(255,170,80,0.8)', zIndex: '16',
  });
  const fav = make('div', {
    position: 'fixed', left: '0', right: '0', top: '34vh', textAlign: 'center', fontFamily: SANS, fontSize: '0.7rem', letterSpacing: '0.3em',
    textTransform: 'uppercase', color: CREAM, opacity: '0', transition: 'opacity 0.5s ease', pointerEvents: 'none', zIndex: '16',
  });

  const bottomLightRow = make('div', {
    position: 'fixed', bottom: 'calc(24px + env(safe-area-inset-bottom))', left: '0', right: '0', display: 'flex', flexDirection: 'column', alignItems: 'center',
    gap: '6px', opacity: '0', transition: 'opacity 2.5s ease', pointerEvents: 'none', zIndex: '15',
  });
  bottomLightRow.id = 'bottomLightRow';
  const bottomLabel = document.createElement('div');
  Object.assign(bottomLabel.style, {
    fontFamily: SANS, fontSize: '0.62rem', letterSpacing: '0.3em', textTransform: 'uppercase',
    color: '#ffd9a0', textShadow: '0 0 12px rgba(255,180,80,0.85)',
  });
  bottomLabel.textContent = '✦ the meadow awakens in light ✦';
  const bottomDots = document.createElement('div');
  Object.assign(bottomDots.style, { display: 'flex', gap: 'clamp(6px, 1.3vw, 14px)' });
  const bDots = [];
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('div');
    Object.assign(d.style, {
      width: 'clamp(6px, 1.1vw, 11px)', height: 'clamp(6px, 1.1vw, 11px)', borderRadius: '50%', background: 'rgba(255,230,184,0.18)',
      transition: 'background 1.5s ease, box-shadow 1.5s ease, transform 1s ease',
    });
    bDots.push(d);
    bottomDots.appendChild(d);
  }
  bottomLightRow.append(bottomLabel, bottomDots);
  let bannerTimer = 0;
  let favTimer = 0;
  let whisperTimer = 0;
  let hintTimer = 0;

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettings();
    if (e.key === 'p' || e.key === 'P') {
      perfEl.style.display = perfEl.style.display === 'none' ? 'block' : 'none';
    }
  });

  return {
    showLegend() {
      legend.style.opacity = '1';
    },
    setFavourite(key, LIGHT) {
      legend.innerHTML = '';
      for (const [k, v] of Object.entries(LIGHT)) {
        const row = document.createElement('div');
        const hex = '#' + v.col.toString(16).padStart(6, '0');
        row.innerHTML = '<span style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:8px;background:' + hex + ';box-shadow:0 0 6px ' + hex + '"></span>' + v.name + (k === key ? ' &#9733;' : '');
        row.style.opacity = k === key ? '1' : '0.6';
        legend.appendChild(row);
      }
    },
    setXp(frac, level, name) {
      xpFill.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
      xpName.textContent = name;
    },
    levelUp(name) {
      banner.textContent = name;
      banner.style.opacity = '1';
      banner.style.transform = 'translateY(0)';
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => {
        banner.style.opacity = '0';
        banner.style.transform = 'translateY(-8px)';
      }, 2600);
    },
    favFlash(name) {
      fav.textContent = '+ ' + name;
      fav.style.opacity = '1';
      clearTimeout(favTimer);
      favTimer = setTimeout(() => (fav.style.opacity = '0'), 900);
    },
    showStars() {
      starRow.style.opacity = '1';
    },
    setStars(n) {
      dots.forEach((d, i) => {
        const on = i < n;
        d.style.background = on ? '#ffe6b8' : 'rgba(255,230,184,0.18)';
        d.style.boxShadow = on ? '0 0 10px 2px rgba(255,190,100,0.85)' : 'none';
        d.style.transform = on ? 'scale(1.25)' : 'scale(1)';
      });
    },
    flareStars() {
      dots.forEach((d) => (d.style.boxShadow = '0 0 18px 5px rgba(255,200,120,0.95)'));
    },
    say(text, ms = 4200) {
      whisper.textContent = text;
      whisper.style.opacity = '1';
      clearTimeout(whisperTimer);
      whisperTimer = setTimeout(() => (whisper.style.opacity = '0'), ms);
    },
    hint(text, ms = 6500) {
      hintEl.textContent = text;
      hintEl.style.opacity = '1';
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => (hintEl.style.opacity = '0'), ms);
    },
    showControls() {
      controls.style.opacity = '1';
      controls.style.pointerEvents = 'auto';
      shineBtn.style.opacity = '1';
      shineBtn.style.pointerEvents = 'auto';
      spinBtn.style.opacity = '1';
      spinBtn.style.pointerEvents = 'auto';
    },
    setShineCooldown(duration) {
      shineBtn.style.filter = 'grayscale(0.8) opacity(0.35)';
      shineBtn.style.transform = 'scale(0.92)';
      setTimeout(() => {
        shineBtn.style.filter = 'none';
        shineBtn.style.transform = 'scale(1)';
      }, Math.max(100, duration * 1000 - 50));
    },
    setSpinCooldown(duration) {
      spinBtn.style.filter = 'grayscale(0.8) opacity(0.35)';
      spinBtn.style.transform = 'scale(0.92)';
      setTimeout(() => {
        spinBtn.style.filter = 'none';
        spinBtn.style.transform = 'scale(1)';
      }, Math.max(100, duration * 1000 - 50));
    },
    setZapCooldown(duration) {
      this.setShineCooldown(duration);
      this.setSpinCooldown(duration);
    },
    fillBottomLights() {
      bottomLightRow.style.opacity = '1';
      bDots.forEach((d, i) => {
        setTimeout(() => {
          d.style.background = '#ffe8c2';
          d.style.boxShadow = '0 0 14px 3px rgba(255,190,90,0.95)';
          d.style.transform = 'scale(1.25)';
        }, i * 85);
      });
    },
    setMuted(m) {
      muteBtn.textContent = m ? 'sound off' : 'sound on';
      muteBtn.setAttribute('aria-pressed', String(m));
    },
    setPaused(p) {
      pauseEl.style.opacity = p ? '1' : '0';
      pauseEl.style.pointerEvents = p ? 'auto' : 'none';
    },
    showPerf(show = true) {
      perfEl.style.display = show ? 'block' : 'none';
    },
    updatePerf({ fps, ms, dpr, calls, triangles, act, bar, stars, xp, levelName }) {
      if (perfEl.style.display === 'none') return;
      perfEl.innerHTML =
        '<span style="color:#ffb04a;font-weight:600">' + Math.round(fps) + ' FPS</span> (' + ms.toFixed(1) + ' ms)<br/>' +
        'DPR: ' + dpr.toFixed(2) + ' &middot; Draws: ' + calls + '<br/>' +
        'Triangles: ' + (triangles > 1000 ? Math.round(triangles / 1000) + 'k' : triangles) + '<br/>' +
        'Act: ' + act + ' &middot; bar ' + bar.toFixed(1) + '<br/>' +
        'Notes: ' + stars + '/12 &middot; ' + levelName;
    },
    showEnd(count, stars, level, name, best = null, isTwilight = false) {
      let text = (count === 1 ? 'you carried 1 light home' : 'you carried ' + count + ' lights home') + '<br/>' +
        stars + ' of twelve notes gathered by your hand<br/>' +
        'the world became: ' + name;
      if (best) {
        text += '<br/><span style="opacity:0.6;font-size:0.7rem;letter-spacing:0.18em">personal best &middot; ' + best.stars + ' notes &middot; ' + best.count + ' lights</span>';
      }
      if (isTwilight) {
        text += '<br/><span style="color:#a5f3fc;font-size:0.75rem;letter-spacing:0.25em;display:inline-block;margin-top:0.4em">✦ TWILIGHT VOYAGE COMPLETED ✦</span>';
        restartBtn.textContent = 'carry her flame again';
      } else {
        restartBtn.textContent = 'embark on twilight voyage';
      }
      endCount.innerHTML = text;

      for (let i = 0; i < 12; i++) {
        if (i < stars) {
          endDots[i].style.background = isTwilight ? '#a5f3fc' : '#ffe29a';
          endDots[i].style.boxShadow = isTwilight ? '0 0 10px #a5f3fc' : '0 0 10px #ffc864';
        } else {
          endDots[i].style.background = 'rgba(255,230,184,0.14)';
          endDots[i].style.boxShadow = 'none';
        }
      }

      shareText = `✦ Ember Home ✦\n` +
        (count === 1 ? 'Carried 1 light home' : `Carried ${count} lights home`) +
        ` · ${stars}/12 lullaby notes gathered.\nThe world became: ${name}.\nhttps://ember-eosin.vercel.app`;

      legend.style.opacity = '0';
      starRow.style.opacity = '0';
      starRow.style.display = 'none';
      bottomLightRow.style.opacity = '0';
      bottomLightRow.style.display = 'none';
      perfEl.style.display = 'none';
      endEl.style.opacity = '1';
      endEl.style.pointerEvents = 'auto';
      controls.style.opacity = '0';
      controls.style.pointerEvents = 'none';
      shineBtn.style.opacity = '0';
      shineBtn.style.pointerEvents = 'none';
      spinBtn.style.opacity = '0';
      spinBtn.style.pointerEvents = 'none';
    },
    pulseReplayStar(idx, degree = 0) {
      const i = idx % 12;
      const d = endDots[i];
      if (!d) return;
      const HUES = ['#ffd27a', '#7ae89a', '#8cc8ff', '#ff8fb8', '#fde047', '#a5f3fc', '#f472b6'];
      const hue = HUES[Math.abs(degree || 0) % HUES.length];
      d.style.transform = 'scale(1.85)';
      d.style.background = '#ffffff';
      d.style.boxShadow = '0 0 22px 5px ' + hue;

      const ripple = document.createElement('div');
      Object.assign(ripple.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        border: `1.5px solid ${hue}`,
        boxShadow: `0 0 14px 2px ${hue}`,
        pointerEvents: 'none',
        animation: 'starRipple 0.85s cubic-bezier(0.1, 0.8, 0.3, 1) forwards',
      });
      d.appendChild(ripple);
      setTimeout(() => ripple.remove(), 900);

      setTimeout(() => {
        d.style.transform = 'scale(1.22)';
        d.style.background = hue;
        d.style.boxShadow = '0 0 12px 2px ' + hue;
      }, 480);
    },
  };
}
