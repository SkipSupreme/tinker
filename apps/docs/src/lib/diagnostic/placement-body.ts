/** What the quiz sends to /api/placement. The page only needs its type, so zod stays on the server. */
import { z } from 'zod';
import { COURSE } from '../course-id';
import { LEVELS } from './items';

const Strand = z.object({
  level: z.number().int().min(1).max(Object.keys(LEVELS).length),
  strand: z.string().min(1).max(60),
  status: z.enum(['passed', 'start', 'ahead']),
});

export const PlacementBody = z.object({
  course_slug: z.literal(COURSE),
  entry_module: z.string().min(1).max(100),
  /** A level, or 'cleared' for somebody who knows it all. */
  entry_level: z.union([z.number().int(), z.string().min(1).max(20)]).transform(String),
  items_answered: z.number().int().min(0).max(100),
  strands: z.array(Strand).max(10),
  frontier: z.object({ lo: z.number().int(), hi: z.number().int() }),
  /** The route leaves out one that isn't a date. */
  taken_at: z.string().max(40).optional(),
});
