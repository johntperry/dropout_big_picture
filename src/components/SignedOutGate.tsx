import { Loader2, LogIn, Power, Settings, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import type { GlyphLabels } from '@/types/navigation';

export const SIGNED_OUT_ACTION_COUNT = 3;

export interface SignedOutGateProps {
  focusedIndex: number;
  isSigningIn: boolean;
  errorMessage: string | null;
  isLiveMode: boolean;
  glyphs: GlyphLabels;
  onSignIn: () => void;
  onOpenSettings: () => void;
  onExit: () => void;
  onHoverIndex: (idx: number) => void;
}

export function SignedOutGate({
  focusedIndex,
  isSigningIn,
  errorMessage,
  isLiveMode,
  glyphs,
  onSignIn,
  onOpenSettings,
  onExit,
  onHoverIndex,
}: SignedOutGateProps) {
  return (
    <section
      className="signed-out-gate"
      aria-label="Sign in to Dropout Big Picture"
    >
      <div className="signed-out-gate__ambient" aria-hidden="true" />

      <div className="signed-out-gate__panel">
        <div className="signed-out-gate__brand">
          <BrandMark expanded />
        </div>

        <h1 className="signed-out-gate__title">Sign in to Dropout.tv</h1>

        <p className="signed-out-gate__copy">
          {isLiveMode
            ? 'Connect your official Dropout.tv subscription to browse shows, resume episodes, and stream in 10-foot Big Picture mode.'
            : 'Sign in with your Dropout.tv account email to access your catalog, watchlist, and Continue Watching queue.'}
        </p>

        <div className="signed-out-gate__trust">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>
            Official <strong>Dropout.tv</strong> login — your credentials and session
            stay directly with Dropout.tv.
          </span>
        </div>

        {errorMessage ? (
          <p className="signed-out-gate__error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <div className="signed-out-gate__actions">
          <button
            type="button"
            className={`signed-out-gate__btn signed-out-gate__btn--primary ${
              focusedIndex === 0 ? 'is-focused' : ''
            }`}
            data-focused={focusedIndex === 0}
            disabled={isSigningIn}
            onClick={() => {
              onHoverIndex(0);
              onSignIn();
            }}
            onMouseEnter={() => onHoverIndex(0)}
          >
            {isSigningIn ? (
              <>
                <Loader2
                  size={20}
                  className="signin-spinner"
                  aria-hidden="true"
                />
                <span>Waiting for Dropout.tv Sign-In…</span>
              </>
            ) : (
              <>
                <LogIn size={20} aria-hidden="true" />
                <span>Sign In to Dropout.tv</span>
                <kbd className="tv-glyph tv-glyph--dark">{glyphs.select}</kbd>
              </>
            )}
          </button>

          <div className="signed-out-gate__secondary-row">
            <button
              type="button"
              className={`signed-out-gate__btn signed-out-gate__btn--secondary ${
                focusedIndex === 1 ? 'is-focused' : ''
              }`}
              data-focused={focusedIndex === 1}
              onClick={() => {
                onHoverIndex(1);
                onOpenSettings();
              }}
              onMouseEnter={() => onHoverIndex(1)}
            >
              <Settings size={18} aria-hidden="true" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              className={`signed-out-gate__btn signed-out-gate__btn--secondary ${
                focusedIndex === 2 ? 'is-focused' : ''
              }`}
              data-focused={focusedIndex === 2}
              onClick={() => {
                onHoverIndex(2);
                onExit();
              }}
              onMouseEnter={() => onHoverIndex(2)}
            >
              <Power size={18} aria-hidden="true" />
              <span>Exit Big Picture</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
