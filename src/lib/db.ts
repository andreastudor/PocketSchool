import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { anyLessonSchema, type Lesson } from './schema'

// Keep this name stable when the display name changes.
export const databaseName = 'pocketschool'
export const storageWarning = 'This lesson is available now, but could not be saved on this device.'

interface PocketSchoolDB extends DBSchema {
  lessons: {
    key: string
    value: Lesson
  }
  aliases: {
    key: string
    value: { hash: string, lessonId: string }
    indexes: { byLesson: string }
  }
  flags: {
    key: [string, string]
    value: { lessonId: string, questionId: string }
    indexes: { byLesson: string }
  }
}

let connection: Promise<IDBPDatabase<PocketSchoolDB>> | undefined

function database() {
  if (!connection) {
    connection = openDB<PocketSchoolDB>(databaseName, 1, {
      upgrade(db) {
        db.createObjectStore('lessons', { keyPath: 'id' })
        db.createObjectStore('aliases', { keyPath: 'hash' })
          .createIndex('byLesson', 'lessonId')
        db.createObjectStore('flags', { keyPath: ['lessonId', 'questionId'] })
          .createIndex('byLesson', 'lessonId')
      },
      blocking() {
        void connection?.then(db => db.close())
        connection = undefined
      },
      terminated() {
        connection = undefined
      },
    }).catch(error => {
      connection = undefined
      throw error
    })
  }
  return connection
}

export async function listLessons(): Promise<Lesson[]> {
  const db = await database()
  return (await db.getAll('lessons'))
    .map(lesson => anyLessonSchema.parse(lesson))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function findByAlias(alias: string): Promise<Lesson | undefined> {
  const db = await database()
  const tx = db.transaction(['aliases', 'lessons'])
  const entry = await tx.objectStore('aliases').get(alias)
  const lesson = entry && await tx.objectStore('lessons').get(entry.lessonId)
  await tx.done
  return lesson ? anyLessonSchema.parse(lesson) : undefined
}

export async function saveLesson(lesson: Lesson, alias?: string): Promise<Lesson> {
  const validated = anyLessonSchema.parse(lesson)
  const db = await database()
  const tx = db.transaction(['lessons', 'aliases'], 'readwrite')
  const lessons = tx.objectStore('lessons')
  try {
    // Keep the original question order and identifiers if this lesson already exists.
    const saved = await lessons.get(validated.id)
    if (!saved) await lessons.add(validated)
    if (alias) await tx.objectStore('aliases').put({ hash: alias, lessonId: validated.id })
    await tx.done
    return saved ? anyLessonSchema.parse(saved) : validated
  } catch (error) {
    // Both records must commit together, including on a failed quota write.
    try { tx.abort() } catch { /* transaction already inactive */ }
    await tx.done.catch(() => undefined)
    throw error
  }
}

export async function getFlags(id: string): Promise<string[]> {
  const db = await database()
  return (await db.getAllFromIndex('flags', 'byLesson', id)).map(flag => flag.questionId)
}

export async function setFlag(id: string, qid: string, flagged: boolean): Promise<void> {
  const db = await database()
  const tx = db.transaction(['lessons', 'flags'], 'readwrite')
  const lesson = await tx.objectStore('lessons').get(id)
  const flags = tx.objectStore('flags')
  if (lesson?.questions.some(question => question.id === qid)) {
    if (flagged) await flags.put({ lessonId: id, questionId: qid })
    else await flags.delete([id, qid])
  } else {
    await tx.done
    throw new Error('Question is not in the local library')
  }
  await tx.done
}

export async function deleteLesson(id: string): Promise<void> {
  const db = await database()
  const tx = db.transaction(['lessons', 'aliases', 'flags'], 'readwrite')
  try {
    const aliases = tx.objectStore('aliases')
    const flags = tx.objectStore('flags')
    for (const key of await aliases.index('byLesson').getAllKeys(id)) {
      await aliases.delete(key)
    }
    for (const key of await flags.index('byLesson').getAllKeys(id)) {
      await flags.delete(key)
    }
    await tx.objectStore('lessons').delete(id)
    await tx.done
  } catch (error) {
    try { tx.abort() } catch { /* transaction already inactive */ }
    await tx.done.catch(() => undefined)
    throw error
  }
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persisted || !navigator.storage?.persist) return false
    return await navigator.storage.persisted() || await navigator.storage.persist()
  } catch {
    return false
  }
}
