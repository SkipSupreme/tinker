import type { APIRoute } from 'astro';
import { createAuth } from '../../../server/auth';
import { getEnv } from '../../../server/env';

export const prerender = false;

const handler: APIRoute = ({ request }) => createAuth(getEnv()).handler(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
export const PATCH = handler;
export const OPTIONS = handler;
export const HEAD = handler;
