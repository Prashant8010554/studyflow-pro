(function () {
  const ANALOG_CIRC = 2 * Math.PI * 84;
  const CHRONO_SUB_CIRC = 2 * Math.PI * 18;
  const HALO_CIRC = 2 * Math.PI * 82;

  let mode = 'countdown'; // 'countdown' | 'stopwatch'
  let totalSeconds = 25 * 60;
  let currentSeconds = 25 * 60;
  let running = false;
  let intervalId = null;
  let sessionsToday = Number(localStorage.getItem('studyflow_sessions_today') || 0);

  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.18;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.95);
      });
    } catch (_) {}
  }

  function buildDialTicks() {
    const analogTicks = document.getElementById('analog-ticks');
    if (analogTicks) {
      let html = '';
      for (let i = 0; i < 12; i++) {
        const angle = (i * 30) * Math.PI / 180;
        const x1 = 100 + Math.sin(angle) * 70;
        const y1 = 100 - Math.cos(angle) * 70;
        const x2 = 100 + Math.sin(angle) * 77;
        const y2 = 100 - Math.cos(angle) * 77;
        html += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#64748b" stroke-width="${i % 3 === 0 ? 2.4 : 1.3}" stroke-linecap="round"/>`;
      }
      analogTicks.innerHTML = html;
    }

    const chronoTicks = document.getElementById('chrono-ticks');
    if (chronoTicks) {
      let html = '';
      for (let i = 0; i < 60; i++) {
        const angle = (i * 6) * Math.PI / 180;
        const isMajor = i % 5 === 0;
        const rIn = isMajor ? 71 : 75;
        const x1 = 100 + Math.sin(angle) * rIn;
        const y1 = 100 - Math.cos(angle) * rIn;
        const x2 = 100 + Math.sin(angle) * 79;
        const y2 = 100 - Math.cos(angle) * 79;
        html += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isMajor ? '#1e293b' : '#94a3b8'}" stroke-width="${isMajor ? 2 : 1}"/>`;
      }
      chronoTicks.innerHTML = html;
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updateFlipUnit(unitId, nextVal) {
    const card = document.getElementById(unitId);
    if (!card) return;
    const prevVal = card.dataset.value;
    const topStatic = card.querySelector('.flip-top-static span');
    const bottomStatic = card.querySelector('.flip-bottom-static span');
    const leafTop = card.querySelector('.flip-leaf-top span');
    const leafBottom = card.querySelector('.flip-leaf-bottom span');

    if (prevVal === nextVal) return;

    if (!prevVal) {
      card.dataset.value = nextVal;
      topStatic.textContent = nextVal;
      bottomStatic.textContent = nextVal;
      leafTop.textContent = nextVal;
      leafBottom.textContent = nextVal;
      return;
    }

    // Set up 3D split-flap transition: old value folds down, revealing new value
    topStatic.textContent = nextVal;
    bottomStatic.textContent = prevVal;
    leafTop.textContent = prevVal;
    leafBottom.textContent = nextVal;

    card.classList.remove('is-flipping');
    void card.offsetWidth;
    card.classList.add('is-flipping');
    card.dataset.value = nextVal;

    if (card._flipTimeout) clearTimeout(card._flipTimeout);
    card._flipTimeout = setTimeout(() => {
      bottomStatic.textContent = nextVal;
      leafTop.textContent = nextVal;
      card.classList.remove('is-flipping');
    }, 460);
  }

  function renderAllDials() {
    const formatted = formatTime(currentSeconds);
    const mins = Math.floor(currentSeconds / 60);
    const secs = currentSeconds % 60;
    const progress = mode === 'countdown' && totalSeconds > 0
      ? currentSeconds / totalSeconds
      : ((currentSeconds % 60) / 60);

    // Readouts
    document.getElementById('analog-readout').textContent = formatted;
    document.getElementById('chrono-readout').textContent = formatted;
    document.getElementById('digital-readout').textContent = formatted;
    document.getElementById('halo-readout').textContent = formatted;
    updateFlipUnit('flip-unit-min', String(mins).padStart(2, '0'));
    updateFlipUnit('flip-unit-sec', String(secs).padStart(2, '0'));
    document.getElementById('floating-timer-text').textContent = formatted;
    const mobileNavTimer = document.getElementById('mobile-nav-timer');
    if (mobileNavTimer) mobileNavTimer.textContent = formatted;

    // Analog & Chronograph watch hands always sweep clockwise using elapsed time
    const elapsedSeconds = mode === 'countdown' ? Math.max(0, totalSeconds - currentSeconds) : currentSeconds;
    const elapsedMins = Math.floor(elapsedSeconds / 60);
    const elapsedSecs = elapsedSeconds % 60;
    const secAngle = elapsedSecs * 6;
    const minAngle = (elapsedMins % 60) * 6 + elapsedSecs * 0.1;
    const hourAngle = (elapsedMins / 60) * 30;
    document.getElementById('analog-second').setAttribute('transform', `rotate(${secAngle} 100 100)`);
    document.getElementById('analog-minute').setAttribute('transform', `rotate(${minAngle} 100 100)`);
    document.getElementById('analog-hour').setAttribute('transform', `rotate(${hourAngle} 100 100)`);

    // Analog progress ring
    const analogRing = document.getElementById('analog-progress-ring');
    analogRing.style.strokeDasharray = ANALOG_CIRC;
    analogRing.style.strokeDashoffset = ANALOG_CIRC * (1 - progress);

    // Chronograph sweep & subdial
    document.getElementById('chrono-hand').setAttribute('transform', `rotate(${secAngle} 100 100)`);
    const pct = mode === 'countdown' ? Math.round(progress * 100) : Math.floor(currentSeconds / 60);
    document.getElementById('chrono-pct').textContent = mode === 'countdown' ? pct + '%' : pct + 'm';
    const chronoRing = document.getElementById('chrono-sub-ring');
    chronoRing.style.strokeDasharray = CHRONO_SUB_CIRC;
    chronoRing.style.strokeDashoffset = CHRONO_SUB_CIRC * (1 - progress);

    // Digital bar
    document.getElementById('digital-bar').style.width = (progress * 100).toFixed(1) + '%';

    // Halo ring
    const haloRing = document.getElementById('halo-ring');
    haloRing.style.strokeDasharray = HALO_CIRC;
    haloRing.style.strokeDashoffset = HALO_CIRC * (1 - progress);

    // Phase label
    const phaseEl = document.getElementById('timer-phase-label');
    if (mode === 'stopwatch') {
      phaseEl.textContent = 'STOPWATCH MODE';
    } else if (totalSeconds <= 10 * 60) {
      phaseEl.textContent = 'SHORT BREAK';
    } else {
      phaseEl.textContent = 'FOCUS SESSION';
    }

    // Button text sync
    const label = running ? 'Pause' : 'Start';
    document.getElementById('btn-timer-toggle').textContent = label;
    document.getElementById('btn-floating-toggle').textContent = label;
    document.getElementById('session-count').textContent = sessionsToday + (sessionsToday === 1 ? ' session' : ' sessions');
  }

  function stopTimer() {
    running = false;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    renderAllDials();
  }

  function toggleTimer() {
    if (running) {
      stopTimer();
      return;
    }
    running = true;
    renderAllDials();
    intervalId = setInterval(() => {
      if (mode === 'countdown') {
        if (currentSeconds > 0) {
          currentSeconds -= 1;
          renderAllDials();
        } else {
          stopTimer();
          playGentleChime();
          if (totalSeconds >= 15 * 60) {
            sessionsToday += 1;
            localStorage.setItem('studyflow_sessions_today', String(sessionsToday));
          }
          document.getElementById('halo-sub').textContent = 'Session complete! Great work.';
          renderAllDials();
        }
      } else {
        currentSeconds += 1;
        renderAllDials();
      }
    }, 1000);
  }

  function resetTimer() {
    stopTimer();
    currentSeconds = mode === 'countdown' ? totalSeconds : 0;
    document.getElementById('halo-sub').textContent = 'Stay calm & steady';
    renderAllDials();
  }

  function setPreset(minutes, nextMode) {
    stopTimer();
    mode = nextMode;
    if (mode === 'countdown') {
      totalSeconds = Math.max(1, minutes) * 60;
      currentSeconds = totalSeconds;
    } else {
      totalSeconds = 0;
      currentSeconds = 0;
    }
    document.getElementById('halo-sub').textContent = 'Stay calm & steady';
    renderAllDials();
  }

  function init() {
    buildDialTicks();

    // Dial tabs
    document.querySelectorAll('.dial-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.dial-tab').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.watch-dial').forEach((d) => d.classList.remove('active'));
        tab.classList.add('active');
        const target = document.getElementById('dial-' + tab.dataset.dial);
        if (target) target.classList.add('active');
        localStorage.setItem('studyflow_dial', tab.dataset.dial);
      });
    });

    const savedDial = localStorage.getItem('studyflow_dial');
    if (savedDial) {
      const btn = document.querySelector(`.dial-tab[data-dial="${savedDial}"]`);
      if (btn) btn.click();
    }

    // Presets
    const customRow = document.getElementById('custom-timer-row');
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.preset-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        if (chip.dataset.mode === 'custom') {
          customRow.classList.remove('hidden');
        } else {
          customRow.classList.add('hidden');
          setPreset(Number(chip.dataset.minutes), chip.dataset.mode);
        }
      });
    });

    document.getElementById('btn-apply-custom-timer').addEventListener('click', () => {
      const mins = Number(document.getElementById('custom-minutes-input').value) || 30;
      setPreset(Math.min(240, Math.max(1, mins)), 'countdown');
      customRow.classList.add('hidden');
    });

    document.getElementById('btn-timer-toggle').addEventListener('click', toggleTimer);
    document.getElementById('btn-floating-toggle').addEventListener('click', toggleTimer);
    document.getElementById('btn-timer-reset').addEventListener('click', resetTimer);

    renderAllDials();
  }

  window.StudyTimer = { init };
})();
