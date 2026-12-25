import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Keyboard,
  Loader2,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuthSession } from '@/types/catalog';
import type { GlyphLabels } from '@/types/navigation';

export interface SignInModalProps {
  isOpen: boolean;
  session: AuthSession;
  glyphs: GlyphLabels;
  onSubmitEmail: (email: string) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

export function SignInModal({
  isOpen,
  session,
  glyphs,
  onSubmitEmail,
  onClose,
}: SignInModalProps) {
  const [email, setEmail] = useState(session.email ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const doneButtonRef = useRef<HTMLButtonElement | null>(null);

  const hasBridge =
    typeof window !== 'undefined' && Boolean(window.dropoutBridge);

  const hasSteamKeyboard =
    typeof window !== 'undefined' &&
    Boolean(window.dropoutBridge?.app.openSteamKeyboard);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setConfirmationMessage(null);
    setEmail(session.email ?? '');
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, session.email]);

  useEffect(() => {
    if (confirmationMessage) {
      doneButtonRef.current?.focus();
    }
  }, [confirmationMessage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!hasBridge && (!trimmed || !trimmed.includes('@') || !trimmed.includes('.'))) {
      setErrorMessage('Please enter a valid Dropout.tv account email address.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const result = await onSubmitEmail(trimmed);
      if (result.ok) {
        setConfirmationMessage(
          result.message ||
            (hasBridge
              ? 'Signed in to your official Dropout.tv account.'
              : 'Check your inbox for your official Dropout.tv sign-in link.')
        );
      } else {
        setErrorMessage(
          result.message ||
            (hasBridge
              ? 'Sign-in did not complete. Please try again.'
              : 'Unable to send sign-in link. Please try again.')
        );
      }
    } catch {
      setErrorMessage(
        hasBridge
          ? 'Something went wrong while opening Dropout.tv sign-in.'
          : 'Something went wrong while requesting your sign-in link.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenSteamKeyboard = async () => {
    const fn = window.dropoutBridge?.app.openSteamKeyboard;
    if (!fn) return;
    const result = await fn(email);
    if (typeof result === 'string') {
      setEmail(result);
    }
  };

  return (
    <div
      className="signin-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="signin-card">
        <div className="signin-brand-bar" aria-hidden="true" />

        <button
          type="button"
          className="signin-close-btn"
          onClick={onClose}
          aria-label="Close sign-in modal"
        >
          <X size={20} />
        </button>

        {confirmationMessage ? (
          <div className="signin-confirmation">
            <div className="signin-confirm-icon" aria-hidden="true">
              <CheckCircle2 size={42} />
            </div>
            <h2 id="signin-modal-title" className="signin-title">
              {hasBridge ? 'Signed In' : 'Magic Link Sent'}
            </h2>
            {email.trim() ? (
              <p className="signin-confirm-email">{email.trim()}</p>
            ) : null}
            <p className="signin-description">{confirmationMessage}</p>
            <div className="signin-actions">
              <button
                ref={doneButtonRef}
                type="button"
                className="signin-btn signin-btn--primary"
                onClick={onClose}
              >
                <span>Done</span>
                <kbd className="tv-glyph tv-glyph--dark">{glyphs.select}</kbd>
              </button>
            </div>
          </div>
        ) : (
          <div className="signin-form-wrap">
            <div className="signin-eyebrow">
              <Mail size={16} aria-hidden="true" />
              <span>{hasBridge ? 'Official Dropout.tv Sign-In' : 'Dropout.tv Magic Link'}</span>
            </div>

            <h2 id="signin-modal-title" className="signin-title">
              {hasBridge ? 'Sign in to Dropout.tv' : 'Email me a sign-in link'}
            </h2>

            <p className="signin-description">
              {hasBridge
                ? 'Opens the official Dropout.tv login window supporting magic link or password sign-in. Optionally enter your email to pre-fill it.'
                : "Enter the email connected to your Dropout subscription. We'll send a one-time sign-in link—no password typing with a controller required."}
            </p>

            <div className="signin-trust-note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                Your email and session cookie are only used directly with official{' '}
                <strong>Dropout.tv</strong> authentication—never shared with third
                parties.
              </span>
            </div>

            <form className="signin-form" onSubmit={handleSubmit}>
              <label className="signin-label" htmlFor="dropout-signin-email">
                Account Email
              </label>

              <div className="signin-input-row">
                <input
                  ref={inputRef}
                  id="dropout-signin-email"
                  type="email"
                  className="signin-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={isSubmitting}
                />
                {hasSteamKeyboard ? (
                  <button
                    type="button"
                    className="signin-steam-kb-btn"
                    onClick={handleOpenSteamKeyboard}
                    aria-label="Open Steam keyboard"
                  >
                    <Keyboard size={18} />
                  </button>
                ) : null}
              </div>

              {errorMessage ? (
                <p className="signin-error" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <div className="signin-actions">
                <button
                  type="submit"
                  className="signin-btn signin-btn--primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={18} className="signin-spinner" aria-hidden="true" />
                      <span>{hasBridge ? 'Waiting for Sign-In…' : 'Sending Link…'}</span>
                    </>
                  ) : (
                    <>
                      <Mail size={18} aria-hidden="true" />
                      <span>{hasBridge ? 'Open Dropout.tv Sign-In' : 'Send Magic Sign-In Link'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="signin-btn signin-btn--ghost"
                  onClick={onClose}
                  disabled={isSubmitting}
                >
                  <kbd className="tv-glyph">{glyphs.back}</kbd>
                  <span>Cancel</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
