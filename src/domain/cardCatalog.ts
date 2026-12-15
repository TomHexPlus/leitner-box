import { comparableName } from './decks.ts'
import { getClozePrompt, parseClozeTemplate, registerClozeSlot } from './cloze.ts'
import type { ClozeGroups, ClozeTemplate } from './cloze'
import type { BoxNumber, Deck, Flashcard } from './models'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function isBox(value: unknown): value is BoxNumber {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5
}

export function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000
}

function isDeck(value: unknown): value is Deck {
  return isRecord(value) && isText(value.id) && isText(value.name)
}

function isCard(value: unknown, templates: Map<string, ClozeTemplate | null>): value is Flashcard {
  if (!(isRecord(value)
    && isText(value.id)
    && isText(value.deckId)
    && isText(value.question)
    && isText(value.answer)
    && isBox(value.box)
    && isTimestamp(value.nextReviewAt))) return false

  if (value.cloze === undefined) return true
  const reference = value.cloze
  if (!isRecord(reference) || !isText(reference.groupId) || !isText(reference.source)) return false
  const { source, blankIndex } = reference
  if (typeof blankIndex !== 'number' || !Number.isSafeInteger(blankIndex) || blankIndex < 0) return false

  let template = templates.get(source)
  if (template === undefined) {
    template = parseClozeTemplate(source)
    templates.set(source, template)
  }
  if (!template || blankIndex >= template.blanks.length) return false
  const { question, answer } = getClozePrompt(template, blankIndex)
  return value.question === question && value.answer === answer
}

export function readCardCatalog(data: Record<string, unknown>) {
  const storedDecks: unknown[] = Array.isArray(data.decks) ? data.decks : []
  const storedCards: unknown[] = Array.isArray(data.cards) ? data.cards : []
  const decks = new Map<string, Deck>()
  const deckNames = new Set<string>()

  for (const deck of storedDecks) {
    if (!isDeck(deck) || decks.has(deck.id)) continue
    const name = comparableName(deck.name)
    if (deckNames.has(name)) continue
    decks.set(deck.id, deck)
    deckNames.add(name)
  }

  const cards = new Map<string, Flashcard>()
  const templates = new Map<string, ClozeTemplate | null>()
  const groups: ClozeGroups = new Map()
  for (const card of storedCards) {
    if (!isCard(card, templates) || !decks.has(card.deckId) || cards.has(card.id)) continue
    if (card.cloze && !registerClozeSlot(groups, card.deckId, card.cloze)) continue
    cards.set(card.id, card)
  }

  const complete = Array.isArray(data.decks) && Array.isArray(data.cards)
    && decks.size === storedDecks.length && cards.size === storedCards.length

  return { decks, cards, complete }
}
