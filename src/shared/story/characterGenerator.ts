import { FEMALE_NAMES, MALE_NAMES, UNISEX_NAMES, SURNAMES } from '../wheels/turkishNames'
import { Character } from '../../main/types'

export type GenderType = 'female' | 'male' | 'unisex'

export function getCurrentYear(): number {
  return new Date().getFullYear()
}

export function calculateBirthYearFromAge(ageStrOrNum: string | number, currentYear = getCurrentYear()): number | null {
  const age = typeof ageStrOrNum === 'number' ? ageStrOrNum : parseInt(ageStrOrNum, 10)
  if (isNaN(age) || age < 0 || age > 130) return null
  return currentYear - age
}

export function calculateAgeFromBirthYear(birthYearStrOrNum: string | number, currentYear = getCurrentYear()): number | null {
  const year = typeof birthYearStrOrNum === 'number' ? birthYearStrOrNum : parseInt(birthYearStrOrNum, 10)
  if (isNaN(year) || year < 1850 || year > currentYear) return null
  return currentYear - year
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

// -------------------------------------------------------------
// ATTRIBUTE POOLS
// -------------------------------------------------------------

export const HAIR_COLORS = [
  'Siyah',
  'Koyu Kahverengi',
  'Kumral',
  'Açık Kumral',
  'Sarı',
  'Kızıl',
  'Kestane',
  'Kır',
  'Gümüş Beyazı',
  'Platin Sarısı',
  'Küllü Kumral'
] as const

export const HAIR_TYPES = [
  'Düz ve pürüzsüz',
  'Hafif dalgalı',
  'Belirgin dalgalı',
  'Kıvırcık ve gür',
  'Bukleli',
  'Kısa ve askeri tıraş',
  'Uzun ve omuzlara dökülen',
  'Tepeden dağınık toplanmış',
  'Örgülü',
  'Seyrelmiş saçlar',
  'Şakakları açılmış',
  'Dökülmüş / Kel'
] as const

export const EYE_COLORS = [
  'Koyu Kahverengi',
  'Ela',
  'Bal Rengi',
  'Zeytin Yeşili',
  'Açık Mavi',
  'Buz Mavisi',
  'Kehribar',
  'Koyu Gri',
  'Kömür Karası',
  'Fındık Kabuğu'
] as const

export const SKIN_COLORS = [
  'Açık tenli',
  'Buğday tenli',
  'Esmer',
  'Güneş yanığı ten',
  'Soluk / Porselen beyazı',
  'Zeytin rengi ten',
  'Hafif bronz',
  'Sıcak kumral ten'
] as const

export const BODY_TYPES = [
  'Atletik ve çevik',
  'İnce ve narin yapılı',
  'Uzun boylu ve zayıf',
  'Geniş omuzlu ve yapılı',
  'Orta yapılı ve dengeli',
  'Kalıplı ve iri yarı',
  'Tıknaz ve kuvvetli',
  'Hafif kilolu ve yumuşak hatlı',
  'Zarif ve dik duruşlu',
  'Yılların yorgunluğunu taşıyan kemikli yapı'
] as const

export const FACIAL_FEATURES = [
  'Keskin çene hatları, kemerli ve asil bir burun',
  'Yumuşak yüz hatları, gülünce beliren derin gamzeler',
  'Yüksek elmacık kemikleri, delici ve dikkatli bakışlar',
  'Sakal ve bıyıkla çevrili olgun, düşünceli bir çehre',
  'Göz kenarlarında hayat dolu tebessüm çizgileri',
  'Sert, köşeli çene ve hafif çatık, kararlı kaşlar',
  'Burun ve yanaklara serpilmiş hafif çiller',
  'Sol kaşın üzerinde eski bir çizgi izi',
  'Geniş bir alın ve tecrübeyle derinleşmiş mimik çizgileri',
  'Kemikli ve solgun yüz, gölgeli göz altları'
] as const

export const DISTINGUISHING_FEATURES = [
  'Sağ elinin üzerinde eski bir atölye veya yanık izi',
  'Boynunda zarif ve minik bir doğum lekesi',
  'Yürürken sağ bacağında çok hafif, belli belirsiz bir aksama',
  'Gümüş çerçeveli vintage bir okuma gözlüğü takması',
  'Düşüncelere daldığında parmaklarını ritmikçe oynatması',
  'Oldukça gür ve bakışlara ağırlık katan kaş yapısı',
  'Derin, tok ve dinleyende sükunet uyandıran bir ses tonu',
  'Sol el bileğinde küçük bir dövme veya anı sembolü',
  'Sürekli boynunda taşıdığı gümüş bir köstekli saat zinciri',
  'Dudak kenarında belirgin küçük bir ben'
] as const

export const CHARACTERISTIC_TRAITS = [
  'Gözlemci, ketum, adanmış',
  'Neşeli, cana yakın, tez canlı',
  'Soğukkanlı, analitik, mesafeli',
  'Duygusal, vicdanlı, korumacı',
  'Gururlu, inatçı, ilkelerine bağlı',
  'Meraklı, araştırmacı, şüpheci',
  'Sessiz, içe dönük, bilgece',
  'Esprili, zeki, hazırcevap',
  'Cesur, risk almayı seven, kararlı',
  'Tevazu sahibi, fedakar, derinlikli'
] as const

export const PERSONALITIES = [
  'Dışarıdan soğuk ve mesafeli görünse de sevdiklerine karşı derin bir sadakat ve korumacılık besler. Haksızlığa karşı tahammülü yoktur.',
  'Oldukça esprili ve girişken bir yapısı vardır. Kriz anlarında bile mizah duygusunu kaybetmez, çevresindekileri yatıştırmayı başarır.',
  'Detaylara takıntılı, titiz ve planlıdır. Kontrolü kaybetmekten hoşlanmaz; atacağı her adımı önceden tartıp biçer.',
  'Kendi halinde, sanatla ve düşünceyle iç içe yaşayan melankolik bir ruh. İnsanların gizli motivasyonlarını sezgileriyle anlar.',
  'Doğal bir lider karakterine sahiptir. Kararlı ve ikna edicidir; zor kararlar almaktan asla çekinmez.',
  'Şüpheci ve temkinlidir. Kimseye kolay kolay güvenmez; her bilginin ardındaki asıl gerçeği aramadan rahat edemez.'
] as const

export const STRENGTHS = [
  'Kriz anlarında sarsılmaz bir soğukkanlılık ve odaklanma',
  'İnsan sarraflığı ve insan psikolojisini hızla çözme becerisi',
  'Yorulmak bilmez bir azim ve sabırlı çalışma gücü',
  'Verdiği söze mutlak sadakat ve sarsılmaz güvenilirlik',
  'Stratejik düşünme, hızlı problem çözme ve ikna yeteneği',
  'Derin bir empati yeteneği ve samimi bir dinleme sabrı'
] as const

export const WEAKNESSES = [
  'Aşırı gururlu olması ve kimseden yardım istemeye yanaşmaması',
  'Zaman zaman kontrol edemediği ani öfke ve sabırsızlık nöbetleri',
  'Geçmişin yükünü ve eski pişmanlıklarını bir türlü geride bırakamaması',
  'İnsanlara karşı haddinden fazla şüpheci ve mesafeli davranması',
  'Kendi sınırlarını görmezden gelip kendini tükenene kadar zorlaması',
  'Sevdiklerini aşırı koruma güdüsüyle onları bunaltması'
] as const

export const HABITS = [
  'Düşünürken cebindeki eski bir madalyon veya taşla oynamak',
  'Gerildiğinde parmaklarını masada veya dizinde ritmikçe tıklatmak',
  'Sabahları çok erken uyanıp ilk kahvesini mutlak bir sessizlikte içmek',
  'Konuşurken doğrudan muhatabının gözlerinin içine odaklanmak',
  'Önemli kararlar almadan önce gece yarısı uzun yürüyüşlere çıkmak',
  'Yanında sürekli küçük bir deri kaplı not defteri taşımak ve karalamak',
  'Kitapların kenarlarına kurşun kalemle küçük notlar düşmek'
] as const

export const FEARS = [
  'Kontrolü tamamen kaybetmek ve çaresiz bir duruma düşmek',
  'Değer verdiği birinin kendi dikkatsizliği yüzünden zarar görmesi',
  'Yapayalnız kalmak ve dünyada hiçbir iz bırakmadan unutulmak',
  'Geçmişte sakladığı büyük bir sırrın açığa çıkması',
  'En güvendiği insanlar tarafından ihanete uğramak',
  'Aklına ve muhakeme yeteneğine olan güvenini yitirmek'
] as const

export const DESIRES = [
  'Geçmişte yaptığı telafisi güç bir hatanın vicdani diyetini ödemek',
  'Kendi bağımsızlığını kazanıp kimseye hesap vermeden özgürce yaşamak',
  'Ailesi ve sevdikleri için fırtınalardan uzak, güvenli bir yuva kurmak',
  'Ustalık alanında silinmez bir eser bırakıp adını tarihe yazdırmak',
  'Yıllardır peşinde olduğu gizli gerçeği ortaya çıkarıp adaleti sağlamak'
] as const

export const VALUES = [
  'Dürüstlük, onur ve hakkaniyet',
  'Aile bağları ve sarsılmaz sadakat',
  'Özgürlük, bağımsız düşünce ve bireysel irade',
  'Bilgi arayışı, mantık ve bilgelik',
  'Merhamet, zayıfları koruma ve vefa'
] as const

export const SPEECH_STYLES = [
  'Kısa, net ve buyurgan cümleler kurar; kelimeleri gereksiz yere uzatmaz.',
  'Hızlı, canlı ve edebi benzetmelerle dolu konuşur; ses tonu enerjiktir.',
  'Yumuşak, dingin ve tane tane konuşur; karşısındakine güven telkin eder.',
  'Resmi ve mesafeli bir Türkçeyle hitap eder; argodan kesinlikle kaçınır.',
  'Hafif iğneleyici ve ironik bir tonu vardır; zekasını nüktelerinde hissettirir.',
  'Düşünceli ve duraksayarak konuşur; her cümlenin ağırlığını tartar.'
] as const

export const OCCUPATIONS = [
  'Mimar & Restoratör',
  'Tarihçi & Araştırmacı Yazar',
  'Antikacı & Nadir Eserler Uzmanı',
  'Cerrah & Hekim',
  'Ceza Avukatı',
  'Saha Dedektifi / Komiser',
  'Deniz Kaptanı',
  'Mekatronik Mühendisi',
  'Geleneksel Saat Ustası & Zanaatkar',
  'Klinik Psikolog',
  'Felsefe Akademisyeni',
  'Klasik Müzik Bestecisi & Çellist',
  'Botanik Uzmanı & Çiftçi',
  'Bağımsız Gazeteci'
] as const

export const EDUCATIONS = [
  'İstanbul Üniversitesi Edebiyat / Hukuk Fakültesi',
  'Boğaziçi Üniversitesi Felsefe Bölümü',
  'Mimar Sinan Güzel Sanatlar Fakültesi',
  'Orta Doğu Teknik Üniversitesi Mühendislik',
  'Ankara Üniversitesi Tıp Fakültesi',
  'Kendi Kendini Yetiştirmiş (Otodidakt & Entelektüel)',
  'Kuşaktan Kuşağa Aktarılan Usta-Çırak Geleneği'
] as const

export const HOMETOWNS = [
  'İstanbul (Kuzguncuk)',
  'İstanbul (Fatih)',
  'İzmir (Karşıyaka)',
  'Ankara (Kızılay)',
  'Trabzon (Akçaabat)',
  'Bursa (Mudanya)',
  'Antalya (Kaleiçi)',
  'Gaziantep',
  'Eskişehir (Odunpazarı)',
  'Mardin (Artuklu)',
  'Çanakkale'
] as const

export const CURRENT_RESIDENCES = [
  'Kadıköy, Moda’da tarihi bir köşk dairesi',
  'Beyoğlu, Cihangir’de yüksek tavanlı eski bir apartman',
  'Üsküdar’da Boğaz’ı tepeden gören sakin bir mahalle',
  'Ankara, Ayrancı’da kitap raflarıyla kaplı bir daire',
  'İzmir, Urla’da zeytin ağaçları arasında taş bir ev',
  'Şehrin gürültüsünden uzakta, kırsalda izole bir atölye-ev'
] as const

export const INTERESTS = [
  'Eski haritalar, el yazmaları ve gravür koleksiyonculuğu',
  'Klasik müzik plakları ve gramofon tamiri',
  'Şifalı bitkiler, botanik ve bahçe peyzajı',
  'Geleneksel ahşap oymacılığı ve mobilya restorasyonu',
  'Gece gökyüzü fotoğrafçılığı ve astronomi',
  'Satranç, go oyunu ve strateji tarihi'
] as const

export const SKILLS = [
  'Hızlı okuma ve neredeyse fotoğrafik düzeyde görsel hafıza',
  'Yakın mesafe savunma teknikleri ve refleks çevikliği',
  'Eski metinleri, el yazmalarını ve şifreleri çözme becerisi',
  'Mekanik kilit mekanizmalarını ve saatleri onarma ustalığı',
  'İnsanların beden dilinden yalan söylediklerini anlama yetisi'
] as const

// -------------------------------------------------------------
// CORE GENERATORS
// -------------------------------------------------------------

export function generateRandomName(gender: GenderType = 'unisex'): {
  firstName: string
  surname: string
  fullName: string
  gender: GenderType
} {
  let fList = UNISEX_NAMES
  if (gender === 'female') fList = FEMALE_NAMES
  else if (gender === 'male') fList = MALE_NAMES
  else {
    const r = Math.random()
    fList = r < 0.45 ? FEMALE_NAMES : r < 0.9 ? MALE_NAMES : UNISEX_NAMES
  }

  const fItem = pickRandom(fList)
  const sItem = pickRandom(SURNAMES)
  const actualGender = fItem.gender || gender

  return {
    firstName: fItem.name,
    surname: sItem.surname,
    fullName: `${fItem.name} ${sItem.surname}`,
    gender: actualGender
  }
}

export function generateRandomPhysical(gender?: GenderType): {
  height: string
  weight: string
  hairColor: string
  hairType: string
  eyeColor: string
  skinColor: string
  bodyType: string
  facialFeatures: string
  distinguishingFeatures: string
} {
  const isFemale = gender === 'female'
  const heightVal = isFemale ? randomInt(158, 178) : randomInt(172, 192)
  const weightVal = isFemale ? randomInt(50, 72) : randomInt(68, 92)

  return {
    height: `${heightVal} cm`,
    weight: `${weightVal} kg`,
    hairColor: pickRandom(HAIR_COLORS),
    hairType: pickRandom(HAIR_TYPES),
    eyeColor: pickRandom(EYE_COLORS),
    skinColor: pickRandom(SKIN_COLORS),
    bodyType: pickRandom(BODY_TYPES),
    facialFeatures: pickRandom(FACIAL_FEATURES),
    distinguishingFeatures: pickRandom(DISTINGUISHING_FEATURES)
  }
}

export function generateRandomPersonality(): {
  characteristicTraits: string
  personality: string
  strengths: string
  weaknesses: string
  habits: string
  fears: string
  desires: string
  values: string
  speechStyle: string
} {
  return {
    characteristicTraits: pickRandom(CHARACTERISTIC_TRAITS),
    personality: pickRandom(PERSONALITIES),
    strengths: pickRandom(STRENGTHS),
    weaknesses: pickRandom(WEAKNESSES),
    habits: pickRandom(HABITS),
    fears: pickRandom(FEARS),
    desires: pickRandom(DESIRES),
    values: pickRandom(VALUES),
    speechStyle: pickRandom(SPEECH_STYLES)
  }
}

export function generateRandomLore(params: {
  name?: string
  occupation?: string
  hometown?: string
  currentResidence?: string
  age?: string | number
}): string {
  const charName = params.name || 'Bu karakter'
  const occupation = params.occupation || 'kendi mesleğiyle uğraşan'
  const hometown = params.hometown || 'Anadolu köklerine sahip'
  const residence = params.currentResidence || 'şehrin sakin bir köşesinde'

  return `${charName}, çocukluğunu ${hometown} sınırlarında, gelenek ile modern dünyanın çatıştığı bir atmosferde geçirdi. Hayatının dönüm noktası, ailesinin beklentileri ile kendi tutkuları arasında bir seçim yapmak zorunda kaldığı gençlik yıllarında gerçekleşti. Günümüzde bir ${occupation} olarak ${residence} yaşamını sürdürürken, geçmişte yarım bıraktığı bir hesabın gölgesi peşini bırakmamaktadır. İç dünyasında taşıdığı derin sorumluluk duygusu, onu hem en güçlü kılan hem de en çok yıpratan zırhıdır.`
}

// -------------------------------------------------------------
// FULL CHARACTER GENERATION WITH USER INPUT PROTECTION
// -------------------------------------------------------------

export function generateFullCharacterCard(params: {
  existing?: Partial<Character>
  gender?: GenderType
  currentYear?: number
}): Partial<Character> {
  const { existing = {}, gender = 'unisex', currentYear = getCurrentYear() } = params

  // 1. Identity
  let firstName = existing.firstName?.trim()
  let surname = existing.surname?.trim()
  let fullName = existing.name?.trim()

  if (!firstName || !surname) {
    const randomNameData = generateRandomName(gender)
    if (!firstName) firstName = randomNameData.firstName
    if (!surname) surname = randomNameData.surname
  }
  if (!fullName) {
    fullName = `${firstName} ${surname}`.trim()
  }

  // Consistent Age & Birth Year
  let age = existing.age?.trim()
  let birthYear = existing.birthYear?.trim()

  if (age && !birthYear) {
    const calculatedYear = calculateBirthYearFromAge(age, currentYear)
    if (calculatedYear) birthYear = String(calculatedYear)
  } else if (!age && birthYear) {
    const calculatedAge = calculateAgeFromBirthYear(birthYear, currentYear)
    if (calculatedAge !== null) age = String(calculatedAge)
  } else if (!age && !birthYear) {
    const generatedAge = randomInt(20, 62)
    age = String(generatedAge)
    birthYear = String(currentYear - generatedAge)
  } else if (age && birthYear) {
    // If both exist, verify they are consistent, else sync birthYear
    const parsedAge = parseInt(age, 10)
    const parsedYear = parseInt(birthYear, 10)
    if (!isNaN(parsedAge) && !isNaN(parsedYear) && currentYear - parsedYear !== parsedAge) {
      birthYear = String(currentYear - parsedAge)
    }
  }

  // 2. Physical
  const phys = generateRandomPhysical(gender)
  const height = existing.height?.trim() || phys.height
  const weight = existing.weight?.trim() || phys.weight
  const hairColor = existing.hairColor?.trim() || phys.hairColor
  const hairType = existing.hairType?.trim() || phys.hairType
  const eyeColor = existing.eyeColor?.trim() || phys.eyeColor
  const skinColor = existing.skinColor?.trim() || phys.skinColor
  const bodyType = existing.bodyType?.trim() || phys.bodyType
  const facialFeatures = existing.facialFeatures?.trim() || phys.facialFeatures
  const distinguishingFeatures = existing.distinguishingFeatures?.trim() || phys.distinguishingFeatures

  // 3. Personality & Psychology
  const pers = generateRandomPersonality()
  const characteristicTraits = existing.characteristicTraits?.trim() || pers.characteristicTraits
  const personality = existing.personality?.trim() || pers.personality
  const strengths = existing.strengths?.trim() || pers.strengths
  const weaknesses = existing.weaknesses?.trim() || pers.weaknesses
  const habits = existing.habits?.trim() || pers.habits
  const fears = existing.fears?.trim() || pers.fears
  const desires = existing.desires?.trim() || pers.desires
  const values = existing.values?.trim() || pers.values
  const speechStyle = existing.speechStyle?.trim() || pers.speechStyle

  // 4. Extended Info
  const occupation = existing.occupation?.trim() || pickRandom(OCCUPATIONS)
  const education = existing.education?.trim() || pickRandom(EDUCATIONS)
  const hometown = existing.hometown?.trim() || pickRandom(HOMETOWNS)
  const currentResidence = existing.currentResidence?.trim() || pickRandom(CURRENT_RESIDENCES)
  const interests = existing.interests?.trim() || pickRandom(INTERESTS)
  const skills = existing.skills?.trim() || pickRandom(SKILLS)

  const lore = existing.lore?.trim() || generateRandomLore({
    name: fullName,
    occupation,
    hometown,
    currentResidence,
    age
  })

  return {
    ...existing,
    name: fullName,
    firstName,
    surname,
    age,
    birthYear,
    role: existing.role || 'Supporting',
    aliases: existing.aliases || [],
    description: existing.description || `${age} yaşında ${occupation}. ${characteristicTraits}.`,
    height,
    weight,
    hairColor,
    hairType,
    eyeColor,
    skinColor,
    bodyType,
    facialFeatures,
    distinguishingFeatures,
    characteristicTraits,
    personality,
    strengths,
    weaknesses,
    habits,
    fears,
    desires,
    values,
    speechStyle,
    occupation,
    education,
    hometown,
    currentResidence,
    interests,
    skills,
    lore
  }
}

// -------------------------------------------------------------
// RELATIVE GENERATION (AKRABA ÜRET)
// -------------------------------------------------------------

export interface RelativeGenerationResult {
  newCharacter: Character
  relationshipType: string
  description: string
}

export function generateRelative(baseChar: Character, requestedRelationType?: string): RelativeGenerationResult {
  const currentYear = getCurrentYear()
  const baseAge = parseInt(baseChar.age || '', 10) || (baseChar.birthYear ? currentYear - parseInt(baseChar.birthYear, 10) : 30)
  const baseSurname = baseChar.surname || baseChar.name.split(' ').slice(1).join(' ') || pickRandom(SURNAMES).surname

  // Decide possible relations based on base character's age
  const possibleRelations: Array<{
    type: string
    gender: GenderType
    ageOffsetMin: number
    ageOffsetMax: number
    shareSurname: boolean
  }> = [
    { type: 'Anne', gender: 'female', ageOffsetMin: 20, ageOffsetMax: 35, shareSurname: false },
    { type: 'Baba', gender: 'male', ageOffsetMin: 20, ageOffsetMax: 38, shareSurname: true },
    { type: 'Kız Kardeş', gender: 'female', ageOffsetMin: -8, ageOffsetMax: 8, shareSurname: true },
    { type: 'Erkek Kardeş', gender: 'male', ageOffsetMin: -8, ageOffsetMax: 8, shareSurname: true },
    { type: 'Kuzen', gender: 'unisex', ageOffsetMin: -6, ageOffsetMax: 6, shareSurname: false },
    { type: 'Teyze', gender: 'female', ageOffsetMin: 15, ageOffsetMax: 32, shareSurname: false },
    { type: 'Amca', gender: 'male', ageOffsetMin: 15, ageOffsetMax: 35, shareSurname: true },
    { type: 'Hala', gender: 'female', ageOffsetMin: 15, ageOffsetMax: 32, shareSurname: false },
    { type: 'Dayı', gender: 'male', ageOffsetMin: 15, ageOffsetMax: 35, shareSurname: false }
  ]

  // Add child options only if character is old enough (at least 18+)
  if (baseAge >= 18) {
    possibleRelations.push(
      { type: 'Kızı', gender: 'female', ageOffsetMin: -Math.min(baseAge - 1, 32), ageOffsetMax: -18, shareSurname: false },
      { type: 'Oğlu', gender: 'male', ageOffsetMin: -Math.min(baseAge - 1, 32), ageOffsetMax: -18, shareSurname: true }
    )
  }

  let selectedConfig = possibleRelations.find(
    (r) =>
      r.type.toLowerCase() === requestedRelationType?.toLowerCase() ||
      (requestedRelationType && r.type.toLowerCase().includes(requestedRelationType.toLowerCase()))
  )
  if (!selectedConfig) {
    selectedConfig = pickRandom(possibleRelations)
  }

  // Calculate age ensuring strict logic
  let newAge: number
  if (selectedConfig.type === 'Kızı' || selectedConfig.type === 'Oğlu') {
    const parentChildDiff = randomInt(18, Math.min(32, Math.max(19, baseAge - 1)))
    newAge = Math.max(1, baseAge - parentChildDiff)
  } else if (['Anne', 'Baba', 'Teyze', 'Amca', 'Hala', 'Dayı'].includes(selectedConfig.type)) {
    newAge = baseAge + randomInt(selectedConfig.ageOffsetMin, selectedConfig.ageOffsetMax)
  } else {
    // Siblings or cousins
    newAge = Math.max(5, baseAge + randomInt(selectedConfig.ageOffsetMin, selectedConfig.ageOffsetMax))
  }

  const newBirthYear = currentYear - newAge

  // Name generation
  const nameData = generateRandomName(selectedConfig.gender)
  const surname = selectedConfig.shareSurname ? baseSurname : (Math.random() < 0.5 ? baseSurname : nameData.surname)
  const fullName = `${nameData.firstName} ${surname}`

  const newCharId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'char_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)

  const filledFields = generateFullCharacterCard({
    existing: {
      id: newCharId,
      projectId: baseChar.projectId,
      name: fullName,
      firstName: nameData.firstName,
      surname,
      age: String(newAge),
      birthYear: String(newBirthYear),
      hometown: baseChar.hometown || pickRandom(HOMETOWNS)
    },
    gender: selectedConfig.gender,
    currentYear
  })

  const newCharacter: Character = {
    ...filledFields,
    id: newCharId,
    projectId: baseChar.projectId,
    name: fullName,
    role: 'Supporting',
    aliases: [],
    description: `${baseChar.name} karakterinin ${selectedConfig.type.toLowerCase()}. ${filledFields.description || ''}`,
    tags: ['Akraba', selectedConfig.type],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } as Character

  return {
    newCharacter,
    relationshipType: selectedConfig.type.toLowerCase(),
    description: `${baseChar.name} ile ${newCharacter.name} akrabadır (${selectedConfig.type.toLowerCase()}).`
  }
}

// -------------------------------------------------------------
// CONNECTED CHARACTER GENERATION (BAĞLANTILI KARAKTER ÜRET)
// -------------------------------------------------------------

export const CONNECTED_RELATION_TYPES = [
  'Arkadaş',
  'Düşman',
  'Sevgili',
  'İş Arkadaşı',
  'Öğretmen / Akıl Hocası',
  'Öğrenci / Çırak',
  'Komşu',
  'Rakip',
  'Patron',
  'Çalışan',
  'Sırdaş',
  'Eski Dost'
] as const

export interface ConnectedGenerationResult {
  newCharacter: Character
  relationshipType: string
  description: string
}

export function generateConnectedCharacter(baseChar: Character, requestedRelationType?: string): ConnectedGenerationResult {
  const currentYear = getCurrentYear()
  const baseAge = parseInt(baseChar.age || '', 10) || (baseChar.birthYear ? currentYear - parseInt(baseChar.birthYear, 10) : 30)

  const relation = requestedRelationType || pickRandom(CONNECTED_RELATION_TYPES)
  const relLower = relation.toLowerCase()

  let targetGender: GenderType = 'unisex'
  let newAge: number

  if (relLower.includes('öğretmen') || relLower.includes('akıl hocası') || relLower.includes('patron')) {
    newAge = Math.max(baseAge + randomInt(5, 20), 30)
  } else if (relLower.includes('öğrenci') || relLower.includes('çırak') || relLower.includes('çalışan')) {
    newAge = Math.max(16, Math.min(baseAge - randomInt(3, 12), 40))
  } else if (relLower.includes('sevgili')) {
    newAge = Math.max(18, baseAge + randomInt(-4, 4))
  } else {
    newAge = Math.max(18, baseAge + randomInt(-8, 8))
  }

  const newBirthYear = currentYear - newAge
  const nameData = generateRandomName(targetGender)
  const fullName = nameData.fullName

  const newCharId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'char_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)

  const filledFields = generateFullCharacterCard({
    existing: {
      id: newCharId,
      projectId: baseChar.projectId,
      name: fullName,
      firstName: nameData.firstName,
      surname: nameData.surname,
      age: String(newAge),
      birthYear: String(newBirthYear),
      currentResidence: baseChar.currentResidence || pickRandom(CURRENT_RESIDENCES)
    },
    gender: targetGender,
    currentYear
  })

  const newCharacter: Character = {
    ...filledFields,
    id: newCharId,
    projectId: baseChar.projectId,
    name: fullName,
    role: 'Supporting',
    aliases: [],
    description: `${baseChar.name} karakteriyle ${relation.toLowerCase()} ilişkisi vardır. ${filledFields.description || ''}`,
    tags: ['Bağlantılı', relation],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } as Character

  return {
    newCharacter,
    relationshipType: relation.toLowerCase(),
    description: `${baseChar.name} ve ${newCharacter.name} arasındaki hikaye bağı: ${relation}.`
  }
}
