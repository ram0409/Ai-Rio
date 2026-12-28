import { handleApi } from '@/server/http/handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handleApi;
export const POST = handleApi;
export const PUT = handleApi;
export const DELETE = handleApi;
