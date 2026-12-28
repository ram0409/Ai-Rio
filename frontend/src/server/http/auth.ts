import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { User } from '../models/index';

export const DEVICE_PREFIX = 'hmd_';
export const randomToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const signAccessToken = (userId: string) =>
  jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: env.ACCESS_TOKEN_MINUTES * 60, algorithm: 'HS256' });

/** Resolves a bearer token to a user id, or null. */
export async function verifyToken(token: string, allowDevice: boolean): Promise<string | null> {
  if (token.startsWith(DEVICE_PREFIX)) {
    if (!allowDevice) return null;
    const user = await User.findOneAndUpdate(
      { 'deviceTokens.hash': hashToken(token) },
      { $set: { 'deviceTokens.$.lastSeenAt': new Date() } },
    ).select('_id');
    return user?.id ?? null;
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    return (await User.exists({ _id: payload.sub })) ? payload.sub! : null;
  } catch {
    return null;
  }
}

/** Returns the signed-in user id for an Authorization header, or throws. */
export async function authenticate(header: string | null, allowDevice: boolean): Promise<string> {
  const [scheme, token] = (header ?? '').split(' ');
  const userId = scheme === 'Bearer' && token ? await verifyToken(token, allowDevice) : null;
  if (!userId) throw new AppError(401, 'Authentication required');
  return userId;
}
