/** The course in order. Every page that lists, links or counts lessons starts here. */
import { getCollection, type CollectionEntry } from 'astro:content';
import { COURSE } from './course-id';

export interface CourseLesson {
  slug: string;
  href: string;
  title: string;
  summary: string;
  minutes: number;
  /** Place in its module, from 1. */
  number: number;
  /** What it covers, as search words. */
  concepts: string[];
}

export interface CourseModule {
  id: string;
  /** Short id for links, such as `m7`. */
  anchor: string;
  href: string;
  number: number;
  title: string;
  summary: string;
  minutes: number;
  lessons: CourseLesson[];
}

export interface CourseArc {
  id: string;
  title: string;
  description: string;
  modules: CourseModule[];
}

export interface Course {
  id: string;
  title: string;
  arcs: CourseArc[];
  modules: CourseModule[];
  /** All of them, first to last. */
  lessons: CourseLesson[];
}

const byOrder = <T extends { id: string; data: { order: number } }>(a: T, b: T) => a.data.order - b.data.order || a.id.localeCompare(b.id);

export async function loadCourse(id = COURSE): Promise<Course> {
  const [courses, modules, lessons] = await Promise.all([
    getCollection('courses'),
    getCollection('modules', (m) => !m.data.draft && m.data.course === id),
    getCollection('lessons', (l) => !l.data.draft),
  ]);
  const course = courses.find((c) => c.id === id);
  if (!course) throw new Error(`There is no course called ${id}`);

  const toModule = (m: CollectionEntry<'modules'>): CourseModule => {
    const inModule = lessons.filter((l) => l.data.module === m.id).sort(byOrder);
    const anchor = m.id.split('-')[0];
    return {
      id: m.id,
      anchor,
      href: `/lessons#${anchor}`,
      number: m.data.order,
      title: m.data.title,
      summary: m.data.summary,
      minutes: inModule.reduce((sum, l) => sum + l.data.estimatedMinutes, 0),
      lessons: inModule.map((l, i) => ({
        slug: l.id,
        href: `/lessons/${l.id}/`,
        title: l.data.title,
        summary: l.data.summary,
        minutes: l.data.estimatedMinutes,
        number: i + 1,
        concepts: l.data.conceptsCovered.map((c) => c.replaceAll('-', ' ')),
      })),
    };
  };

  const arcs = course.data.arcs.map((arc) => ({
    id: arc.id,
    title: arc.title,
    description: arc.description,
    modules: modules
      .filter((m) => arc.modules.includes(m.id))
      .sort(byOrder)
      .map(toModule)
      // The placement quiz is listed as a module and has no lessons.
      .filter((m) => m.lessons.length > 0),
  }));
  const inOrder = arcs.flatMap((a) => a.modules);
  return { id, title: course.data.title, arcs, modules: inOrder, lessons: inOrder.flatMap((m) => m.lessons) };
}

/** `45 min`, `2 h`, `1 h 45 min`, to the nearest five minutes. */
export function duration(minutes: number): string {
  const total = Math.max(5, Math.round(minutes / 5) * 5);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
