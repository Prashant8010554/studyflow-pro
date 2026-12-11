(function () {
  const STYLE_PROMPTS = {
    'step-by-step': 'Break the answer into numbered, easy-to-follow steps ending with a clear Final Answer.',
    'quick': 'Give a crisp, direct answer first, followed by 2-3 bullet points explaining why.',
    'eli5': 'Explain as simply as possible using everyday analogies and zero unnecessary jargon.',
    'exam-tips': 'Focus on the exact formula, shortcut method, common mistakes to avoid, and exam-ready presentation.'
  };

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function prettifyLatex(expr) {
    return expr
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1) / ($2)')
      .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
      .replace(/\\times/g, '×')
      .replace(/\\cdot/g, '·')
      .replace(/\\pm/g, '±')
      .replace(/\\leq/g, '≤')
      .replace(/\\geq/g, '≥')
      .replace(/\\neq/g, '≠')
      .replace(/\\approx/g, '≈')
      .replace(/\\rightarrow|\\to/g, '→')
      .replace(/\^2/g, '²')
      .replace(/\^3/g, '³')
      .replace(/\\text\{([^}]+)\}/g, '$1')
      .trim();
  }

  function formatInline(text) {
    return text
      .replace(/\$\$([^$]+)\$\$/g, function (_, expr) {
        return '<div class="math-block">' + prettifyLatex(expr) + '</div>';
      })
      .replace(/\$([^$\n]+)\$/g, function (_, expr) {
        return '<span class="math-inline">' + prettifyLatex(expr) + '</span>';
      })
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  function markdownToHtml(md) {
    const escaped = escapeHtml(md || '');
    const blocks = [];
    let remaining = escaped.replace(/```([\w-]*)\n([\s\S]*?)```/g, function (_, lang, code) {
      const idx = blocks.length;
      blocks.push('<pre><code>' + code.trim() + '</code></pre>');
      return '@@CODE_BLOCK_' + idx + '@@';
    });

    const lines = remaining.split(/\r?\n/);
    const out = [];
    let listType = null;

    function closeList() {
      if (listType) {
        out.push('</' + listType + '>');
        listType = null;
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        closeList();
        continue;
      }
      const codeMatch = line.match(/^@@CODE_BLOCK_(\d+)@@$/);
      if (codeMatch) {
        closeList();
        out.push(blocks[Number(codeMatch[1])]);
        continue;
      }
      if (/^---+$/.test(line)) {
        closeList();
        out.push('<hr />');
      } else if (/^#{3,6}\s+/.test(line)) {
        closeList();
        out.push('<h4>' + formatInline(line.replace(/^#{3,6}\s+/, '')) + '</h4>');
      } else if (/^#{1,2}\s+/.test(line)) {
        closeList();
        out.push('<h3>' + formatInline(line.replace(/^#{1,2}\s+/, '')) + '</h3>');
      } else if (/^[-*]\s+/.test(line)) {
        if (listType !== 'ul') {
          closeList();
          listType = 'ul';
          out.push('<ul>');
        }
        out.push('<li>' + formatInline(line.replace(/^[-*]\s+/, '')) + '</li>');
      } else if (/^\d+\.\s+/.test(line)) {
        if (listType !== 'ol') {
          closeList();
          listType = 'ol';
          out.push('<ol>');
        }
        out.push('<li>' + formatInline(line.replace(/^\d+\.\s+/, '')) + '</li>');
      } else {
        closeList();
        out.push('<p>' + formatInline(line) + '</p>');
      }
    }
    closeList();
    return out.join('\n');
  }

  // Safe local math helpers for instant offline responses
  function trySolveQuadratic(text) {
    const cleaned = text.replace(/\s+/g, '').replace(/²/g, '^2').replace(/−/g, '-');
    const m = cleaned.match(/([+-]?\d*\.?\d*)x\^2([+-]\d*\.?\d*)x([+-]\d+\.?\d*)=0/i);
    if (!m) return null;
    const parseCoeff = (s, def) => {
      if (s === '' || s === '+') return def;
      if (s === '-') return -def;
      return Number(s);
    };
    const a = parseCoeff(m[1], 1);
    const b = parseCoeff(m[2], 1);
    const c = Number(m[3]);
    if (!a || Number.isNaN(b) || Number.isNaN(c)) return null;

    const disc = b * b - 4 * a * c;
    const lines = [
      '### Quadratic Equation Solution',
      '**Given:** `' + a + 'x^2 ' + (b >= 0 ? '+ ' + b : '- ' + Math.abs(b)) + 'x ' + (c >= 0 ? '+ ' + c : '- ' + Math.abs(c)) + ' = 0`',
      '1. **Identify coefficients:** `a = ' + a + '`, `b = ' + b + '`, `c = ' + c + '`',
      '2. **Calculate Discriminant (`D = b^2 - 4ac`):** `D = (' + b + ')^2 - 4(' + a + ')(' + c + ') = ' + disc + '`'
    ];

    if (disc > 0) {
      const sqrtD = Math.sqrt(disc);
      const x1 = ((-b + sqrtD) / (2 * a)).toFixed(4).replace(/\.?0+$/, '');
      const x2 = ((-b - sqrtD) / (2 * a)).toFixed(4).replace(/\.?0+$/, '');
      lines.push('3. **Apply Quadratic Formula:** `x = (-b ± √D) / (2a)`');
      lines.push('4. **Roots:** `x₁ = ' + x1 + '` and `x₂ = ' + x2 + '`');
      lines.push('**Final Answer:** `x = ' + x1 + ', ' + x2 + '`');
    } else if (disc === 0) {
      const x = (-b / (2 * a)).toFixed(4).replace(/\.?0+$/, '');
      lines.push('3. Since `D = 0`, there is one repeated real root: `x = -b / (2a) = ' + x + '`');
      lines.push('**Final Answer:** `x = ' + x + '`');
    } else {
      const real = (-b / (2 * a)).toFixed(4).replace(/\.?0+$/, '');
      const imag = (Math.sqrt(-disc) / (2 * a)).toFixed(4).replace(/\.?0+$/, '');
      lines.push('3. Since `D < 0`, the roots are complex conjugates:');
      lines.push('**Final Answer:** `x = ' + real + ' ± ' + imag + 'i`');
    }
    return lines.join('\n');
  }

  function trySolveLinear(text) {
    const cleaned = text.replace(/\s+/g, '').replace(/−/g, '-');
    const m = cleaned.match(/^.*?([+-]?\d*\.?\d*)x([+-]\d+\.?\d*)?=([+-]?\d+\.?\d*)$/i);
    if (!m || cleaned.includes('^2')) return null;
    const a = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
    const b = m[2] ? Number(m[2]) : 0;
    const rhs = Number(m[3]);
    if (!a || Number.isNaN(b) || Number.isNaN(rhs)) return null;
    const x = ((rhs - b) / a).toFixed(4).replace(/\.?0+$/, '');
    return [
      '### Linear Equation Solution',
      '1. **Start with:** `' + a + 'x ' + (b >= 0 ? '+ ' + b : '- ' + Math.abs(b)) + ' = ' + rhs + '`',
      '2. **Move constant to the other side:** `' + a + 'x = ' + (rhs - b) + '`',
      '3. **Divide by `' + a + '`:** `x = ' + (rhs - b) + ' / ' + a + '`',
      '**Final Answer:** `x = ' + x + '`'
    ].join('\n');
  }

  function tryEvaluateArithmetic(text) {
    const exprMatch = text.match(/([0-9]+(?:\.[0-9]+)?(?:\s*[+\-*/^]\s*[0-9]+(?:\.[0-9]+)?)+)/);
    if (!exprMatch) return null;
    const expr = exprMatch[1].replace(/\^/g, '**');
    if (!/^[0-9.+\-*/()\s*]+$/.test(expr)) return null;
    try {
      const result = Function('"use strict"; return (' + expr + ');')();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return [
          '### Quick Calculation',
          '1. **Expression:** `' + exprMatch[1] + '`',
          '2. **Evaluated Result:** `' + Number(result.toFixed(6)) + '`',
          '**Tip:** Add your Gemini API key in **Gemini AI** settings for full word-problem explanations across every subject.'
        ].join('\n');
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function builtInTopicKnowledge(prompt, levelId) {
    const q = prompt.toLowerCase();

    if (q.includes('ohm') || (q.includes('230') && q.includes('46'))) {
      return [
        '### Ohm\'s Law — Clear Breakdown',
        '**Statement:** At constant temperature, the current (`I`) flowing through a conductor is directly proportional to the potential difference (`V`) across its ends.',
        '- **Formula:** `V = I × R` (so `I = V / R` and `R = V / I`)',
        '- **Units:** `V` in Volts (V), `I` in Amperes (A), `R` in Ohms (Ω)',
        '1. **Example check (`V = 230V`, `R = 46 Ω`):** `I = 230 / 46 = 5 A`',
        '**Exam Tip:** Always draw the V-I linear graph (straight line passing through origin) for full marks.'
      ].join('\n');
    }

    if (q.includes('krebs')) {
      return [
        '### Krebs Cycle (Citric Acid Cycle) — High-Yield NEET / MBBS Summary',
        'Takes place in the **mitochondrial matrix** (aerobic respiration).',
        '1. **Entry:** Acetyl-CoA (2C) combines with Oxaloacetate (4C) → **Citrate (6C)** via *Citrate synthase*.',
        '2. **Key Decarboxylations:** Isocitrate (6C) → α-Ketoglutarate (5C) → Succinyl-CoA (4C) — releases **2 CO₂**.',
        '3. **Substrate-level Phosphorylation:** Succinyl-CoA → Succinate yields **1 GTP (ATP)**.',
        '4. **Per turn of 1 Acetyl-CoA:** `3 NADH`, `1 FADH₂`, `1 GTP`, `2 CO₂` (×2 per glucose molecule).',
        '**Mnemonic:** *Citrate Is Krebs\' Starting Substrate For Making Oxaloacetate.*'
      ].join('\n');
    }

    if (q.includes('cia triad') || q.includes('sql injection') || q.includes('3-way') || q.includes('hashing')) {
      if (q.includes('sql')) {
        return [
          '### SQL Injection & Defensive Prevention',
          '**What it is:** An injection flaw where untrusted user input alters a database query\'s structure.',
          '- **Risk:** Unauthorized data exposure, authentication bypass, or data modification.',
          '1. **Primary Defense:** Always use **Parameterized Queries / Prepared Statements** so input is treated strictly as data, never executable SQL.',
          '2. **Defense in Depth:** Apply strict input validation (allowlists), least-privilege DB accounts, and avoid returning raw database errors to users.'
        ].join('\n');
      }
      if (q.includes('cia')) {
        return [
          '### The CIA Triad (Core Cybersecurity Foundation)',
          '1. **Confidentiality:** Ensuring data is accessible only to authorized users (e.g., AES/TLS encryption, MFA).',
          '2. **Integrity:** Ensuring data has not been tampered with in transit or at rest (e.g., SHA-256 hashes, digital signatures).',
          '3. **Availability:** Ensuring systems and data remain reliable and reachable when needed (e.g., backups, redundancy, DDoS protection).'
        ].join('\n');
      }
      return [
        '### Cybersecurity Core Concept',
        '- **TCP 3-Way Handshake:** `SYN` → `SYN-ACK` → `ACK` establishes a reliable connection; **UDP** is connectionless and faster for streaming/DNS.',
        '- **Hashing vs Encryption:** Hashing (SHA-256) is one-way for integrity; Encryption (AES) is reversible with a key for confidentiality; Encoding (Base64) is only for data transport format, not security.'
      ].join('\n');
    }

    if (q.includes('vowel') || q.includes('apple') || q.includes('moon') || q.includes('4 times')) {
      return [
        '### Fun Learning Step-by-Step',
        '1. **Count slowly together:** Picture bright red apples in two small baskets — 7 apples in one basket and 5 in the next. Count on from 7: `8, 9, 10, 11, 12`!',
        '2. **Vowels (`A, E, I, O, U`):** These 5 special letters help every word sing!',
        '3. **Keep practicing 5 minutes a day** — small daily steps make learning super easy!'
      ].join('\n');
    }

    const levelInfo = window.STUDY_LEVELS[levelId] || window.STUDY_LEVELS['10th-board'];
    return [
      '### StudyFlow Built-in Study Guide (' + levelInfo.label + ')',
      'Your question has been framed for **' + levelInfo.label + '**:',
      '1. **Identify what is given & what is asked:** Underline key values, units, or keywords in `' + prompt.slice(0, 100) + (prompt.length > 100 ? '...' : '') + '`.',
      '2. **Connect the core principle:** Write down the governing formula, definition, or diagram first.',
      '3. **Verify units & edge cases:** Double-check signs, units, and boundary conditions.',
      '---',
      '**Unlock Full Live Gemini AI:** Click **Gemini AI** in the top-right bar and paste your free Google Gemini API key to get instant, custom AI solutions for *any* problem or textbook photo.'
    ].join('\n');
  }

  function getEndpointForKey(model) {
    const safeModel = encodeURIComponent(model || 'gemini-3.8-flash');
    return 'https://generativelanguage.googleapis.com/v1beta/models/' + safeModel + ':generateContent';
  }

  async function postGeminiPayload({ apiKey, model, payload }) {
    const isLocalServer = window.location.protocol.startsWith('http') &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const endpoint = getEndpointForKey(model);
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload)
      });
    } catch (networkErr) {
      if (isLocalServer) {
        return fetch('/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey, model: model || 'gemini-3.8-flash', payload })
        });
      }
      throw networkErr;
    }
  }

  async function callGeminiSingle({ prompt, levelId, answerStyle, imageAttachment, apiKey, model }) {
    const levelInfo = window.STUDY_LEVELS[levelId] || window.STUDY_LEVELS['10th-board'];
    const styleNote = STYLE_PROMPTS[answerStyle] || STYLE_PROMPTS['step-by-step'];
    const systemInstruction = levelInfo.systemPrompt + ' ' + styleNote + ' Keep formatting clean using markdown headings, bullet lists, and code/formula spans.';

    const defaultFilePrompt = imageAttachment && imageAttachment.isPdf
      ? 'Explain, summarize, or solve the questions in the attached PDF clearly.'
      : 'Solve the problem shown in the attached image clearly.';
    const parts = [{ text: prompt || defaultFilePrompt }];
    if (imageAttachment && imageAttachment.base64Data && imageAttachment.mimeType) {
      parts.push({
        inline_data: {
          mime_type: imageAttachment.mimeType,
          data: imageAttachment.base64Data
        }
      });
    }

    const payload = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: parts }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 4096
      }
    };

    const response = await postGeminiPayload({ apiKey, model, payload });

    if (!response.ok) {
      let errMsg = 'Gemini API returned status ' + response.status;
      try {
        const errJson = await response.json();
        if (errJson.error && errJson.error.message) {
          errMsg = errJson.error.message;
        }
      } catch (_) {}
      const err = new Error(errMsg);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    const candidate = data.candidates && data.candidates[0];
    const text = candidate && candidate.content && candidate.content.parts
      ? candidate.content.parts.map((p) => p.text || '').join('\n')
      : '';

    if (!text) {
      throw new Error('Empty response received from Gemini.');
    }
    return text;
  }

  let cachedDiscoveredModels = null;
  let cachedDiscoveredAt = 0;

  async function discoverLiveGeminiModels(apiKey) {
    if (cachedDiscoveredModels && (Date.now() - cachedDiscoveredAt < 5 * 60 * 1000)) {
      return cachedDiscoveredModels;
    }
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': apiKey }
      });
      if (!res.ok) return [];
      const data = await res.json();
      const models = (data.models || [])
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .filter((name) => {
          const low = name.toLowerCase();
          if (!low.startsWith('gemini-') && !low.startsWith('gemma-')) return false;
          if (/tts|image|imagen|veo|embedding|aqa|robotics|computer-use|native-audio|live/.test(low)) return false;
          return true;
        });

      // Prefer flash / lite variants first for speed and availability
      models.sort((a, b) => {
        const score = (n) => (n.includes('flash') ? 0 : n.includes('pro') ? 1 : 2);
        return score(a) - score(b);
      });
      cachedDiscoveredModels = models;
      cachedDiscoveredAt = Date.now();
      return models;
    } catch (_) {
      return [];
    }
  }

  async function callGeminiApi(args) {
    const primary = args.model || 'gemini-3.8-flash';
    const tried = new Set();
    const queue = [primary, 'gemini-2.5-flash', 'gemini-3.5-flash-lite'];

    let lastErr = null;
    let discoveredAdded = false;

    while (queue.length > 0 && tried.size < 6) {
      const m = queue.shift();
      if (!m || tried.has(m)) continue;
      tried.add(m);

      try {
        const text = await callGeminiSingle({ ...args, model: m });
        return { text, usedModel: m };
      } catch (err) {
        lastErr = err;
        const msg = (err.message || '').toLowerCase();
        const canFallback = err.status === 503 || err.status === 429 || err.status === 404 ||
          msg.includes('high demand') || msg.includes('overloaded') || msg.includes('not found');
        if (!canFallback) throw err;

        if (!discoveredAdded) {
          discoveredAdded = true;
          const liveModels = await discoverLiveGeminiModels(args.apiKey);
          liveModels.forEach((lm) => {
            if (!tried.has(lm) && !queue.includes(lm)) queue.push(lm);
          });
        }
        await new Promise((r) => setTimeout(r, 650));
      }
    }
    throw lastErr;
  }

  function cleanApiKey(raw) {
    return (raw || '')
      .trim()
      .replace(/^GEMINI_API_KEY\s*=\s*/i, '')
      .replace(/^["']|["']$/g, '')
      .trim();
  }

  function getActiveModel() {
    const saved = localStorage.getItem('studyflow_gemini_model');
    if (!saved || saved === 'gemini-2.0-flash') {
      return 'gemini-3.8-flash';
    }
    return saved;
  }

  async function testApiKey(rawKey) {
    const apiKey = cleanApiKey(rawKey);
    if (!apiKey) {
      return { ok: false, message: 'Please paste an API key first.' };
    }
    const isAiStudio = apiKey.startsWith('AIza') && apiKey.length >= 25;
    const isVertexExpress = apiKey.startsWith('AQ.') && apiKey.length >= 25;
    if (!isAiStudio && !isVertexExpress) {
      return {
        ok: false,
        message: 'Google Gemini API keys start with "AQ." (new Google AI Studio format) or "AIza" (legacy format).'
      };
    }
    try {
      const modelEl = document.getElementById('gemini-model');
      const model = (modelEl && modelEl.value) || getActiveModel();
      const res = await postGeminiPayload({
        apiKey,
        model,
        payload: {
          contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
          generationConfig: { maxOutputTokens: 10 }
        }
      });
      if (res.ok) {
        return { ok: true, message: 'Connected to Google AI Studio (' + model + ')! Your Gemini API key is valid and ready.' };
      }
      const errJson = await res.json().catch(() => ({}));
      const msg = (errJson.error && errJson.error.message) || ('Status ' + res.status);
      return { ok: false, message: msg };
    } catch (err) {
      return { ok: false, message: 'Network error: ' + err.message };
    }
  }

  async function callPublicServerSolver({ prompt, levelId, answerStyle, imageAttachment, model }) {
    if (!window.location.protocol.startsWith('http')) return null;
    const levelInfo = window.STUDY_LEVELS[levelId] || window.STUDY_LEVELS['10th-board'];
    const styleNote = STYLE_PROMPTS[answerStyle] || STYLE_PROMPTS['step-by-step'];
    const systemInstruction = levelInfo.systemPrompt + ' ' + styleNote + ' Keep formatting clean using markdown headings, bullet lists, and code/formula spans.';

    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          systemInstruction,
          model,
          imageAttachment: imageAttachment ? {
            mimeType: imageAttachment.mimeType,
            base64Data: imageAttachment.base64Data,
            isPdf: Boolean(imageAttachment.isPdf)
          } : null
        })
      });
      if (res.status === 404 || res.status === 501) return null;
      const data = await res.json().catch(() => null);
      if (data && data.user && window.StudyAccount && window.StudyAccount.setCurrentUser) {
        window.StudyAccount.setCurrentUser(data.user);
      }
      if (res.ok && data && data.text) {
        return { text: data.text, source: data.source || 'StudyFlow AI' };
      }
      if (res.status === 402 && data && data.error) {
        if (window.StudyAccount && window.StudyAccount.openPlansModal) {
          window.StudyAccount.openPlansModal(data.error);
        }
        return { text: '**Pro Upgrade Required:** ' + data.error, source: 'StudyFlow Pro' };
      }
      if (data && data.error) {
        return { text: '**AI Notice:** ' + data.error, source: 'Connection Notice' };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  window.StudyAISolver = {
    markdownToHtml,
    cleanApiKey,
    getActiveModel,
    testApiKey,
    async solve({ prompt, levelId, answerStyle, imageAttachment }) {
      const apiKey = cleanApiKey(localStorage.getItem('studyflow_gemini_key'));
      const model = getActiveModel();

      if (apiKey) {
        try {
          const { text, usedModel } = await callGeminiApi({ prompt, levelId, answerStyle, imageAttachment, apiKey, model });
          return { text, source: 'Gemini AI (' + usedModel + ')' };
        } catch (err) {
          const msg = (err.message || '').toLowerCase();
          const isBusy = err.status === 503 || err.status === 429 || msg.includes('high demand');
          const tip = isBusy
            ? 'Your API key **is working**, and Google Gemini servers just had a temporary traffic spike. Try clicking **Get Solution** again in a few seconds, or switch to **Gemini 3.5 Flash Lite** in **Gemini AI** settings.'
            : 'Make sure your key was created at **aistudio.google.com/api-keys** (starts with `AQ.` or `AIza`, no extra spaces or quotes), or click **Gemini AI → Clear Key** to use the built-in solver.';
          return {
            text: '**Gemini API Error:** ' + err.message + '\n\n' + tip,
            source: 'Connection Notice'
          };
        }
      }

      // If hosted with a Netlify Function (/api/solve), use server-side Gemini AI automatically
      const serverAnswer = await callPublicServerSolver({ prompt, levelId, answerStyle, imageAttachment, model });
      if (serverAnswer) return serverAnswer;

      // Offline / Built-in instant solver fallback
      if (imageAttachment) {
        return {
          text: 'To read and solve **PDF files or photos**, please add your Gemini API key in **Gemini AI** settings (top-right).',
          source: 'Built-in Study Engine'
        };
      }

      const quad = trySolveQuadratic(prompt);
      if (quad) return { text: quad, source: 'Built-in Math Solver' };

      const linear = trySolveLinear(prompt);
      if (linear) return { text: linear, source: 'Built-in Math Solver' };

      const arith = tryEvaluateArithmetic(prompt);
      if (arith) return { text: arith, source: 'Built-in Calculator' };

      return {
        text: builtInTopicKnowledge(prompt, levelId),
        source: 'Built-in Study Engine'
      };
    }
  };
})();
