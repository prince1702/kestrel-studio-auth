(() => {
  'use strict';

  const SESSION_KEY = 'kestrel-session';

  function getSession() {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  const session = getSession();
  if (!session) {
    window.location.replace('index.html');
    return;
  }

  // Session header elements
  const sessionUserEmail = document.getElementById('session-user-email');
  const signoutBtn = document.getElementById('signout-btn');

  if (sessionUserEmail) {
    sessionUserEmail.textContent = session.account || 'claire@kestrelstudio.co';
  }

  if (signoutBtn) {
    signoutBtn.addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      window.location.href = 'index.html';
    });
  }

  // Floating Cursor Bot (Aura) + Interactive Field Canvas elements
  const stage = document.getElementById('orb-stage');
  const glow = document.getElementById('cursor-glow');
  const orbBtn = document.getElementById('floating-orb-btn');
  const orbMagnetic = document.getElementById('orb-magnetic');
  const orbShell = document.getElementById('orb-shell');
  const orbCore = document.getElementById('orb-core');
  const orbEyes = document.getElementById('orb-eyes');
  const orbGlare = document.getElementById('orb-glare');
  const eyeLeft = document.getElementById('eye-left');
  const eyeRight = document.getElementById('eye-right');
  const pulseRing = document.getElementById('pulse-ring');
  const gazeLabel = document.getElementById('gaze-label');
  const bubble = document.getElementById('orb-bubble');
  const bubbleText = document.getElementById('orb-bubble-text');
  const particleCanvas = document.getElementById('particle-canvas');
  const ctx = particleCanvas ? particleCanvas.getContext('2d') : null;

  let pointerActive = false;
  let pointerStageX = 240;
  let pointerStageY = 190;
  let prevPointerX = 240;
  let prevPointerY = 190;
  const trail = [];
  let bokeh = [];
  let time = 0;

  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let proximity = 0;
  let currentProx = 0;
  let bubbleOpen = false;
  let msgIndex = 0;

  const messages = [
    'Locked onto your cursor — ready when you are.',
    'Smooth 3D parallax gaze follows every move.',
    'Tap anytime to pulse or summon quick help.',
  ];

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initScene() {
    if (!particleCanvas) return;
    particleCanvas.width = stage.clientWidth || window.innerWidth;
    particleCanvas.height = stage.clientHeight || window.innerHeight;
    pointerStageX = particleCanvas.width / 2;
    pointerStageY = particleCanvas.height / 2;
    prevPointerX = pointerStageX;
    prevPointerY = pointerStageY;

    bokeh = [];
    const bokehCount = Math.min(22, Math.max(12, Math.round((particleCanvas.width * particleCanvas.height) / 48000)));
    for (let i = 0; i < bokehCount; i++) {
      bokeh.push({
        x: Math.random() * particleCanvas.width,
        y: Math.random() * particleCanvas.height,
        r: 18 + Math.random() * 44,
        depth: 0.25 + Math.random() * 0.75,
        speed: 0.004 + Math.random() * 0.008,
        phase: Math.random() * Math.PI * 2,
        warm: i % 4 === 0,
      });
    }
  }

  if (particleCanvas && ctx) {
    initScene();
    window.addEventListener('resize', initScene);
  }

  function updatePointer(clientX, clientY) {
    const stageRect = stage.getBoundingClientRect();
    pointerActive = true;
    prevPointerX = pointerStageX;
    prevPointerY = pointerStageY;
    pointerStageX = clientX - stageRect.left;
    pointerStageY = clientY - stageRect.top;

    if (!reducedMotion) {
      const speed = Math.hypot(pointerStageX - prevPointerX, pointerStageY - prevPointerY);
      trail.push({
        x: pointerStageX,
        y: pointerStageY,
        r: Math.min(28, 8 + speed * 0.45),
        alpha: 0.55,
        warm: trail.length % 3 === 0,
      });
      if (trail.length > 24) trail.shift();
    }

    const relX = (pointerStageX / stageRect.width) * 100;
    const relY = (pointerStageY / stageRect.height) * 100;

    glow.style.opacity = '1';
    glow.style.background = `radial-gradient(280px circle at ${relX.toFixed(1)}% ${relY.toFixed(1)}%, rgba(144, 208, 229, 0.28), rgba(224, 122, 95, 0.08) 45%, transparent 72%)`;

    const rect = orbBtn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = Math.min(260, Math.max(175, Math.min(stageRect.width, stageRect.height) * 0.45));

    targetX = Math.max(-1, Math.min(1, dx / maxDist));
    targetY = Math.max(-1, Math.min(1, dy / maxDist));
    proximity = Math.max(0, Math.min(1, 1 - dist / 180));

    const horiz = targetX < -0.2 ? 'left' : targetX > 0.2 ? 'right' : '';
    const vert = targetY < -0.2 ? 'top' : targetY > 0.2 ? 'bottom' : '';
    if (horiz || vert) {
      gazeLabel.textContent = `Looking: ${[vert, horiz].filter(Boolean).join('-')}`;
    } else {
      gazeLabel.textContent = 'Looking: center';
    }
  }

  function resetPointer() {
    pointerActive = false;
    targetX = 0;
    targetY = 0;
    proximity = 0;
    glow.style.opacity = '0';
    gazeLabel.textContent = 'Move cursor anywhere';
  }

  window.addEventListener('pointermove', (e) => {
    updatePointer(e.clientX, e.clientY);
  });

  window.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );

  document.addEventListener('pointerleave', resetPointer);

  function drawAuroraWave(w, h, baseY, amp, freq, phaseShift, colorTop, colorBottom, cursorBend) {
    const step = Math.max(8, Math.round(w / 90));
    const influenceRadius = Math.max(160, w * 0.24);

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += step) {
      const normX = x / w;
      const distToCursor = pointerActive ? Math.abs(x - pointerStageX) : Math.abs(x - w * 0.5);
      const influence = Math.max(0, 1 - distToCursor / influenceRadius);
      const bend = influence * influence * cursorBend * (pointerActive ? currentY * 34 - 14 : -10);
      const y =
        baseY +
        Math.sin(normX * freq + time * 0.022 + phaseShift + currentX * 1.4) * amp +
        Math.cos(normX * (freq * 0.6) - time * 0.015) * (amp * 0.45) +
        bend;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - amp * 2, 0, h);
    grad.addColorStop(0, colorTop);
    grad.addColorStop(1, colorBottom);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp luminous crest line along the wave top
    ctx.beginPath();
    for (let x2 = 0; x2 <= w; x2 += step) {
      const normX2 = x2 / w;
      const distToCursor2 = pointerActive ? Math.abs(x2 - pointerStageX) : Math.abs(x2 - w * 0.5);
      const influence2 = Math.max(0, 1 - distToCursor2 / influenceRadius);
      const bend2 = influence2 * influence2 * cursorBend * (pointerActive ? currentY * 34 - 14 : -10);
      const y2 =
        baseY +
        Math.sin(normX2 * freq + time * 0.022 + phaseShift + currentX * 1.4) * amp +
        Math.cos(normX2 * (freq * 0.6) - time * 0.015) * (amp * 0.45) +
        bend2;
      if (x2 === 0) ctx.moveTo(x2, y2);
      else ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = colorTop.replace(/0\.[0-9]+\)/, '0.45)');
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  function tick() {
    const ease = reducedMotion ? 1 : 0.13;
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    currentProx += (proximity - currentProx) * 0.1;
    if (!reducedMotion) {
      time += 1;
    }

    if (ctx && particleCanvas) {
      const w = particleCanvas.width;
      const h = particleCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Soft parallaxing depth bokeh orbs
      for (let b = 0; b < bokeh.length; b++) {
        const bk = bokeh[b];
        const bx = bk.x - currentX * 24 * bk.depth + Math.sin(time * bk.speed + bk.phase) * 8;
        const by = bk.y - currentY * 16 * bk.depth + Math.cos(time * bk.speed + bk.phase) * 6;
        const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, bk.r);
        if (bk.warm) {
          bGrad.addColorStop(0, 'rgba(224, 122, 95, 0.16)');
          bGrad.addColorStop(1, 'rgba(224, 122, 95, 0)');
        } else {
          bGrad.addColorStop(0, 'rgba(144, 208, 229, 0.14)');
          bGrad.addColorStop(1, 'rgba(144, 208, 229, 0)');
        }
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, by, bk.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Layered fluid aurora ribbons that bend around the cursor
      drawAuroraWave(w, h, h * 0.56, 32, 4.2, 0.0, 'rgba(15, 92, 110, 0.34)', 'rgba(15, 20, 21, 0)', 0.9);
      drawAuroraWave(w, h, h * 0.64, 26, 5.4, 1.8, 'rgba(144, 208, 229, 0.18)', 'rgba(15, 20, 21, 0)', 1.15);
      drawAuroraWave(w, h, h * 0.72, 22, 6.2, 3.4, 'rgba(224, 122, 95, 0.15)', 'rgba(15, 20, 21, 0)', 1.3);

      // 3. Reactive cursor light trail
      for (let t = trail.length - 1; t >= 0; t--) {
        const tr = trail[t];
        tr.alpha *= 0.9;
        tr.r *= 0.97;
        if (tr.alpha < 0.02) {
          trail.splice(t, 1);
          continue;
        }
        const tGrad = ctx.createRadialGradient(tr.x, tr.y, 0, tr.x, tr.y, tr.r);
        tGrad.addColorStop(
          0,
          tr.warm ? `rgba(224, 122, 95, ${tr.alpha.toFixed(3)})` : `rgba(178, 235, 255, ${tr.alpha.toFixed(3)})`
        );
        tGrad.addColorStop(1, 'rgba(15, 20, 21, 0)');
        ctx.fillStyle = tGrad;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    orbMagnetic.style.transform = `translate(${(currentX * 14).toFixed(2)}px, ${(currentY * 10).toFixed(2)}px)`;
    orbShell.style.transform = `rotate(${(currentX * 5).toFixed(2)}deg)`;
    orbEyes.style.transform = `translate(${(currentX * 15).toFixed(2)}px, ${(currentY * 11).toFixed(2)}px)`;
    orbCore.style.transform = `translate(${(currentX * 18).toFixed(2)}px, ${(currentY * 14).toFixed(2)}px) scale(${(1 + currentProx * 0.14).toFixed(2)})`;
    orbGlare.style.transform = `translate(${(-currentX * 4).toFixed(2)}px, ${(-currentY * 3).toFixed(2)}px)`;

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function scheduleBlink() {
    const delay = 2800 + Math.random() * 2400;
    window.setTimeout(() => {
      eyeLeft.style.transition = 'transform 85ms ease-in-out';
      eyeRight.style.transition = 'transform 85ms ease-in-out';
      eyeLeft.style.transform = 'scaleY(0.12)';
      eyeRight.style.transform = 'scaleY(0.12)';
      window.setTimeout(() => {
        eyeLeft.style.transform = 'scaleY(1)';
        eyeRight.style.transform = 'scaleY(1)';
        scheduleBlink();
      }, 115);
    }, delay);
  }
  scheduleBlink();

  orbBtn.addEventListener('click', () => {
    bubbleOpen = !bubbleOpen;
    if (bubbleOpen) {
      msgIndex = (msgIndex + 1) % messages.length;
      bubbleText.textContent = messages[msgIndex];
      bubble.classList.remove('opacity-0', 'translate-y-2');
      bubble.classList.add('opacity-100', 'translate-y-0');
    } else {
      bubble.classList.add('opacity-0', 'translate-y-2');
      bubble.classList.remove('opacity-100', 'translate-y-0');
    }

    pulseRing.style.transition = 'none';
    pulseRing.style.transform = 'scale(1)';
    pulseRing.style.opacity = '0.75';
    requestAnimationFrame(() => {
      pulseRing.style.transition = 'transform 520ms cubic-bezier(0.2, 0, 0, 1), opacity 520ms ease-out';
      pulseRing.style.transform = 'scale(1.42)';
      pulseRing.style.opacity = '0';
    });
  });
})();
