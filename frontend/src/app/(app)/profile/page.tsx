'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Badge, Card, CardTitle, PageHeader } from '@/components/ui/layout';
import { post, put, setAccessToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction } from '@/lib/hooks';
import type { User } from '@/lib/types';

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [form, setForm] = useState({ fullName: user.fullName, age: user.age ? String(user.age) : '', occupation: user.occupation });
  const save = useAction<Record<string, unknown>, User>((body) => put('/users/profile', body), { onSuccess: setUser });
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      save.mutate({ fullName: form.fullName, occupation: form.occupation, age: form.age ? Number(form.age) : null });
    }}>
      <Field label="Full name"><Input required minLength={2} maxLength={80} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
      <Field label="Email"><Input value={user.email} readOnly className="opacity-60" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Age (optional)"><Input type="number" min={10} max={120} value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></Field>
        <Field label="Occupation"><Input maxLength={80} value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} /></Field>
      </div>
      <Button type="submit" loading={save.isPending}>Save profile</Button>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const save = useAction<typeof form, { accessToken: string }>((body) => post('/auth/change-password', body), {
    onSuccess: ({ accessToken }) => {
      setAccessToken(accessToken);
      setForm({ currentPassword: '', newPassword: '' });
    },
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(form); }}>
      <Field label="Current password"><Input type="password" required autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
      <Field label="New password" hint="Signs out your other devices and desktop apps">
        <Input type="password" required minLength={8} maxLength={72} pattern="(?=.*[A-Za-z])(?=.*\d).{8,}" title="8 or more characters, with a letter and a number" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
      </Field>
      <Button type="submit" variant="secondary" loading={save.isPending}>Change password</Button>
    </form>
  );
}

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageHeader title="Profile">
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle action={user.emailVerified ? <Badge tone="good">Email verified</Badge> : <Badge tone="warn">Email not verified</Badge>}>Your details</CardTitle>
          <ProfileForm user={user} />
          <p className="mt-4 text-xs text-muted">Member since {new Date(user.createdAt).toLocaleDateString([], { month: 'long', year: 'numeric' })}</p>
        </Card>
        <Card><CardTitle>Password</CardTitle><PasswordForm /></Card>
      </div>
    </>
  );
}
