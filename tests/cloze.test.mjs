import assert from 'node:assert/strict'
import test from 'node:test'
import { getClozePrompt, parseClozeTemplate, saveClozeGroup, deleteClozeCard } from '../src/domain/cloze.ts'
import { mergeCardTransfer, parseCardTransfer, serializeCardTransfer } from '../src/domain/cardTransfer.ts'

const now = 1_800_000_000_000
const empty = { decks: [{ id: 'd', name: 'جغرافیا' }], cards: [], activeSession: null, settings: { testMode: false } }

function save(data, source, ids, time = now) {
  const template = parseClozeTemplate(source)
  assert.ok(template)
  return saveClozeGroup(data, 'd', 'group', template, ids, time)
}

test('cloze creates one independent prompt per blank and shows the other terms', () => {
  const template = parseClozeTemplate('ایران [[تهران]] و ژاپن [[توکیو]]')
  assert.deepEqual(getClozePrompt(template, 0), {
    before: 'ایران ', answer: 'تهران', after: ' و ژاپن توکیو', question: 'ایران […] و ژاپن توکیو',
  })
  assert.equal(getClozePrompt(template, 1).question, 'ایران تهران و ژاپن […]')
  const data = save(empty, template.source, ['a', 'b'])
  assert.deepEqual(data.cards.map(({ id, box, nextReviewAt }) => [id, box, nextReviewAt]), [['a', 1, now], ['b', 1, now]])
})

test('empty, unmatched, nested, and stray delimiters are rejected', () => {
  for (const text of ['', 'بدون جای خالی', '[[  ]]', 'پاسخ [[ناقص', 'ناقص]]', '[[الف [[ب]] ج]]', '[[درست]] [[ناقص']) {
    assert.equal(parseClozeTemplate(text), null, text)
  }
  assert.deepEqual(parseClozeTemplate('[نمونه] [[ واژه ]]').blanks, ['واژه'])
})

test('editing a note preserves IDs and schedules across reordering and removes deleted cards from the queue', () => {
  const initial = save(empty, 'A [[الف]] B [[ب]] C [[ج]]', ['a', 'b', 'c'])
  const old = {
    ...initial,
    cards: initial.cards.map((card, index) => ({ ...card, box: index + 2, nextReviewAt: now + index + 100 })),
    activeSession: { id: 's', deckId: 'd', mode: 'normal', startedAt: now, cardIds: ['a', 'b', 'c'], answers: [] },
  }
  const next = save(old, 'C [[ج]] then A [[الف]] D [[د]]', ['unused-c', 'unused-a', 'd'], now + 1000)
  assert.deepEqual(next.cards.map((card) => [card.id, card.box, card.nextReviewAt, card.cloze.blankIndex]), [
    ['a', 2, now + 100, 1], ['c', 4, now + 102, 0], ['d', 1, now + 1000, 2],
  ])
  assert.deepEqual(next.activeSession.cardIds, ['a', 'c'])
  assert.equal(next.cards[0].question, 'C ج then A […] D د')
  assert.deepEqual(old.activeSession.cardIds, ['a', 'b', 'c'])
})

test('a remaining repeated phrase keeps the ID from its surrounding context', () => {
  const initial = save(empty, 'یکای [[نیرو]] نیوتن است. نتیجهٔ [[نیرو]] شتاب است.', ['first', 'second'])
  initial.cards[1] = { ...initial.cards[1], box: 5, nextReviewAt: now + 100 }
  const next = save(initial, 'نتیجهٔ [[نیرو]] شتاب است.', ['unused'])
  assert.deepEqual(next.cards.map((card) => [card.id, card.box, card.nextReviewAt]), [['second', 5, now + 100]])
})

test('deleting one generated card restores its literal text and preserves its sibling', () => {
  const initial = save(empty, 'ایران [[تهران]] و ژاپن [[توکیو]]', ['a', 'b'])
  initial.cards[1] = { ...initial.cards[1], box: 4, nextReviewAt: now + 50 }
  const next = deleteClozeCard(initial, initial.cards[0])
  assert.deepEqual(next.cards, [{
    ...initial.cards[1], question: 'ایران تهران و ژاپن […]', cloze: { groupId: 'group', source: 'ایران تهران و ژاپن [[توکیو]]', blankIndex: 0 },
  }])
  assert.deepEqual(deleteClozeCard(next, next.cards[0]).cards, [])
})

test('export and import retain cloze references and reject inconsistent generated cards', () => {
  const original = save(empty, 'دو رنگ [[قرمز]] و [[آبی]]', ['r', 'b'])
  const transfer = parseCardTransfer(serializeCardTransfer(original))
  assert.deepEqual(transfer.cards, original.cards)
  assert.deepEqual(mergeCardTransfer(empty, transfer).cards, original.cards)

  const invalid = { ...transfer, cards: [transfer.cards[0], { ...transfer.cards[1], answer: 'سبز' }] }
  assert.equal(parseCardTransfer(serializeCardTransfer(invalid)), null)

  const duplicateSlot = { ...transfer, cards: [...transfer.cards, { ...transfer.cards[0], id: 'another-r' }] }
  assert.equal(parseCardTransfer(serializeCardTransfer(duplicateSlot)), null)
  const edited = save(original, 'دو رنگ [[قرمز]] و [[سبز]]', ['unused', 'g'])
  assert.strictEqual(mergeCardTransfer(edited, transfer), edited)
})
