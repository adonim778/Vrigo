import React from 'react'

export interface VrigoLogoProps {
  size?: number
  withText?: boolean
  textColor?: string
  /** Kept for existing callers. Every variant now draws the same mark. */
  variant?: 'gold' | 'monochrome' | 'plum' | 'vector' | 'raster'
  className?: string
  showBackHint?: boolean
}

/**
 * The Vrigo mark: a "V" split like the two pages of an open book, with a thin gap for the spine.
 * Drawn as vector paths from the official logo pack (1024 grid) and filled with
 * `currentColor`, so it follows the theme: ivory on dark themes, ink on light ones.
 */
export const VrigoVectorMark: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 24,
  color,
  className = ''
}) => (
  <svg
    width={size}
    height={size}
    viewBox="140 170 744 684"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ display: 'block', flexShrink: 0, color: color || 'var(--text-main)' }}
    aria-hidden="true"
    focusable="false"
  >
    <path d="M160 192 H352 L498 468 V832 H474 Z" />
    <path d="M864 192 C682 192 544 320 525 484 V832 H545 Z" />
  </svg>
)

/**
 * Vrigo brand mark, optionally with the wordmark set in the app's display serif.
 */
export const VrigoLogo: React.FC<VrigoLogoProps> = ({
  size = 28,
  withText = false,
  textColor = 'var(--text-main)',
  className = ''
}) => (
  <div
    className={className}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: `${Math.max(8, Math.round(size * 0.35))}px`,
      userSelect: 'none',
      flexShrink: 0
    }}
  >
    <VrigoVectorMark size={size} />
    {withText && (
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 500,
          fontSize: `${Math.round(size * 0.82)}px`,
          letterSpacing: '-0.01em',
          lineHeight: 1,
          color: textColor
        }}
      >
        Vrigo
      </span>
    )}
  </div>
)

export default VrigoLogo
