import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { DEVICE_PREFIX, hashToken, randomToken, signAccessToken } from '../http/auth.js';
import { idParams, language, timezone } from '../http/common.js';
import { route } from '../http/route.js';
import { AppError, notFound } from '../lib/errors.js';
import { User, UserPreferences } from '../models/index.js';
import { sendPasswordReset, sendVerification } from '../services/mailer.js';
import { syncSystemReminders } from '../services/reminders/system.js';

const COOKIE = 'hm_refresh';
const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const DAY = 86_400_000;
// Compared against when the email is unknown so response timing does not reveal accounts.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.isTest ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again in a few minutes.', errors: [] },
});

export const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72, 'At most 72 characters')
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');
const email = z.email().max(254).transform((v) => v.toLowerCase());

export const publicUser = (user: any) => ({
  id: String(user._id),
  email: user.email,
  fullName: user.fullName,
  age: user.age ?? null,
  occupation: user.occupation ?? '',
  role: user.role,
  emailVerified: user.emailVerified,
  onboardingCompleted: user.onboardingCompleted,
  createdAt: user.createdAt,
});

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd || env.COOKIE_SAMESITE === 'none',
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/v1/auth',
});

async function startSession(userId: string, res: Response) {
  const refresh = randomToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * DAY);
  await User.updateOne({ _id: userId }, { $pull: { refreshTokens: { expiresAt: { $lt: new Date() } } } });
  // Keep the ten most recent sessions.
  await User.updateOne(
    { _id: userId },
    { $push: { refreshTokens: { $each: [{ hash: hashToken(refresh), expiresAt }], $slice: -10 } } },
  );
  res.cookie(COOKIE, refresh, { ...cookieOptions(), maxAge: env.REFRESH_TOKEN_DAYS * DAY });
  return signAccessToken(userId);
}

/** Cookie endpoints must come from our own web app (CSRF protection). */
function assertTrustedOrigin(req: Request) {
  const origin = req.headers.origin;
  if (req.headers['x-requested-with'] !== 'healthmate' || (origin && !env.webOrigins.includes(origin))) {
    throw new AppError(403, 'Request origin not allowed');
  }
}

async function issueVerification(user: { _id: unknown; email: string }) {
  const token = randomToken();
  await User.updateOne(
    { _id: user._id },
    { verifyTokenHash: hashToken(token), verifyTokenExpires: new Date(Date.now() + DAY) },
  );
  await sendVerification(user.email, token);
}

