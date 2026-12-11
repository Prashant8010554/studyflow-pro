(function () {
  const THEMES = {
    'calm-light': { label: 'Calm Light', className: '' },
    'warm-cream': { label: 'Warm Cream', className: 'theme-warm-cream' },
    'cool-mint': { label: 'Cool Mint', className: 'theme-cool-mint' },
    'night-desk': { label: 'Night Desk', className: 'theme-night-desk' }
  };

  const ACCENTS = {
    'blue': { label: 'Ocean Blue', color: '#2b6cb0', hover: '#245b96', soft: 'rgba(43, 108, 176, 0.12)' },
    'sage': { label: 'Forest Sage', color: '#2f7a6d', hover: '#246156', soft: 'rgba(47, 122, 109, 0.14)' },
    'amber': { label: 'Warm Amber', color: '#b45309', hover: '#92400e', soft: 'rgba(180, 83, 9, 0.12)' },
    'indigo': { label: 'Soft Indigo', color: '#4f46e5', hover: '#4338ca', soft: 'rgba(79, 70, 229, 0.12)' }
  };

  let currentUser = null;
  let appConfig = {
    googleClientId: '',
    smtpConfigured: false,
    razorpayConfigured: false,
    razorpayKeyId: '',
    serverAiConfigured: false
  };
  let pendingOtpEmail = '';
  let pendingOtpName = '';
  let googleRendered = false;

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || ('Request failed (' + res.status + ')'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function applyThemeAndAccent(themeId, accentId) {
    Object.values(THEMES).forEach((t) => {
      if (t.className) document.body.classList.remove(t.className);
    });
    const t = THEMES[themeId] || THEMES['calm-light'];
    if (t.className) document.body.classList.add(t.className);

    const a = ACCENTS[accentId] || ACCENTS['blue'];
    document.documentElement.style.setProperty('--accent', a.color);
    document.documentElement.style.setProperty('--accent-hover', a.hover);
    document.documentElement.style.setProperty('--accent-soft', a.soft);

    document.querySelectorAll('.theme-option-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === (THEMES[themeId] ? themeId : 'calm-light'));
    });
    document.querySelectorAll('.accent-dot-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.accent === (ACCENTS[accentId] ? accentId : 'blue'));
    });
  }

  function formatExpiry(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return '';
    }
  }

  function renderState() {
    const user = currentUser;
    const authBtn = document.getElementById('btn-open-auth');
    const authLabel = document.getElementById('auth-btn-label');
    const authDot = document.getElementById('auth-avatar-dot');
    const plansLabel = document.getElementById('plans-btn-label');
    const signedOutView = document.getElementById('auth-signed-out-view');
    const signedInView = document.getElementById('auth-signed-in-view');
    const themeLockBanner = document.getElementById('theme-lock-banner');
    const themeLockText = document.getElementById('theme-lock-text');
    const themeControls = document.getElementById('theme-controls-wrap');

    const trialBtn = document.getElementById('btn-buy-trial');
    const monthlyBtn = document.getElementById('btn-buy-monthly');
    const settingsBtn = document.getElementById('btn-open-settings');
    if (settingsBtn) {
      const hasCustomKey = Boolean((localStorage.getItem('studyflow_gemini_key') || '').trim());
      settingsBtn.classList.toggle('hidden', Boolean(appConfig.serverAiConfigured && !hasCustomKey));
    }

    if (user) {
      authLabel.textContent = user.name.split(' ')[0];
      authDot.textContent = user.name.trim().charAt(0).toUpperCase();
      authDot.classList.add('signed-in');
      authBtn.title = 'Signed in as ' + user.name;

      signedOutView.classList.add('hidden');
      signedInView.classList.remove('hidden');
      document.getElementById('profile-user-name').textContent = user.name;
      document.getElementById('profile-user-email').textContent = user.email;

      const planBadge = document.getElementById('profile-plan-badge');
      const planMeta = document.getElementById('profile-plan-meta');
      if (user.isPro) {
        const expText = formatExpiry(user.proExpiresAt);
        const label = user.plan === 'trial_1rs' ? '₹1 Trial (7d)' : 'Pro (₹50/mo)';
        planBadge.textContent = label;
        planMeta.textContent = 'Pro active until ' + expText;
        plansLabel.textContent = 'Pro Active';
        if (themeLockBanner) themeLockBanner.classList.add('hidden');
        if (themeControls) themeControls.classList.remove('locked');
        applyThemeAndAccent(user.theme || 'calm-light', user.accent || 'blue');
      } else {
        planBadge.textContent = 'Free';
        planMeta.textContent = `Free Plan (${user.dailyFreeUsed}/${user.dailyFreeLimit} AI doubts today)`;
        plansLabel.textContent = user.hasUsedOneRupeeTrial ? 'Go Pro ₹50' : '₹1 Offer';
        if (themeLockBanner) themeLockBanner.classList.remove('hidden');
        if (themeLockText) themeLockText.textContent = user.hasUsedOneRupeeTrial
          ? 'Subscribe to Pro (₹50/month) to unlock custom themes & accent colors.'
          : 'Claim your ₹1 7-day Pro offer (or ₹50/mo) to unlock custom themes & accent colors.';
        if (themeControls) themeControls.classList.add('locked');
        applyThemeAndAccent('calm-light', 'blue');
      }

      if (trialBtn) {
        if (user.hasUsedOneRupeeTrial) {
          trialBtn.disabled = true;
          trialBtn.textContent = 'Already Claimed (One-Time Offer)';
        } else {
          trialBtn.disabled = false;
          trialBtn.textContent = 'Claim ₹1 for 7 Days';
        }
      }
      if (monthlyBtn) {
        monthlyBtn.textContent = user.isPro ? 'Extend +30 Days (₹50)' : 'Subscribe ₹50/mo';
      }
    } else {
      authLabel.textContent = 'Sign In';
      authDot.textContent = '→';
      authDot.classList.remove('signed-in');
      authBtn.title = 'Sign in with OTP or Gmail';
      plansLabel.textContent = '₹1 Offer';

      signedOutView.classList.remove('hidden');
      signedInView.classList.add('hidden');
      if (themeLockBanner) themeLockBanner.classList.remove('hidden');
      if (themeLockText) themeLockText.textContent = 'Sign in & claim the ₹1 7-day offer to unlock custom themes & accent colors.';
      if (themeControls) themeControls.classList.add('locked');
      if (trialBtn) {
        trialBtn.disabled = false;
        trialBtn.textContent = 'Claim ₹1 for 7 Days';
      }
      if (monthlyBtn) monthlyBtn.textContent = 'Subscribe ₹50/mo';
      applyThemeAndAccent('calm-light', 'blue');
    }

    document.dispatchEvent(new CustomEvent('studyflow:auth-changed', { detail: { user } }));
  }

  function setAuthMessage(msg, isErr) {
    const el = document.getElementById('auth-feedback');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.className = 'key-test-feedback ' + (isErr ? 'err' : 'ok');
    el.classList.remove('hidden');
  }

  function setPlansMessage(msg, isErr) {
    const el = document.getElementById('plans-feedback');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.className = 'key-test-feedback ' + (isErr ? 'err' : 'ok');
    el.classList.remove('hidden');
  }

  function renderGoogleSignIn() {
    const slot = document.getElementById('google-btn-slot');
    const hint = document.getElementById('google-setup-hint');
    if (!slot || !hint) return;

    if (!appConfig.googleClientId) {
      hint.classList.remove('hidden');
      return;
    }
    hint.classList.add('hidden');

    if (googleRendered || !window.google || !window.google.accounts || !window.google.accounts.id) return;
    googleRendered = true;
    window.google.accounts.id.initialize({
      client_id: appConfig.googleClientId,
      callback: async (response) => {
        try {
          const data = await apiFetch('/api/auth/google', {
            method: 'POST',
            body: JSON.stringify({ credential: response.credential })
          });
          currentUser = data.user;
          setAuthMessage('Signed in with Google!', false);
          renderState();
          setTimeout(() => document.getElementById('auth-modal').classList.add('hidden'), 500);
        } catch (err) {
          setAuthMessage(err.message, true);
        }
      }
    });
    window.google.accounts.id.renderButton(slot, {
      theme: 'outline',
      size: 'large',
      width: 300,
      text: 'continue_with'
    });
  }

  function openAuthModal(message) {
    setAuthMessage(message || '', false);
    document.getElementById('auth-modal').classList.remove('hidden');
    renderGoogleSignIn();
  }

  function openPlansModal(message) {
    setPlansMessage(message || '', false);
    const noteEl = document.getElementById('plans-mode-note');
    if (noteEl) {
      noteEl.textContent = appConfig.razorpayConfigured
        ? 'Unlock unlimited AI doubts, PDF & photo solving, and custom themes via Razorpay (UPI / Cards).'
        : 'Unlock unlimited AI doubts, PDF & photo solving, and custom themes. (Local Test Checkout active until Razorpay keys are added in .env.)';
    }
    document.getElementById('plans-modal').classList.remove('hidden');
  }

  async function updateCurrentUserData(patch) {
    if (!currentUser) return null;
    try {
      const data = await apiFetch('/api/profile', {
        method: 'POST',
        body: JSON.stringify(patch)
      });
      currentUser = data.user;
      renderState();
      return currentUser;
    } catch (err) {
      if (err.status === 402) {
        openPlansModal(err.message);
      }
      return null;
    }
  }

  async function startSubscriptionCheckout(planType) {
    if (!currentUser) {
      document.getElementById('plans-modal').classList.add('hidden');
      openAuthModal('Please sign in with OTP or Gmail first to claim your subscription.');
      return;
    }

    setPlansMessage('Preparing checkout...', false);
    try {
      const order = await apiFetch('/api/plans/create-order', {
        method: 'POST',
        body: JSON.stringify({ planType })
      });

      if (order.mode === 'razorpay' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: 'StudyFlow AI',
          description: planType === 'trial_1rs' ? '7-Day Starter Offer (₹1 One-Time)' : 'StudyFlow Pro Monthly (₹50)',
          order_id: order.orderId,
          prefill: { name: currentUser.name, email: currentUser.email },
          handler: async (resp) => {
            try {
              const verified = await apiFetch('/api/plans/verify-payment', {
                method: 'POST',
                body: JSON.stringify(resp)
              });
              currentUser = verified.user;
              renderState();
              setPlansMessage('Payment verified! StudyFlow Pro is now active.', false);
            } catch (err) {
              setPlansMessage(err.message, true);
            }
          }
        });
        rzp.open();
        return;
      }

      // Local Test Checkout Mode (when Razorpay merchant keys aren't in .env yet)
      const verified = await apiFetch('/api/plans/verify-payment', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.orderId })
      });
      currentUser = verified.user;
      renderState();
      setPlansMessage(
        planType === 'trial_1rs'
          ? '₹1 One-Time 7-Day Offer activated (Test Checkout Mode)!'
          : '₹50/month Pro Plan activated for 30 days (Test Checkout Mode)!',
        false
      );
    } catch (err) {
      setPlansMessage(err.message, true);
    }
  }

  async function init() {
    // Load server config & current session
    try {
      const [cfg, me] = await Promise.all([
        apiFetch('/api/config'),
        apiFetch('/api/me')
      ]);
      appConfig = cfg;
      currentUser = me.user;
    } catch (_) {
      currentUser = null;
    }

    document.getElementById('btn-open-auth').addEventListener('click', () => openAuthModal(''));
    document.getElementById('btn-open-plans').addEventListener('click', () => openPlansModal(''));
    document.getElementById('btn-profile-upgrade').addEventListener('click', () => {
      document.getElementById('auth-modal').classList.add('hidden');
      openPlansModal('');
    });

    // OTP Step 1
    const reqForm = document.getElementById('otp-request-form');
    const verifyForm = document.getElementById('otp-verify-form');
    const devBanner = document.getElementById('otp-dev-banner');

    async function sendOtpRequest(triggerBtn, idleLabel) {
      setAuthMessage('');
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = 'Sending...';
      }
      try {
        const res = await apiFetch('/api/auth/request-otp', {
          method: 'POST',
          body: JSON.stringify({ email: pendingOtpEmail, name: pendingOtpName })
        });
        reqForm.classList.add('hidden');
        verifyForm.classList.remove('hidden');
        document.getElementById('otp-sent-note').textContent = res.message;
        if (res.devMode && res.devOtp) {
          devBanner.textContent = 'Test Mode OTP: ' + res.devOtp + ' (Add Gmail SMTP in .env for real inbox delivery)';
          devBanner.classList.remove('hidden');
        } else {
          devBanner.classList.add('hidden');
        }
      } catch (err) {
        setAuthMessage(err.message, true);
      } finally {
        if (triggerBtn) {
          triggerBtn.disabled = false;
          triggerBtn.textContent = idleLabel;
        }
      }
    }

    reqForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      pendingOtpName = (document.getElementById('otp-name').value || '').trim();
      pendingOtpEmail = (document.getElementById('otp-email').value || '').trim().toLowerCase();
      await sendOtpRequest(document.getElementById('btn-request-otp'), 'Send 6-Digit OTP');
    });

    document.getElementById('btn-otp-resend').addEventListener('click', async () => {
      await sendOtpRequest(document.getElementById('btn-otp-resend'), 'Resend OTP');
    });

    document.getElementById('btn-otp-back').addEventListener('click', () => {
      verifyForm.classList.add('hidden');
      reqForm.classList.remove('hidden');
      devBanner.classList.add('hidden');
      setAuthMessage('');
    });

    // OTP Step 2
    verifyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const otp = (document.getElementById('otp-code').value || '').trim();
      setAuthMessage('');
      try {
        const data = await apiFetch('/api/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({ email: pendingOtpEmail, otp, name: pendingOtpName })
        });
        currentUser = data.user;
        document.getElementById('otp-code').value = '';
        verifyForm.classList.add('hidden');
        reqForm.classList.remove('hidden');
        devBanner.classList.add('hidden');
        setAuthMessage('Signed in as ' + currentUser.name + '!', false);
        renderState();
        setTimeout(() => document.getElementById('auth-modal').classList.add('hidden'), 500);
      } catch (err) {
        setAuthMessage(err.message, true);
      }
    });

    document.getElementById('btn-sign-out').addEventListener('click', async () => {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      currentUser = null;
      renderState();
    });

    // Plans & Themes
    document.getElementById('btn-buy-trial').addEventListener('click', () => startSubscriptionCheckout('trial_1rs'));
    document.getElementById('btn-buy-monthly').addEventListener('click', () => startSubscriptionCheckout('pro_50rs'));

    document.getElementById('btn-open-theme').addEventListener('click', () => {
      document.getElementById('theme-modal').classList.remove('hidden');
    });

    document.getElementById('btn-theme-signin-cta').addEventListener('click', () => {
      document.getElementById('theme-modal').classList.add('hidden');
      if (!currentUser) {
        openAuthModal('Sign in with OTP or Gmail first.');
      } else {
        openPlansModal('Claim the ₹1 7-day offer or ₹50/mo Pro to unlock custom themes!');
      }
    });

    document.querySelectorAll('.theme-option-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!currentUser) {
          document.getElementById('theme-modal').classList.add('hidden');
          openAuthModal('Please sign in with OTP or Gmail first.');
          return;
        }
        const nextTheme = btn.dataset.theme;
        if (nextTheme !== 'calm-light' && !currentUser.isPro) {
          document.getElementById('theme-modal').classList.add('hidden');
          openPlansModal('Custom themes require Pro! Claim the ₹1 7-day offer or ₹50/mo plan.');
          return;
        }
        await updateCurrentUserData({ theme: nextTheme });
      });
    });

    document.querySelectorAll('.accent-dot-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!currentUser) {
          document.getElementById('theme-modal').classList.add('hidden');
          openAuthModal('Please sign in with OTP or Gmail first.');
          return;
        }
        const nextAccent = btn.dataset.accent;
        if (nextAccent !== 'blue' && !currentUser.isPro) {
          document.getElementById('theme-modal').classList.add('hidden');
          openPlansModal('Custom accent colors require Pro! Claim the ₹1 7-day offer or ₹50/mo plan.');
          return;
        }
        await updateCurrentUserData({ accent: nextAccent });
      });
    });

    // Retry rendering Google button once GSI script loads
    window.addEventListener('load', renderGoogleSignIn);
    renderState();
  }

  window.StudyAccount = {
    init,
    getCurrentUser: () => currentUser,
    setCurrentUser: (u) => { currentUser = u; renderState(); },
    updateCurrentUserData,
    openAuthModal,
    openPlansModal
  };
})();
