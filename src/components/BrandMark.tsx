export interface BrandMarkProps {
  expanded: boolean;
}

export function BrandMark({ expanded }: BrandMarkProps) {
  return (
    <div
      className={`brand-mark${expanded ? ' brand-mark--expanded' : ''}`}
      aria-label="Dropout Big Picture"
    >
      <div className="brand-mark__emblem" aria-hidden="true">
        <svg
          className="brand-mark__svg"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Bold geometric Dropout "D" + Play chevron */}
          <path
            d="M5.5 4.5H14.5C20.0228 4.5 24 8.47715 24 14C24 19.5228 20.0228 23.5 14.5 23.5H5.5V4.5Z"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 10.2L17.8 14L11.5 17.8V10.2Z"
            fill="currentColor"
          />
        </svg>
      </div>

      <div className="brand-mark__text">
        <span className="brand-mark__wordmark">DROPOUT</span>
        <span className="brand-mark__sub">BIG PICTURE</span>
      </div>
    </div>
  );
}
