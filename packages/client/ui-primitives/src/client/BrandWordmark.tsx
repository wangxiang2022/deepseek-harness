import type { IconProps } from './icons/props.ts'

/** Display options for the brand wordmark. */
export interface BrandWordmarkProps extends IconProps {
  /** Whether to include the leading brand mark; defaults to true. */
  includeMark?: boolean | undefined
}

/**
 * Render the brand wordmark.
 * @param props.size - height in px (default 24; width follows the selected artwork).
 * @param props.className - extra class for layout placement.
 * @param props.includeMark - whether to include the leading brand mark.
 * @returns the wordmark svg (aria-hidden decorative brand art).
 */
export function BrandWordmark({ size = 24, className, includeMark = true }: BrandWordmarkProps) {
  const width = includeMark ? 182 : 156
  return (
    <svg
      width={(size * width) / 24}
      height={size}
      className={className}
      viewBox={includeMark ? '0 0 182 24' : '26 0 156 24'}
      fill="none"
      aria-hidden="true"
    >
      {includeMark && (
        <svg x="3" y="3.52185" width="17.0435" height="17.0435" viewBox="0 0 240 240" overflow="visible">
          <defs>
            <linearGradient id="brand-wordmark-gold" x1="0" y1="0" x2=".2" y2="1">
              <stop offset="0" stopColor="#BE8C35" />
              <stop offset="0.55" stopColor="#A27527" />
              <stop offset="1" stopColor="#745216" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r="106" stroke="url(#brand-wordmark-gold)" strokeWidth="8" />
          <path d="M120,40 C96,50 72,68 54,96" stroke="currentColor" strokeWidth="17.5" strokeLinecap="round" />
          <path d="M120,40 C144,50 168,68 186,96" stroke="url(#brand-wordmark-gold)" strokeWidth="17.5" strokeLinecap="round" />
          <rect x="78" y="120" width="84" height="84" rx="15" ry="15" stroke="currentColor" strokeWidth="17" />
          <path d="M120,149.5 C122.12,157 125,159.88 132.5,162 C125,164.12 122.12,167 120,174.5 C117.88,167 115,164.12 107.5,162 C115,159.88 117.88,157 120,149.5 Z" fill="url(#brand-wordmark-gold)" />
        </svg>
      )}
      <text
        x={includeMark ? 30 : 26}
        y="17.5"
        fill="currentColor"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontSize="15"
        fontWeight="600"
        letterSpacing="0.2"
      >
        Smart Workbench
      </text>
    </svg>
  )
}
