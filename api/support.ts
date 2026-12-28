/** Support inbox submissions, rate-limited (see server/functions.ts). */
import { functionConfigFrom, handleSupport } from '../server/functions.js';

export const POST = (request: Request) =>
  handleSupport(request, functionConfigFrom(process.env), request.headers.get('x-real-ip') ?? 'unknown');
