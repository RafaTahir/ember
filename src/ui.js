const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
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
  color: CREAM, fontFamily: SERIF, textAlign: 'center', opacity: '0', pointerEvents: 'none', transition: 'opacity 1.6s ease', zIndex: '10',
  ...extra,
});

export function createUI({ onToggleMute, onResume, onRestart }) {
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

  const muteBtn = make('button', {
    position: 'fixed', top: 'calc(14px + env(safe-area-inset-top))', right: 'calc(14px + env(safe-area-inset-right))', zIndex: '20',
    background: 'rgba(11,10,20,0.35)', color: CREAM, border: '1px solid rgba(255,230,184,0.35)', borderRadius: '999px',
    padding: '8px 16px', fontFamily: SANS, fontSize: '0.72rem', letterSpacing: '0.18em', textTransform: 'uppercase',
    cursor: 'pointer', opacity: '0', pointerEvents: 'none', transition: 'opacity 1.2s ease', touchAction: 'manipulation',
  }, 'sound on');
  muteBtn.setAttribute('aria-pressed', 'false');
  muteBtn.setAttribute('aria-label', 'Toggle sound');
  muteBtn.addEventListener('click', () => onToggleMute());

  const pauseEl = make('div', overlay({ background: 'rgba(11,10,20,0.78)', transition: 'opacity 0.4s ease', cursor: 'pointer', zIndex: '30' }));
  pauseEl.innerHTML = '<div style="font-size:clamp(1.6rem,5vw,3rem);letter-spacing:0.14em">paused</div><div style="margin-top:1em;font-family:' + SANS + ';font-size:0.8rem;letter-spacing:0.22em;text-transform:uppercase;opacity:0.7">tap to continue</div>';
  pauseEl.addEventListener('click', () => onResume());

  const endEl = make('div', overlay({ background: 'radial-gradient(circle at 50% 60%, rgba(255,170,80,0.16), rgba(11,10,20,0.88) 70%)', zIndex: '25' }));
  const endTitle = document.createElement('div');
  Object.assign(endTitle.style, { fontSize: 'clamp(2.2rem, 8vw, 5rem)', letterSpacing: '0.12em' });
  endTitle.textContent = 'Ember Home';
  const endLine = document.createElement('div');
  Object.assign(endLine.style, { marginTop: '1.2em', fontStyle: 'italic', fontSize: 'clamp(1rem, 2.6vw, 1.5rem)', opacity: '0.9', padding: '0 8vw' });
  endLine.textContent = 'the light was never only yours. pass it on.';
  const endCount = document.createElement('div');
  Object.assign(endCount.style, { marginTop: '1.6em', fontFamily: SANS, fontSize: '0.78rem', letterSpacing: '0.22em', textTransform: 'uppercase', opacity: '0.6' });
  const endBtn = document.createElement('button');
  endBtn.textContent = 'carry it again';
  Object.assign(endBtn.style, {
    marginTop: '2.4em', background: 'transparent', color: CREAM, border: '1px solid rgba(255,230,184,0.45)', borderRadius: '999px',
    padding: '12px 26px', fontFamily: SANS, fontSize: '0.78rem', letterSpacing: '0.22em', textTransform: 'uppercase', cursor: 'pointer', touchAction: 'manipulation',
  });
  endBtn.addEventListener('click', () => onRestart());
  endEl.append(endTitle, endLine, endCount, endBtn);

  const starRow = make('div', {
    position: 'fixed', top: 'calc(18px + env(safe-area-inset-top))', left: '0', right: '0', display: 'flex', flexDirection: 'column', alignItems: 'center',
    gap: '6px', opacity: '0', transition: 'opacity 2s ease', pointerEvents: 'none', zIndex: '15',
  });
  const starLabel = document.createElement('div');
  Object.assign(starLabel.style, { fontFamily: SANS, fontSize: '0.62rem', letterSpacing: '0.28em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.6)' });
  starLabel.textContent = 'her lullaby';
  const starDots = document.createElement('div');
  Object.assign(starDots.style, { display: 'flex', gap: 'clamp(6px, 1.4vw, 12px)' });
  const dots = [];
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('div');
    Object.assign(d.style, {
      width: 'clamp(7px, 1.2vw, 10px)', height: 'clamp(7px, 1.2vw, 10px)', borderRadius: '50%', background: 'rgba(255,230,184,0.18)',
      transition: 'background 1.2s ease, box-shadow 1.2s ease, transform 0.8s ease',
    });
    dots.push(d);
    starDots.appendChild(d);
  }
  const xpTrack = document.createElement('div');
  Object.assign(xpTrack.style, { width: 'clamp(120px, 22vw, 220px)', height: '3px', borderRadius: '2px', background: 'rgba(255,230,184,0.15)', overflow: 'hidden', marginTop: '2px' });
  const xpFill = document.createElement('div');
  Object.assign(xpFill.style, { width: '0%', height: '100%', background: 'linear-gradient(90deg,#ffb04a,#ffe6b8)', transition: 'width 0.6s ease' });
  xpTrack.appendChild(xpFill);
  const xpName = document.createElement('div');
  Object.assign(xpName.style, { fontFamily: SANS, fontSize: '0.58rem', letterSpacing: '0.26em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.55)' });
  xpName.textContent = 'ember';
  starRow.append(starLabel, starDots, xpTrack, xpName);

  const legend = make('div', {
    position: 'fixed', left: 'calc(14px + env(safe-area-inset-left))', top: 'calc(18px + env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', gap: '5px',
    fontFamily: SANS, fontSize: '0.6rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(255,230,184,0.7)',
    opacity: '0', transition: 'opacity 2s ease', pointerEvents: 'none', zIndex: '15',
  });
  const legendRows = {};
  const banner = make('div', {
    position: 'fixed', left: '0', right: '0', top: '22vh', textAlign: 'center', fontFamily: SERIF, fontStyle: 'italic', color: CREAM,
    fontSize: 'clamp(1.4rem, 4.5vw, 2.6rem)', letterSpacing: '0.14em', opacity: '0', transition: 'opacity 1.2s ease, transform 2.4s ease',
    transform: 'translateY(8px)', pointerEvents: 'none', textShadow: '0 0 24px rgba(255,170,80,0.8)', zIndex: '16',
  });
  const fav = make('div', {
    position: 'fixed', left: '0', right: '0', top: '34vh', textAlign: 'center', fontFamily: SANS, fontSize: '0.7rem', letterSpacing: '0.3em',
    textTransform: 'uppercase', color: CREAM, opacity: '0', transition: 'opacity 0.5s ease', pointerEvents: 'none', zIndex: '16',
  });
  let bannerTimer = 0;
  let favTimer = 0;
  starRow.setAttribute('aria-label', 'Twelve notes of her lullaby');

  let whisperTimer = 0;
  let hintTimer = 0;

  return {
    showLegend() {
      legend.style.opacity = '1';
    },
    setFavourite(key, LIGHT) {
      legend.innerHTML = '';
      for (const [k, v] of Object.entries(LIGHT)) {
        const row = document.createElement('div');
        const hex = '#' + v.col.toString(16).padStart(6, '0');
        row.innerHTML = '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:9px;background:' + hex + ';box-shadow:0 0 8px ' + hex + '"></span>' + v.name + (k === key ? ' &#9733;' : '');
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
      muteBtn.style.opacity = '1';
      muteBtn.style.pointerEvents = 'auto';
    },
    setMuted(m) {
      muteBtn.textContent = m ? 'sound off' : 'sound on';
      muteBtn.setAttribute('aria-pressed', String(m));
    },
    setPaused(p) {
      pauseEl.style.opacity = p ? '1' : '0';
      pauseEl.style.pointerEvents = p ? 'auto' : 'none';
    },
    showEnd(count, stars, level, name) {
      endCount.textContent = (count === 1 ? 'you carried 1 light home' : 'you carried ' + count + ' lights home') + ' · ' + stars + ' of twelve notes by your own hand · the world became: ' + name;
      legend.style.opacity = '0';
      starRow.style.opacity = '0';
      endEl.style.opacity = '1';
      endEl.style.pointerEvents = 'auto';
      muteBtn.style.opacity = '0';
    },
  };
}
