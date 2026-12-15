import assert from 'node:assert/strict'
import test from 'node:test'
import { searchCards } from '../src/domain/cardSearch.ts'
import { mergeCardTransfer, parseCardTransfer, serializeCardTransfer } from '../src/domain/cardTransfer.ts'

const now = 1_800_000_000_000
const decks = [{ id: 'physics', name: 'Physics' }, { id: 'math', name: 'ریاضی' }]
const cards = [
  { id: 'a', deckId: 'physics', question: 'What is Energy?', answer: 'توان انجام کار', box: 3, nextReviewAt: now },
  { id: 'b', deckId: 'math', question: 'دامنه چیست؟', answer: 'A domain defines valid inputs.', box: 1, nextReviewAt: now + 1 },
  { id: 'c', deckId: 'physics', question: 'Units?', answer: 'Energy is measured in joules.', box: 2, nextReviewAt: now - 1 },
]

test('search combines question or answer matching with the selected review filter', () => {
  assert.deepEqual(searchCards(cards, ' eNeRgY ', 'due', now), [cards[0], cards[2]])
  assert.deepEqual(searchCards(cards, 'توان', 'all', now), [cards[0]])
  assert.deepEqual(searchCards(cards, 'DOMAIN', 'upcoming', now), [cards[1]])
  assert.deepEqual(searchCards(cards, 'DOMAIN', 'due', now), [])
  assert.deepEqual(searchCards(cards, 'DOMAIN', 'due', now + 1), [cards[1]])
  assert.deepEqual(searchCards(cards, '', 'all', now), cards)
  assert.deepEqual(cards.map((card) => card.id), ['a', 'b', 'c'])
})

test('JSON export round-trips the catalog and its review state without session or settings', () => {
  const raw = serializeCardTransfer({ decks, cards, settings: { testMode: true }, activeSession: null })
  assert.deepEqual(JSON.parse(raw), { version: 1, decks, cards })
  assert.deepEqual(parseCardTransfer(raw), { decks, cards })
  assert.deepEqual(parseCardTransfer(`\uFEFF${JSON.stringify({ decks, cards })}`), { decks, cards })
  assert.deepEqual(parseCardTransfer('{"version":1,"decks":[],"cards":[]}'), { decks: [], cards: [] })
})

test('a malformed or partly invalid JSON file is rejected as a whole', () => {
  for (const raw of ['{', 'null', '[]', '{}', '{"decks":[],"cards":null}']) {
    assert.equal(parseCardTransfer(raw), null, raw)
  }

  const invalidFiles = [
    { version: 2, decks, cards },
    { decks: [...decks, { id: 'extra', name: ' PHYSICS ' }], cards },
    { decks: [...decks, { id: 'physics', name: 'Chemistry' }], cards },
    { decks, cards: [...cards, cards[0]] },
    { decks, cards: [...cards, { ...cards[0], id: 'orphan', deckId: 'missing' }] },
    { decks, cards: [cards[0], { ...cards[1], box: 6 }] },
    { decks, cards: [cards[0], { ...cards[1], answer: '   ' }] },
    { decks, cards: [cards[0], { ...cards[1], nextReviewAt: -1 }] },
  ]
  for (const file of invalidFiles) assert.equal(parseCardTransfer(JSON.stringify(file)), null)
})

test('import merges by deck ID or normalized name and preserves existing cards and session', () => {
  const current = {
    decks: [decks[0]],
    cards: [cards[0]],
    activeSession: { id: 's', deckId: 'physics', mode: 'timed', startedAt: now, cardIds: ['a'], answers: [] },
    settings: { testMode: true },
  }
  const transfer = {
    decks: [{ id: 'physics', name: 'Old name' }, { id: 'remote', name: ' PHYSICS ' }, decks[1]],
    cards: [{ ...cards[0], question: 'Older data', box: 1 }, { ...cards[2], deckId: 'remote' }, cards[1]],
  }
  const merged = mergeCardTransfer(current, transfer)
  assert.deepEqual(merged.decks, decks)
  assert.deepEqual(merged.cards, [cards[0], cards[2], cards[1]])
  assert.strictEqual(merged.activeSession, current.activeSession)
  assert.strictEqual(merged.settings, current.settings)
  assert.deepEqual(current.cards, [cards[0]])
  assert.strictEqual(mergeCardTransfer(merged, transfer), merged)
})
