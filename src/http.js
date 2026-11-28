import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, message, options = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.expose = options.expose ?? status < 500;
  }
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

export function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function setCookie(res, name, value, options = {}) {
  const existing = res.getHeader('Set-Cookie');
  const cookie = serializeCookie(name, value, {
    secure: config.secureCookies,
    ...options,
  });
  if (!existing) {
    res.setHeader('Set-Cookie', cookie);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', [existing, cookie]);
  }
}

export function clearCookie(res, name) {
  setCookie(res, name, '', { maxAge: 0, expires: new Date(0) });
}

export async function readBody(req, limit = 8 * 1024 * 1024) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared && declared > limit) {
    throw new HttpError(413, 'That request is too large.');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new HttpError(413, 'That request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function parseMultipart(buffer, boundary) {
  const fields = {};
  if (!boundary) return fields;
  const delimiter = Buffer.from(`--${boundary}`);
  let cursor = buffer.indexOf(delimiter);
  if (cursor < 0) return fields;

  while (cursor >= 0) {
    cursor += delimiter.length;
    if (buffer.slice(cursor, cursor + 2).toString() === '--') break;
    if (buffer.slice(cursor, cursor + 2).toString() === '\r\n') cursor += 2;

    const headerEnd = buffer.indexOf('\r\n\r\n', cursor);
    if (headerEnd < 0) break;
    const headerText = buffer.slice(cursor, headerEnd).toString('utf8');
    const next = buffer.indexOf(delimiter, headerEnd + 4);
    if (next < 0) break;

    let contentEnd = next;
    if (buffer.slice(contentEnd - 2, contentEnd).toString() === '\r\n') contentEnd -= 2;
    const content = buffer.slice(headerEnd + 4, contentEnd);

    const name = /name="([^"]*)"/i.exec(headerText)?.[1];
    const filename = /filename="([^"]*)"/i.exec(headerText)?.[1];
    const contentType = /content-type:\s*([^\r\n]+)/i.exec(headerText)?.[1]?.trim();
    if (name) {
      if (filename !== undefined) {
        if (filename) {
          fields[name] = {
            filename,
            contentType: contentType || 'application/octet-stream',
            buffer: content,
          };
        }
      } else {
        fields[name] = content.toString('utf8');
      }
    }
    cursor = next;
  }
  return fields;
}

export async function parseBody(req, limit = 8 * 1024 * 1024) {
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  const contentType = String(req.headers['content-type'] || '');
  const type = contentType.split(';')[0].trim().toLowerCase();
  const raw = await readBody(req, limit);
  if (!raw.length) return {};
  if (type === 'application/json') {
    try {
      const parsed = JSON.parse(raw.toString('utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      throw new HttpError(400, 'Invalid JSON body.');
    }
  }
  if (type === 'application/x-www-form-urlencoded' || type === '') {
    return Object.fromEntries(new URLSearchParams(raw.toString('utf8')));
  }
  if (type === 'multipart/form-data') {
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
    return parseMultipart(raw, boundary?.[1] || boundary?.[2]?.trim());
  }
  if (type === 'text/csv' || type === 'text/plain') {
    return { csv: raw.toString('utf8') };
  }
  throw new HttpError(415, 'Unsupported request format.');
}

export function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  );
  if (config.isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

export function sendHtml(res, status, body) {
  const payload = Buffer.from(String(body), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Length', payload.length);
  res.end(payload);
}

export function sendJson(res, status, value) {
  const payload = Buffer.from(JSON.stringify(value), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', payload.length);
  res.end(payload);
}

export function sendText(res, status, value, type = 'text/plain; charset=utf-8') {
  const payload = Buffer.from(String(value), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', payload.length);
  res.end(payload);
}

export function redirect(res, location, status = 303) {
  res.statusCode = status;
  res.setHeader('Location', location);
  res.end();
}

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

export function serveFile(res, filePath, { download = null, cache = 'no-cache' } = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Cache-Control', cache);
  if (download) {
    res.setHeader('Content-Disposition', `attachment; filename="${download.replace(/["\r\n]/g, '')}"`);
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

export function safeJoin(root, relative) {
  const resolved = path.resolve(root, `.${path.sep}${relative}`);
  const rootWithSep = path.resolve(root) + path.sep;
  if (!resolved.startsWith(rootWithSep) && resolved !== path.resolve(root)) return null;
  return resolved;
}
