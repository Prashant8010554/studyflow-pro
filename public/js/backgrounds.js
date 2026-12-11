(function () {
  const PRESETS = ['paper', 'sage', 'sky', 'library', 'rainy', 'sunset'];

  function applyPreset(presetName) {
    PRESETS.forEach((p) => document.body.classList.remove('bg-preset-' + p));
    const bgLayer = document.getElementById('bg-layer');
    bgLayer.style.background = '';
    bgLayer.style.backgroundImage = '';
    document.body.classList.add('bg-preset-' + presetName);

    document.querySelectorAll('.bg-swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bg === presetName);
    });
    localStorage.setItem('studyflow_bg_type', 'preset');
    localStorage.setItem('studyflow_bg_value', presetName);
  }

  function applyCustomImage(src) {
    PRESETS.forEach((p) => document.body.classList.remove('bg-preset-' + p));
    const bgLayer = document.getElementById('bg-layer');
    bgLayer.style.background = '';
    bgLayer.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
    bgLayer.style.backgroundSize = 'cover';
    bgLayer.style.backgroundPosition = 'center';
    document.querySelectorAll('.bg-swatch').forEach((btn) => btn.classList.remove('active'));
    try {
      localStorage.setItem('studyflow_bg_type', 'custom');
      localStorage.setItem('studyflow_bg_value', src);
    } catch (_) {
      // Ignore quota errors for large uploaded images
    }
  }

  function applyVeilAndBlur(veilPct, blurPx) {
    const opacity = (Number(veilPct) / 100).toFixed(2);
    document.documentElement.style.setProperty('--bg-veil-opacity', opacity);
    document.documentElement.style.setProperty('--bg-blur', blurPx + 'px');
    localStorage.setItem('studyflow_bg_veil', String(veilPct));
    localStorage.setItem('studyflow_bg_blur', String(blurPx));
  }

  function init() {
    document.querySelectorAll('.bg-swatch').forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.bg));
    });

    document.getElementById('custom-bg-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          applyCustomImage(reader.result);
        }
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('btn-apply-bg-url').addEventListener('click', () => {
      const url = (document.getElementById('custom-bg-url').value || '').trim();
      if (url) applyCustomImage(url);
    });

    const veilRange = document.getElementById('bg-veil-range');
    const blurRange = document.getElementById('bg-blur-range');

    const updateSliders = () => applyVeilAndBlur(veilRange.value, blurRange.value);
    veilRange.addEventListener('input', updateSliders);
    blurRange.addEventListener('input', updateSliders);

    // Restore saved settings (migrate old default 78/4 so presets & custom images show vividly)
    let savedVeil = localStorage.getItem('studyflow_bg_veil');
    let savedBlur = localStorage.getItem('studyflow_bg_blur');
    if (!savedVeil || savedVeil === '78') savedVeil = '20';
    if (!savedBlur || savedBlur === '4') savedBlur = '0';
    veilRange.value = savedVeil;
    blurRange.value = savedBlur;
    applyVeilAndBlur(savedVeil, savedBlur);

    const savedType = localStorage.getItem('studyflow_bg_type');
    const savedVal = localStorage.getItem('studyflow_bg_value');
    if (savedType === 'custom' && savedVal) {
      applyCustomImage(savedVal);
    } else if (savedType === 'preset' && PRESETS.includes(savedVal)) {
      applyPreset(savedVal);
    } else {
      applyPreset('paper');
    }
  }

  window.StudyBackgrounds = { init };
})();
