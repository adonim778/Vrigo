/**
 * The book offered on an empty library, so a first-time user sees a filled-in manuscript,
 * characters, cards and a timeline instead of a blank screen.
 */

import { migratePlainTextToDoc } from '../types'

interface SampleText {
  title: string
  description: string
  chapters: Array<{ title: string; scenes: Array<{ title: string; synopsis: string; body: string }> }>
  characters: Array<{ name: string; role: string; description: string }>
  relationship: string
  place: { name: string; description: string }
  note: { title: string; content: string }
  idea: { title: string; content: string }
  events: Array<{ title: string; when: string }>
}

const TR: SampleText = {
  title: 'Son Vapur',
  description: 'Vrigo’yu tanıman için hazırlanmış kısa bir örnek kitap. İstediğin gibi değiştir, işin bitince sil.',
  chapters: [
    {
      title: 'İskele',
      scenes: [
        {
          title: 'Bilet',
          synopsis: 'Elif, kırk yıl önce kapanmış bir hattın biletini bulur.',
          body: 'Babamın paltosunu vermeden önce ceplerine baktım. Bozuk para, yarım bir kalem, bir de vapur bileti.\n\nBilet yeniydi. Kâğıdı sert, mürekkebi parlaktı. Üzerinde bu gecenin tarihi ve kırk yıl önce kapanmış bir hattın adı yazıyordu.\n\n— Bunu kim koydu buraya? dedim.\n\nEv cevap vermedi. Zaten aylardır vermiyordu.'
        },
        {
          title: 'Bekleme salonu',
          synopsis: 'İskelede tek bir görevli vardır.',
          body: 'İskelenin ışığı yanıyordu. Gişedeki adam biletime bakmadan başını salladı.\n\n— Geç kalmadınız, dedi Rıfat Bey. Kimse geç kalmaz buna.\n\nSaat on bire on vardı. Suyun üstünden bir düdük sesi geldi.'
        }
      ]
    },
    {
      title: 'Güverte',
      scenes: [
        {
          title: 'Karşı kıyı',
          synopsis: 'Vapurda tanıdık bir yolcu vardır.',
          body: 'Arka güvertede bir adam oturmuş, üşümüş ellerine hohluyordu. Üstünde palto yoktu.\n\nYanına oturdum. Kucağımdaki paltoyu uzattım.\n\n— Unutmuşsun, dedim.'
        }
      ]
    }
  ],
  characters: [
    { name: 'Elif', role: 'Başkarakter', description: 'Anlatıcı. Babasını üç ay önce kaybetti.' },
    { name: 'Rıfat Bey', role: 'Yan karakter', description: 'Kapanmış bir hattın hâlâ görev başındaki gişe memuru.' }
  ],
  relationship: 'Yolcusu',
  place: { name: 'Eski iskele', description: 'Haritalardan silinmiş, geceleri ışığı yanan bir vapur iskelesi.' },
  note: { title: 'Palto', content: 'İlk sahnede cebine bakılan palto, son sahnede sahibine dönmeli.' },
  idea: { title: 'Dönüş bileti?', content: 'Elif indiğinde cebinde ikinci bir bilet bulabilir mi?' },
  events: [
    { title: 'Elif bileti bulur', when: 'Akşam' },
    { title: 'İskeleye varır', when: '22.50' },
    { title: 'Vapur kalkar', when: '23.00' }
  ]
}

