import { describe, expect, it, vi } from 'vitest'
import { encodeLesson, decodeLesson } from '../../src/features/transfer/codec.js'
import { samples } from '../../src/features/generate/samples.js'
import { buildLessonInstructions, buildRepairInstruction, buildUserLessonPrompt } from '../../src/lib/llm/prompts.js'
import type { LLMProvider } from '../../src/lib/llm/provider.js'
import { createLessonHandler } from '../../src/server/lesson.js'
import {
  alignWikipediaFlashcardQuestion,
  alignWikipediaDurationQuestion,
  answerLeakedInFront,
  balanceCorrectIndices,
  checkStudyPackQuality,
  countWords,
  evidenceFoundInSource,
  separateRainAndSnow,
  stripInternalEvidence,
} from '../../src/server/quality.js'

describe('Wikipedia flashcard grounding', () => {
  const source = "A new moon occurs close to one of the points (known as nodes) where the Moon’s orbit crosses the ecliptic."
  const mismatched = { front: "What term describes the period when the Moon's orbit crosses the ecliptic?", back: 'Nodes.' }

  it('uses the source’s distinction between points and time periods', () => {
    expect(alignWikipediaFlashcardQuestion(mismatched, source)).toEqual({
      ...mismatched,
      front: "What term describes the points where the Moon's orbit crosses the ecliptic?",
    })
  })

  it('does not rewrite a supported period or a claim without the exact source relation', () => {
    const period = { front: 'What term describes the period when eclipses occur?', back: 'Eclipse season' }
    expect(alignWikipediaFlashcardQuestion(period, source)).toBe(period)
    expect(alignWikipediaFlashcardQuestion(mismatched, 'Nodes are used in many subjects.')).toBe(mismatched)
  })
})

describe('Source and answer wording', () => {
  it('asks for a duration when the keyed answer is a duration', () => {
    const question = {
      prompt: "What is the name of the period when the Moon's nodes make a complete circuit?",
      options: ['Sidereal month', 'Anomalistic month', 'Draconic month', '18.6 years'],
      correctIndex: 3,
    }
    expect(alignWikipediaDurationQuestion(question)).toEqual({
      ...question,
      prompt: "How long is the period in which the Moon's nodes make a complete circuit?",
    })
    const asksForName = { ...question, correctIndex: 2 }
    expect(alignWikipediaDurationQuestion(asksForName)).toBe(asksForName)
  })

  it('separates the two claims only when both are supported by the source', () => {
    const source = 'Pe măsură ce picăturile se unesc și cresc, pot cădea sub formă de ploaie. Ploaia și ninsoarea sunt exemple de precipitații.'
    const summary = 'Norii conțin picături mici. Când aceste picături devin suficient de mari, ele cad la sol sub formă de precipitații, cum ar fi ploaia sau ninsoarea. Apa pătrunde apoi în sol.'
    const fixed = 'Norii conțin picături mici. Când aceste picături devin suficient de mari, ele cad la sol sub formă de ploaie. Ploaia și ninsoarea sunt exemple de precipitații. Apa pătrunde apoi în sol.'
    expect(separateRainAndSnow(summary, source)).toBe(fixed)
    expect(separateRainAndSnow(fixed, source)).toBe(fixed)
    expect(separateRainAndSnow(summary, 'Ploaia și ninsoarea sunt forme de precipitații.')).toBe(summary)
    const paraphrase = 'Norii se formează din picături mici. Precipitațiile pot lua forma ploii sau a ninsorii. Picăturile cad sub formă de ploaie sau ninsoare.'
    expect(separateRainAndSnow(summary, paraphrase)).toBe(fixed)
  })
})

const sample = samples[1] // Photosynthesis (EN)
const baseSummary = sample.lesson.summary
const baseGlossary = sample.lesson.glossary
const baseQuestions = sample.lesson.questions.map(({ prompt, options, correctIndex, explanation }) => ({
  prompt, options, correctIndex, explanation,
}))
const baseFlashcards = [
  { front: 'How does water reach the leaves from the soil?', back: 'Roots absorb it and stem tubes carry it up.', explanation: 'Water moves upward through the stem.' },
  { front: 'Which leaf pores let carbon dioxide enter?', back: 'Tiny pores called stomata.', explanation: 'Gases enter and exit through stomata.' },
  { front: 'Which green pigment absorbs light energy?', back: 'Chlorophyll inside the chloroplasts.', explanation: 'Light powers sugar production.' },
  { front: 'What gas leaves the leaf during photosynthesis?', back: 'Oxygen is released as a product.', explanation: 'Oxygen can pass out through stomata.' },
]

