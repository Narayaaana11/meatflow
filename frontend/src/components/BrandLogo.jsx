export default function BrandLogo({
  className = 'w-8 h-8',
  showWordmark = false,
  subtitle = 'by IndentDev',
}) {
  const mark = (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="meatflow-badge-bg" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#166534" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill="url(#meatflow-badge-bg)" />
      {/* Three-crest amber comb & beak */}
      <path
        d="M21 10.1C20.5 8.1 22.1 7.1 23.1 8.3C23.7 7 25.4 7.3 25.4 8.7C26.4 8.1 27.5 9.1 26.8 10.6C25.4 9.9 22.9 9.8 21 10.1Z"
        fill="#F59E0B"
      />
      <path d="M27.3 12.2L30.6 13.5L27.3 14.9Z" fill="#F59E0B" />
      {/* Minimalist geometric chicken silhouette */}
      <path
        d="M9.6 12.2C12.3 14.8 14.3 17.2 16.9 17.2C19.6 17.2 21.1 14.4 22.4 11.9C23.3 10.3 25.8 10.4 26.6 12.2C27.2 13.6 27.1 17.4 27.0 20.1C26.9 21.8 26.1 23.4 25.1 24.5C21.2 24.1 18.6 21.6 15.1 20.6C12.9 20.0 10.8 20.3 9.2 20.9C8.0 18.1 8.2 14.6 9.6 12.2Z"
        fill="#FFFFFF"
      />
      {/* Tapered mint flow ribbon */}
      <path
        d="M5.6 26.6C8.8 20.3 14.5 21.0 19.6 23.9C23.9 26.3 27.8 26.3 30.8 23.4C28.4 27.8 23.4 28.9 18.2 26.4C13.7 24.2 9.4 23.6 5.6 26.6Z"
        fill="#BBF7D0"
      />
    </svg>
  );

  if (!showWordmark) return mark;

  return (
    <div className="inline-flex items-center gap-sm">
      {mark}
      <div className="flex flex-col">
        <span className="font-headline text-headline-sm text-on-surface leading-none">
          MeatFlow
        </span>
        {subtitle && (
          <span className="font-label text-label-sm text-on-surface-muted mt-0.5">{subtitle}</span>
        )}
      </div>
    </div>
  );
}