export const authRoutes = [
  route('post', '/auth/register', {
    tag: 'Auth', summary: 'Create an account', auth: false, middleware: [limiter],
    body: z.object({
      fullName: z.string().trim().min(2).max(80),
      email, password,
      timezone: timezone.optional(),
      language: language.optional(),
    }),
  }, async ({ body, res }) => {
    if (await User.exists({ email: body.email })) throw new AppError(409, 'An account with this email already exists');
    const user = await User.create({
      email: body.email,
      fullName: body.fullName,
      passwordHash: await bcrypt.hash(body.password, BCRYPT_ROUNDS),
    });
    await UserPreferences.create({ userId: user._id, timezone: body.timezone ?? 'UTC', language: body.language ?? 'en' });
    await syncSystemReminders(user.id);
    await issueVerification(user);
    const accessToken = await startSession(user.id, res);
    return { status: 201, message: 'Account created', data: { accessToken, user: publicUser(user) } };
  }),

  route('post', '/auth/login', {
    tag: 'Auth', summary: 'Sign in', auth: false, middleware: [limiter],
    body: z.object({ email, password: z.string().min(1).max(200) }),
  }, async ({ body, res }) => {
    const user = await User.findOne({ email: body.email }).select('+passwordHash');
    const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, 'Incorrect email or password');
    const accessToken = await startSession(user.id, res);
    return { message: 'Signed in', data: { accessToken, user: publicUser(user) } };
  }),

  route('post', '/auth/refresh', { tag: 'Auth', summary: 'Rotate the refresh cookie', auth: false }, async ({ req, res }) => {
    assertTrustedOrigin(req);
    const token = req.cookies?.[COOKIE];
    if (!token) throw new AppError(401, 'Not signed in');
    const hash = hashToken(String(token));
    // Removing the old hash and reading the user in one step stops a token being used twice.
    const user = await User.findOneAndUpdate(
      { refreshTokens: { $elemMatch: { hash, expiresAt: { $gt: new Date() } } } },
      { $pull: { refreshTokens: { hash } } },
    );
    if (!user) {
      res.clearCookie(COOKIE, cookieOptions());
      throw new AppError(401, 'Session expired');
    }
    const accessToken = await startSession(user.id, res);
    return { data: { accessToken, user: publicUser(user) } };
  }),

  route('post', '/auth/logout', { tag: 'Auth', summary: 'Sign out of this session', auth: false }, async ({ req, res }) => {
    assertTrustedOrigin(req);
    const token = req.cookies?.[COOKIE];
    if (token) {
      const hash = hashToken(String(token));
      await User.updateOne({ 'refreshTokens.hash': hash }, { $pull: { refreshTokens: { hash } } });
    }
    res.clearCookie(COOKIE, cookieOptions());
    return { message: 'Signed out' };
  }),

  route('get', '/auth/me', { tag: 'Auth', summary: 'Current user', device: true }, async ({ userId }) => {
    return { data: publicUser(await User.findById(userId)) };
  }),

  route('post', '/auth/forgot-password', {
    tag: 'Auth', summary: 'Email a password reset link', auth: false, middleware: [limiter],
    body: z.object({ email }),
  }, async ({ body }) => {
    const user = await User.findOne({ email: body.email });
    if (user) {
      const token = randomToken();
      user.set({ resetTokenHash: hashToken(token), resetTokenExpires: new Date(Date.now() + 30 * 60_000) });
      await user.save();
      await sendPasswordReset(user.email, token);
    }
    return { message: 'If that account exists, a reset link has been sent' };
  }),

  route('post', '/auth/reset-password', {
    tag: 'Auth', summary: 'Set a new password with a reset token', auth: false, middleware: [limiter],
    body: z.object({ token: z.string().min(10).max(200), password }),
  }, async ({ body }) => {
    const user = await User.findOneAndUpdate(
      { resetTokenHash: hashToken(body.token), resetTokenExpires: { $gt: new Date() } },
      {
        $set: { passwordHash: await bcrypt.hash(body.password, BCRYPT_ROUNDS), refreshTokens: [], deviceTokens: [] },
        $unset: { resetTokenHash: 1, resetTokenExpires: 1 },
      },
    );
    if (!user) throw new AppError(400, 'This reset link is invalid or has expired');
    return { message: 'Password updated. Sign in with your new password.' };
  }),

  route('post', '/auth/change-password', {
    tag: 'Auth', summary: 'Change password and sign out other sessions', middleware: [limiter],
    body: z.object({ currentPassword: z.string().max(200), newPassword: password }),
  }, async ({ body, userId, res }) => {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
      throw new AppError(400, 'Current password is incorrect');
    }
    await User.updateOne(
      { _id: userId },
      { passwordHash: await bcrypt.hash(body.newPassword, BCRYPT_ROUNDS), refreshTokens: [], deviceTokens: [] },
    );
    const accessToken = await startSession(userId, res);
    return { message: 'Password changed', data: { accessToken } };
  }),

  route('post', '/auth/verify-email', {
    tag: 'Auth', summary: 'Confirm an email address', auth: false, middleware: [limiter],
    body: z.object({ token: z.string().min(10).max(200) }),
  }, async ({ body }) => {
    const user = await User.findOneAndUpdate(
      { verifyTokenHash: hashToken(body.token), verifyTokenExpires: { $gt: new Date() } },
      { $set: { emailVerified: true }, $unset: { verifyTokenHash: 1, verifyTokenExpires: 1 } },
    );
    if (!user) throw new AppError(400, 'This verification link is invalid or has expired');
    return { message: 'Email verified' };
  }),

  route('post', '/auth/resend-verification', {
    tag: 'Auth', summary: 'Send the verification email again', middleware: [limiter],
  }, async ({ userId }) => {
    const user = await User.findById(userId);
    if (user && !user.emailVerified) await issueVerification(user);
    return { message: 'Verification email sent' };
  }),

  route('post', '/auth/device-token', {
    tag: 'Auth', summary: 'Issue a limited token for the desktop app',
    body: z.object({ name: z.string().trim().min(1).max(60) }),
  }, async ({ body, userId }) => {
    const token = DEVICE_PREFIX + randomToken();
    const now = new Date();
    await User.updateOne(
      { _id: userId },
      { $push: { deviceTokens: { $each: [{ hash: hashToken(token), name: body.name, createdAt: now, lastSeenAt: now }], $slice: -5 } } },
    );
    return { status: 201, data: { token } };
  }),

  route('get', '/auth/devices', { tag: 'Auth', summary: 'List connected desktop apps' }, async ({ userId }) => {
    const user = await User.findById(userId).select('+deviceTokens');
    return {
      data: (user?.deviceTokens ?? []).map((d: any) => ({
        id: String(d._id), name: d.name, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt,
      })),
    };
  }),

  route('delete', '/auth/devices/:id', { tag: 'Auth', summary: 'Disconnect a desktop app', params: idParams }, async ({ userId, params }) => {
    const result = await User.updateOne({ _id: userId }, { $pull: { deviceTokens: { _id: params.id } } });
    if (!result.modifiedCount) throw notFound('Device');
    return { message: 'Device disconnected' };
  }),
];
