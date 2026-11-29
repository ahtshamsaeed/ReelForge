export function Logo({ markOnly = false }: { markOnly?: boolean }) {
  const gradientSuffix = markOnly ? "mark" : "lockup";

  return (
    <span className="brand-lockup" aria-label="ReelForge">
      <svg className="brand-symbol" viewBox="0 0 80 80" fill="none" role="img" aria-label="ReelForge standalone symbol">
        <defs>
          <linearGradient id={`reelforge-red-${gradientSuffix}`} x1="12" y1="8" x2="68" y2="63" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FF3449" />
            <stop offset="1" stopColor="#D80922" />
          </linearGradient>
          <linearGradient id={`reelforge-dark-${gradientSuffix}`} x1="25" y1="43" x2="69" y2="75" gradientUnits="userSpaceOnUse">
            <stop stopColor="#343B4B" />
            <stop offset="1" stopColor="#10131A" />
          </linearGradient>
        </defs>
        <path d="M11 68V19.8C11 9.5 22.2 3.1 31.1 8.2l25.3 14.6c8.8 5.1 8.7 17.8-.2 22.8L43.8 53l-9.7-5.6 13-7.5-21-12.1V68H11Z" fill={`url(#reelforge-red-${gradientSuffix})`} />
        <path d="M22 47.8h17.4c10.7 0 17.6 4.4 23.8 13.1l4 5.6c2.3 3.2 6.8 3.7 9.7 1.1L71 77.3c-7.3 5.4-17.5 3.7-23-3.6L37.8 60c-2.7-3.6-6.1-5.4-10.6-5.4H22V76H11V53c0-2.9 2.2-5.2 5.1-5.2H22Z" fill={`url(#reelforge-dark-${gradientSuffix})`} />
        <path d="m43.6 52.3 14.6-8.4c9.7-5.6 12.5-16.5 6.6-26L72.1 8c11.7 17.9 6.3 38.3-11.2 48.4l-10.2 5.9-7.1-10Z" fill={`url(#reelforge-red-${gradientSuffix})`} />
        <path d="m26.1 27.8 20.2 11.7-20.2 11.6V27.8Z" fill="#090A0D" />
      </svg>
      {!markOnly && <span><span className="brand-word">Reel<span>Forge</span></span><small className="brand-tagline">AUTOMATE · CREATE · GROW</small></span>}
    </span>
  );
}
