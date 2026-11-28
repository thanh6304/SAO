import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

import type { SyncConfigView } from '../../shared/types'
import type { S3Target } from './s3Client'

// ========================================
// CẤU HÌNH ĐỒNG BỘ
// userData/sync.json — RIÊNG TỪNG MÁY (không nằm trong kho dữ liệu chuyển được).
// Khoá bí mật mã hoá bằng safeStorage (Windows DPAPI): chỉ tài khoản Windows này giải được.
// Giao diện gửi khoá vào MỘT lần và không bao giờ nhận lại.
// ========================================

interface Stored {
  endpoint?: string
  bucket?: string
  keyId?: string
  secret?: string
  folder?: string
}

const configPath = (): string => join(app.getPath('userData'), 'sync.json')

async function read(): Promise<Stored> {
  try {
    const data = JSON.parse(await fs.readFile(configPath(), 'utf8')) as Record<string, unknown>
    const text = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined)

    return {
      endpoint: text(data.endpoint),
      bucket: text(data.bucket),
      keyId: text(data.keyId),
      secret: text(data.secret),
      folder: text(data.folder)
    }
  } catch {
    return {}
  }
}

async function write(data: Stored): Promise<void> {
  const temp = `${configPath()}.tmp`

  await fs.writeFile(temp, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(temp, configPath())
}

// Địa chỉ chỉ được là https (http chỉ cho máy này — dùng khi test)
export function normalizeEndpoint(input: string): string | null {
  const text = input.trim()

  try {
    const url = new URL(/^[a-z]+:[/][/]/i.test(text) ? text : `https://${text}`)
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost'

    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null
    if (url.username || url.password || (url.pathname !== '/' && url.pathname !== '')) return null

    return url.origin
  } catch {
    return null
  }
}

const defaultFolder = (): string => join(app.getPath('music'), 'SAO Sync')

export async function getSyncConfigView(): Promise<SyncConfigView> {
  const data = await read()

  return {
    configured: Boolean(data.endpoint && data.bucket && data.keyId && data.secret),
    endpoint: data.endpoint ?? '',
    bucket: data.bucket ?? '',
    keyId: data.keyId ?? '',
    folder: data.folder ?? defaultFolder()
  }
}

// Đích đã giải mã, chỉ dùng trong main
export async function getSyncTarget(): Promise<(S3Target & { folder: string }) | null> {
  const data = await read()

  if (!data.endpoint || !data.bucket || !data.keyId || !data.secret) return null

  try {
    return {
      endpoint: data.endpoint,
      bucket: data.bucket,
      keyId: data.keyId,
      secretKey: safeStorage.decryptString(Buffer.from(data.secret, 'base64')),
      folder: data.folder ?? defaultFolder()
    }
  } catch (error) {
    console.error('Cannot decrypt sync key:', error)
    return null
  }
}

// Kiểm tra dữ liệu người dùng nhập → đích để thử kết nối. null = nhập sai
export function parseSyncInput(input: unknown): S3Target | null {
  const data = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

  const endpoint = normalizeEndpoint(text(data.endpoint))
  const bucket = text(data.bucket)
  const keyId = text(data.keyId)
  const secretKey = text(data.secretKey)

  if (!endpoint || !/^[a-z0-9][a-z0-9.-]{1,62}$/i.test(bucket)) return null
  if (!/^[A-Za-z0-9]{8,128}$/.test(keyId) || secretKey.length < 8 || secretKey.length > 200) return null

  return { endpoint, bucket, keyId, secretKey }
}

export async function saveSyncTarget(target: S3Target): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Encryption is not available')

  const data = await read()

  await write({
    endpoint: target.endpoint,
    bucket: target.bucket,
    keyId: target.keyId,
    secret: safeStorage.encryptString(target.secretKey).toString('base64'),
    folder: data.folder
  })
}

export async function saveSyncFolder(folder: string): Promise<void> {
  await write({ ...(await read()), folder })
}

export async function removeSyncTarget(): Promise<void> {
  const { folder } = await read()

  await write({ folder })
}
