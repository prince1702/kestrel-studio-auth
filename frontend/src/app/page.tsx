"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  ChatHistoryItem,
  getConversation,
  listConversations,
  streamChatMessage,
} from "@/lib/api";

interface ChatMsg {
  id: number;
  text: string;
  isUser: boolean;
  pending?: boolean;
}

const QUICK_CHIPS = [
  { label: "What can you do?", prompt: "What can you do?" },
  { label: "Cursor tracking", prompt: "How does cursor tracking work?" },
  { label: "Sign-in help", prompt: "Help me sign in" },
];

export default function AuraFloatingBotPage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const orbBtnRef = useRef<HTMLButtonElement>(null);
  const orbMagneticRef = useRef<HTMLDivElement>(null);
  const orbShellRef = useRef<SVGGElement>(null);
  const orbCoreRef = useRef<SVGCircleElement>(null);
  const orbEyesRef = useRef<SVGGElement>(null);
  const orbGlareRef = useRef<SVGEllipseElement>(null);
  const eyeLeftRef = useRef<SVGRectElement>(null);
  const eyeRightRef = useRef<SVGRectElement>(null);
  const pulseRingRef = useRef<SVGCircleElement>(null);
  const chatMessagesRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  const [gazeLabel, setGazeLabel] = useState("Move cursor anywhere");
  const [chatOpen, setChatOpen] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 1,
      text: "Hey, I'm Aura. Move your cursor anywhere or ask me a question below.",
      isUser: false,
    },
  ]);
  const msgSeqRef = useRef(2);
  const isSendingRef = useRef(false);
  const conversationIdRef = useRef<string | null>(null);

  function triggerPulse() {
    const ring = pulseRingRef.current;
    if (!ring) return;
    ring.style.transition = "none";
    ring.style.transform = "scale(1)";
    ring.style.opacity = "0.75";
    requestAnimationFrame(() => {
      ring.style.transition =
        "transform 520ms cubic-bezier(0.2, 0, 0, 1), opacity 520ms ease-out";
      ring.style.transform = "scale(1.42)";
      ring.style.opacity = "0";
    });
  }

  useEffect(() => {
    const stage = stageRef.current;
    const particleCanvas = canvasRef.current;
    const glow = glowRef.current;
    const orbBtn = orbBtnRef.current;
    if (!stage || !particleCanvas || !glow || !orbBtn) return;

    const ctx = particleCanvas.getContext("2d");
    let pointerActive = false;
    let pointerStageX = (stage.clientWidth || 480) / 2;
    let pointerStageY = (stage.clientHeight || 460) / 2;
    let prevPointerX = pointerStageX;
    let prevPointerY = pointerStageY;
    const trail: { x: number; y: number; r: number; alpha: number; warm: boolean }[] = [];
    let bokeh: {
      x: number;
      y: number;
      r: number;
      depth: number;
      speed: number;
      phase: number;
      warm: boolean;
    }[] = [];
    let time = 0;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let proximity = 0;
    let currentProx = 0;
    let rafId = 0;
    let blinkTimer: number | undefined;

    function initScene() {
      if (!stage || !particleCanvas) return;
      particleCanvas.width = stage.clientWidth || window.innerWidth;
      particleCanvas.height = stage.clientHeight || window.innerHeight;
      bokeh = [];
      const count = Math.min(20, Math.max(14, Math.round((particleCanvas.width * particleCanvas.height) / 50000)));
      for (let i = 0; i < count; i++) {
        bokeh.push({
          x: Math.random() * particleCanvas.width,
          y: Math.random() * particleCanvas.height,
          r: 14 + Math.random() * 34,
          depth: 0.25 + Math.random() * 0.75,
          speed: 0.004 + Math.random() * 0.008,
          phase: Math.random() * Math.PI * 2,
          warm: i % 4 === 0,
        });
      }
    }

    initScene();
    window.addEventListener("resize", initScene);

    function updatePointer(clientX: number, clientY: number) {
      if (!stage || !glow || !orbBtn) return;
      const stageRect = stage.getBoundingClientRect();
      pointerActive = true;
      prevPointerX = pointerStageX;
      prevPointerY = pointerStageY;
      pointerStageX = clientX - stageRect.left;
      pointerStageY = clientY - stageRect.top;

      const speed = Math.hypot(pointerStageX - prevPointerX, pointerStageY - prevPointerY);
      trail.push({
        x: pointerStageX,
        y: pointerStageY,
        r: Math.min(26, 8 + speed * 0.45),
        alpha: 0.55,
        warm: trail.length % 3 === 0,
      });
      if (trail.length > 22) trail.shift();

      const relX = (pointerStageX / stageRect.width) * 100;
      const relY = (pointerStageY / stageRect.height) * 100;
      glow.style.opacity = "1";
      glow.style.background = `radial-gradient(260px circle at ${relX.toFixed(1)}% ${relY.toFixed(1)}%, rgba(144, 208, 229, 0.28), rgba(224, 122, 95, 0.08) 45%, transparent 72%)`;

      const rect = orbBtn.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxDist = Math.min(240, Math.max(175, Math.min(stageRect.width, stageRect.height) * 0.42));

      targetX = Math.max(-1, Math.min(1, dx / maxDist));
      targetY = Math.max(-1, Math.min(1, dy / maxDist));
      proximity = Math.max(0, Math.min(1, 1 - dist / 160));

      const horiz = targetX < -0.2 ? "left" : targetX > 0.2 ? "right" : "";
      const vert = targetY < -0.2 ? "top" : targetY > 0.2 ? "bottom" : "";
      setGazeLabel(
        horiz || vert ? `Looking: ${[vert, horiz].filter(Boolean).join("-")}` : "Looking: center"
      );
    }

    function handlePointerMove(e: PointerEvent) {
      updatePointer(e.clientX, e.clientY);
    }

    function handleTouchMove(e: TouchEvent) {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    }

    function handlePointerLeave() {
      pointerActive = false;
      targetX = 0;
      targetY = 0;
      proximity = 0;
      if (glow) glow.style.opacity = "0";
      setGazeLabel("Move cursor anywhere");
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave);

    function drawAuroraWave(
      w: number,
      h: number,
      baseY: number,
      amp: number,
      freq: number,
      phaseShift: number,
      colorTop: string,
      colorBottom: string,
      cursorBend: number
    ) {
      if (!ctx) return;
      const step = Math.max(8, Math.round(w / 90));
      const influenceRadius = Math.max(160, w * 0.25);

      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += step) {
        const normX = x / w;
        const distToCursor = pointerActive ? Math.abs(x - pointerStageX) : Math.abs(x - w * 0.5);
        const influence = Math.max(0, 1 - distToCursor / influenceRadius);
        const bend =
          influence * influence * cursorBend * (pointerActive ? currentY * 34 - 14 : -10);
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

      ctx.beginPath();
      for (let x2 = 0; x2 <= w; x2 += step) {
        const normX2 = x2 / w;
        const distToCursor2 = pointerActive ? Math.abs(x2 - pointerStageX) : Math.abs(x2 - w * 0.5);
        const influence2 = Math.max(0, 1 - distToCursor2 / influenceRadius);
        const bend2 =
          influence2 * influence2 * cursorBend * (pointerActive ? currentY * 34 - 14 : -10);
        const y2 =
          baseY +
          Math.sin(normX2 * freq + time * 0.022 + phaseShift + currentX * 1.4) * amp +
          Math.cos(normX2 * (freq * 0.6) - time * 0.015) * (amp * 0.45) +
          bend2;
        if (x2 === 0) ctx.moveTo(x2, y2);
        else ctx.lineTo(x2, y2);
      }
      ctx.strokeStyle = colorTop.replace(/0\.[0-9]+\)/, "0.45)");
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    function tick() {
      const ease = 0.13;
      currentX += (targetX - currentX) * ease;
      currentY += (targetY - currentY) * ease;
      currentProx += (proximity - currentProx) * 0.1;
      time += 1;

      if (ctx && particleCanvas) {
        const w = particleCanvas.width;
        const h = particleCanvas.height;
        ctx.clearRect(0, 0, w, h);

        for (let b = 0; b < bokeh.length; b++) {
          const bk = bokeh[b];
          const bx = bk.x - currentX * 24 * bk.depth + Math.sin(time * bk.speed + bk.phase) * 8;
          const by = bk.y - currentY * 16 * bk.depth + Math.cos(time * bk.speed + bk.phase) * 6;
          const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, bk.r);
          if (bk.warm) {
            bGrad.addColorStop(0, "rgba(224, 122, 95, 0.16)");
            bGrad.addColorStop(1, "rgba(224, 122, 95, 0)");
          } else {
            bGrad.addColorStop(0, "rgba(144, 208, 229, 0.14)");
            bGrad.addColorStop(1, "rgba(144, 208, 229, 0)");
          }
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(bx, by, bk.r, 0, Math.PI * 2);
          ctx.fill();
        }

        drawAuroraWave(w, h, h * 0.56, 26, 4.2, 0.0, "rgba(15, 92, 110, 0.34)", "rgba(15, 20, 21, 0)", 0.9);
        drawAuroraWave(w, h, h * 0.64, 22, 5.4, 1.8, "rgba(144, 208, 229, 0.18)", "rgba(15, 20, 21, 0)", 1.15);
        drawAuroraWave(w, h, h * 0.72, 18, 6.2, 3.4, "rgba(224, 122, 95, 0.15)", "rgba(15, 20, 21, 0)", 1.3);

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
            tr.warm
              ? `rgba(224, 122, 95, ${tr.alpha.toFixed(3)})`
              : `rgba(178, 235, 255, ${tr.alpha.toFixed(3)})`
          );
          tGrad.addColorStop(1, "rgba(15, 20, 21, 0)");
          ctx.fillStyle = tGrad;
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (orbMagneticRef.current) {
        orbMagneticRef.current.style.transform = `translate(${(currentX * 11).toFixed(2)}px, ${(currentY * 7).toFixed(2)}px)`;
      }
      if (orbShellRef.current) {
        orbShellRef.current.style.transform = `rotate(${(currentX * 5).toFixed(2)}deg)`;
      }
      if (orbEyesRef.current) {
        orbEyesRef.current.style.transform = `translate(${(currentX * 15).toFixed(2)}px, ${(currentY * 11).toFixed(2)}px)`;
      }
      if (orbCoreRef.current) {
        orbCoreRef.current.style.transform = `translate(${(currentX * 18).toFixed(2)}px, ${(currentY * 14).toFixed(2)}px) scale(${(1 + currentProx * 0.14).toFixed(2)})`;
      }
      if (orbGlareRef.current) {
        orbGlareRef.current.style.transform = `translate(${(-currentX * 4).toFixed(2)}px, ${(-currentY * 3).toFixed(2)}px)`;
      }

      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    function scheduleBlink() {
      const delay = 2800 + Math.random() * 2400;
      blinkTimer = window.setTimeout(() => {
        if (eyeLeftRef.current && eyeRightRef.current) {
          eyeLeftRef.current.style.transition = "transform 85ms ease-in-out";
          eyeRightRef.current.style.transition = "transform 85ms ease-in-out";
          eyeLeftRef.current.style.transform = "scaleY(0.12)";
          eyeRightRef.current.style.transform = "scaleY(0.12)";
          window.setTimeout(() => {
            if (eyeLeftRef.current && eyeRightRef.current) {
              eyeLeftRef.current.style.transform = "scaleY(1)";
              eyeRightRef.current.style.transform = "scaleY(1)";
            }
            scheduleBlink();
          }, 115);
        }
      }, delay);
    }
    scheduleBlink();

    return () => {
      cancelAnimationFrame(rafId);
      if (blinkTimer) clearTimeout(blinkTimer);
      window.removeEventListener("resize", initScene);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  useEffect(() => {
    let active = true;
    listConversations()
      .then((convs) => {
        if (!active || convs.length === 0) return;
        const latest = convs[0];
        conversationIdRef.current = latest.id;
        return getConversation(latest.id);
      })
      .then((detail) => {
        if (!active || !detail || detail.messages.length === 0) return;
        setMessages(
          detail.messages.map((m) => ({
            id: msgSeqRef.current++,
            text: m.content,
            isUser: m.role === "user",
          }))
        );
      })
      .catch(() => {
        // Unauthenticated or DB unavailable: keep default Aura greeting
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (chatMessagesRef.current) {
      chatMessagesRef.current.scrollTop = chatMessagesRef.current.scrollHeight;
    }
  }, [messages]);

  async function sendUserMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSendingRef.current) return;

    isSendingRef.current = true;
    const history: ChatHistoryItem[] = messages
      .filter((m) => !m.pending && m.text.trim().length > 0)
      .slice(-20)
      .map((m) => ({
        role: m.isUser ? "user" : "assistant",
        content: m.text,
      }));

    const userId = msgSeqRef.current++;
    const thinkingId = msgSeqRef.current++;

    setMessages((prev) => [
      ...prev,
      { id: userId, text: trimmed, isUser: true },
      { id: thinkingId, text: "Thinking...", isUser: false, pending: true },
    ]);
    triggerPulse();

    let streamedText = "";
    let providerNotice = "";
    try {
      await streamChatMessage(trimmed, history, {
        conversationId: conversationIdRef.current,
        onMeta: (meta) => {
          if (meta.conversationId) {
            conversationIdRef.current = meta.conversationId;
          }
          if (meta.fallbackUsed) {
            providerNotice = `[${meta.selectedProvider} -> ${meta.actualProvider} (${meta.model})${meta.fallbackReason ? `: ${meta.fallbackReason}` : ""}]\n\n`;
          } else if (meta.selectedProvider === "auto") {
            providerNotice = `[${meta.selectedProvider} -> ${meta.actualProvider} (${meta.model})]\n\n`;
          }
        },
        onDelta: (chunk) => {
          streamedText += chunk;
          const nextText = providerNotice + streamedText;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === thinkingId ? { ...m, text: nextText, pending: false } : m
            )
          );
        },
      });

      if (!streamedText) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === thinkingId
              ? { ...m, text: "No response received from AI.", pending: false }
              : m
          )
        );
      }
    } catch (err) {
      const errorText =
        err instanceof ApiError
          ? err.message
          : "Unable to get a response from Aura right now.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === thinkingId ? { ...m, text: errorText, pending: false } : m
        )
      );
    } finally {
      isSendingRef.current = false;
      triggerPulse();
    }
  }

  return (
    <div
      ref={stageRef}
      id="orb-stage"
      className="relative w-full min-h-screen bg-dark-surface overflow-hidden flex flex-col items-center justify-between p-4 sm:p-6 select-none"
    >
      {/* Cursor-Responsive Interactive Field Canvas */}
      <canvas
        ref={canvasRef}
        id="particle-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* Ambient Cursor Glow */}
      <div
        ref={glowRef}
        id="cursor-glow"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
        style={{
          background:
            "radial-gradient(240px circle at 50% 50%, rgba(144, 208, 229, 0.22), transparent 70%)",
        }}
      />

      {/* Top Status Bar */}
      <header className="relative w-full max-w-5xl mx-auto flex items-center justify-between gap-2 z-10">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-dark-surface-container/90 border border-dark-outline-variant/60 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-accent" />
          <span className="font-body text-[12px] font-medium text-dark-on-surface">
            {gazeLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !chatOpen;
              setChatOpen(next);
              triggerPulse();
              if (next) {
                requestAnimationFrame(() => chatInputRef.current?.focus());
              }
            }}
            className="px-3 py-1.5 rounded-full bg-dark-surface-container-low hover:bg-dark-surface-container text-dark-primary font-label text-[11px] font-medium border border-dark-outline-variant/50 transition-colors cursor-pointer"
          >
            {chatOpen ? "Hide chat" : "Open chat"}
          </button>

          <Link
            href="/signin"
            className="px-3 py-1.5 rounded-full bg-dark-surface-container/90 hover:bg-dark-surface-container-high text-dark-on-surface font-label text-[11px] font-medium border border-dark-outline-variant/60 transition-colors"
          >
            Sign in
          </Link>
        </div>
      </header>

      {/* Floating Sleek Orb Companion */}
      <button
        ref={orbBtnRef}
        id="floating-orb-btn"
        type="button"
        aria-label="Interactive floating AI orb"
        onClick={() => {
          triggerPulse();
          if (!chatOpen) setChatOpen(true);
        }}
        className="relative z-10 focus:outline-none cursor-pointer bg-transparent border-0 p-0 my-auto"
      >
        <div ref={orbMagneticRef} style={{ transformOrigin: "center" }}>
          <div className="animate-orb-levitate">
            <svg
              id="orb-svg"
              className="w-32 h-32 sm:w-36 sm:h-36 overflow-visible"
              viewBox="0 0 164 164"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <radialGradient id="auraGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#90D0E5" stopOpacity="0.38" />
                  <stop offset="60%" stopColor="#0F5C6E" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0F1415" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="sphereGrad" cx="38%" cy="32%" r="68%">
                  <stop offset="0%" stopColor="#296D80" />
                  <stop offset="45%" stopColor="#0B3642" />
                  <stop offset="100%" stopColor="#06161B" />
                </radialGradient>

                <radialGradient id="coreGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#E07A5F" stopOpacity="0.45" />
                  <stop offset="55%" stopColor="#90D0E5" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#06161B" stopOpacity="0" />
                </radialGradient>

                <linearGradient
                  id="glassRim"
                  x1="28"
                  y1="26"
                  x2="136"
                  y2="138"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#90D0E5" stopOpacity="0.75" />
                  <stop offset="50%" stopColor="#206679" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#E07A5F" stopOpacity="0.45" />
                </linearGradient>

                <clipPath id="orbClip">
                  <circle cx="82" cy="82" r="52" />
                </clipPath>
              </defs>

              <circle
                cx="82"
                cy="82"
                r="78"
                fill="url(#auraGrad)"
                className="animate-aura-breathe"
              />

              <circle
                ref={pulseRingRef}
                cx="82"
                cy="82"
                r="54"
                stroke="#90D0E5"
                strokeWidth="2"
                opacity="0"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              />

              <g className="animate-orbit-spin">
                <circle
                  cx="82"
                  cy="82"
                  r="63"
                  stroke="#90D0E5"
                  strokeOpacity="0.22"
                  strokeWidth="1.25"
                  strokeDasharray="48 110 18 110"
                  strokeLinecap="round"
                />
              </g>

              <g
                ref={orbShellRef}
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              >
                <circle cx="82" cy="82" r="52" fill="url(#sphereGrad)" />

                <g clipPath="url(#orbClip)">
                  <circle
                    ref={orbCoreRef}
                    cx="82"
                    cy="88"
                    r="42"
                    fill="url(#coreGrad)"
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  />

                  <g
                    ref={orbEyesRef}
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  >
                    <rect
                      ref={eyeLeftRef}
                      x="62"
                      y="72"
                      width="11"
                      height="20"
                      rx="5.5"
                      fill="#B2EBFF"
                      style={{ transformBox: "fill-box", transformOrigin: "center" }}
                    />
                    <rect
                      ref={eyeRightRef}
                      x="91"
                      y="72"
                      width="11"
                      height="20"
                      rx="5.5"
                      fill="#B2EBFF"
                      style={{ transformBox: "fill-box", transformOrigin: "center" }}
                    />
                  </g>

                  <ellipse
                    ref={orbGlareRef}
                    cx="68"
                    cy="49"
                    rx="24"
                    ry="11"
                    transform="rotate(-18 68 49)"
                    fill="#FFFFFF"
                    opacity="0.14"
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  />
                </g>

                <circle
                  cx="82"
                  cy="82"
                  r="51.25"
                  stroke="url(#glassRim)"
                  strokeWidth="1.5"
                />
              </g>
            </svg>
          </div>
        </div>

        {/* Ground Shadow */}
        <div className="mx-auto w-20 h-2.5 rounded-full bg-light-shadow animate-shadow-float blur-[4px]" />
      </button>

      {/* Interactive Chatbot Panel */}
      {chatOpen && (
        <section
          id="chat-panel"
          aria-label="Aura AI Chatbot"
          className="relative z-10 w-full max-w-lg mx-auto rounded-[20px] bg-dark-surface-container/90 border border-dark-outline-variant/70 shadow-xl flex flex-col overflow-hidden backdrop-blur-md"
        >
          {/* Messages Thread */}
          <div
            ref={chatMessagesRef}
            className="flex flex-col gap-2 p-3 sm:p-4 h-[180px] sm:h-[210px] overflow-y-auto text-left"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`${
                  m.isUser
                    ? "self-end max-w-[85%] px-3 py-2 rounded-[14px] bg-dark-primary text-dark-on-primary"
                    : "self-start max-w-[85%] px-3 py-2 rounded-[14px] bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant/40"
                } ${m.pending ? "opacity-70" : ""}`}
              >
                <p className="font-body text-[13px] leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => void sendUserMessage(chip.prompt)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-dark-surface-container-low hover:bg-dark-primary-container text-dark-primary hover:text-dark-on-primary-container font-label text-[11px] font-medium border border-dark-outline-variant/50 transition-colors cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = chatInput;
              setChatInput("");
              void sendUserMessage(val);
            }}
            className="flex items-center gap-2 p-2.5 border-t border-dark-outline-variant/50 bg-dark-surface-container-lowest/80"
          >
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              autoComplete="off"
              placeholder="Ask Aura anything..."
              className="flex-1 px-3 py-2 rounded-[10px] bg-dark-surface-container-low text-dark-on-surface placeholder:text-dark-outline border border-transparent focus:border-dark-primary focus:outline-none font-body text-[13px]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex items-center justify-center px-3.5 py-2 rounded-[10px] bg-dark-primary text-dark-on-primary hover:bg-dark-inverse-primary hover:text-dark-on-surface font-label text-[12px] font-medium transition-colors cursor-pointer shrink-0"
            >
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
