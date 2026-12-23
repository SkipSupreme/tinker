/**
 * Which lessons exist, and which course and module each one is in.
 *
 * Lessons are files, so the server knows all of them. Endpoints look a lesson
 * up here instead of trusting the course and module a browser sends, and refuse
 * slugs that do not exist.
 */
import { getCollection } from 'astro:content';
import { reason } from './db';

export interface LessonPlace {
  courseSlug: string;
  moduleSlug: string;
}

let places: Promise<Map<string, LessonPlace>> | null = null;

export function loadLessonPlaces(): Promise<Map<string, LessonPlace>> {
  return (places ??= (async () => {
    const [lessons, modules] = await Promise.all([getCollection('lessons', (l) => !l.data.draft), getCollection('modules')]);
    const courseOf = new Map(modules.map((m) => [m.id, m.data.course]));
    return new Map(lessons.map((l) => [l.id, { moduleSlug: l.data.module, courseSlug: courseOf.get(l.data.module) ?? '' }]));
  })().catch((e) => {
    // Or this would go on failing for as long as the Worker lives.
    places = null;
    throw e;
  }));
}

export async function lessonPlace(slug: string): Promise<LessonPlace | null> {
  return (await loadLessonPlaces()).get(slug) ?? null;
}

export async function isKnownLesson(slug: string): Promise<boolean> {
  return (await lessonPlace(slug)) !== null;
}

/** Runs the part of an API route that can fail. Logs what went wrong, and answers with JSON either way. */
export async function withApiErrors<T>(
  route: string,
  userId: string | undefined,
  fn: () => Promise<T>,
): Promise<T | Response> {
  try {
    return await fn();
  } catch (e) {
    const errId = `${route}.${Date.now().toString(36)}`;
    console.error(`[api ${route}] (${errId}) user=${userId ?? 'anon'} failed:`, reason(e));
    return new Response(
      JSON.stringify({
        error: {
          code: 'internal',
          message: 'Something went wrong on our end.',
          id: errId,
        },
      }),
      { status: 500, headers: { 'content-type': 'application/json' } },
    );
  }
}
