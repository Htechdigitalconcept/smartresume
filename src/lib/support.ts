/** Support inbox: visitors send, the owner reads (see 20261231000000_support_messages.sql). */
import { supabase } from './sync/supabase';
import { syncConfig } from './sync/config';
import { logAdminAction } from './admin/audit';

export interface SupportMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  done: boolean;
  created_at: string;
}

const offline = () => typeof navigator !== 'undefined' && !navigator.onLine;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface NewSupportMessage {
  name: string;
  email: string;
  message: string;
}

export type SubmitSupportResult = { status: 'ok' } | { status: 'error'; message: string };

/** Sends one support message. Anyone may send; shape limits mirror the DB checks. */
export async function submitSupportMessage(input: NewSupportMessage): Promise<SubmitSupportResult> {
  const name = input.name.trim();
  const email = input.email.trim();
  const message = input.message.trim();
  if (!name || name.length > 80) return { status: 'error', message: 'Tell us your name (up to 80 characters).' };
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { status: 'error', message: 'That email address doesn’t look right — we need it to reply to you.' };
  }
  if (!message || message.length > 2000) {
    return { status: 'error', message: 'Write a short message (up to 2,000 characters).' };
  }
  if (!syncConfig) return { status: 'error', message: 'Messages are turned off on this site right now. Please use “Report a problem” instead.' };
  if (offline()) return { status: 'error', message: 'You’re offline — reconnect and try again in a moment.' };
  // Sent through the rate-limited /api/support function (see server/functions.ts):
  // browsers no longer write the support_messages table directly.
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}api/support`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, message }),
    });
    if (response.status === 429) return { status: 'error', message: 'Too many messages sent recently. Please wait a bit and try again.' };
    if (!response.ok) return { status: 'error', message: 'Couldn’t send your message. Please try again.' };
    return { status: 'ok' };
  } catch {
    return { status: 'error', message: 'Couldn’t send your message. Please try again.' };
  }
}

export type AdminSupportResult =
  | { status: 'ok'; messages: SupportMessage[] }
  | { status: 'error'; message: string };

/** Every support message, newest first. Owner-only (RLS + is_admin policy). */
export async function fetchSupportMessages(limit = 200): Promise<AdminSupportResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { data, error } = await supabase()
    .from('support_messages')
    .select('id,name,email,message,done,created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', messages: (data ?? []) as SupportMessage[] };
}

export type SupportWriteResult = { status: 'ok' } | { status: 'error'; message: string };

/** Marks a message done (or reopens it). Owner-only. */
export async function setSupportDone(id: string, done: boolean): Promise<SupportWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('support_messages').update({ done }).eq('id', id);
  if (error) return { status: 'error', message: error.message };
  void logAdminAction(done ? 'support.done' : 'support.reopen', id);
  return { status: 'ok' };
}

/** Deletes a support message for good. Owner-only. */
export async function deleteSupportMessage(id: string): Promise<SupportWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('support_messages').delete().eq('id', id);
  if (error) return { status: 'error', message: error.message };
  void logAdminAction('support.delete', id);
  return { status: 'ok' };
}
