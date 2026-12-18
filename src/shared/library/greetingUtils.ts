export interface GreetingData {
  timeGreeting: string
  subGreeting: string
  quote: string
}

const MORNING_QUOTES_TR = [
  'Sabahın ilk ışıklarıyla yeni bir sayfa açmaya hazır mısın?',
  'Günün tazeliği zihnine dolsun, satırlar akmaya başlasın.',
  'Kelimeler sabah sessizliğini bekler, ilham seninle olsun.',
  'Sabah kahvesi eşliğinde yeni bir bölüm yazma zamanı.'
]

const AFTERNOON_QUOTES_TR = [
  'Karakterlerin seni bekliyor, hikâyeye nereden devam ediyoruz?',
  'Günün telaşını geride bırak ve hikâyenin içine adım at.',
  'Yaratıcılık disiplinle beslenir; bir sonraki sahne seni bekliyor.',
  'Öğleden sonranın dinginliğinde satırların fısıltısına kulak ver.'
]

const NIGHT_QUOTES_TR = [
  'Gece sessizliği en güzel ilhamdır, kalem senin elinde.',
  'Karanlık çökerken yeni dünyaların kapıları aralanır.',
  'Gecenin dinginliğinde satırların fısıltısına kulak ver.',
  'Yıldızların altında yazılan hikâyeler asla unutulmaz.'
]

const INSPIRATION_QUOTES_TR = [
  'Bugün hangi dünyayı inşa ediyoruz?',
  'Kelimeler zihninde birikiyor, onları serbest bırak.',
  'Bir sonraki sahne hikâyenin kaderini değiştirebilir.',
  'Büyük hikâyeler tek bir cümleyle başlar.',
  'Sayfalar cesur yazarları bekler; hayal gücünü özgür bırak.',
  'Yazmak, zihnindeki evreni başkalarına hediye etmektir.',
  'Her yeni taslak, tamamlanacak bir başyapıtın tohumudur.'
]

const MORNING_QUOTES_EN = [
  'Ready to open a fresh page with the first light of day?',
  'Let morning clarity fill your mind as the lines begin to flow.',
  'Words thrive in morning quiet; may inspiration guide you.',
  'Time to craft a new chapter with your morning coffee.'
]

const AFTERNOON_QUOTES_EN = [
  'Your characters are waiting—where does the story lead next?',
  'Leave the day behind and step deep into your narrative.',
  'Creativity is nurtured by discipline; your next scene awaits.',
  'Listen to the whispers of your lines in the midday calm.'
]

const NIGHT_QUOTES_EN = [
  'Nighttime quiet is the finest muse; the pen is yours.',
  'As darkness falls, doors to new worlds gently open.',
  'In the silence of the night, listen closely to your characters.',
  'Stories woven under the stars are never forgotten.'
]

const INSPIRATION_QUOTES_EN = [
  'Which world are we building today?',
  'Words are gathering in your thoughts—set them free.',
  'The next scene can shift the entire destiny of your tale.',
  'Great epics begin with a single honest sentence.',
  'Blank pages await courageous writers; unleash your imagination.',
  'Writing is gifting your inner universe to the world.',
  'Every rough draft carries the spark of a masterpiece.'
]

export function getGreeting(lang: 'tr' | 'en' = 'tr'): GreetingData {
  const hour = new Date().getHours()
  const isTr = lang === 'tr'

  let timeGreeting = ''
  let timeQuotes: string[] = []

  if (hour >= 5 && hour < 12) {
    timeGreeting = isTr ? 'Günaydın' : 'Good Morning'
    timeQuotes = isTr ? MORNING_QUOTES_TR : MORNING_QUOTES_EN
  } else if (hour >= 12 && hour < 18) {
    timeGreeting = isTr ? 'İyi günler' : 'Good Afternoon'
    timeQuotes = isTr ? AFTERNOON_QUOTES_TR : AFTERNOON_QUOTES_EN
  } else {
    timeGreeting = isTr ? 'İyi akşamlar' : 'Good Evening'
    timeQuotes = isTr ? NIGHT_QUOTES_TR : NIGHT_QUOTES_EN
  }

  const inspirationQuotes = isTr ? INSPIRATION_QUOTES_TR : INSPIRATION_QUOTES_EN

  const randomSub = timeQuotes[Math.floor(Math.random() * timeQuotes.length)]
  const randomInspiration = inspirationQuotes[Math.floor(Math.random() * inspirationQuotes.length)]

  return {
    timeGreeting,
    subGreeting: randomSub,
    quote: randomInspiration
  }
}
