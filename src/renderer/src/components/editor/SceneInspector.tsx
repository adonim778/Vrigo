import React from 'react'
import { Scene } from '../../types'
import { NovelEditor } from './NovelEditor'
import { ContextPanel } from './ContextPanel'
import { useUiStore } from '../../store/uiStore'

interface SceneInspectorProps {
  scene: Scene
}

export const SceneInspector: React.FC<SceneInspectorProps> = ({ scene }) => {
  const isContextPanelOpen = useUiStore((s) => s.isContextPanelOpen)
  const isFocusMode = useUiStore((s) => s.isFocusMode)

  return (
    <div style={{ display: 'flex', flex: 1, minWidth: 0, height: '100%', overflow: 'hidden' }}>
      <NovelEditor key={scene.id} scene={scene} />
      {isContextPanelOpen && !isFocusMode && <ContextPanel scene={scene} />}
    </div>
  )
}