import { useId } from 'react'
import type { IconProps } from './icons/props.ts'

/** Native viewBox of the brand mark (width and height in user units). */
export const FISH_LOGO_VIEWBOX = { width: 240, height: 240 }

/**
 * Render the brand mark. Body strokes follow `currentColor` so the mark keeps
 * contrast in light and dark themes; the ring and star keep the gold accent.
 * @param props.size - square edge in px (default 24).
 * @param props.className - extra class for layout placement.
 * @returns the mark svg (aria-hidden; pair with the wordmark for accessibility).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  const id = `dsh-brand-${useId().replace(/:/gu, '')}`
  const gold = `url(#${id}-gold)`
  return (
    <svg
      width={size}
      height={size}
      className={className}
      viewBox={`0 0 ${FISH_LOGO_VIEWBOX.width} ${FISH_LOGO_VIEWBOX.height}`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="#BE8C35" />
          <stop offset="0.55" stopColor="#A27527" />
          <stop offset="1" stopColor="#745216" />
        </linearGradient>
      </defs>
      <circle cx="120" cy="120" r="106" stroke={gold} strokeWidth="8" />
      <path d="M120,40 C96,50 72,68 54,96" stroke="currentColor" strokeWidth="17.5" strokeLinecap="round" />
      <path d="M120,40 C144,50 168,68 186,96" stroke={gold} strokeWidth="17.5" strokeLinecap="round" />
      <rect x="78" y="120" width="84" height="84" rx="15" ry="15" stroke="currentColor" strokeWidth="17" />
      <path d="M120,149.5 C122.12,157 125,159.88 132.5,162 C125,164.12 122.12,167 120,174.5 C117.88,167 115,164.12 107.5,162 C115,159.88 117.88,157 120,149.5 Z" fill={gold} />
    </svg>
  )
}
