import { rm } from 'node:fs/promises';

const clientDirectory = new URL('../dist/client/', import.meta.url);
const internalRoutes = ['dev', 'examples'];

await Promise.all(
  internalRoutes.map((route) =>
    rm(new URL(`${route}/`, clientDirectory), {
      force: true,
      recursive: true,
    }),
  ),
);

console.log(
  `Removed production artifacts for internal routes: ${internalRoutes.map((route) => `/${route}`).join(', ')}`,
);