const EN: SampleText = {
  title: 'The Last Ferry',
  description: 'A short sample book to show you around Vrigo. Change anything you like, delete it when you are done.',
  chapters: [
    {
      title: 'The pier',
      scenes: [
        {
          title: 'Ticket',
          synopsis: 'Ellie finds a ticket for a line that closed forty years ago.',
          body: 'Before I gave my father’s coat away I checked the pockets. Loose change, half a pencil, and a ferry ticket.\n\nThe ticket was new. Stiff paper, bright ink. It carried tonight’s date and the name of a line that had closed forty years ago.\n\n“Who put this here?” I said.\n\nThe house did not answer. It had not answered in months.'
        },
        {
          title: 'Waiting room',
          synopsis: 'There is a single clerk at the pier.',
          body: 'The light on the pier was on. The man in the booth nodded without looking at my ticket.\n\n“You’re not late,” Mr Hale said. “Nobody is ever late for this one.”\n\nIt was ten to eleven. A horn sounded across the water.'
        }
      ]
    },
    {
      title: 'On deck',
      scenes: [
        {
          title: 'The far shore',
          synopsis: 'One of the passengers is familiar.',
          body: 'A man sat on the back deck, blowing into his cold hands. He had no coat on.\n\nI sat down next to him and held out the one in my lap.\n\n“You forgot this,” I said.'
        }
      ]
    }
  ],
  characters: [
    { name: 'Ellie', role: 'Protagonist', description: 'The narrator. Lost her father three months ago.' },
    { name: 'Mr Hale', role: 'Supporting', description: 'Still selling tickets for a line that no longer exists.' }
  ],
  relationship: 'Passenger of',
  place: { name: 'The old pier', description: 'A ferry pier that is on no map and lit only at night.' },
  note: { title: 'The coat', content: 'The coat searched in the first scene has to reach its owner in the last one.' },
  idea: { title: 'A return ticket?', content: 'What if Ellie finds a second ticket in her own pocket when she lands?' },
  events: [
    { title: 'Ellie finds the ticket', when: 'Evening' },
    { title: 'She reaches the pier', when: '10:50 pm' },
    { title: 'The ferry leaves', when: '11:00 pm' }
  ]
}

const COVER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><rect width="600" height="900" fill="#1c2a39"/>' +
  '<circle cx="420" cy="230" r="78" fill="#eadfbe"/><path d="M80 560h440" stroke="#eadfbe" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/></svg>'

/** Creates the sample book in the active library and returns its folder path. */
export async function createSampleBook(language: string): Promise<string> {
  const api = window.vrigoApi
  const s = language === 'tr' ? TR : EN
  const created = await api.createProject({
    title: s.title,
    author: 'Vrigo',
    description: s.description,
    cover: { color: 'midnight', style: 'modern', customCoverImage: `data:image/svg+xml;base64,${btoa(COVER_SVG)}` },
    structure: s.chapters.map((c) => ({ title: c.title, scenes: c.scenes.map((sc) => ({ title: sc.title, synopsis: sc.synopsis })) }))
  })
  if (!created.success || !created.data) throw new Error(created.error || 'The sample book could not be created.')
  const project = created.data
  const path = project.path
  const must = (res: { success: boolean; error?: string }) => {
    if (!res.success) throw new Error(res.error || 'The sample book could not be completed.')
  }

  for (const [ci, chapter] of project.chapters.entries()) {
    for (const [si, scene] of (project.scenes[chapter.id] || []).entries()) {
      const body = s.chapters[ci].scenes[si].body
      must(await api.updateScene(path, { ...scene, body, content: migratePlainTextToDoc(body) }))
    }
  }

  const now = new Date().toISOString()
  const base = { projectId: project.metadata.id, createdAt: now, updatedAt: now }
  const ids = ['char_sample_1', 'char_sample_2']
  for (const [i, c] of s.characters.entries()) {
    must(await api.saveCharacter(path, { ...base, ...c, id: ids[i], aliases: [], tags: [] }))
  }
  must(await api.saveRelationship(path, { ...base, id: 'rel_sample_1', sourceCharacterId: ids[0], targetCharacterId: ids[1], type: s.relationship, description: '' }))
  must(await api.saveLocation(path, { ...base, id: 'loc_sample_1', ...s.place, tags: [] }))
  must(await api.saveNote(path, { ...base, id: 'note_sample_1', ...s.note, tags: [] }))
  must(await api.saveIdea(path, { ...base, id: 'idea_sample_1', ...s.idea, status: 'considering', tags: [], relatedSceneIds: [], relatedCharacterIds: [] }))
  for (const [i, e] of s.events.entries()) {
    must(await api.saveTimelineEvent(path, { ...base, id: `event_sample_${i + 1}`, title: e.title, description: '', dateText: e.when, precision: 'relative', order: i, characterIds: [ids[0]], locationIds: [], sceneIds: [], tags: [] }))
  }
  return path
}
