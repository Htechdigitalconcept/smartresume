/** Pulls the first JSON object out of a model reply, tolerating code fences and prose. */
export function extractJson(reply: string): unknown {
  const text = reply.replace(/```(?:json)?/gi, '');
  const start = text.indexOf('{');
  if (start < 0) throw new Error('No JSON object in reply');
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      return JSON.parse(text.slice(start, i + 1).replace(/,\s*([}\]])/g, '$1'));
    }
  }
  throw new Error('Incomplete JSON object in reply');
}
