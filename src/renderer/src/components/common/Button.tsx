import React from 'react'
import clsx from 'clsx'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: React.ReactNode
}

// Styles live in global.css as .vrigo-btn* classes so :hover, :active and
// :focus-visible (visible focus ring) work without JS state. The project has
// no Tailwind runtime; the previous className-only styling never rendered.
export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className,
  disabled,
  ...props
}) => {
  return (
    <button
      className={clsx('vrigo-btn', `vrigo-btn-${variant}`, `vrigo-btn-${size}`, className)}
      disabled={disabled}
      {...props}
    >
      {icon && <span style={{ display: 'flex', alignItems: 'center' }}>{icon}</span>}
      {children}
    </button>
  )
}
