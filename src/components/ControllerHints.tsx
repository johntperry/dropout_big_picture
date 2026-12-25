export interface ControllerHint {
  glyph: string;
  label: string;
}

export interface ControllerHintsProps {
  hints: Array<{ glyph: string; label: string }>;
}

export function ControllerHints({ hints }: ControllerHintsProps) {
  if (hints.length === 0) {
    return null;
  }

  return (
    <aside className="controller-hints" aria-label="Controller shortcuts">
      {hints.map((hint, idx) => (
        <div key={`${hint.glyph}-${hint.label}-${idx}`} className="controller-hints__item">
          <span className="controller-hints__glyph">{hint.glyph}</span>
          <span className="controller-hints__label">{hint.label}</span>
        </div>
      ))}
    </aside>
  );
}
