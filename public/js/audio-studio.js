(function () {
  let audioCtx = null;
  let masterGain = null;
  const activeNodes = {}; // soundId -> { stop: fn }

  function ensureAudioContext() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      const vol = Number(document.getElementById('sound-master-vol').value || 45) / 100;
      masterGain.gain.value = vol;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function createNoiseBuffer(ctx, type) {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'brown') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        } else {
          // Pink noise approximation
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        }
      }
    }
    return buffer;
  }

  function startSound(soundId) {
    const ctx = ensureAudioContext();
    const soundGain = ctx.createGain();
    soundGain.gain.value = 0.001;
    soundGain.gain.exponentialRampToValueAtTime(0.45, ctx.currentTime + 0.4);
    soundGain.connect(masterGain);

    const disposables = [];

    if (soundId === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1100;
      bandpass.Q.value = 0.55;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3400;

      src.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(soundGain);
      src.start();
      disposables.push(() => { src.stop(); src.disconnect(); });
    } else if (soundId === 'brownnoise') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'brown');
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 480;

      src.connect(lowpass);
      lowpass.connect(soundGain);
      src.start();
      disposables.push(() => { src.stop(); src.disconnect(); });
    } else if (soundId === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.8;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      src.connect(filter);
      filter.connect(soundGain);
      src.start();
      lfo.start();
      disposables.push(() => { src.stop(); lfo.stop(); });
    } else if (soundId === 'gamma40' || soundId === 'alpha10') {
      const baseFreq = soundId === 'gamma40' ? 200 : 210;
      const beatHz = soundId === 'gamma40' ? 40 : 10;

      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      const toneGain = ctx.createGain();
      toneGain.gain.value = 0.25;

      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = baseFreq;
      oscR.frequency.value = baseFreq + beatHz;
      panL.pan.value = -0.8;
      panR.pan.value = 0.8;

      oscL.connect(panL);
      oscR.connect(panR);
      panL.connect(toneGain);
      panR.connect(toneGain);
      toneGain.connect(soundGain);

      oscL.start();
      oscR.start();
      disposables.push(() => { oscL.stop(); oscR.stop(); });
    } else if (soundId === 'harmonic432') {
      const freqs = [216, 324, 432];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      filter.connect(soundGain);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        g.gain.value = idx === 0 ? 0.22 : 0.08;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        disposables.push(() => osc.stop());
      });
    }

    activeNodes[soundId] = {
      stop() {
        try {
          soundGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
          setTimeout(() => {
            disposables.forEach((fn) => {
              try { fn(); } catch (_) {}
            });
            soundGain.disconnect();
          }, 220);
        } catch (_) {}
      }
    };
  }

  function stopSound(soundId) {
    if (activeNodes[soundId]) {
      activeNodes[soundId].stop();
      delete activeNodes[soundId];
    }
  }

  function stopAllSounds() {
    Object.keys(activeNodes).forEach(stopSound);
    document.querySelectorAll('.sound-tile').forEach((tile) => tile.classList.remove('playing'));
  }

  // ---------- YouTube URL Parser & Player ----------
  function parseYouTubeUrl(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;

    // Allow raw 11-char video ID directly
    if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
      return { videoId: trimmed, listId: null };
    }

    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : 'https://' + trimmed);
      const host = url.hostname.replace(/^www\./, '');
      const listId = url.searchParams.get('list');
      let videoId = null;

      if (host === 'youtu.be') {
        videoId = url.pathname.slice(1).split('/')[0];
      } else if (host.endsWith('youtube.com')) {
        if (url.pathname === '/watch') {
          videoId = url.searchParams.get('v');
        } else if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/') || url.pathname.startsWith('/live/')) {
          videoId = url.pathname.split('/')[2];
        }
      }

      if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return { videoId, listId };
      }
      if (listId) {
        return { videoId: null, listId };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function applyYouTubeModeVisual() {
    const mode = document.querySelector('input[name="yt-mode"]:checked')?.value || 'bg-music';
    const frameWrap = document.getElementById('yt-frame-wrap');
    const statusText = document.getElementById('yt-status-text');
    if (mode === 'bg-music') {
      frameWrap.classList.add('audio-compact');
      statusText.textContent = 'Playing as calm background audio';
    } else {
      frameWrap.classList.remove('audio-compact');
      statusText.textContent = 'Study Video ready (click Fullscreen anytime)';
    }
  }

  function init() {
    // Media Tabs
    document.querySelectorAll('.media-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.media-tab').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.media-pane').forEach((p) => p.classList.remove('active'));
        tab.classList.add('active');
        const target = document.getElementById('pane-' + tab.dataset.mediaTab);
        if (target) target.classList.add('active');
      });
    });

    // Sound Tiles
    document.querySelectorAll('.sound-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const id = tile.dataset.sound;
        if (activeNodes[id]) {
          stopSound(id);
          tile.classList.remove('playing');
        } else {
          startSound(id);
          tile.classList.add('playing');
        }
      });
    });

    document.getElementById('sound-master-vol').addEventListener('input', (e) => {
      if (masterGain && audioCtx) {
        masterGain.gain.setTargetAtTime(Number(e.target.value) / 100, audioCtx.currentTime, 0.05);
      }
    });

    document.getElementById('btn-stop-all-sounds').addEventListener('click', stopAllSounds);

    // YouTube Form
    const ytForm = document.getElementById('yt-form');
    const ytInput = document.getElementById('yt-url-input');
    const ytShell = document.getElementById('yt-player-shell');
    const ytIframe = document.getElementById('yt-iframe');
    const ytFrameWrap = document.getElementById('yt-frame-wrap');

    ytForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseYouTubeUrl(ytInput.value);
      if (!parsed) {
        document.getElementById('yt-status-text').textContent = 'Please paste a valid YouTube video or music link.';
        ytShell.classList.remove('hidden');
        return;
      }

      let embedUrl = '';
      if (parsed.videoId) {
        embedUrl = `https://www.youtube.com/embed/${parsed.videoId}?autoplay=1&rel=0&modestbranding=1`;
        if (parsed.listId) embedUrl += `&list=${encodeURIComponent(parsed.listId)}`;
      } else if (parsed.listId) {
        embedUrl = `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(parsed.listId)}&autoplay=1`;
      }

      ytIframe.src = embedUrl;
      ytShell.classList.remove('hidden');
      applyYouTubeModeVisual();
    });

    document.querySelectorAll('input[name="yt-mode"]').forEach((radio) => {
      radio.addEventListener('change', applyYouTubeModeVisual);
    });

    document.getElementById('btn-yt-fullscreen').addEventListener('click', () => {
      // Switch out of compact bar so video shows full 16:9 when entering fullscreen
      const videoRadio = document.querySelector('input[name="yt-mode"][value="study-video"]');
      if (videoRadio) {
        videoRadio.checked = true;
        applyYouTubeModeVisual();
      }
      if (ytFrameWrap.requestFullscreen) {
        ytFrameWrap.requestFullscreen().catch(() => {});
      } else if (ytIframe.requestFullscreen) {
        ytIframe.requestFullscreen().catch(() => {});
      }
    });

    document.getElementById('btn-yt-clear').addEventListener('click', () => {
      ytIframe.src = '';
      ytShell.classList.add('hidden');
      ytInput.value = '';
    });

    initSpotify();
  }

  // ---------- Spotify Embed, Saved Playlists & Spotify Connect (OAuth PKCE) ----------
  let currentSpotifyItem = null;

  function parseSpotifyUrl(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;

    const uriMatch = trimmed.match(/^spotify:(track|playlist|album|episode|show|artist):([A-Za-z0-9]+)$/i);
    if (uriMatch) {
      const type = uriMatch[1].toLowerCase();
      const id = uriMatch[2];
      return {
        type,
        id,
        uri: `spotify:${type}:${id}`,
        embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator`
      };
    }

    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : 'https://' + trimmed);
      const host = url.hostname.replace(/^www\./, '');
      if (!host.endsWith('spotify.com')) return null;

      const segments = url.pathname.split('/').filter(Boolean).filter((s) => !/^intl-[a-z-]+$/i.test(s));
      const allowed = ['track', 'playlist', 'album', 'episode', 'show', 'artist'];
      if (segments.length >= 2 && allowed.includes(segments[0].toLowerCase()) && /^[A-Za-z0-9]+$/.test(segments[1])) {
        const type = segments[0].toLowerCase();
        const id = segments[1];
        return {
          type,
          id,
          uri: `spotify:${type}:${id}`,
          embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator`
        };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function loadSpotifyItem(parsed, displayLabel) {
    const shell = document.getElementById('spotify-player-shell');
    const iframe = document.getElementById('spotify-iframe');
    const statusText = document.getElementById('spotify-status-text');
    if (!parsed) {
      statusText.textContent = 'Paste a valid Spotify track, playlist, album, or podcast link.';
      shell.classList.remove('hidden');
      return;
    }
    currentSpotifyItem = { ...parsed, label: displayLabel || (parsed.type.toUpperCase() + ' • ' + parsed.id.slice(0, 8)) };
    iframe.style.height = (parsed.type === 'track' || parsed.type === 'episode') ? '152px' : '232px';
    iframe.src = parsed.embedUrl;
    statusText.textContent = currentSpotifyItem.label;
    shell.classList.remove('hidden');
  }

  function renderSavedSpotifyPlaylists() {
    const container = document.getElementById('spotify-saved-list');
    if (!container) return;
    const user = window.StudyAccount && window.StudyAccount.getCurrentUser();
    if (!user || !Array.isArray(user.savedPlaylists) || user.savedPlaylists.length === 0) {
      container.innerHTML = user
        ? '<span class="spotify-empty-note">No saved Spotify tracks yet. Load any link and click Save.</span>'
        : '<span class="spotify-empty-note">Sign in to save your favorite Spotify study playlists.</span>';
      return;
    }
    container.innerHTML = '';
    user.savedPlaylists.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        document.getElementById('spotify-url-input').value = item.url || item.uri;
        loadSpotifyItem(parseSpotifyUrl(item.url || item.uri), item.label);
      });
      container.appendChild(btn);
    });
  }

  // PKCE helpers for optional real Spotify Account Connect
  function randomString(len) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const arr = new Uint8Array(len);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    return Array.from(arr, (x) => chars[x % chars.length]).join('');
  }

  async function pkceChallenge(verifier) {
    const data = new TextEncoder().encode(verifier);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function getSpotifyToken() {
    const token = localStorage.getItem('studyflow_spotify_token');
    const exp = Number(localStorage.getItem('studyflow_spotify_expires') || 0);
    if (!token || Date.now() > exp) return null;
    return token;
  }

  async function spotifyApi(path, method, body) {
    const token = getSpotifyToken();
    if (!token) throw new Error('Spotify session expired. Click Connect Spotify again.');
    const res = await fetch('https://api.spotify.com/v1' + path, {
      method: method || 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (res.status === 204) return null;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((json.error && json.error.message) || ('Spotify status ' + res.status));
    }
    return json;
  }

  async function handleSpotifyOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const savedState = localStorage.getItem('studyflow_spotify_state');
    const verifier = localStorage.getItem('studyflow_spotify_verifier');
    const clientId = localStorage.getItem('studyflow_spotify_client_id');

    if (!code || !state || state !== savedState || !verifier || !clientId) return;

    try {
      const redirectUri = window.location.origin + window.location.pathname;
      const body = new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier
      });
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      });
      const data = await res.json();
      if (data.access_token) {
        localStorage.setItem('studyflow_spotify_token', data.access_token);
        localStorage.setItem('studyflow_spotify_expires', String(Date.now() + (data.expires_in || 3600) * 1000));
      }
    } catch (_) {
      // Ignore failed exchange cleanly
    } finally {
      localStorage.removeItem('studyflow_spotify_state');
      localStorage.removeItem('studyflow_spotify_verifier');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  async function refreshSpotifyConnectUI() {
    const statusEl = document.getElementById('spotify-connect-status');
    const controlsEl = document.getElementById('spotify-connect-controls');
    const libraryEl = document.getElementById('spotify-user-playlists');
    const connectBtn = document.getElementById('btn-spotify-oauth');
    const disconnectBtn = document.getElementById('btn-spotify-disconnect');
    if (!statusEl) return;

    const token = getSpotifyToken();
    if (!token) {
      statusEl.textContent = 'Not connected. Paste any Spotify link above, or connect your Spotify account below.';
      controlsEl.classList.add('hidden');
      libraryEl.innerHTML = '';
      connectBtn.classList.remove('hidden');
      disconnectBtn.classList.add('hidden');
      return;
    }

    try {
      const me = await spotifyApi('/me');
      statusEl.textContent = 'Connected to Spotify as ' + (me.display_name || me.id);
      controlsEl.classList.remove('hidden');
      connectBtn.classList.add('hidden');
      disconnectBtn.classList.remove('hidden');

      const playlists = await spotifyApi('/me/playlists?limit=8');
      libraryEl.innerHTML = '';
      (playlists.items || []).forEach((pl) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'quick-chip';
        chip.textContent = pl.name;
        chip.addEventListener('click', () => {
          loadSpotifyItem({
            type: 'playlist',
            id: pl.id,
            uri: pl.uri,
            embedUrl: `https://open.spotify.com/embed/playlist/${pl.id}?utm_source=generator`
          }, pl.name);
        });
        libraryEl.appendChild(chip);
      });
    } catch (err) {
      statusEl.textContent = err.message;
      controlsEl.classList.add('hidden');
    }
  }

  async function initSpotify() {
    await handleSpotifyOAuthCallback();

    const spotifyForm = document.getElementById('spotify-form');
    const spotifyInput = document.getElementById('spotify-url-input');
    const clientInput = document.getElementById('spotify-client-id');
    if (clientInput) {
      clientInput.value = localStorage.getItem('studyflow_spotify_client_id') || '';
    }

    spotifyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const parsed = parseSpotifyUrl(spotifyInput.value);
      loadSpotifyItem(parsed);
    });

    document.getElementById('btn-spotify-save').addEventListener('click', () => {
      const user = window.StudyAccount && window.StudyAccount.getCurrentUser();
      if (!user) {
        window.StudyAccount.openAuthModal('Sign in first to save Spotify study playlists to your profile.');
        return;
      }
      if (!currentSpotifyItem) return;
      const existing = Array.isArray(user.savedPlaylists) ? user.savedPlaylists : [];
      if (!existing.some((x) => x.id === currentSpotifyItem.id && x.type === currentSpotifyItem.type)) {
        const next = [
          {
            label: currentSpotifyItem.label,
            type: currentSpotifyItem.type,
            id: currentSpotifyItem.id,
            url: currentSpotifyItem.uri
          },
          ...existing
        ].slice(0, 10);
        window.StudyAccount.updateCurrentUserData({ savedPlaylists: next });
        renderSavedSpotifyPlaylists();
      }
    });

    document.getElementById('btn-spotify-clear').addEventListener('click', () => {
      document.getElementById('spotify-iframe').src = '';
      document.getElementById('spotify-player-shell').classList.add('hidden');
      spotifyInput.value = '';
      currentSpotifyItem = null;
    });

    document.getElementById('btn-spotify-oauth').addEventListener('click', async () => {
      const user = window.StudyAccount && window.StudyAccount.getCurrentUser();
      if (!user) {
        window.StudyAccount.openAuthModal('Sign in to your StudyFlow profile first to connect your Spotify account.');
        return;
      }
      const clientId = (clientInput.value || '').trim();
      const statusEl = document.getElementById('spotify-connect-status');
      if (!clientId) {
        statusEl.textContent = 'Enter your Spotify App Client ID (from developer.spotify.com/dashboard) with Redirect URI: ' + window.location.origin + '/';
        return;
      }
      if (!window.crypto || !window.crypto.subtle) {
        statusEl.textContent = 'Spotify OAuth requires http://localhost or https://.';
        return;
      }
      localStorage.setItem('studyflow_spotify_client_id', clientId);
      const state = randomString(16);
      const verifier = randomString(64);
      const challenge = await pkceChallenge(verifier);
      localStorage.setItem('studyflow_spotify_state', state);
      localStorage.setItem('studyflow_spotify_verifier', verifier);

      const authUrl = new URL('https://accounts.spotify.com/authorize');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('redirect_uri', window.location.origin + window.location.pathname);
      authUrl.searchParams.set('scope', 'user-read-private user-read-playback-state user-modify-playback-state playlist-read-private');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('code_challenge', challenge);
      window.location.href = authUrl.toString();
    });

    document.getElementById('btn-spotify-disconnect').addEventListener('click', () => {
      localStorage.removeItem('studyflow_spotify_token');
      localStorage.removeItem('studyflow_spotify_expires');
      refreshSpotifyConnectUI();
    });

    document.querySelectorAll('[data-spotify-cmd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cmd = btn.dataset.spotifyCmd;
        const statusEl = document.getElementById('spotify-connect-status');
        try {
          if (cmd === 'play') await spotifyApi('/me/player/play', 'PUT');
          if (cmd === 'pause') await spotifyApi('/me/player/pause', 'PUT');
          if (cmd === 'next') await spotifyApi('/me/player/next', 'POST');
          if (cmd === 'prev') await spotifyApi('/me/player/previous', 'POST');
        } catch (err) {
          statusEl.textContent = err.message + ' (Make sure Spotify is open on a device; Spotify Connect control requires Spotify Premium.)';
        }
      });
    });

    document.addEventListener('studyflow:auth-changed', renderSavedSpotifyPlaylists);
    renderSavedSpotifyPlaylists();
    refreshSpotifyConnectUI();
  }

  window.StudyAudioStudio = { init, parseYouTubeUrl, parseSpotifyUrl };
})();
