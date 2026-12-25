import { describe, expect, it } from 'vitest';
import { safeWebUrl } from '@/lib/utils';

describe('safeWebUrl', () => {
  it('allows plain http(s) links', () => {
    expect(safeWebUrl('https://example.com/jobs/1?x=2')).toBe('https://example.com/jobs/1?x=2');
    expect(safeWebUrl(' http://example.com/a ')).toBe('http://example.com/a');
  });

  it('rejects scriptable, credentialed and malformed values', () => {
    expect(safeWebUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeWebUrl('JaVaScRiPt:alert(1)')).toBeUndefined();
    expect(safeWebUrl('data:text/html,<script>1</script>')).toBeUndefined();
    expect(safeWebUrl('vbscript:msgbox')).toBeUndefined();
    expect(safeWebUrl('https://user:pass@example.com/')).toBeUndefined();
    expect(safeWebUrl('//example.com/protocol-relative')).toBeUndefined();
    expect(safeWebUrl('not a url')).toBeUndefined();
    expect(safeWebUrl('')).toBeUndefined();
    expect(safeWebUrl(undefined)).toBeUndefined();
    expect(safeWebUrl(null)).toBeUndefined();
  });
});
