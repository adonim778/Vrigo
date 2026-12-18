export type ProjectType = 'novel' | 'screenplay'
export type ScreenplayTemplate = 'feature' | 'tv' | 'short' | 'blank'

export interface TemplateScene {
  title: string
  synopsis: string
}

export interface TemplateChapter {
  title: string
  scenes: TemplateScene[]
}

export interface ProjectTemplate {
  id: string
  projectType: ProjectType
  screenplayTemplate?: ScreenplayTemplate
  /** Shown on the template card. */
  name: { tr: string; en: string }
  description: { tr: string; en: string }
  /** Short facts under the description, e.g. "3 acts · 15 beats". */
  facts: { tr: string; en: string }
  structure: { tr: TemplateChapter[]; en: TemplateChapter[] }
}

const s = (title: string, synopsis = ''): TemplateScene => ({ title, synopsis })

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'novel-blank',
    projectType: 'novel',
    name: { tr: 'Roman', en: 'Novel' },
    description: { tr: 'Boş bir sayfa ve bir bölümle başla.', en: 'Start from a blank page and one chapter.' },
    facts: { tr: '1 bölüm', en: '1 chapter' },
    structure: {
      tr: [{ title: 'Bölüm 1', scenes: [s('Açılış', 'İlk sahne.')] }],
      en: [{ title: 'Chapter 1', scenes: [s('Opening', 'The first scene.')] }]
    }
  },
  {
    id: 'novel-three-act',
    projectType: 'novel',
    name: { tr: 'Roman · Üç perde', en: 'Novel · Three acts' },
    description: {
      tr: 'Klasik üç perdelik iskelet. Her perdede doldurman için sahne notları hazır.',
      en: 'The classic three-act skeleton, with scene notes ready to fill in each act.'
    },
    facts: { tr: '3 perde · 9 sahne', en: '3 acts · 9 scenes' },
    structure: {
      tr: [
        { title: 'I. Perde · Kurulum', scenes: [s('Sıradan dünya', 'Kahramanı ve gündelik hayatını tanıt.'), s('Olay', 'Düzeni bozan olay.'), s('Eşik', 'Kahraman geri dönülmez bir karar verir.')] },
        { title: 'II. Perde · Çatışma', scenes: [s('Yeni dünya', 'Kahraman yeni kurallarla karşılaşır.'), s('Orta nokta', 'Her şeyi değiştiren keşif ya da yenilgi.'), s('En karanlık an', 'Tüm kayıplar toplanır.')] },
        { title: 'III. Perde · Çözüm', scenes: [s('Karar', 'Kahraman son hamlesine karar verir.'), s('Doruk', 'Çatışmanın çözüldüğü an.'), s('Yeni denge', 'Değişmiş dünya.')] }
      ],
      en: [
        { title: 'Act I · Setup', scenes: [s('Ordinary world', 'Introduce the hero and their everyday life.'), s('Inciting incident', 'The event that breaks the balance.'), s('Threshold', 'The hero makes an irreversible choice.')] },
        { title: 'Act II · Confrontation', scenes: [s('New world', 'The hero meets the new rules.'), s('Midpoint', 'A discovery or defeat that changes everything.'), s('Darkest hour', 'Every loss comes due.')] },
        { title: 'Act III · Resolution', scenes: [s('Decision', 'The hero commits to a final move.'), s('Climax', 'The conflict is settled.'), s('New balance', 'The changed world.')] }
      ]
    }
  },
  {
    id: 'screenplay-feature',
    projectType: 'screenplay',
    screenplayTemplate: 'feature',
    name: { tr: 'Senaryo · Hollywood', en: 'Screenplay · Hollywood' },
    description: {
      tr: 'Uzun metrajlı film. Standart senaryo biçimi ve 15 vuruşluk yapı.',
      en: 'A feature film in standard screenplay format with a 15-beat structure.'
    },
    facts: { tr: '3 perde · 15 vuruş', en: '3 acts · 15 beats' },
    structure: {
      tr: [
        { title: 'I. Perde', scenes: [s('Açılış görüntüsü', 'Filmin tonunu kuran ilk görüntü.'), s('Tema', 'Filmin ne hakkında olduğunu fısıldayan an.'), s('Dünyanın kurulumu', 'Kahraman, eksikliği ve dünyası.'), s('Tetikleyici olay', 'Hikâyeyi başlatan olay.'), s('Tartışma', 'Kahraman tereddüt eder.'), s('II. Perdeye geçiş', 'Kahraman yeni dünyaya girer.')] },
        { title: 'II. Perde', scenes: [s('B hikâyesi', 'Tema ile ilgili ikinci hat.'), s('Eğlence ve oyunlar', 'Filmin vaadi.'), s('Orta nokta', 'Sahte zafer ya da yenilgi.'), s('Kötü adamlar yaklaşıyor', 'Baskı artar.'), s('Her şey kaybedildi', 'En düşük nokta.'), s('Ruhun karanlık gecesi', 'Kahraman yıkılır.')] },
        { title: 'III. Perde', scenes: [s('III. Perdeye geçiş', 'Çözüm fikri doğar.'), s('Final', 'Kahraman öğrendiğini uygular.'), s('Kapanış görüntüsü', 'Açılışın aynası.')] }
      ],
      en: [
        { title: 'Act I', scenes: [s('Opening image', 'The first image that sets the tone.'), s('Theme stated', 'The moment that whispers what the film is about.'), s('Set-up', 'The hero, their flaw and their world.'), s('Catalyst', 'The event that starts the story.'), s('Debate', 'The hero hesitates.'), s('Break into Two', 'The hero enters the new world.')] },
        { title: 'Act II', scenes: [s('B story', 'The second line, tied to the theme.'), s('Fun and games', 'The promise of the premise.'), s('Midpoint', 'A false victory or defeat.'), s('Bad guys close in', 'The pressure builds.'), s('All is lost', 'The lowest point.'), s('Dark night of the soul', 'The hero breaks down.')] },
        { title: 'Act III', scenes: [s('Break into Three', 'The solution takes shape.'), s('Finale', 'The hero applies what they learned.'), s('Closing image', 'A mirror of the opening.')] }
      ]
    }
  },
  {
    id: 'screenplay-tv',
    projectType: 'screenplay',
    screenplayTemplate: 'tv',
    name: { tr: 'Senaryo · Dizi bölümü', en: 'Screenplay · TV episode' },
    description: {
      tr: 'Tek bölümlük dizi senaryosu: açılış sahnesi, dört perde ve kapanış.',
      en: 'A one-hour episode: cold open, four acts and a tag.'
    },
    facts: { tr: '6 bölüm', en: '6 parts' },
    structure: {
      tr: [
        { title: 'Açılış (Cold open)', scenes: [s('Açılış sahnesi', 'Seyirciyi yakalayan kısa sahne.')] },
        { title: '1. Perde', scenes: [s('Sahne 1', '')] },
        { title: '2. Perde', scenes: [s('Sahne 1', '')] },
        { title: '3. Perde', scenes: [s('Sahne 1', '')] },
        { title: '4. Perde', scenes: [s('Sahne 1', '')] },
        { title: 'Kapanış (Tag)', scenes: [s('Kapanış sahnesi', 'Bölümü kapatan ya da bir sonrakine bağlayan sahne.')] }
      ],
      en: [
        { title: 'Cold open', scenes: [s('Cold open', 'A short scene that hooks the viewer.')] },
        { title: 'Act 1', scenes: [s('Scene 1', '')] },
        { title: 'Act 2', scenes: [s('Scene 1', '')] },
        { title: 'Act 3', scenes: [s('Scene 1', '')] },
        { title: 'Act 4', scenes: [s('Scene 1', '')] },
        { title: 'Tag', scenes: [s('Tag', 'A scene that closes the episode or leads into the next.')] }
      ]
    }
  },
  {
    id: 'screenplay-short',
    projectType: 'screenplay',
    screenplayTemplate: 'short',
    name: { tr: 'Senaryo · Kısa film', en: 'Screenplay · Short film' },
    description: {
      tr: 'On beş dakikaya kadar kısa film için üç vuruşluk yalın yapı.',
      en: 'A lean three-beat structure for a short film of up to fifteen minutes.'
    },
    facts: { tr: '3 vuruş', en: '3 beats' },
    structure: {
      tr: [{ title: 'Kısa film', scenes: [s('Başlangıç', 'Durum ve kahraman.'), s('Kırılma', 'Durumu bozan olay.'), s('Son', 'Çözüm ya da açık uç.')] }],
      en: [{ title: 'Short film', scenes: [s('Beginning', 'The situation and the hero.'), s('Turn', 'The event that upsets it.'), s('End', 'A resolution or an open ending.')] }]
    }
  },
  {
    id: 'screenplay-blank',
    projectType: 'screenplay',
    screenplayTemplate: 'blank',
    name: { tr: 'Senaryo · Boş', en: 'Screenplay · Blank' },
    description: { tr: 'Senaryo biçimiyle, yapısız boş bir belge.', en: 'A blank document in screenplay format, with no structure.' },
    facts: { tr: '1 sahne', en: '1 scene' },
    structure: {
      tr: [{ title: 'Senaryo', scenes: [s('Sahne 1', '')] }],
      en: [{ title: 'Screenplay', scenes: [s('Scene 1', '')] }]
    }
  }
]

export const getTemplate = (id: string): ProjectTemplate =>
  PROJECT_TEMPLATES.find((t) => t.id === id) || PROJECT_TEMPLATES[0]
