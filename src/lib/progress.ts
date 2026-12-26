import { z } from 'zod'

const PROGRESS_KEY = 'pocketschool-progress'
const entrySchema = z.object({
  bestScore: z.number().int().min(0).max(5),
  total: z.number().int().min(1).max(5),
  lastStudiedAt: z.string(),
  flashcardsCompleted: z.number().int().min(0).optional(),
})
export type LessonProgress = z.infer<typeof entrySchema>
const mapSchema = z.record(z.string(), entrySchema)

function readAll(): Record<string, LessonProgress> {
  try {
    const raw = globalThis.localStorage?.getItem(PROGRESS_KEY)
    if (!raw) return {}
    const parsed = mapSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : {}
  } catch { return {} }
}

function writeAll(data: Record<string, LessonProgress>) {
  try { globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify(data)) } catch { /* ignore */ }
}

export function getProgress(lessonId: string): LessonProgress | undefined {
  return readAll()[lessonId]
}

export function getAllProgress(): Record<string, LessonProgress> {
  return readAll()
}

export function recordQuizProgress(lessonId: string, score: number, total: number) {
  const all = readAll()
  const prev = all[lessonId]
  all[lessonId] = {
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    total,
    lastStudiedAt: new Date().toISOString(),
    flashcardsCompleted: prev?.flashcardsCompleted,
  }
  writeAll(all)
}

export function recordFlashcardsComplete(lessonId: string) {
  const all = readAll()
  const prev = all[lessonId]
  all[lessonId] = {
    bestScore: prev?.bestScore ?? 0,
    total: prev?.total ?? 5,
    lastStudiedAt: new Date().toISOString(),
    flashcardsCompleted: (prev?.flashcardsCompleted ?? 0) + 1,
  }
  writeAll(all)
}

export function deleteProgress(lessonId: string) {
  const all = readAll()
  if (lessonId in all) {
    delete all[lessonId]
    writeAll(all)
  }
}
