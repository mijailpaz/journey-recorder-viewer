import type { TraceCapturedBody, TraceEvent } from '../types/trace'

type ParsedCurl = {
  url: string
  method: string
  headers: Record<string, string>
  data: string | null
}

const preprocessCurl = (input: string) =>
  input
    .replace(/\\\s*\n/g, ' ')
    .replace(/\r\n/g, '\n')
    .trim()

// Minimal shell-ish tokenizer (handles quotes + backslash escapes)
const tokenize = (input: string): string[] => {
  const tokens: string[] = []
  let current = ''
  let quote: "'" | '"' | null = null
  let escape = false

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? ''

    if (escape) {
      current += ch
      escape = false
      continue
    }

    if (ch === '\\') {
      escape = true
      continue
    }

    if (quote) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }

    if (ch === "'" || ch === '"') {
      quote = ch
      continue
    }

    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current)
        current = ''
      }
      continue
    }

    current += ch
  }

  if (current) {
    tokens.push(current)
  }
  return tokens
}

const looksLikeUrl = (value: string) =>
  /^https?:\/\//i.test(value) || /^[^/]+\.[^/]+/i.test(value)

const normalizeUrl = (value: string) => {
  const trimmed = value.trim()
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  return `https://${trimmed}`
}

const parseHeader = (line: string): [string, string] | null => {
  const idx = line.indexOf(':')
  if (idx <= 0) return null
  const key = line.slice(0, idx).trim()
  const val = line.slice(idx + 1).trim()
  if (!key) return null
  return [key, val]
}

export const parseCurlCommand = (curlText: string): ParsedCurl => {
  const pre = preprocessCurl(curlText)
  if (!pre) {
    throw new Error('Paste a cURL command.')
  }

  const tokens = tokenize(pre)
  if (tokens.length === 0) {
    throw new Error('Paste a cURL command.')
  }

  // allow commands like: curl ...
  const startIndex = tokens[0] === 'curl' ? 1 : 0

  let method: string | null = null
  const headers: Record<string, string> = {}
  const dataParts: string[] = []
  let url: string | null = null

  for (let i = startIndex; i < tokens.length; i += 1) {
    const t = tokens[i] ?? ''

    if (t === '-X' || t === '--request') {
      const next = tokens[i + 1]
      if (next) {
        method = next.toUpperCase()
        i += 1
      }
      continue
    }

    if (t === '-H' || t === '--header') {
      const next = tokens[i + 1]
      if (next) {
        const parsed = parseHeader(next)
        if (parsed) {
          const [k, v] = parsed
          headers[k.toLowerCase()] = v
        }
        i += 1
      }
      continue
    }

    const isDataFlag =
      t === '-d' ||
      t === '--data' ||
      t === '--data-raw' ||
      t === '--data-binary' ||
      t === '--data-urlencode' ||
      t === '--form' ||
      t === '-F'
    if (isDataFlag) {
      const next = tokens[i + 1]
      if (next != null) {
        dataParts.push(next)
        i += 1
      }
      continue
    }

    // ignore other flags (-s, -v, etc). If it's not a flag, it may be the URL.
    if (!t.startsWith('-') && !url && looksLikeUrl(t)) {
      url = t
    }
  }

  if (!url) {
    // fallback: last non-flag token
    const candidate = [...tokens].reverse().find((t) => !t.startsWith('-') && looksLikeUrl(t))
    if (candidate) url = candidate
  }

  if (!url) {
    throw new Error('Could not find a URL in the cURL command.')
  }

  const data = dataParts.length > 0 ? dataParts.join('&') : null

  // Infer method from body if not provided
  const inferredMethod = method ?? (data ? 'POST' : 'GET')

  return {
    url: normalizeUrl(url),
    method: inferredMethod,
    headers,
    data,
  }
}

const guessMimeType = (headers: Record<string, string>, data: string | null): string | undefined => {
  const contentType = headers['content-type']
  if (contentType) return contentType
  if (!data) return undefined
  const trimmed = data.trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'application/json'
  }
  return 'application/x-www-form-urlencoded'
}

export const buildManualRequestEventFromCurl = (
  curlText: string,
  opts: { ts: number; jrInternalId: string; id?: string | number; callerHost?: string },
): TraceEvent => {
  const parsed = parseCurlCommand(curlText)
  const url = new URL(parsed.url)

  const qs = url.search ? url.search.slice(1) : null
  const path = url.pathname || '/'
  const host = url.host

  const mimeType = guessMimeType(parsed.headers, parsed.data)

  const requestBody: TraceCapturedBody | null =
    parsed.data != null
      ? {
          mimeType,
          text: parsed.data,
        }
      : null

  const label = `Manual: ${parsed.method.toUpperCase()} ${path}`

  return {
    id: opts.id,
    jrInternalId: opts.jrInternalId,
    kind: 'request',
    type: 'manual',
    ts: opts.ts,
    method: parsed.method.toUpperCase(),
    url: parsed.url.replace(url.search, ''), // keep qs separate for generator compatibility
    host,
    path,
    qs,
    contentType: mimeType,
    requestBody,
    label,
    initiator: 'manual',
    callerHost: opts.callerHost,
  }
}

