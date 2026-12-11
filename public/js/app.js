(function () {
  let currentImageAttachment = null;

  function updateLevelUI(levelId) {
    const level = window.STUDY_LEVELS[levelId] || window.STUDY_LEVELS['10th-board'];
    document.getElementById('level-hint').innerHTML = level.hint;

    const chipsEl = document.getElementById('quick-chips');
    chipsEl.innerHTML = '';
    level.chips.forEach((text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip';
      btn.textContent = text;
      btn.addEventListener('click', () => {
        document.getElementById('problem-input').value = text;
        document.getElementById('problem-input').focus();
      });
      chipsEl.appendChild(btn);
    });

    localStorage.setItem('studyflow_level', levelId);
  }

  function updateAiStatusDot() {
    const key = (localStorage.getItem('studyflow_gemini_key') || '').trim();
    const dot = document.getElementById('ai-status-dot');
    dot.classList.toggle('connected', Boolean(key));
  }

  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function appendUserBubble(text, attachment) {
    const emptyState = document.getElementById('empty-state');
    if (emptyState) emptyState.classList.add('hidden');

    const feed = document.getElementById('solution-feed');
    const card = document.createElement('div');
    card.className = 'msg-card msg-user';
    if (attachment && attachment.isPdf) {
      const pdfPill = document.createElement('div');
      pdfPill.className = 'msg-user-pdf';
      const badge = document.createElement('span');
      badge.className = 'pdf-badge';
      badge.textContent = 'PDF';
      const label = document.createElement('span');
      label.textContent = attachment.fileName || 'Study Document.pdf';
      pdfPill.appendChild(badge);
      pdfPill.appendChild(label);
      card.appendChild(pdfPill);
    } else if (attachment && attachment.dataUrl) {
      const img = document.createElement('img');
      img.src = attachment.dataUrl;
      img.className = 'msg-user-img';
      img.alt = 'Attached study question';
      card.appendChild(img);
    }
    const p = document.createElement('div');
    p.textContent = text || (attachment && attachment.isPdf ? 'Summarize or solve the attached PDF' : 'Solve the attached image question');
    card.appendChild(p);
    feed.appendChild(card);
    feed.scrollTop = feed.scrollHeight;
  }

  function appendAiBubble(markdownText, sourceLabel) {
    const feed = document.getElementById('solution-feed');
    const card = document.createElement('div');
    card.className = 'msg-card msg-ai';

    const meta = document.createElement('div');
    meta.className = 'msg-ai-meta';

    const sourceSpan = document.createElement('span');
    sourceSpan.textContent = sourceLabel;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'copy-answer-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(markdownText).then(() => {
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1400);
      }).catch(() => {});
    });

    meta.appendChild(sourceSpan);
    meta.appendChild(copyBtn);

    const body = document.createElement('div');
    body.className = 'msg-ai-body';
    body.innerHTML = window.StudyAISolver.markdownToHtml(markdownText);

    card.appendChild(meta);
    card.appendChild(body);
    feed.appendChild(card);
    feed.scrollTop = feed.scrollHeight;
  }

  function setZenMode(enabled) {
    document.body.classList.toggle('zen-mode', enabled);
    document.getElementById('btn-zen-mode').setAttribute('aria-pressed', String(enabled));
    document.getElementById('floating-timer-pill').classList.toggle('hidden', !enabled);
  }

  async function handleSolveSubmit(e) {
    e.preventDefault();
    const inputEl = document.getElementById('problem-input');
    const prompt = inputEl.value.trim();
    if (!prompt && !currentImageAttachment) return;

    const levelId = document.getElementById('student-level').value;
    const answerStyle = document.getElementById('answer-style').value;
    const solveBtn = document.getElementById('btn-solve');

    const attachPayload = currentImageAttachment ? { ...currentImageAttachment } : null;

    appendUserBubble(prompt, attachPayload);
    inputEl.value = '';
    clearImageAttachment();

    solveBtn.disabled = true;
    solveBtn.querySelector('span').textContent = 'Solving...';

    const feed = document.getElementById('solution-feed');
    const loadingCard = document.createElement('div');
    loadingCard.className = 'msg-card msg-ai';
    loadingCard.textContent = 'Thinking through the steps...';
    feed.appendChild(loadingCard);
    feed.scrollTop = feed.scrollHeight;

    try {
      const result = await window.StudyAISolver.solve({
        prompt,
        levelId,
        answerStyle,
        imageAttachment: attachPayload
      });
      loadingCard.remove();
      appendAiBubble(result.text, result.source);
    } catch (err) {
      loadingCard.remove();
      appendAiBubble('Unable to solve right now: ' + err.message, 'Notice');
    } finally {
      solveBtn.disabled = false;
      solveBtn.querySelector('span').textContent = 'Get Solution';
    }
  }

  function clearImageAttachment() {
    currentImageAttachment = null;
    document.getElementById('attachment-preview').classList.add('hidden');
    document.getElementById('question-image-input').value = '';
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.StudyAccount.init();
    window.StudyTimer.init();
    window.StudyAudioStudio.init();
    window.StudyBackgrounds.init();

    const levelSelect = document.getElementById('student-level');
    const savedLevel = localStorage.getItem('studyflow_level');
    if (savedLevel && window.STUDY_LEVELS[savedLevel]) {
      levelSelect.value = savedLevel;
    }
    updateLevelUI(levelSelect.value);
    levelSelect.addEventListener('change', () => updateLevelUI(levelSelect.value));

    // Solver Form
    document.getElementById('solver-form').addEventListener('submit', handleSolveSubmit);
    document.getElementById('problem-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        document.getElementById('solver-form').requestSubmit();
      }
    });

    document.getElementById('btn-clear-chat').addEventListener('click', () => {
      const feed = document.getElementById('solution-feed');
      const empty = document.getElementById('empty-state');
      feed.innerHTML = '';
      if (empty) {
        empty.classList.remove('hidden');
        feed.appendChild(empty);
      }
    });

    // Photo or PDF question attachment
    document.getElementById('question-image-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const maxBytes = 15 * 1024 * 1024;
      if (file.size > maxBytes) {
        appendAiBubble('This file is larger than 15 MB. Please upload a smaller PDF or image (or split the PDF into fewer pages).', 'File Size Notice');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const commaIdx = dataUrl.indexOf(',');
        currentImageAttachment = {
          dataUrl,
          isPdf,
          fileName: file.name,
          mimeType: isPdf ? 'application/pdf' : (file.type || 'image/png'),
          base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : ''
        };
        const thumbEl = document.getElementById('attachment-thumb');
        const pdfBadge = document.getElementById('attachment-pdf-badge');
        if (isPdf) {
          thumbEl.classList.add('hidden');
          pdfBadge.classList.remove('hidden');
        } else {
          thumbEl.src = dataUrl;
          thumbEl.classList.remove('hidden');
          pdfBadge.classList.add('hidden');
        }
        document.getElementById('attachment-name').textContent = file.name;
        document.getElementById('attachment-preview').classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });
    document.getElementById('btn-remove-attachment').addEventListener('click', clearImageAttachment);

    // Mobile Bottom Navigation
    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.mobileTab || 'solver';
        document.body.dataset.mobileView = view;
        document.querySelectorAll('.mobile-nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // Zen Mode
    document.getElementById('btn-zen-mode').addEventListener('click', () => {
      setZenMode(!document.body.classList.contains('zen-mode'));
    });
    document.getElementById('btn-exit-zen').addEventListener('click', () => setZenMode(false));

    // Modals
    document.getElementById('btn-open-bg').addEventListener('click', () => openModal('bg-modal'));
    document.getElementById('btn-open-settings').addEventListener('click', () => {
      document.getElementById('gemini-api-key').value = localStorage.getItem('studyflow_gemini_key') || '';
      document.getElementById('gemini-model').value = window.StudyAISolver.getActiveModel();
      openModal('settings-modal');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });

    document.getElementById('btn-toggle-key-vis').addEventListener('click', (e) => {
      const input = document.getElementById('gemini-api-key');
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      e.currentTarget.textContent = showing ? 'Show' : 'Hide';
    });

    document.getElementById('btn-test-key').addEventListener('click', async () => {
      const fb = document.getElementById('key-test-feedback');
      const raw = document.getElementById('gemini-api-key').value;
      fb.className = 'key-test-feedback';
      fb.textContent = 'Testing connection...';
      fb.classList.remove('hidden');
      const res = await window.StudyAISolver.testApiKey(raw);
      fb.className = 'key-test-feedback ' + (res.ok ? 'ok' : 'err');
      fb.textContent = res.message;
    });

    document.getElementById('btn-save-settings').addEventListener('click', () => {
      const key = window.StudyAISolver.cleanApiKey(document.getElementById('gemini-api-key').value);
      const model = document.getElementById('gemini-model').value;
      if (key) {
        localStorage.setItem('studyflow_gemini_key', key);
      } else {
        localStorage.removeItem('studyflow_gemini_key');
      }
      localStorage.setItem('studyflow_gemini_model', model);
      updateAiStatusDot();
      closeModal('settings-modal');
    });

    document.getElementById('btn-clear-key').addEventListener('click', () => {
      localStorage.removeItem('studyflow_gemini_key');
      document.getElementById('gemini-api-key').value = '';
      document.getElementById('key-test-feedback').classList.add('hidden');
      updateAiStatusDot();
    });

    updateAiStatusDot();
  });
})();
