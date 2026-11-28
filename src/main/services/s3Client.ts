import { createHash, createHmac } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

// ========================================
// KHÁCH S3 TỐI THIỂU (Backblaze B2, Cloudflare R2... đều nói giao thức này)
// Chỉ GET / PUT một object. Ký theo AWS Signature V4 bằng node:crypto — không thêm dependency.
// ========================================

export interface S3Target {
  // vd. https://s3.us-west-004.backblazeb2.com
  endpoint: string
  bucket: string
  keyId: string
  secretKey: string
}

const MAX_TEXT_BYTES = 20 * 1024 * 1024

// Không nhận được byte nào trong ngần này → bỏ
const IDLE_TIMEOUT_MS = 60_000

export const EMPTY_SHA256 = createHash('sha256').update('').digest('hex')

export function regionOf(endpoint: string): string {
  const host = new URL(endpoint).hostname

  return /^s3[.-]([a-z0-9-]+)[.](?:backblazeb2|amazonaws)[.]com$/.exec(host)?.[1]
    ?? (host.endsWith('.r2.cloudflarestorage.com') ? 'auto' : 'us-east-1')
}

const hmac = (key: string | Buffer, data: string): Buffer => createHmac('sha256', key).update(data).digest()

// Mã hoá từng đoạn đường dẫn theo quy tắc của S3
export function encodePath(path: string): string {
  return path.split('/').map((part) =>
    encodeURIComponent(part).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
  ).join('/')
}

export interface SignInput {
  method: string
  host: string

  // Đã mã hoá, bắt đầu bằng "/"
  path: string
  payloadHash: string
  keyId: string
  secretKey: string
  region: string
  date: Date
  headers?: Record<string, string>
}

// Trả về mọi header cần gửi (kể cả Authorization). Hàm thuần.
export function signRequest(input: SignInput): Record<string, string> {
  const amzDate = input.date.toISOString().replace(/[-:]|[.]\d{3}/g, '')
  const day = amzDate.slice(0, 8)
  const headers: Record<string, string> = {
    ...input.headers,
    host: input.host,
    'x-amz-content-sha256': input.payloadHash,
    'x-amz-date': amzDate
  }

  const names = Object.keys(headers).map((name) => name.toLowerCase()).sort()
  const lower = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value.trim()]))
  const newline = String.fromCharCode(10)
  const canonical = [
    input.method,
    input.path,
    '',
    names.map((name) => `${name}:${lower[name]}${newline}`).join(''),
    names.join(';'),
    input.payloadHash
  ].join(newline)

  const scope = `${day}/${input.region}/s3/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, createHash('sha256').update(canonical).digest('hex')].join(newline)
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${input.secretKey}`, day), input.region), 's3'), 'aws4_request')
  const signature = createHmac('sha256', signingKey).update(toSign).digest('hex')

  return {
    ...headers,
    authorization:
      `AWS4-HMAC-SHA256 Credential=${input.keyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`
  }
}

// ========================================
// GỬI YÊU CẦU
// ========================================

export class S3Error extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

interface Send {
  method: 'GET' | 'PUT'
  key: string
  payloadHash: string
  length?: number
  body?: Buffer | { file: string; onBytes: (bytes: number) => void }
  signal?: AbortSignal
}

function send(target: S3Target, options: Send): Promise<IncomingMessage> {
  const url = new URL(target.endpoint)
  const path = '/' + encodePath(`${target.bucket}/${options.key}`)
  const headers = signRequest({
    method: options.method,
    host: url.host,
    path,
    payloadHash: options.payloadHash,
    keyId: target.keyId,
    secretKey: target.secretKey,
    region: regionOf(target.endpoint),
    date: new Date()
  })

  if (options.length !== undefined) headers['content-length'] = String(options.length)

  const request = url.protocol === 'http:' ? httpRequest : httpsRequest

  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        method: options.method,
        hostname: url.hostname,
        port: url.port || undefined,
        path,
        headers,
        signal: options.signal
      },
      resolve
    )

    outgoing.setTimeout(IDLE_TIMEOUT_MS, () => outgoing.destroy(new Error('Connection timed out')))
    outgoing.on('error', reject)

    const body = options.body

    if (!body || Buffer.isBuffer(body)) {
      outgoing.end(body)
      return
    }

    const counter = new Transform({
      transform(chunk: Buffer, _, done) {
        body.onBytes(chunk.length)
        done(null, chunk)
      }
    })

    pipeline(createReadStream(body.file), counter, outgoing).catch(reject)
  })
}

async function readText(response: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0

  for await (const chunk of response) {
    size += (chunk as Buffer).length

    if (size > MAX_TEXT_BYTES) throw new Error('Response is too large')

    chunks.push(chunk as Buffer)
  }

  return Buffer.concat(chunks).toString('utf8')
}

async function fail(response: IncomingMessage): Promise<never> {
  const text = await readText(response).catch(() => '')
  const code = /<Code>([^<]+)<[/]Code>/.exec(text)?.[1] ?? ''

  throw new S3Error(response.statusCode ?? 0, `${response.statusCode} ${code}`.trim())
}

// Nội dung object dạng chữ; null nếu chưa có
export async function getText(target: S3Target, key: string, signal?: AbortSignal): Promise<string | null> {
  const response = await send(target, { method: 'GET', key, payloadHash: EMPTY_SHA256, signal })

  if (response.statusCode === 404) {
    const text = await readText(response)

    // 404 vì SAI TÊN KHO khác hẳn "chưa có file danh sách"
    if (text.includes('NoSuchBucket')) throw new S3Error(404, '404 NoSuchBucket')

    return null
  }

  if (response.statusCode !== 200) return fail(response)

  return readText(response)
}

export async function putText(target: S3Target, key: string, text: string, signal?: AbortSignal): Promise<void> {
  const body = Buffer.from(text, 'utf8')
  const payloadHash = createHash('sha256').update(body).digest('hex')
  const response = await send(target, { method: 'PUT', key, payloadHash, length: body.length, body, signal })

  if (response.statusCode !== 200) return fail(response)

  response.resume()
}

export async function putFile(
  target: S3Target,
  key: string,
  file: { path: string; size: number; sha256: string },
  onBytes: (bytes: number) => void,
  signal?: AbortSignal
): Promise<void> {

  const response = await send(target, {
    method: 'PUT',
    key,
    payloadHash: file.sha256,
    length: file.size,
    body: { file: file.path, onBytes },
    signal
  })

  if (response.statusCode !== 200) return fail(response)

  response.resume()
}

// Tải object ra file, trả về mã băm + số byte của thứ THỰC SỰ nhận được
export async function getToFile(
  target: S3Target,
  key: string,
  destination: string,
  maxBytes: number,
  onBytes: (bytes: number) => void,
  signal?: AbortSignal
): Promise<{ sha256: string; size: number }> {

  const response = await send(target, { method: 'GET', key, payloadHash: EMPTY_SHA256, signal })

  if (response.statusCode !== 200) return fail(response)

  const hash = createHash('sha256')
  let size = 0

  const meter = new Transform({
    transform(chunk: Buffer, _, done) {
      size += chunk.length

      if (size > maxBytes) {
        done(new Error('Object is larger than announced'))
        return
      }

      hash.update(chunk)
      onBytes(chunk.length)
      done(null, chunk)
    }
  })

  await pipeline(response, meter, createWriteStream(destination, { flags: 'wx' }), { signal })

  return { sha256: hash.digest('hex'), size }
}
