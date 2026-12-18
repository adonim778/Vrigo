import React, { useEffect, useRef, useState } from 'react'

/** Counts from the previous value to the new one. Skips the motion when animations are off. */
export const CountUp: React.FC<{ value: number; ms?: number; format?: (n: number) => string }> = ({ value, ms = 700, format }) => {
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  useEffect(() => {
    const off =
      document.documentElement.getAttribute('data-animations') === 'false' ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    if (off || from.current === value) {
      from.current = value
      setShown(value)
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(Math.round(a + (value - a) * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
    }
  }, [value, ms])

  return <>{format ? format(shown) : shown.toLocaleString()}</>
}
