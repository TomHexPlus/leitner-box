import { createFlashcard, removeFlashcard, removeFlashcards } from './cards.ts'
import type { AppData, ClozeReference, Deck, Flashcard } from './models'

export interface ClozeTemplate {
  source: string
  parts: string[]
  blanks: string[]
}

export type ClozeGroups = Map<string, { source: string; slots: Set<number> }>

export function registerClozeSlot(groups: ClozeGroups, deckId: Deck['id'], reference: ClozeReference): boolean {
  const key = JSON.stringify([deckId, reference.groupId])
  const group = groups.get(key) ?? { source: reference.source, slots: new Set<number>() }
  if (group.source !== reference.source || group.slots.has(reference.blankIndex)) return false
  group.slots.add(reference.blankIndex)
  groups.set(key, group)
  return true
}

export function parseClozeTemplate(input: string): ClozeTemplate | null {
  const source = input.trim()
  const tokens = source.split(/(\[\[|\]\])/u)
  const parts = [tokens[0]]
  const blanks: string[] = []

  for (let index = 1; index < tokens.length; index += 4) {
    const [opening, text, closing, after] = tokens.slice(index, index + 4)
    if (opening !== '[[' || closing !== ']]' || !text?.trim()) return null
    blanks.push(text.trim())
    parts.push(after)
  }

  return blanks.length ? { source, parts, blanks } : null
}

export function getClozePrompt(template: ClozeTemplate, blankIndex: number) {
  const before = template.blanks.slice(0, blankIndex)
    .map((text, index) => template.parts[index] + text).join('') + template.parts[blankIndex]
  const after = template.blanks.slice(blankIndex + 1)
    .map((text, index) => template.parts[blankIndex + index + 1] + text).join('') + template.parts.at(-1)
  return { before, answer: template.blanks[blankIndex], after, question: `${before}[…]${after}` }
}

function commonEdgeLength(first: string, second: string, fromEnd: boolean) {
  const limit = Math.min(first.length, second.length, 48)
  let length = 0
  while (length < limit) {
    const firstIndex = fromEnd ? first.length - length - 1 : length
    const secondIndex = fromEnd ? second.length - length - 1 : length
    if (first[firstIndex] !== second[secondIndex]) break
    length += 1
  }
  return length
}

function matchExistingCards(cards: Flashcard[], template: ClozeTemplate) {
  const matches = new Map<number, Flashcard>()
  const used = new Set<string>()
  const previous = cards[0]?.cloze && parseClozeTemplate(cards[0].cloze.source)
  if (!previous) return matches
  if (previous.source === template.source) {
    for (const card of cards) {
      if (card.cloze) matches.set(card.cloze.blankIndex, card)
    }
    return matches
  }

  const positions = new Map<string, number[]>()
  template.blanks.forEach((text, index) => {
    const key = text.normalize('NFC')
    const indices = positions.get(key) ?? []
    indices.push(index)
    positions.set(key, indices)
  })

  const pairs: { card: Flashcard; from: number; to: number; score: number }[] = []
  for (const card of cards) {
    if (!card.cloze) continue
    const from = card.cloze.blankIndex
    for (const to of positions.get(card.answer.normalize('NFC')) ?? []) {
      const score = commonEdgeLength(previous.parts[from], template.parts[to], true)
        + commonEdgeLength(previous.parts[from + 1], template.parts[to + 1], false)
      pairs.push({ card, from, to, score })
    }
  }

  // Match repeated answers by surrounding text before falling back to occurrence order.
  pairs.sort((a, b) => b.score - a.score || a.from - b.from || a.to - b.to)
  for (const { card, to } of pairs) {
    if (used.has(card.id) || matches.has(to)) continue
    matches.set(to, card)
    used.add(card.id)
  }
  return matches
}

function belongsToGroup(card: Flashcard, deckId: Deck['id'], groupId: string) {
  return card.deckId === deckId && card.cloze?.groupId === groupId
}

function withClozeText(card: Flashcard, template: ClozeTemplate, cloze: ClozeReference): Flashcard {
  const { question, answer } = getClozePrompt(template, cloze.blankIndex)
  return { ...card, question, answer, cloze }
}

export function saveClozeGroup(
  data: AppData,
  deckId: Deck['id'],
  groupId: string,
  template: ClozeTemplate,
  newIds: string[],
  now: number,
): AppData {
  const previous = data.cards.filter((card) => belongsToGroup(card, deckId, groupId))
  const matches = matchExistingCards(previous, template)
  const keptIds = new Set([...matches.values()].map((card) => card.id))
  const removedIds = new Set(previous.filter((card) => !keptIds.has(card.id)).map((card) => card.id))
  const pruned = removeFlashcards(data, removedIds)
  const replacements = new Map<string, Flashcard>()
  const added: Flashcard[] = []

  template.blanks.forEach((_, blankIndex) => {
    const cloze = { groupId, source: template.source, blankIndex }
    const existing = matches.get(blankIndex)
    if (existing) {
      replacements.set(existing.id, withClozeText(existing, template, cloze))
    } else {
      const { question, answer } = getClozePrompt(template, blankIndex)
      added.push({ ...createFlashcard({ deckId, question, answer }, now, newIds[blankIndex]), cloze })
    }
  })

  return { ...pruned, cards: [...pruned.cards.map((card) => replacements.get(card.id) ?? card), ...added] }
}

export function deleteClozeCard(data: AppData, card: Flashcard): AppData {
  const pruned = removeFlashcard(data, card.id)
  const reference = card.cloze
  if (!reference) return pruned
  const template = parseClozeTemplate(reference.source)
  if (!template || template.blanks.length < 2) return pruned

  const source = template.blanks.map((answer, index) => {
    const text = index === reference.blankIndex ? answer : `[[${answer}]]`
    return template.parts[index] + text
  }).join('') + template.parts.at(-1)
  const revised = parseClozeTemplate(source)
  if (!revised) return pruned

  const cards = pruned.cards.map((item) => {
    if (!item.cloze || !belongsToGroup(item, card.deckId, reference.groupId)) return item
    const oldIndex = item.cloze.blankIndex
    const blankIndex = oldIndex > reference.blankIndex ? oldIndex - 1 : oldIndex
    return withClozeText(item, revised, { ...item.cloze, source: revised.source, blankIndex })
  })
  return { ...pruned, cards }
}
