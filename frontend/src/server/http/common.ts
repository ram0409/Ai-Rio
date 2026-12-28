import { z } from 'zod';
import { isValidTimezone } from '../lib/time.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const idParams = z.object({ id: objectId });
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const timezone = z.string().refine(isValidTimezone, 'Unknown timezone');
export const language = z.enum(['en', 'ta']);

/** A timestamp that is not meaningfully in the future. */
export const pastDate = z.coerce.date().refine((d) => d.getTime() <= Date.now() + 5 * 60_000, 'Cannot be in the future');

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  from: dateString.optional(),
  to: dateString.optional(),
});
export type PageQuery = z.infer<typeof pageQuery>;

export const rangeQuery = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) });

export async function paginate(model: any, filter: Record<string, unknown>, query: PageQuery, sort: Record<string, 1 | -1>) {
  const range: Record<string, string> = {};
  if (query.from) range.$gte = query.from;
  if (query.to) range.$lte = query.to;
  const where = query.from || query.to ? { ...filter, localDate: range } : filter;
  const [items, total] = await Promise.all([
    model.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    model.countDocuments(where),
  ]);
  return { items, page: query.page, limit: query.limit, total, pages: Math.max(1, Math.ceil(total / query.limit)) };
}
