import type { z } from 'zod'

export const MIN_SOURCE_WORDS = 40

const knownFields = new Set([
  'sourceText', 'title', 'summary', 'glossary', 'term', 'definition', 'questions',
  'prompt', 'options', 'correctIndex', 'explanation', 'evidence', 'flashcards', 'front', 'back',
])

export function countWords(value: string): number {
  const trimmed = value.trim()
  return trimmed ? trimmed.split(/\s+/u).length : 0
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201B\u2032]/gu, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/gu, '"')
    .replace(/[\u2013\u2014]/gu, '-')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase()
}

// Rewrite only when the source explicitly names the points and contains the
// same relative clause. A short answer alone cannot establish the distinction.
export function alignWikipediaFlashcardQuestion<T extends { front: string, back: string }>(card: T, source: string): T {
  const question = /^what term describes the period when (.+)\?$/iu.exec(card.front.trim())
  if (!question) return card
  const name = normalizeText(card.back).replace(/[.!?]+$/u, '')
  const clause = normalizeText(question[1])
  if (!name || !clause) return card
  const sourceProof = `points (known as ${name}) where ${clause}`
  if (!normalizeText(source).includes(sourceProof)) return card
  return { ...card, front: card.front.trim().replace(/^what term describes the period when /iu, 'What term describes the points where ') }
}

export function alignWikipediaDurationQuestion<T extends { prompt: string, options: readonly string[], correctIndex: number }>(question: T): T {
  const prompt = /^what is the name of the period (?:when|during which) (.+)\?$/iu.exec(question.prompt.trim())
  const answer = question.options[question.correctIndex]?.trim()
  if (!prompt || !answer || !/^\d+(?:[.,]\d+)?\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)$/iu.test(answer)) return question
  return { ...question, prompt: `How long is the period in which ${prompt[1]}?` }
}

// Fix only the clause that attaches snow to falling liquid drops. A condensed
// transcription may paraphrase the source, so look for the concepts separately.
export function separateRainAndSnow(summary: string, source: string): string {
  const passage = normalizeText(source)
  if (!/picătur[\p{L}]*/u.test(passage) || !/\b(?:ploaie|ploaia|ploi)\b/u.test(passage)) return summary
  const snowMentioned = /\b(?:ninsoare|ninsoarea|ninsori)\b/u.test(passage)
  return summary.replace(/(^|[.!?]\s+)([^.!?]*picătur[\p{L}]*[^.!?]*\bc[ăa]d(?:ea)?\b[^.!?]*?)sub formă de precipitați[\p{L}]*\s*[,]?\s*(?:cum ar fi|precum)\s+(?:ploaia|ploi)\s+(?:sau|și)\s+(?:ninsoarea|ninsori)\./giu,
    (_, boundary: string, clause: string) => boundary + clause + 'sub formă de ploaie.'
      + (snowMentioned ? ' Ploaia și ninsoarea sunt exemple de precipitații.' : ''))
}

function stripOuterPunctuation(value: string): string {
  return normalizeText(value).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
}

