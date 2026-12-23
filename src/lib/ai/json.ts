/** Pulls the first JSON object out of a model reply, tolerating code fences and prose. */
export function extractJson(reply: string): unknown {
  const text = reply.replace(/```(?:json)?/gi, '');
  const start = text.indexOf('{');
  if (start < 0) throw new Error('No JSON object in reply');
  let depth = 0;
  let inString = false;
  let json = '';
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') json += text[i++];
      else if (ch === '"') inString = false;
    } else {
      // Models sometimes leave a comma before a closing bracket.
      if (ch === ',' && /^\s*[}\]]/.test(text.slice(i + 1, i + 200))) continue;
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) return JSON.parse(`${json}}`);
    }
    json += text[i];
  }
  throw new Error('Incomplete JSON object in reply');
}
