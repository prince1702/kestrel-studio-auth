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

  // Floating Cursor Bot (Aura) elements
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

  function updatePointer(clientX, clientY) {
    const stageRect = stage.getBoundingClientRect();
    const relX = ((clientX - stageRect.left) / stageRect.width) * 100;
    const relY = ((clientY - stageRect.top) / stageRect.height) * 100;

    glow.style.opacity = '1';
    glow.style.background = `radial-gradient(280px circle at ${relX.toFixed(1)}% ${relY.toFixed(1)}%, rgba(144, 208, 229, 0.16), transparent 70%)`;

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

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tick() {
    const ease = reducedMotion ? 1 : 0.13;
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    currentProx += (proximity - currentProx) * 0.1;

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
