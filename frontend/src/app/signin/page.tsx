"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, loginSession } from "@/lib/api";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; icon: string } | null>(
    null
  );

  async function completeLogin(
    targetEmail: string,
    authProvider: "email" | "google" | "passkey",
    successMsg: string,
    icon: string
  ) {
    try {
      await loginSession(targetEmail, undefined, authProvider);
      setFeedback({ text: successMsg, icon });
      window.setTimeout(() => router.push("/"), 400);
    } catch (err) {
      setFeedback({
        text:
          err instanceof ApiError
            ? err.message
            : "Unable to sign in right now.",
        icon: "error",
      });
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const validPw = password.length > 0;
    setEmailError(!validEmail);
    setPasswordError(!validPw);

    if (validEmail && validPw) {
      void completeLogin(
        email.trim(),
        "email",
        `Signed in as ${email.trim()}. Opening Aura...`,
        "check_circle"
      );
    }
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col justify-between px-6 py-6 md:px-12 md:py-8">
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center gap-2.5 group shrink-0">
          <span className="w-9 h-9 rounded-[12px] bg-light-primary text-light-on-primary inline-flex items-center justify-center group-hover:bg-light-primary-container transition-colors">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 19L12 5L19 19H14.5L12 13.5L9.5 19H5Z" fill="currentColor" />
              <circle cx="12" cy="17" r="1.75" className="fill-accent" />
            </svg>
          </span>
          <span className="font-headline text-[28px] text-light-on-surface tracking-tight">
            Kestrel Studio
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-[14px] font-medium transition-colors"
        >
          Open Aura
        </Link>
      </header>

      <main className="w-full max-w-6xl mx-auto my-auto py-8 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <section className="order-2 lg:order-1 lg:col-span-6 xl:col-span-7 flex flex-col gap-6">
            <div className="flex flex-col gap-4 max-w-xl">
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/50">
                <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant">
                  Issue 04 workspace now live
                </span>
              </div>

              <h1 className="font-display text-[36px] md:text-[56px] leading-[1.08] tracking-tight text-light-on-surface">
                A quiet place to publish your best work.
              </h1>

              <p className="font-body text-[16px] text-light-on-surface-variant max-w-prose">
                Draft, review, and ship editorial issues with your studio in one
                calm workspace—built without noisy feeds or status clutter.
              </p>
            </div>
          </section>

          <section className="order-1 lg:order-2 lg:col-span-6 xl:col-span-5 flex justify-center lg:justify-end">
            <article className="w-full max-w-md p-6 sm:p-8 rounded-[24px] bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-lg flex flex-col gap-6">
              <header className="flex flex-col gap-1">
                <h2 className="font-headline text-[32px] text-light-on-surface">
                  Sign in
                </h2>
                <p className="font-body text-[14px] text-light-on-surface-variant">
                  Enter your workspace credentials or continue with SSO.
                </p>
              </header>

              {feedback && (
                <div
                  role="status"
                  className="px-4 py-3 rounded-[12px] bg-light-surface-container-low border border-light-outline-variant/60 flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-light-primary text-[18px] mt-0.5">
                    {feedback.icon}
                  </span>
                  <p className="font-body text-[13px] text-light-on-surface">
                    {feedback.text}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void completeLogin(
                      email.trim() || "claire@kestrelstudio.co",
                      "google",
                      "Signed in with Google Workspace. Opening Aura...",
                      "verified_user"
                    );
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[12px] bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low font-label text-[14px] font-medium cursor-pointer transition-colors"
                >
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void completeLogin(
                      email.trim() || "claire@kestrelstudio.co",
                      "passkey",
                      "Device passkey verified. Opening Aura...",
                      "passkey"
                    );
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[12px] bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container border border-light-outline-variant/60 font-label text-[14px] font-medium cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-light-primary text-[18px]">
                    passkey
                  </span>
                  Passkey
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                <label className="flex flex-col gap-1 w-full">
                  <span className="font-label text-[14px] font-medium text-light-on-surface">
                    Work email
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="claire@kestrelstudio.co"
                    className="w-full px-4 py-3 rounded-[12px] bg-light-surface-container-low text-light-on-surface border border-transparent focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none text-[14px]"
                  />
                  {emailError && (
                    <span className="text-[13px] text-light-error">
                      Enter a valid email address to continue.
                    </span>
                  )}
                </label>

                <div className="flex flex-col gap-1 w-full">
                  <label className="font-label text-[14px] font-medium text-light-on-surface">
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-4 pr-12 py-3 rounded-[12px] bg-light-surface-container-low text-light-on-surface border border-transparent focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none text-[14px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 w-9 h-9 inline-flex items-center justify-center rounded-[8px] text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>
                  {passwordError && (
                    <span className="text-[13px] text-light-error">
                      Enter your password to sign in.
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-[12px] bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-[14px] font-medium cursor-pointer transition-colors"
                >
                  <span>Sign in to workspace</span>
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </button>
              </form>
            </article>
          </section>
        </div>
      </main>
    </div>
  );
}
