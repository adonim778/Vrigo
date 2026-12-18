import { tt } from '../../i18n/i18nStore'

export interface GreetingData {
  timeGreeting: string
  subGreeting: string
  quote: string
}

const MORNING_KEYS = ["auto.db344719", "auto.d397fe66", "auto.5109c0f0", "auto.b49261e5"]
const AFTERNOON_KEYS = ["auto.7dd1e886", "auto.621e69f5", "auto.261dab51", "auto.6b1e5b4c"]
const NIGHT_KEYS = ["auto.17fb5ab6", "auto.14af75c7", "auto.b024234d", "auto.c7e37498"]
const INSPIRATION_KEYS = ["auto.cc0a3d2f", "auto.a8eb05d3", "auto.8e3dd3ac", "auto.8702fc57", "auto.6800556d", "auto.19bd94f7", "auto.70a984aa"]

const pick = (keys: string[]): string => tt(keys[Math.floor(Math.random() * keys.length)])

/** Greeting and two lines of copy in the current interface language. */
export function getGreeting(): GreetingData {
  const hour = new Date().getHours()
  let greeting = "auto.133943e8"
  let quotes = NIGHT_KEYS
  if (hour >= 5 && hour < 12) { greeting = "auto.f08e9eb3"; quotes = MORNING_KEYS }
  else if (hour >= 12 && hour < 18) { greeting = "auto.6ff05d55"; quotes = AFTERNOON_KEYS }
  return { timeGreeting: tt(greeting), subGreeting: pick(quotes), quote: pick(INSPIRATION_KEYS) }
}
