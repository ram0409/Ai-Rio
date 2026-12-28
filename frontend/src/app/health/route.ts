import mongoose from 'mongoose';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const up = mongoose.connection.readyState === 1;
  return Response.json({ success: up, message: up ? 'ok' : 'database unavailable' }, { status: up ? 200 : 503 });
}
