/**
 * A webview brings a browser's right-click menu and shortcuts (print, save page, find, reload) with it.
 * The app is not a web page, so they are switched off. Text fields keep their cut/copy/paste menu.
 */
const BROWSER_KEYS = new Set(['p', 's', 'f', 'g', 'h', 'j', 'o', 'u'])

window.addEventListener('contextmenu', (event) => {
  const target = event.target as Element | null
  if (!target?.closest?.('input, textarea, [contenteditable="true"]')) event.preventDefault()
})

// Listening on the window means the editor and the app's own shortcuts have already seen the key.
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()
  const ctrl = event.ctrlKey || event.metaKey
  const reload = key === 'f5' || (ctrl && key === 'r')
  if ((ctrl && BROWSER_KEYS.has(key)) || key === 'f3' || key === 'f7' || (reload && !import.meta.env.DEV)) {
    event.preventDefault()
  }
})
