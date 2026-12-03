(() => {
  'use strict';

  const THEME_KEY = 'kestrel-theme';
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const DOMAIN_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.[a-zA-Z]{2,}$/;

  // Elements
  const htmlEl = document.documentElement;
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeToggleIcon = document.getElementById('theme-toggle-icon');

  const brandHomeLink = document.getElementById('brand-home-link');
  const headerAuthPrompt = document.getElementById('header-auth-prompt');
  const headerModeBtn = document.getElementById('header-mode-btn');
  const headerModeLabel = document.getElementById('header-mode-label');

  const editorialImg = document.getElementById('editorial-hero-img');
  const editorialFallback = document.getElementById('editorial-img-fallback');

  const authCard = document.getElementById('auth-card');
  const viewAuth = document.getElementById('view-auth');
  const viewReset = document.getElementById('view-reset');
  const viewSaml = document.getElementById('view-saml');
  const viewSession = document.getElementById('view-session');

  const authHeading = document.getElementById('auth-heading');
  const authSubheading = document.getElementById('auth-subheading');

  const feedback = document.getElementById('auth-feedback');
  const feedbackIcon = document.getElementById('auth-feedback-icon');
  const feedbackText = document.getElementById('auth-feedback-text');

  const googleBtn = document.getElementById('google-sso-btn');
  const googleBtnLabel = document.getElementById('google-btn-label');
  const passkeyBtn = document.getElementById('passkey-btn');
  const passkeyBtnLabel = document.getElementById('passkey-btn-label');

  const loginForm = document.getElementById('login-form');
  const fullnameGroup = document.getElementById('fullname-group');
  const fullnameInput = document.getElementById('fullname-input');
  const fullnameError = document.getElementById('fullname-error');

  const emailInput = document.getElementById('email-input');
  const emailError = document.getElementById('email-error');

  const passwordInput = document.getElementById('password-input');
  const passwordError = document.getElementById('password-error');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const togglePasswordIcon = document.getElementById('toggle-password-icon');
  const capsWarning = document.getElementById('caps-warning');

  const strengthPanel = document.getElementById('strength-panel');
  const strengthLabel = document.getElementById('strength-label');
  const strengthBars = strengthPanel.querySelectorAll('.strength-bar');
  const strengthRules = strengthPanel.querySelectorAll('.strength-rule');

  const rememberRow = document.getElementById('remember-row');
  const rememberCheckbox = document.getElementById('remember-checkbox');
  const forgotPasswordBtn = document.getElementById('forgot-password-btn');

  const submitBtn = document.getElementById('submit-btn');
  const submitBtnLabel = document.getElementById('submit-btn-label');
  const submitBtnArrow = document.getElementById('submit-btn-arrow');
  const submitBtnSpinner = document.getElementById('submit-btn-spinner');

  const samlSsoBtn = document.getElementById('saml-sso-btn');

  // Reset Password View
  const resetBackBtn = document.getElementById('reset-back-btn');
  const resetForm = document.getElementById('reset-form');
  const resetEmailInput = document.getElementById('reset-email-input');
  const resetEmailError = document.getElementById('reset-email-error');
  const resetSubmitBtn = document.getElementById('reset-submit-btn');
  const resetBtnLabel = document.getElementById('reset-btn-label');
  const resetBtnSpinner = document.getElementById('reset-btn-spinner');

  // SAML SSO View
  const samlBackBtn = document.getElementById('saml-back-btn');
  const samlForm = document.getElementById('saml-form');
  const samlDomainInput = document.getElementById('saml-domain-input');
  const samlDomainError = document.getElementById('saml-domain-error');
  const samlSubmitBtn = document.getElementById('saml-submit-btn');
  const samlBtnLabel = document.getElementById('saml-btn-label');
  const samlBtnSpinner = document.getElementById('saml-btn-spinner');

  // Session View
  const sessionHeading = document.getElementById('session-heading');
  const sessionSubheading = document.getElementById('session-subheading');
  const sessionAccount = document.getElementById('session-account');
  const sessionMethod = document.getElementById('session-method');
  const sessionPersistence = document.getElementById('session-persistence');
  const signoutBtn = document.getElementById('signout-btn');

  // Modal
  const infoModal = document.getElementById('info-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalOkBtn = document.getElementById('modal-ok-btn');

  let authMode = 'signin'; // 'signin' | 'signup'
  let isBusy = false;
  let lastModalTrigger = null;

  /* ---------------- Theme Management ---------------- */
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    htmlEl.classList.toggle('dark', isDark);
    themeToggleIcon.textContent = isDark ? 'light_mode' : 'dark_mode';
    themeToggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      applyTheme(saved);
      return;
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  }

  themeToggleBtn.addEventListener('click', () => {
    const next = htmlEl.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  });

  /* ---------------- Image Fallback ---------------- */
  if (editorialImg && editorialFallback) {
    editorialImg.addEventListener('error', () => {
      editorialImg.classList.add('hidden');
      editorialFallback.classList.remove('hidden');
    });
  }

  /* ---------------- View & Feedback Helpers ---------------- */
  function switchView(target) {
    const views = { auth: viewAuth, reset: viewReset, saml: viewSaml, session: viewSession };
    Object.entries(views).forEach(([key, el]) => {
      const show = key === target;
      el.classList.toggle('hidden', !show);
      el.classList.toggle('flex', show);
    });
  }

  function showFeedback(message, iconName = 'info', isError = false) {
    feedbackText.textContent = message;
    feedbackIcon.textContent = iconName;
    feedback.classList.remove('hidden');
    feedback.classList.toggle('border-light-error/50', isError);
    feedback.classList.toggle('dark:border-dark-error/50', isError);
    feedbackIcon.classList.toggle('text-light-error', isError);
    feedbackIcon.classList.toggle('dark:text-dark-error', isError);
    feedbackIcon.classList.toggle('text-light-primary', !isError);
    feedbackIcon.classList.toggle('dark:text-dark-primary', !isError);
  }

  function hideFeedback() {
    feedback.classList.add('hidden');
    feedbackText.textContent = '';
  }

  function triggerShake() {
    authCard.classList.remove('animate-shake');
    void authCard.offsetWidth;
    authCard.classList.add('animate-shake');
  }

  /* ---------------- Field Error Helpers ---------------- */
  function setFieldError(input, errorEl, show, customMessage) {
    if (customMessage) errorEl.textContent = customMessage;
    if (show) {
      input.setAttribute('aria-invalid', 'true');
      input.classList.add('border-light-error', 'dark:border-dark-error');
      input.classList.remove('border-transparent');
      errorEl.classList.remove('hidden');
    } else {
      input.removeAttribute('aria-invalid');
      input.classList.remove('border-light-error', 'dark:border-dark-error');
      input.classList.add('border-transparent');
      errorEl.classList.add('hidden');
    }
  }

  function clearAllErrors() {
    setFieldError(fullnameInput, fullnameError, false);
    setFieldError(emailInput, emailError, false);
    setFieldError(passwordInput, passwordError, false);
    setFieldError(resetEmailInput, resetEmailError, false);
    setFieldError(samlDomainInput, samlDomainError, false);
  }

  function validateFullName() {
    if (authMode !== 'signup') return true;
    const val = fullnameInput.value.trim();
    if (val.length < 2) {
      setFieldError(fullnameInput, fullnameError, true, 'Enter your full name (at least 2 characters).');
      return false;
    }
    setFieldError(fullnameInput, fullnameError, false);
    return true;
  }

  function validateEmailField(input = emailInput, errorEl = emailError) {
    const val = input.value.trim();
    if (!val || !EMAIL_REGEX.test(val)) {
      setFieldError(input, errorEl, true, 'Enter a valid email address to continue.');
      return false;
    }
    setFieldError(input, errorEl, false);
    return true;
  }

  function evaluatePassword(pw) {
    const checks = {
      length: pw.length >= 8,
      upper: /[A-Z]/.test(pw),
      number: /\d/.test(pw),
      symbol: /[^A-Za-z0-9]/.test(pw),
    };
    const score = Object.values(checks).filter(Boolean).length;
    return { checks, score };
  }

  function updateStrengthUI(pw) {
    const { checks, score } = evaluatePassword(pw);
    const barColors = [
      'bg-light-error dark:bg-dark-error',
      'bg-amber-500',
      'bg-sky-600 dark:bg-sky-400',
      'bg-light-primary dark:bg-dark-primary',
    ];
    const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
    strengthLabel.textContent = pw.length === 0 ? 'Too weak' : labels[score];

    const activeColor = score > 0 ? barColors[score - 1] : '';
    strengthBars.forEach((bar, idx) => {
      bar.className = 'strength-bar h-1 rounded-full transition-colors';
      if (idx < score && activeColor) {
        bar.className += ` ${activeColor}`;
      } else {
        bar.className += ' bg-light-outline-variant/50 dark:bg-dark-outline-variant';
      }
    });

    strengthRules.forEach((ruleEl) => {
      const met = Boolean(checks[ruleEl.dataset.rule]);
      ruleEl.classList.toggle('text-light-primary', met);
      ruleEl.classList.toggle('dark:text-dark-primary', met);
      ruleEl.classList.toggle('font-medium', met);
    });
  }

  function validatePasswordField() {
    const val = passwordInput.value;
    if (!val) {
      setFieldError(passwordInput, passwordError, true, 'Enter your password to continue.');
      return false;
    }
    if (authMode === 'signup') {
      const { checks } = evaluatePassword(val);
      if (!checks.length || !checks.upper || !checks.number) {
        setFieldError(
          passwordInput,
          passwordError,
          true,
          'Use at least 8 characters, an uppercase letter, and a number.'
        );
        return false;
      }
    } else if (val.length < 6) {
      setFieldError(passwordInput, passwordError, true, 'Password must be at least 6 characters.');
      return false;
    }
    setFieldError(passwordInput, passwordError, false);
    return true;
  }

  /* ---------------- Auth Mode Switching (Sign in <-> Sign up) ---------------- */
  function setAuthMode(mode) {
    authMode = mode;
    const isSignUp = mode === 'signup';

    switchView('auth');
    clearAllErrors();
    hideFeedback();

    headerAuthPrompt.textContent = isSignUp ? 'Already have an account?' : 'New to Kestrel?';
    headerModeLabel.textContent = isSignUp ? 'Sign in' : 'Sign up';

    authHeading.textContent = isSignUp ? 'Create workspace' : 'Sign in';
    authSubheading.textContent = isSignUp
      ? 'Set up your Kestrel Studio account in seconds.'
      : 'Enter your workspace credentials or continue with SSO.';
    submitBtnLabel.textContent = isSignUp ? 'Create workspace account' : 'Sign in to workspace';

    fullnameGroup.classList.toggle('hidden', !isSignUp);
    fullnameGroup.classList.toggle('flex', isSignUp);
    fullnameInput.disabled = !isSignUp;

    strengthPanel.classList.toggle('hidden', !isSignUp);
    strengthPanel.classList.toggle('flex', isSignUp);

    forgotPasswordBtn.classList.toggle('hidden', isSignUp);
    rememberRow.classList.toggle('hidden', isSignUp);

    passwordInput.setAttribute('autocomplete', isSignUp ? 'new-password' : 'current-password');
    if (isSignUp) {
      updateStrengthUI(passwordInput.value);
    }
  }

  headerModeBtn.addEventListener('click', () => {
    if (isBusy) return;
    setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
    (authMode === 'signup' ? fullnameInput : emailInput).focus();
  });

  brandHomeLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (isBusy) return;
    setAuthMode('signin');
  });

  /* ---------------- Password Visibility & Caps Lock ---------------- */
  togglePasswordBtn.addEventListener('click', () => {
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    togglePasswordIcon.textContent = isHidden ? 'visibility_off' : 'visibility';
    togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
    passwordInput.focus();
  });

  function checkCapsLock(e) {
    if (typeof e.getModifierState === 'function') {
      capsWarning.classList.toggle('hidden', !e.getModifierState('CapsLock'));
    }
  }

  passwordInput.addEventListener('keydown', checkCapsLock);
  passwordInput.addEventListener('keyup', checkCapsLock);
  passwordInput.addEventListener('blur', () => capsWarning.classList.add('hidden'));

  /* ---------------- Live Field Validation ---------------- */
  fullnameInput.addEventListener('blur', validateFullName);
  fullnameInput.addEventListener('input', () => {
    if (fullnameInput.hasAttribute('aria-invalid')) validateFullName();
  });

  emailInput.addEventListener('blur', () => validateEmailField(emailInput, emailError));
  emailInput.addEventListener('input', () => {
    if (emailInput.hasAttribute('aria-invalid')) validateEmailField(emailInput, emailError);
  });

  passwordInput.addEventListener('input', () => {
    if (authMode === 'signup') updateStrengthUI(passwordInput.value);
    if (passwordInput.hasAttribute('aria-invalid')) validatePasswordField();
  });
  passwordInput.addEventListener('blur', () => {
    if (passwordInput.value.length > 0) validatePasswordField();
  });

  resetEmailInput.addEventListener('blur', () => validateEmailField(resetEmailInput, resetEmailError));
  resetEmailInput.addEventListener('input', () => {
    if (resetEmailInput.hasAttribute('aria-invalid')) validateEmailField(resetEmailInput, resetEmailError);
  });

  /* ---------------- Session Completion ---------------- */
  function completeSignIn({ account, method, isNewAccount = false }) {
    const persistence = rememberCheckbox.checked ? '30-day trusted device' : 'Current session';
    const sessionData = {
      account,
      method,
      persistence,
      isNewAccount,
      signedInAt: new Date().toISOString(),
    };

    const payload = JSON.stringify(sessionData);
    sessionStorage.setItem('kestrel-session', payload);
    if (rememberCheckbox.checked) {
      localStorage.setItem('kestrel-session', payload);
    } else {
      localStorage.removeItem('kestrel-session');
    }

    window.location.href = 'workspace.html';
  }

  function setPrimaryLoading(loading, labelText) {
    isBusy = loading;
    submitBtn.disabled = loading;
    googleBtn.disabled = loading;
    passkeyBtn.disabled = loading;
    submitBtnLabel.textContent = labelText;
    submitBtnArrow.classList.toggle('hidden', loading);
    submitBtnSpinner.classList.toggle('hidden', !loading);
  }

  /* ---------------- Main Form Submit ---------------- */
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isBusy) return;
    hideFeedback();

    const nameOk = validateFullName();
    const emailOk = validateEmailField(emailInput, emailError);
    const pwOk = validatePasswordField();

    if (!nameOk || !emailOk || !pwOk) {
      triggerShake();
      const firstInvalid = loginForm.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const isSignUp = authMode === 'signup';
    const defaultLabel = isSignUp ? 'Create workspace account' : 'Sign in to workspace';
    setPrimaryLoading(true, isSignUp ? 'Creating workspace…' : 'Signing in…');

    window.setTimeout(() => {
      setPrimaryLoading(false, defaultLabel);
      const emailVal = emailInput.value.trim();

      if (emailVal.toLowerCase() === 'fail@kestrelstudio.co') {
        showFeedback('Incorrect email or password. Verify your credentials and try again.', 'error', true);
        triggerShake();
        passwordInput.focus();
        return;
      }

      const displayAccount = isSignUp && fullnameInput.value.trim()
        ? `${fullnameInput.value.trim()} (${emailVal})`
        : emailVal;

      completeSignIn({
        account: displayAccount,
        method: isSignUp ? 'Email Registration' : 'Email & Password',
        isNewAccount: isSignUp,
      });
    }, 800);
  });

  /* ---------------- Google SSO & Passkey ---------------- */
  googleBtn.addEventListener('click', () => {
    if (isBusy) return;
    isBusy = true;
    googleBtn.disabled = true;
    passkeyBtn.disabled = true;
    submitBtn.disabled = true;
    googleBtnLabel.textContent = 'Connecting…';
    showFeedback('Connecting to Google Workspace SSO…', 'verified_user');

    window.setTimeout(() => {
      isBusy = false;
      googleBtn.disabled = false;
      passkeyBtn.disabled = false;
      submitBtn.disabled = false;
      googleBtnLabel.textContent = 'Google';
      const account = emailInput.value.trim() || 'claire@kestrelstudio.co';
      completeSignIn({ account, method: 'Google Workspace SSO' });
    }, 850);
  });

  passkeyBtn.addEventListener('click', () => {
    if (isBusy) return;
    isBusy = true;
    passkeyBtn.disabled = true;
    googleBtn.disabled = true;
    submitBtn.disabled = true;
    passkeyBtnLabel.textContent = 'Verifying…';
    showFeedback('Waiting for device passkey confirmation…', 'passkey');

    window.setTimeout(() => {
      isBusy = false;
      passkeyBtn.disabled = false;
      googleBtn.disabled = false;
      submitBtn.disabled = false;
      passkeyBtnLabel.textContent = 'Passkey';
      const account = emailInput.value.trim() || 'claire@kestrelstudio.co';
      completeSignIn({ account, method: 'Device Passkey (WebAuthn)' });
    }, 850);
  });

  /* ---------------- Forgot Password Flow ---------------- */
  forgotPasswordBtn.addEventListener('click', () => {
    if (isBusy) return;
    hideFeedback();
    clearAllErrors();
    if (emailInput.value.trim()) {
      resetEmailInput.value = emailInput.value.trim();
    }
    switchView('reset');
    resetEmailInput.focus();
  });

  resetBackBtn.addEventListener('click', () => {
    if (isBusy) return;
    clearAllErrors();
    switchView('auth');
    emailInput.focus();
  });

  resetForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isBusy) return;
    if (!validateEmailField(resetEmailInput, resetEmailError)) {
      triggerShake();
      resetEmailInput.focus();
      return;
    }

    isBusy = true;
    resetSubmitBtn.disabled = true;
    resetBtnLabel.textContent = 'Sending link…';
    resetBtnSpinner.classList.remove('hidden');

    window.setTimeout(() => {
      isBusy = false;
      resetSubmitBtn.disabled = false;
      resetBtnLabel.textContent = 'Send recovery link';
      resetBtnSpinner.classList.add('hidden');

      const target = resetEmailInput.value.trim();
      emailInput.value = target;
      switchView('auth');
      showFeedback(`Password reset link sent to ${target}. Check your inbox.`, 'mark_email_read');
    }, 750);
  });

  /* ---------------- SAML SSO Flow ---------------- */
  samlSsoBtn.addEventListener('click', () => {
    if (isBusy) return;
    hideFeedback();
    clearAllErrors();
    const currentEmail = emailInput.value.trim();
    if (currentEmail.includes('@')) {
      samlDomainInput.value = currentEmail.split('@')[1];
    }
    switchView('saml');
    samlDomainInput.focus();
  });

  samlBackBtn.addEventListener('click', () => {
    if (isBusy) return;
    clearAllErrors();
    switchView('auth');
    emailInput.focus();
  });

  samlDomainInput.addEventListener('input', () => {
    if (samlDomainInput.hasAttribute('aria-invalid')) {
      setFieldError(samlDomainInput, samlDomainError, false);
    }
  });

  samlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isBusy) return;
    const raw = samlDomainInput.value.trim();
    const isValid = EMAIL_REGEX.test(raw) || DOMAIN_REGEX.test(raw);
    if (!isValid) {
      setFieldError(samlDomainInput, samlDomainError, true);
      triggerShake();
      samlDomainInput.focus();
      return;
    }

    setFieldError(samlDomainInput, samlDomainError, false);
    isBusy = true;
    samlSubmitBtn.disabled = true;
    samlBtnLabel.textContent = 'Routing to IdP…';
    samlBtnSpinner.classList.remove('hidden');

    window.setTimeout(() => {
      isBusy = false;
      samlSubmitBtn.disabled = false;
      samlBtnLabel.textContent = 'Continue with SAML SSO';
      samlBtnSpinner.classList.add('hidden');
      const account = raw.includes('@') ? raw : `claire@${raw}`;
      completeSignIn({ account, method: 'Enterprise SAML 2.0' });
    }, 850);
  });

  /* ---------------- Sign Out ---------------- */
  signoutBtn.addEventListener('click', () => {
    passwordInput.value = '';
    passwordInput.type = 'password';
    togglePasswordIcon.textContent = 'visibility';
    togglePasswordBtn.setAttribute('aria-pressed', 'false');
    setAuthMode('signin');
    emailInput.focus();
  });

  /* ---------------- Footer Info Modal ---------------- */
  const MODAL_CONTENT = {
    privacy: {
      title: 'Privacy Policy',
      body: 'Kestrel Studio encrypts all workspace sessions in transit with TLS 1.3 and stores credentials using hardware-isolated keys. We never sell editorial drafts or telemetry.',
    },
    terms: {
      title: 'Terms of Service',
      body: 'Access to Issue 04 workspaces is governed by your organization’s studio agreement. All published drafts remain the intellectual property of their authors.',
    },
    status: {
      title: 'System Status',
      body: 'All systems operational — Authentication Edge (99.99% uptime), Editorial Sync, and Passkey/SAML gateways are responding normally (~24ms latency).',
    },
  };

  function openModal(type, triggerEl) {
    const data = MODAL_CONTENT[type];
    if (!data) return;
    lastModalTrigger = triggerEl;
    modalTitle.textContent = data.title;
    modalBody.textContent = data.body;
    infoModal.classList.remove('hidden');
    modalCloseBtn.focus();
  }

  function closeModal() {
    infoModal.classList.add('hidden');
    if (lastModalTrigger) {
      lastModalTrigger.focus();
      lastModalTrigger = null;
    }
  }

  document.querySelectorAll('.footer-modal-trigger').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.modal, btn));
  });

  modalCloseBtn.addEventListener('click', closeModal);
  modalOkBtn.addEventListener('click', closeModal);
  infoModal.addEventListener('click', (e) => {
    if (e.target === infoModal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !infoModal.classList.contains('hidden')) {
      closeModal();
    }
  });

  initTheme();
})();
