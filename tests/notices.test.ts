import { describe, expect, it } from 'vitest';
import { pickCurrentNotice, type Notice } from '@/lib/admin/notices';

const base: Notice = {
  id: 'n1',
  message: 'Hello',
  starts_at: '2026-12-26T09:00:00Z',
  ends_at: '2026-12-26T12:00:00Z',
  active: true,
  created_at: '2026-12-26T08:00:00Z',
};

const at = (iso: string) => new Date(iso);

describe('pickCurrentNotice', () => {
  it('shows a notice inside its window', () => {
    expect(pickCurrentNotice([base], at('2026-12-26T10:00:00Z'))?.id).toBe('n1');
    expect(pickCurrentNotice([base], at('2026-12-26T09:00:00Z'))?.id).toBe('n1');
  });

  it('hides notices before their start and after their end', () => {
    expect(pickCurrentNotice([base], at('2026-12-26T08:59:00Z'))).toBeNull();
    expect(pickCurrentNotice([base], at('2026-12-26T12:00:00Z'))).toBeNull();
    expect(pickCurrentNotice([base], at('2026-12-27T10:00:00Z'))).toBeNull();
  });

  it('hides paused notices even inside their window', () => {
    expect(pickCurrentNotice([{ ...base, active: false }], at('2026-12-26T10:00:00Z'))).toBeNull();
  });

  it('prefers the newest running notice', () => {
    const newer: Notice = { ...base, id: 'n2', created_at: '2026-12-26T09:30:00Z' };
    expect(pickCurrentNotice([base, newer], at('2026-12-26T10:00:00Z'))?.id).toBe('n2');
  });

  it('returns null when there are no notices', () => {
    expect(pickCurrentNotice([], at('2026-12-26T10:00:00Z'))).toBeNull();
  });
});