function wordBagKey(value: string): string | null {
  const clean = stripOuterPunctuation(value)
  // Ordered sequences (e.g. "Roots → stem → leaf") are intentionally distinct by order.
  if (/[→⇒›]|->/u.test(clean)) return null
  // Catch symmetric "between X and Y" / "între X și Y" / "entre X et Y" paraphrases that swap order.
  const match = clean.match(/^(between|între|intre|entre)\s+(.+?)\s+(and|și|si|et)\s+(.+)$/u)
  if (!match) return null
  const left = match[2].replace(/^(the|a|an|le|la|l'|un|une|o)\s+/u, '').trim()
  const right = match[4].replace(/^(the|a|an|le|la|l'|un|une|o)\s+/u, '').trim()
  if (!left || !right || left === right) return null
  return `${match[1]}:${[left, right].sort().join('|')}`
}

function hasMarkdownFormatting(value: string): boolean {
  return /\*\*|__|^#{1,6}\s|\n\s*[-*•]\s|\n\s*\d+\.\s/mu.test(value)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function answerLeakedInFront(front: string, back: string): boolean {
  const cleanFront = stripOuterPunctuation(front)
  const cleanBack = stripOuterPunctuation(back)
  if (!cleanBack || cleanBack.length < 8 || cleanBack.length >= cleanFront.length) return false
  const backWords = cleanBack.split(/\s+/u).filter(Boolean)
  if (backWords.length < 2 && cleanBack.length < 10) return false
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(cleanBack)}(?:$|[^\\p{L}\\p{N}])`, 'u')
  return pattern.test(cleanFront)
}

export function evidenceFoundInSource(evidence: string, sourceText: string): boolean {
  const snippet = stripOuterPunctuation(evidence)
  if (snippet.length < 10) return false
  const haystack = normalizeText(sourceText)
  return haystack.includes(snippet)
}

export function stripInternalEvidence<T extends { questions: readonly Record<string, unknown>[] }>(data: T): T {
  return {
    ...data,
    questions: data.questions.map(question => {
      const rest = { ...question }
      delete rest.evidence
      return rest
    }),
  }
}

export function detailedRepairHints(issues: readonly z.core.$ZodIssue[], raw?: unknown): string[] {
  const summaryRaw = raw && typeof raw === 'object' && 'summary' in raw && typeof raw.summary === 'string'
    ? raw.summary
    : undefined
  const flattened = issues.flatMap(issue => {
    if (issue.code === 'invalid_union') return detailedRepairHints(issue.errors.at(-1) ?? [], raw)
    const path = issue.path.map(part =>
      typeof part === 'number' ? String(part)
        : typeof part === 'string' && knownFields.has(part) ? part : 'field',
    ).join('.')
    if (path === 'summary' && issue.code === 'custom' && summaryRaw !== undefined) {
      const words = countWords(summaryRaw)
      return [`summary (word_count: ${words}, need 80-150)`]
    }
    if (path === 'questions' && issue.code === 'custom') {
      return ['questions (duplicate_question)']
    }
    if (/^questions\.\d+\.options$/u.test(path) && issue.code === 'custom') {
      return [`${path} (duplicate_option)`]
    }
    return [`${path} (${issue.code})`]
  })
  return [...new Set(flattened)].slice(0, 8)
}

export interface StudyPackCandidate {
  summary: string
  glossary: readonly { term: string, definition: string }[]
  flashcards?: readonly { front: string, back: string, explanation?: string }[]
  questions: readonly {
    prompt: string
    options: readonly string[]
    correctIndex: number
    explanation: string
    evidence?: string
  }[]
}

export interface QualityReport {
  hardIssues: string[]
  softIssues: string[]
  evidenceChecked: number
  evidenceMatched: number
}

const positionalOptionPattern = /\b(all of the above|none of the above|both\b|neither\b|above|below|toate de mai sus|niciuna|ambele|toate variantele|toutes les réponses|aucune des réponses|les deux|ci-dessus|ci-dessous)\b/iu

/**
 * Deterministically spreads answer positions across 0-3 ONLY when a quiz is heavily biased
 * (4+ of 5 questions sharing the same correctIndex). Skips any question with positional
 * wording such as "none of the above" so factual meaning can never change.
 */
export function balanceCorrectIndices<T extends { options: readonly string[], correctIndex: number }>(
  questions: readonly T[],
): T[] {
  const counts = [0, 0, 0, 0]
  for (const q of questions) {
    if (q.correctIndex >= 0 && q.correctIndex <= 3) counts[q.correctIndex]++
  }
  if (Math.max(...counts) < 4) return [...questions]

  const targets = [0, 0, 0, 0]
  return questions.map((q, qi) => {
    if (q.options.length !== 4 || q.options.some(opt => positionalOptionPattern.test(opt))) {
      if (q.correctIndex >= 0 && q.correctIndex <= 3) targets[q.correctIndex]++
      return q
    }
    const minCount = Math.min(...targets)
    // Pick the first least-used slot rotating by question index for deterministic variety.
    let target = q.correctIndex
    for (let offset = 0; offset < 4; offset++) {
      const candidate = (qi + offset) % 4
      if (targets[candidate] === minCount) {
        target = candidate
        break
      }
    }
    targets[target]++
    if (target === q.correctIndex) return q
    const nextOptions = [...q.options]
    const tmp = nextOptions[target]
    nextOptions[target] = nextOptions[q.correctIndex]
    nextOptions[q.correctIndex] = tmp
    return { ...q, options: nextOptions, correctIndex: target }
  })
}

export function checkStudyPackQuality(
  data: StudyPackCandidate,
  authoritativeSource: string,
  options?: { isImage?: boolean },
): QualityReport {
  const hardIssues: string[] = []
  const softIssues: string[] = []

  // Summary formatting check (Reader renders plain <p>, so markdown/bullets collapse awkwardly).
  if (hasMarkdownFormatting(data.summary)) {
    hardIssues.push('summary (markdown_formatting)')
  }

  // Glossary duplicate terms.
  const seenTerms = new Set<string>()
  for (const [i, item] of data.glossary.entries()) {
    const key = stripOuterPunctuation(item.term)
    if (!key) {
      hardIssues.push(`glossary.${i}.term (empty)`)
      continue
    }
    if (seenTerms.has(key)) hardIssues.push(`glossary.${i} (duplicate_term)`)
    seenTerms.add(key)
  }

  // Flashcards deterministic checks.
  if (data.flashcards?.length) {
    const seenFronts = new Set<string>()
    const seenBacks = new Set<string>()
    for (const [i, card] of data.flashcards.entries()) {
      const fKey = stripOuterPunctuation(card.front)
      const bKey = stripOuterPunctuation(card.back)
      if (!fKey) hardIssues.push(`flashcards.${i}.front (empty)`)
      else if (seenFronts.has(fKey)) hardIssues.push(`flashcards.${i} (duplicate_front)`)
      seenFronts.add(fKey)

      if (!bKey) hardIssues.push(`flashcards.${i}.back (empty)`)
      else if (seenBacks.has(bKey)) hardIssues.push(`flashcards.${i} (duplicate_back)`)
      seenBacks.add(bKey)

      if (answerLeakedInFront(card.front, card.back)) {
        hardIssues.push(`flashcards.${i} (answer_in_front)`)
      }
      if ((card.front.match(/\?/gu) ?? []).length >= 2) {
        softIssues.push(`flashcards.${i} (double_question)`)
      }
      if (!card.front.includes('?') && countWords(card.front) <= 2) {
        softIssues.push(`flashcards.${i}.front (bare_term_label)`)
      }
    }
  }

  // Quiz deterministic checks.
  const seenPrompts = new Set<string>()
  let evidenceChecked = 0
  let evidenceMatched = 0

  for (const [i, q] of data.questions.entries()) {
    const pKey = stripOuterPunctuation(q.prompt)
    if (!pKey) hardIssues.push(`questions.${i}.prompt (empty)`)
    else if (seenPrompts.has(pKey)) hardIssues.push(`questions.${i} (duplicate_question)`)
    seenPrompts.add(pKey)

    // Detect exact and reordered-word duplicate options (e.g. "between fulcrum and effort" vs "between effort and fulcrum").
    const seenOptions = new Set<string>()
    const seenBags = new Set<string>()
    let optDup = false
    for (const opt of q.options) {
      const oKey = stripOuterPunctuation(opt)
      if (!oKey || seenOptions.has(oKey)) {
        optDup = true
        break
      }
      seenOptions.add(oKey)
      const bag = wordBagKey(opt)
      if (bag) {
        if (seenBags.has(bag)) {
          optDup = true
          break
        }
        seenBags.add(bag)
      }
    }
    if (optDup) hardIssues.push(`questions.${i}.options (duplicate_option)`)

    if (![0, 1, 2, 3].includes(q.correctIndex)) {
      hardIssues.push(`questions.${i}.correctIndex (invalid_index)`)
    }

    if (q.evidence && authoritativeSource.trim()) {
      evidenceChecked++
      if (evidenceFoundInSource(q.evidence, authoritativeSource)) {
        evidenceMatched++
      } else if (!options?.isImage) {
        softIssues.push(`questions.${i}.evidence (not_in_source)`)
      }
    }
  }

  return {
    hardIssues: [...new Set(hardIssues)],
    softIssues: [...new Set(softIssues)],
    evidenceChecked,
    evidenceMatched,
  }
}
