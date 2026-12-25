/**
 * The PAYE checker is a Nigerian-tax tool for a Nigerian audience, so Vercel
 * only serves it to visitors geolocated in Nigeria (via the
 * x-vercel-ip-country header Vercel sets on every request). Everyone else is
 * redirected home. When the header is absent — local preview, tooling — the
 * request passes through: gating only ever applies on a known non-NG country.
 */
export default function middleware(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  if (pathname !== '/paye' && pathname !== '/paye/') return undefined;
  const country = request.headers.get('x-vercel-ip-country');
  if (!country || country === 'NG') return undefined;
  return Response.redirect(new URL('/', request.url), 302);
}

export const config = {
  matcher: ['/paye', '/paye/'],
};
