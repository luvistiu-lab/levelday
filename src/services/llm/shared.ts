/** Narrowing helpers for parsing untrusted JSON without `any`. */

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Parse a JSON string into a plain object; returns {} on empty/invalid/non-object. */
export function parseJsonObject(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return asRecord(parsed) ?? {};
  } catch {
    return {};
  }
}

/** Incremental SSE line decoder: feed chunks, receive complete `data:` payloads. */
export class SSEDecoder {
  private buffer = '';

  push(chunk: string): string[] {
    this.buffer += chunk;
    const payloads: string[] = [];
    let newlineIndex = this.buffer.indexOf('\n');
    while (newlineIndex >= 0) {
      let line = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      if (line.startsWith('data:')) payloads.push(line.slice(5).trimStart());
      newlineIndex = this.buffer.indexOf('\n');
    }
    return payloads;
  }

  flush(): string[] {
    const rest = this.buffer;
    this.buffer = '';
    return rest.startsWith('data:') ? [rest.slice(5).trimStart()] : [];
  }
}
