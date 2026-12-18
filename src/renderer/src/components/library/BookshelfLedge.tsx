import React from 'react'
import { useThemeStore } from '../../store/themeStore'
import { isLightTheme } from '../../../../shared/themes'

export const BookshelfLedge: React.FC = () => {
  const { theme, effectiveTheme } = useThemeStore()
  const activeMode = effectiveTheme || theme
  const isLight = isLightTheme(activeMode)
  // Espresso keeps the warm wooden ledge; every other dark palette gets a neutral dark one.
  const isBlack = !isLight && activeMode !== 'dark'

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        marginTop: '0px',
        marginBottom: '24px',
        pointerEvents: 'none',
        userSelect: 'none'
      }}
    >
      {/* Shelf Top Surface / Reflection Plane */}
      <div
        style={{
          width: '100%',
          height: '8px',
          background: isLight
            ? 'linear-gradient(180deg, #dfd2c4 0%, #cebeaf 100%)'
            : isBlack
            ? 'linear-gradient(180deg, rgba(38, 38, 46, 0.95) 0%, rgba(22, 22, 28, 0.95) 100%)'
            : 'linear-gradient(180deg, #5a3a26 0%, #3d2618 100%)',
          borderRadius: '3px 3px 0 0',
          borderTop: isLight
            ? '1px solid rgba(181, 140, 34, 0.4)'
            : isBlack
            ? '1px solid rgba(255, 255, 255, 0.18)'
            : '1px solid rgba(235, 184, 79, 0.35)',
          boxShadow: 'inset 0 1px 2px rgba(255, 255, 255, 0.2)'
        }}
      />

      {/* Main Front Plank / Wooden Ledge */}
      <div
        style={{
          width: '100%',
          height: '20px',
          background: isLight
            ? 'linear-gradient(180deg, #cbb6a1 0%, #b89f89 50%, #a48a73 100%)'
            : isBlack
            ? 'linear-gradient(180deg, #222228 0%, #16161a 50%, #0c0c0e 100%)'
            : 'linear-gradient(180deg, #382215 0%, #28170e 50%, #150b06 100%)',
          borderRadius: '0 0 4px 4px',
          borderBottom: isLight
            ? '1px solid rgba(110, 85, 65, 0.4)'
            : isBlack
            ? '1px solid rgba(0, 0, 0, 0.85)'
            : '1px solid rgba(12, 6, 3, 0.95)',
          boxShadow: isLight
            ? '0 10px 20px rgba(0, 0, 0, 0.1), 0 3px 6px rgba(0, 0, 0, 0.06)'
            : isBlack
            ? '0 12px 24px rgba(0, 0, 0, 0.7), 0 4px 8px rgba(0, 0, 0, 0.5)'
            : '0 14px 28px rgba(0, 0, 0, 0.6), 0 4px 10px rgba(0, 0, 0, 0.45)',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        {/* Subtle Edge Highlight Line */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '1px',
            backgroundColor: isLight
              ? 'rgba(255, 255, 255, 0.4)'
              : isBlack
              ? 'rgba(255, 255, 255, 0.14)'
              : 'rgba(255, 225, 160, 0.25)'
          }}
        />

        {/* Polished Brass Inlay Trim Line */}
        <div
          style={{
            position: 'absolute',
            bottom: '4px',
            left: '8px',
            right: '8px',
            height: '1px',
            backgroundColor: '#ebb84f',
            opacity: isBlack ? 0.35 : 0.45,
            boxShadow: '0 0 4px rgba(235, 184, 79, 0.35)'
          }}
        />
      </div>

      {/* Ambient Shelf Shadow cast onto wall / content below */}
      <div
        style={{
          width: '100%',
          height: '16px',
          background: isLight
            ? 'linear-gradient(180deg, rgba(0, 0, 0, 0.12) 0%, rgba(0, 0, 0, 0) 100%)'
            : 'linear-gradient(180deg, rgba(0, 0, 0, 0.45) 0%, rgba(0, 0, 0, 0) 100%)',
          filter: 'blur(3px)'
        }}
      />
    </div>
  )
}
