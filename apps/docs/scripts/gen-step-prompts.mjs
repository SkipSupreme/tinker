#!/usr/bin/env node
/**
 * Checks every question in the lessons and writes them to
 * src/generated/step-prompts.json, which the review page and the answer
 * endpoint read. Runs before every build and stops it if a question is broken.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { readQuestions } from './questions.mjs';

const lessons = new URL('../src/content/lessons/', import.meta.url);
const outFile = new URL('../src/generated/step-prompts.json', import.meta.url);

const files = readdirSync(lessons)
  .filter((name) => name.endsWith('.mdx'))
  .sort()
  .map((filename) => ({ filename, content: readFileSync(new URL(filename, lessons), 'utf8') }));

const { questions, errors } = readQuestions(files);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'} in lesson questions`);
  process.exit(1);
}

mkdirSync(fileURLToPath(new URL('.', outFile)), { recursive: true });
writeFileSync(outFile, JSON.stringify(questions, null, 2) + '\n');
console.log(`${Object.keys(questions).length} questions in ${files.length} lessons`);
