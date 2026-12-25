import { describe, expect, it } from 'vitest';
import middleware, { config } from '../middleware';

const request = (path: string, country?: string) =>
  new Request(`https://smartcvs.vercel.app${path}`, {
    headers: country ? { 'x-vercel-ip-country': country } : {},
  });

describe('PAYE edge gate', () => {
  it('serves /paye to Nigerian visitors', () => {
    expect(middleware(request('/paye', 'NG'))).toBeUndefined();
    expect(middleware(request('/paye/', 'NG'))).toBeUndefined();
  });

  it('redirects other countries home', () => {
    const response = middleware(request('/paye', 'US'));
    expect(response?.status).toBe(302);
    expect(response?.headers.get('location')).toBe('https://smartcvs.vercel.app/');
    expect(middleware(request('/paye', 'GB'))?.status).toBe(302);
  });

  it('passes through when the country is unknown (preview/tooling)', () => {
    expect(middleware(request('/paye'))).toBeUndefined();
  });

  it('never touches other routes, whatever the country', () => {
    expect(middleware(request('/', 'US'))).toBeUndefined();
    expect(middleware(request('/templates', 'US'))).toBeUndefined();
    expect(middleware(request('/applications', 'GB'))).toBeUndefined();
    expect(middleware(request('/payee', 'US'))).toBeUndefined();
  });

  it('only matches the checker path', () => {
    expect(config.matcher).toEqual(['/paye', '/paye/']);
  });
});
