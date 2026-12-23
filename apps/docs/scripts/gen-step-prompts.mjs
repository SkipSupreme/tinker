#!/usr/bin/env node
/**
 * Checks every step and question in the lessons. Writes the questions to
 * src/generated/step-prompts.json, for the review page and the answer endpoint,
 * and the steps to src/generated/steps.json, for the list in the bar and the
 * search. Runs before every build and stops it if something is broken.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { readQuestions } from './questions.mjs';

const lessons = new URL('../src/content/lessons/', import.meta.url);
const out = new URL('../src/generated/', import.meta.url);

const files = readdirSync(lessons)
  .filter((name) => name.endsWith('.mdx'))
  .sort()
  .map((filename) => ({ filename, content: readFileSync(new URL(filename, lessons), 'utf8') }));

const { questions, steps, errors } = readQuestions(files);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'} in lesson questions`);
  process.exit(1);
}

mkdirSync(fileURLToPath(out), { recursive: true });
writeFileSync(new URL('step-prompts.json', out), JSON.stringify(questions, null, 2) + '\n');
// One step to a line, so that a change to a lesson shows up as one.
const lines = Object.entries(steps).map(([slug, all]) => `${JSON.stringify(slug)}: [\n${all.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]`);
writeFileSync(new URL('steps.json', out), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${Object.keys(questions).length} questions in ${files.length} lessons`);
