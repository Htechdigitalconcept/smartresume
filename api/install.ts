/** Anonymous install reporting, rate-limited (see server/functions.ts). */
import { functionConfigFrom, handleInstall } from '../server/functions.js';

export const POST = (request: Request) =>
  handleInstall(request, functionConfigFrom(process.env), request.headers.get('x-real-ip') ?? 'unknown');
