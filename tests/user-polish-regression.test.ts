import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"

const root = process.cwd()
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8")

describe("User Feedback Polish & Anti-Regression Suite (7 Items)", () => {
  it("Item 1: SettingsModal theme grid uses responsive minmax layout fitting all 7 themes without overflow", () => {
    const src = read("src/renderer/src/components/settings/SettingsModal.tsx")
    expect(src).toContain("gridTemplateColumns: 'repeat(auto-fill, minmax(")
    expect(src).toContain("role=\"radiogroup\"")
    expect(src).toContain('THEMES.map')
    expect(src).toContain("id: 'system'")
  })

  it("Item 2 & 6: Header, Library and VrigoLogo use the refined modern sans font stack and official mark", () => {
    const logoSrc = read("src/renderer/src/components/common/VrigoLogo.tsx")
    expect(logoSrc).toContain("var(--font-display)")
    expect(logoSrc).toContain("currentColor")
    expect(logoSrc).toContain("M160 192 H352")

    const headerSrc = read("src/renderer/src/components/shell/Header.tsx")
    expect(headerSrc).toContain("header-brand-button")

    const libSrc = read("src/renderer/src/components/library/LibraryView.tsx")
    expect(libSrc).toContain("<VrigoLogo")
  })

  it("Item 3: Scroll performance optimization - smooth scrolling and compositor containers enabled", () => {
    const css = read("src/renderer/src/styles/global.css")
    expect(css).toContain("scroll-behavior: smooth;")
    expect(css).toContain(".library-main-content")
    expect(css).toContain("overscroll-behavior: contain;")
    expect(css).not.toContain("animation: globalAmbientFloat 24s")
  })

  it("Item 4: Responsive breakpoints prevent element overlapping in narrow windows", () => {
    const headerSrc = read("src/renderer/src/components/shell/Header.tsx")
    expect(headerSrc).toContain("@media (max-width: 900px)")
    expect(headerSrc).toContain("@media (max-width: 640px)")

    const editorSrc = read("src/renderer/src/components/editor/NovelEditor.tsx")
    expect(editorSrc).toContain("@media (max-width: 1000px)")
    expect(editorSrc).toContain(".editor-top-left-anchor { display: none !important; }")
  })

  it("Item 5: Save indicator is a fixed-size icon so the adjacent toolbar never shifts", () => {
    const editorSrc = read("src/renderer/src/components/editor/NovelEditor.tsx")
    expect(editorSrc).toContain("width: '28px'")
    expect(editorSrc).toContain("height: '28px'")
    expect(editorSrc).not.toContain("editor-save-text")
  })

  it("Stage 4: Windows main window icon configuration loads multi-depth icon.ico on win32", () => {
    const mainSrc = read("src/main/index.ts")
    expect(mainSrc).toContain("process.platform === 'win32'")
    expect(mainSrc).toContain("resources/icon.ico")
    expect(mainSrc).toContain("resources/icon.png")
  })
})