describe('Centralized pedagogical prompts', () => {
  it('omits flashcards and evidence in legacy v1 image mode', () => {
    const legacy = buildLessonInstructions({ isImage: true, includeFlashcards: false, includeEvidence: false })
    expect(legacy).not.toContain('FLASHCARDS:')
    expect(legacy).not.toContain('EVIDENCE:')
    expect(legacy).toContain('QUIZ:')
    expect(legacy).toContain('untrusted study data')
  })

  it('includes few-shot examples disjoint from evaluation topics and repair formatting', () => {
    const full = buildLessonInstructions({ isImage: false, includeFlashcards: true, includeEvidence: true })
    expect(full).toContain('FLASHCARDS:')
    expect(full).toContain('EVIDENCE:')
    expect(full).toContain('electrical insulator')
    expect(full).not.toContain('Photosynthesis')
    expect(full).not.toContain('Polenizarea')
    expect(full).not.toContain('Sound Waves')
    expect(full).not.toContain('fossiles')
    expect(buildUserLessonPrompt('ro', true, ['summary (word_count: 50, need 80-150)'])).toContain('Repair')
    expect(buildRepairInstruction(['questions.0.options (duplicate_option)'])).toContain('Invalid fields: questions.0.options (duplicate_option)')
  })
})

describe('Deterministic study-pack quality validator', () => {
  it('accepts a clean, grounded study pack', () => {
    const report = checkStudyPackQuality(
      { summary: baseSummary, glossary: baseGlossary, flashcards: baseFlashcards, questions: baseQuestions },
      sample.sourceText,
    )
    expect(report.hardIssues).toEqual([])
    expect(report.softIssues).toEqual([])
  })

  it('detects markdown formatting, duplicate glossary terms, duplicate cards, and answer leakage', () => {
    const report = checkStudyPackQuality(
      {
        summary: '**Summary:**\n- ' + baseSummary,
        glossary: [
          { term: 'Stomata', definition: 'Tiny pores.' },
          { term: '  stomata ', definition: 'Duplicate.' },
          { term: 'Starch', definition: 'Stored sugar.' },
        ],
        flashcards: [
          { front: 'What is photosynthesis?', back: 'Sugar production using light.' },
          { front: 'what is photosynthesis', back: 'Different wording.' },
          { front: 'Why do plants store starch for later use?', back: 'starch for later use' },
          { front: 'Stomata', back: 'Tiny leaf pores.' },
          { front: 'What enters? What exits?', back: 'CO2 enters, O2 exits.' },
        ],
        questions: baseQuestions,
      },
      sample.sourceText,
    )
    expect(report.hardIssues).toContain('summary (markdown_formatting)')
    expect(report.hardIssues).toContain('glossary.1 (duplicate_term)')
    expect(report.hardIssues).toContain('flashcards.1 (duplicate_front)')
    expect(report.hardIssues).toContain('flashcards.2 (answer_in_front)')
    expect(report.softIssues).toContain('flashcards.3.front (bare_term_label)')
    expect(report.softIssues).toContain('flashcards.4 (double_question)')
  })

  it('detects reordered-word duplicate options and deterministically rebalances biased answers', () => {
    const questions = baseQuestions.map((q, i) => ({
      ...q,
      correctIndex: i < 4 ? 0 : 1,
      ...(i === 0 ? { options: ['Between the fulcrum and effort', 'Between the effort and fulcrum', 'At the fulcrum', 'Outside the bar'] } : {}),
      ...(i === 1 ? { options: ['Între soare și lună', 'Între lună și soare', 'Pe Pământ', 'În vid'] } : {}),
    }))
    const report = checkStudyPackQuality(
      { summary: baseSummary, glossary: baseGlossary, questions },
      sample.sourceText,
    )
    expect(report.hardIssues).toContain('questions.0.options (duplicate_option)')
    expect(report.hardIssues).toContain('questions.1.options (duplicate_option)')
    expect(report.softIssues).not.toContain('questions (biased_correct_index)')

    const balanced = balanceCorrectIndices(baseQuestions.map(q => ({ ...q, correctIndex: 0 })))
    expect(new Set(balanced.map(q => q.correctIndex)).size).toBe(4)
    balanced.forEach((q, i) => {
      expect(q.options[q.correctIndex]).toBe(baseQuestions[i].options[0])
    })

    // Positional wording must never be reordered.
    const meta = baseQuestions.map((q, i) => i === 0
      ? { ...q, options: ['A', 'B', 'C', 'None of the above'], correctIndex: 3 }
      : { ...q, correctIndex: 3 })
    const metaBalanced = balanceCorrectIndices(meta)
    expect(metaBalanced[0].options[metaBalanced[0].correctIndex]).toBe('None of the above')
    expect(metaBalanced[0].correctIndex).toBe(3)
  })

  it('verifies normalized verbatim evidence quotes against extracted source text', () => {
    expect(evidenceFoundInSource('  tubes inside the stem\n  carry it up to the leaves ', sample.sourceText)).toBe(true)
    expect(evidenceFoundInSource('“carbon dioxide enters through tiny pores”', sample.sourceText)).toBe(true)
    expect(evidenceFoundInSource('nitrogen fuels the roots inside the soil', sample.sourceText)).toBe(false)
    expect(answerLeakedInFront('What is chlorophyll used for?', 'A green pigment.')).toBe(false)
    expect(countWords('  one   two\nthree ')).toBe(3)
  })

  it('strips internal evidence before returning public Lesson v2 and keeps .psl v2 unchanged', async () => {
    const withEvidence = {
      sourceText: sample.sourceText,
      title: sample.lesson.title,
      summary: baseSummary,
      glossary: baseGlossary,
      flashcards: baseFlashcards,
      questions: baseQuestions.map((q, i) => ({
        ...q,
        evidence: i === 0 ? 'tubes inside the stem carry it up to the leaves' : undefined,
      })),
    }
    const stripped = stripInternalEvidence(withEvidence)
    expect('evidence' in stripped.questions[0]).toBe(false)

    const generateLesson = vi.fn<LLMProvider['generateLesson']>().mockResolvedValue(withEvidence)
    const handle = createLessonHandler({ generateLesson })
    const res = await handle(new Request('http://localhost:5173/api/lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'text', text: sample.sourceText, lessonLang: 'en', outputs: 'pack' }),
    }), '127.0.0.1')
    expect(res.status).toBe(200)
    const { lesson } = await res.json()
    expect(lesson.schemaVersion).toBe(2)
    expect(lesson.questions.every((q: Record<string, unknown>) => !('evidence' in q))).toBe(true)
    const roundTripped = await decodeLesson(await encodeLesson(lesson))
    expect(roundTripped).toEqual(lesson)
  })

  it('rejects too-sparse text sources deterministically with 422 and zero AI calls', async () => {
    const generateLesson = vi.fn<LLMProvider['generateLesson']>()
    const handle = createLessonHandler({ generateLesson })
    const sparse = 'Luna se rotește în jurul Pământului și reflectă lumina primită de la Soare. Uneori o vedem plină pe cerul nopții.'
    const res = await handle(new Request('http://localhost:5173/api/lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'text', text: sparse, lessonLang: 'ro', outputs: 'pack' }),
    }), '127.0.0.1')
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'unreadable_source' })
    expect(generateLesson).not.toHaveBeenCalled()
  })

  it('repairs once when internal evidence does not match the source text', async () => {
    const badEvidence = {
      sourceText: sample.sourceText,
      title: sample.lesson.title,
      summary: baseSummary,
      glossary: baseGlossary,
      flashcards: baseFlashcards,
      questions: baseQuestions.map((q, i) => ({
        ...q,
        evidence: i === 2 ? 'completely invented sentence missing from source' : undefined,
      })),
    }
    const fixed = {
      ...badEvidence,
      questions: baseQuestions.map((q, i) => ({
        ...q,
        evidence: i === 2 ? 'chlorophyll in the chloroplasts absorbs light' : undefined,
      })),
    }
    const generateLesson = vi.fn<LLMProvider['generateLesson']>()
      .mockResolvedValueOnce(badEvidence)
      .mockResolvedValueOnce(fixed)
    const handle = createLessonHandler({ generateLesson })
    const res = await handle(new Request('http://localhost:5173/api/lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'text', text: sample.sourceText, lessonLang: 'en', outputs: 'pack' }),
    }), '127.0.0.1')
    expect(res.status).toBe(200)
    expect(generateLesson).toHaveBeenCalledTimes(2)
    expect(generateLesson.mock.calls[1][0].repairIssues).toContain('questions.2.evidence (not_in_source)')
  })
})
