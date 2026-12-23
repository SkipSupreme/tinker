import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'zod';

/**
 * A course has arcs, an arc has modules, and a module has four to six lessons.
 * The course's file lists the arcs with their modules. A lesson says which
 * module it is in, and `order` says where.
 */

/** The text of a lesson is compiled into its page. Without this the server would carry the source of all of them as well. */
const retainBody = false;

const courses = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/courses', retainBody }),
  schema: z.object({
    title: z.string(),
    /** For search engines. */
    summary: z.string(),
    arcs: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          description: z.string(),
          modules: z.array(z.string()),
        }),
      ),
    draft: z.boolean().default(false),
  }),
});

const modules = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/modules', retainBody }),
  schema: z.object({
    course: z.string(),
    arc: z.string(),
    order: z.number().int(),
    title: z.string(),
    summary: z.string(),
    status: z.enum(['planned', 'drafting', 'shipped']).default('planned'),
    prereqs: z.array(z.string()).default([]),
    conceptsCovered: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const lessons = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/lessons', retainBody }),
  schema: z.object({
    title: z.string(),
    /** Module id, e.g. `m5-calculus`. References modules collection. */
    module: z.string(),
    summary: z.string(),
    estimatedMinutes: z.number().int().positive(),
    /** Ordering within the module (1-based). */
    order: z.number().int().default(0),
    /** Where this lesson's idea shows up in the transformer the learner trains
       at the end of the course. One or two sentences, shown when they finish.
       Can use `code` and $math$. */
    transformer: z.string(),
    prereqs: z.array(z.string()).default([]),
    conceptsCovered: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { courses, modules, lessons };
