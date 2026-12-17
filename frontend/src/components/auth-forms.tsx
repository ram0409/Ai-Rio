'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from './ui/button';
import { Field, Input } from './ui/form';

const email = z.email('Enter a valid email address');
const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72, 'At most 72 characters')
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');

function FormError({ message }: { message?: string }) {
  return message ? <p role="alert" className="rounded-xl bg-danger/12 px-3 py-2 text-sm text-danger">{message}</p> : null;
}

const link = 'font-semibold text-electric hover:underline';

export function LoginForm() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [failure, setFailure] = useState('');
  const form = useForm({ resolver: zodResolver(z.object({ email, password: z.string().min(1, 'Enter your password') })) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setFailure('');
    try {
      const user = await signIn(values.email, values.password);
      router.replace(user.onboardingCompleted ? '/dashboard' : '/onboarding');
    } catch (error) {
      setFailure((error as Error).message);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <FormError message={failure} />
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...form.register('password')} /></Field>
      <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>
      <div className="flex justify-between text-sm">
        <Link className={link} href="/forgot-password">Forgot password?</Link>
        <Link className={link} href="/register">Create an account</Link>
      </div>
    </form>
  );
}

export function RegisterForm() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [failure, setFailure] = useState('');
  const form = useForm({
    resolver: zodResolver(z.object({ fullName: z.string().trim().min(2, 'Enter your name').max(80), email, password })),
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setFailure('');
    try {
      await signUp(values);
      router.replace('/onboarding');
    } catch (error) {
      setFailure((error as Error).message);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h1 className="text-2xl font-semibold">Create your account</h1>
      <FormError message={failure} />
      <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...form.register('fullName')} /></Field>
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field label="Password" error={errors.password?.message} hint="8 or more characters, with a letter and a number">
        <Input type="password" autoComplete="new-password" {...form.register('password')} />
      </Field>
      <Button type="submit" className="w-full" loading={isSubmitting}>Create account</Button>
      <p className="text-center text-sm text-muted">Already have an account? <Link className={link} href="/login">Sign in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [done, setDone] = useState('');
  const [failure, setFailure] = useState('');
  const form = useForm({ resolver: zodResolver(z.object({ email })) });
  const submit = form.handleSubmit(async (values) => {
    setFailure('');
    try {
      setDone((await post('/auth/forgot-password', values)).message);
    } catch (error) {
      setFailure((error as Error).message);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <FormError message={failure} />
      {done ? (
        <p role="status" className="rounded-xl bg-good/12 px-3 py-2 text-sm text-good">{done}. The link works for 30 minutes.</p>
      ) : (
        <>
          <Field label="Email" error={form.formState.errors.email?.message}><Input type="email" autoComplete="email" {...form.register('email')} /></Field>
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>Send reset link</Button>
        </>
      )}
      <p className="text-center text-sm"><Link className={link} href="/login">Back to sign in</Link></p>
    </form>
  );
}

export function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState('');
  const form = useForm({
    resolver: zodResolver(
      z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] }),
    ),
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    setFailure('');
    try {
      await post('/auth/reset-password', { token, password: values.password });
      setDone(true);
    } catch (error) {
      setFailure((error as Error).message);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <FormError message={token ? failure : 'This page needs the link from your reset email.'} />
      {done ? (
        <p role="status" className="rounded-xl bg-good/12 px-3 py-2 text-sm text-good">Password updated.</p>
      ) : (
        <>
          <Field label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...form.register('password')} /></Field>
          <Field label="Repeat new password" error={errors.confirm?.message}><Input type="password" autoComplete="new-password" {...form.register('confirm')} /></Field>
          <Button type="submit" className="w-full" loading={isSubmitting} disabled={!token}>Set password</Button>
        </>
      )}
      <p className="text-center text-sm"><Link className={link} href="/login">Back to sign in</Link></p>
    </form>
  );
}

export function VerifyEmail() {
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<{ ok?: boolean; message: string }>({ message: 'Checking your link…' });
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return; // the token works once
    sent.current = true;
    if (!token) return setState({ ok: false, message: 'This page needs the link from your verification email.' });
    post('/auth/verify-email', { token }).then(
      () => setState({ ok: true, message: 'Your email is verified.' }),
      (error) => setState({ ok: false, message: error.message }),
    );
  }, [token]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Email verification</h1>
      <p role="status" className={state.ok === false ? 'text-danger' : state.ok ? 'text-good' : 'text-muted'}>{state.message}</p>
      <Button asChild className="w-full"><Link href="/dashboard">Continue</Link></Button>
    </div>
  );
}
