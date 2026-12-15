/**
 * Lecture tolérante des appels d'outils produits par un modèle.
 * Formats acceptés : bloc <tool_call>, JSON dans un bloc Markdown, JSON brut.
 */
function extractJsonObjects(text) {
  const input = String(text || '');
  const objects = [];
  let index = 0;
  while (index < input.length) {
    const start = input.indexOf('{', index);
    if (start === -1) break;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;
    for (let cursor = start; cursor < input.length; cursor += 1) {
      const char = input[cursor];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          end = cursor;
          break;
        }
      }
      if (cursor - start > 100000) break;
    }
    if (end === -1) {
      index = start + 1;
      continue;
    }
    try {
      const parsed = JSON.parse(input.slice(start, end + 1));
      objects.push({ value: parsed, start, end });
      index = end + 1;
    } catch {
      index = start + 1;
    }
  }
  return objects;
}

function normalizeCall(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const name = value.name || value.tool || value.tool_name || value.function?.name;
  if (typeof name !== 'string' || !/^[a-z0-9_]+$/i.test(name)) return null;
  let args = value.arguments ?? value.args ?? value.parameters ?? value.function?.arguments ?? {};
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      return null;
    }
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) args = {};
  return { name, arguments: args };
}

function parseToolCalls(text) {
  const input = String(text || '');
  const calls = [];
  const seen = new Set();

  const push = (raw) => {
    const call = normalizeCall(raw);
    if (!call) return;
    const key = `${call.name}:${JSON.stringify(call.arguments)}`;
    if (seen.has(key)) return;
    seen.add(key);
    calls.push(call);
  };

  for (const match of input.matchAll(/<tool_call>([\s\S]*?)<\/tool_call>/gi)) {
    const body = match[1].trim();
    const objects = extractJsonObjects(body);
    if (objects.length > 0) objects.forEach((item) => push(item.value));
    else push(normalizeCall({ name: body.split(/\s+/)[0], arguments: {} }));
  }

  for (const match of input.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    for (const item of extractJsonObjects(match[1])) push(item.value);
  }

  if (calls.length === 0) {
    for (const item of extractJsonObjects(input)) {
      if (item.value && typeof item.value === 'object' && ('name' in item.value || 'tool' in item.value || 'tool_name' in item.value)) {
        push(item.value);
      }
    }
  }

  // Un appel au milieu d'un texte est retiré de la réponse finale.
  let cleaned = input;
  for (const match of input.matchAll(/<tool_call>[\s\S]*?<\/tool_call>/gi)) {
    cleaned = cleaned.replace(match[0], '');
  }
  if (calls.length > 0) {
    for (const match of input.matchAll(/```(?:json)?\s*[\s\S]*?```/gi)) {
      cleaned = cleaned.replace(match[0], '');
    }
    const objects = extractJsonObjects(cleaned);
    for (const item of objects.reverse()) {
      if (item.value && typeof item.value === 'object' && ('name' in item.value || 'tool' in item.value)) {
        cleaned = cleaned.slice(0, item.start) + cleaned.slice(item.end + 1);
      }
    }
  }
  cleaned = cleaned.trim();
  return { calls, text: cleaned };
}

function hasFinalAnswer(text) {
  return typeof text === 'string' && text.trim().length > 0;
}

module.exports = { extractJsonObjects, parseToolCalls, hasFinalAnswer, normalizeCall };
