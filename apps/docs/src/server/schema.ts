import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex, unique } from 'drizzle-orm/sqlite-core';

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  name: text('name'),
  image: text('image'),
  role: text('role', { enum: ['user', 'admin'] }).notNull().default('user'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [index('session_by_user').on(t.userId)]);

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  providerId: text('provider_id').notNull(),
  accountId: text('account_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [unique().on(t.providerId, t.accountId), index('account_by_user').on(t.userId)]);

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [index('verification_by_identifier').on(t.identifier)]);

export const userProfile = sqliteTable('user_profile', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  displayName: text('display_name'),
  marketingOptIn: integer('marketing_opt_in', { mode: 'boolean' }).notNull().default(false),
  onboardedAt: integer('onboarded_at', { mode: 'timestamp_ms' }),
});

export const lessonView = sqliteTable('lesson_view', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  courseSlug: text('course_slug').notNull(),
  moduleSlug: text('module_slug').notNull(),
  lessonSlug: text('lesson_slug').notNull(),
  firstSeenAt: integer('first_seen_at', { mode: 'timestamp_ms' }).notNull(),
  lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }).notNull(),
  // Counted visits until December 2026. Nothing reads or changes it now.
  viewCount: integer('view_count').notNull().default(1),
  /** The first time they finished it. */
  completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  /** How often they have started it over. */
  restarts: integer('restarts').notNull().default(0),
  /** The names of the steps they have done since the last time. */
  steps: text('steps', { mode: 'json' }).$type<string[]>().notNull().default([]),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonSlug] })]);

// Nothing writes here any more. stepCheck holds the answers.
export const exerciseAnswer = sqliteTable('exercise_answer', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  lessonSlug: text('lesson_slug').notNull(),
  exerciseId: text('exercise_id').notNull(),
  answerJson: text('answer_json').notNull(),
  isCorrect: integer('is_correct', { mode: 'boolean' }),
  attemptNo: integer('attempt_no').notNull().default(1),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [
  index('exercise_answer_by_user_lesson').on(t.userId, t.lessonSlug),
  uniqueIndex('exercise_answer_user_lesson_ex_attempt').on(
    t.userId, t.lessonSlug, t.exerciseId, t.attemptNo,
  ),
]);

export const bookmark = sqliteTable('bookmark', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  lessonSlug: text('lesson_slug').notNull(),
  anchor: text('anchor'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [
  unique().on(t.userId, t.lessonSlug, t.anchor),
  // SQLite takes every null for a different value, so the one above lets a whole
  // lesson be saved any number of times.
  uniqueIndex('bookmark_lesson_once').on(t.userId, t.lessonSlug).where(sql`anchor is null`),
]);

export const note = sqliteTable('note', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  lessonSlug: text('lesson_slug').notNull(),
  body: text('body').notNull().default(''),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonSlug] })]);

export const emailDrop = sqliteTable('email_drop', {
  id: text('id').primaryKey(),
  subject: text('subject').notNull(),
  bodyMd: text('body_md').notNull(),
  courseSlug: text('course_slug'),
  moduleSlug: text('module_slug'),
  lessonSlug: text('lesson_slug'),
  targetCount: integer('target_count').notNull(),
  sentCount: integer('sent_count').notNull(),
  sentAt: integer('sent_at', { mode: 'timestamp_ms' }).notNull(),
  sentByUserId: text('sent_by_user_id').references(() => user.id),
});

/** Better Auth writes `lastRequest` as a plain Date.now(), so it isn't a timestamp_ms here. */
export const rateLimit = sqliteTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
});

/** Every answer somebody gave to a question. */
export const stepCheck = sqliteTable('step_check', {
  /** The user's id, a colon, and the id their browser gave the answer. */
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  lessonSlug: text('lesson_slug').notNull(),
  stepId: text('step_id').notNull(),
  answerJson: text('answer_json').notNull(),
  isCorrect: integer('is_correct', { mode: 'boolean' }).notNull(),
  rating: text('rating', { enum: ['again', 'hard', 'good', 'easy'] }),
  attemptNo: integer('attempt_no').notNull().default(1),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [
  // This is also what keeps fsrs_card right. steps.ts writes both in one
  // transaction, so when two answers race, the second one fails as a whole.
  uniqueIndex('step_check_user_step_attempt').on(t.userId, t.stepId, t.attemptNo),
]);

/**
 * When each question comes back, as ts-fsrs works it out. `state` follows its enum: 0 is
 * new, 1 learning, 2 review and 3 relearning.
 */
export const fsrsCard = sqliteTable('fsrs_card', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  stepId: text('step_id').notNull(),
  lessonSlug: text('lesson_slug').notNull(),
  moduleSlug: text('module_slug').notNull(),
  knowledgeType: text('knowledge_type', { enum: ['factual', 'procedural', 'conceptual'] }),
  due: integer('due', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`),
  stability: real('stability').notNull(),
  difficulty: real('difficulty').notNull(),
  elapsedDays: real('elapsed_days').notNull().default(0),
  scheduledDays: real('scheduled_days').notNull().default(0),
  reps: integer('reps').notNull().default(0),
  lapses: integer('lapses').notNull().default(0),
  state: integer('state').notNull().default(0),
  lastReview: integer('last_review', { mode: 'timestamp_ms' }),
}, (t) => [primaryKey({ columns: [t.userId, t.stepId] })]);

/**
 * Where the quiz said to start, the last time somebody took it. They can start anywhere
 * else. `strandScores` is JSON with { strands, frontier }. Nothing reads it yet. It is there
 * to find out one day which questions are too hard for their level.
 */
export const placement = sqliteTable('placement', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  courseSlug: text('course_slug').notNull(),
  entryModule: text('entry_module').notNull(),
  entryLevel: text('entry_level').notNull(),
  strandScores: text('strand_scores').notNull(),
  itemsAnswered: integer('items_answered').notNull(),
  takenAt: integer('taken_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.courseSlug] })]);

export const keyIdea = sqliteTable('key_idea', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  moduleSlug: text('module_slug').notNull(),
  text: text('text').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.moduleSlug] })]);

/**
 * The names questions used to have, for everybody. They aren't followed twice, so
 * when a question is renamed again, its older rows have to get the newest name too.
 */
export const stepIdAlias = sqliteTable('step_id_alias', {
  oldStepId: text('old_step_id').primaryKey(),
  newStepId: text('new_step_id').notNull(),
  renamedAt: integer('renamed_at', { mode: 'timestamp_ms' }).notNull(),
});
