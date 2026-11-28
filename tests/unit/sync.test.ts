import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({
  app: { getPath: () => userData.path },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from([...text].reverse().join('')),
    decryptString: (data: Buffer) => [...data.toString()].reverse().join('')
  }
}))

const s3 = await import('../../src/main/services/s3Client')
const sync = await import('../../src/main/services/syncService')
const config = await import('../../src/main/services/syncConfigService')
const lib = await import('../../src/main/services/libraryService')

const { wav } = (await import('node:module')).createRequire(import.meta.url)('../e2e/fixtures.cjs') as {
  wav: (seconds: number, frequency: number, tags: object | null) => Buffer
}

// ========================================
// 1. CHỮ KÝ + HÀM THUẦN
// ========================================

describe('ký AWS Signature V4', () => {
  it('khớp ví dụ "GET object" trong tài liệu S3 của AWS', () => {
    const headers = s3.signRequest({
      method: 'GET',
      host: 'examplebucket.s3.amazonaws.com',
      path: '/test.txt',
      payloadHash: s3.EMPTY_SHA256,
      keyId: 'AKIAIOSFODNN7EXAMPLE',
      secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      region: 'us-east-1',
      date: new Date('2013-05-24T00:00:00Z'),
      headers: { range: 'bytes=0-9' }
    })

    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
      'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
      'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'
    )
  })

  it('vùng suy ra từ endpoint', () => {
    expect(s3.regionOf('https://s3.us-west-004.backblazeb2.com')).toBe('us-west-004')
    expect(s3.regionOf('https://abc.r2.cloudflarestorage.com')).toBe('auto')
    expect(s3.regionOf('http://127.0.0.1:9000')).toBe('us-east-1')
  })

  it('endpoint chỉ https (http chỉ cho máy này), không kèm mật khẩu / đường dẫn', () => {
    expect(config.normalizeEndpoint('s3.us-west-004.backblazeb2.com/')).toBe('https://s3.us-west-004.backblazeb2.com')
    expect(config.normalizeEndpoint('http://127.0.0.1:9000')).toBe('http://127.0.0.1:9000')

    for (const bad of ['http://evil.example', 'ftp://x.y', 'https://u:p@x.com', 'https://x.com/path', '']) {
      expect(config.normalizeEndpoint(bad), bad).toBeNull()
    }
  })
})

describe('dữ liệu từ kho là không tin cậy', () => {
  it('tên file: bỏ đường dẫn, ký tự cấm, tên thiết bị; đuôi lạ bị từ chối', () => {
    const backslash = String.fromCharCode(92)

    expect(sync.safeFileName(`..${backslash}..${backslash}evil.mp3`)).not.toContain(backslash)
    expect(sync.safeFileName('../../x/y.mp3')).not.toContain('/')
    expect(sync.safeFileName('C:?*.flac')).toBe('C___.flac')
    expect(sync.safeFileName('CON.mp3')).toBe('_CON.mp3')
    expect(sync.safeFileName('.. .mp3')).toBe('song.mp3')
    expect(sync.safeFileName('virus.exe')).toBeNull()
    expect(sync.safeFileName('a.mp3.bat')).toBeNull()
  })

  it('manifest: bỏ bản ghi sai; không đọc được thì NÉM LỖI chứ không coi là trống', () => {
    const id = 'a'.repeat(64)
    const parsed = sync.parseManifest(JSON.stringify({
      version: 1,
      songs: [
        { id, fileName: 'ok.mp3', size: 5 },
        { id: 'youtube:jNQXAC9IVRw', title: 'link' },
        { id: '../etc', fileName: 'x.mp3', size: 1 },
        { id: 'b'.repeat(64), fileName: 'x.exe', size: 1 },
        { id: 'c'.repeat(64), fileName: 'x.mp3', size: -1 },
        null
      ]
    }))

    expect(parsed.map((song) => song.id)).toEqual([id, 'youtube:jNQXAC9IVRw'])
    expect(() => sync.parseManifest('<html>')).toThrow()
    expect(() => sync.parseManifest('{"version":2,"songs":[]}')).toThrow()
  })
})

// ========================================
// 2. HAI MÁY QUA MỘT KHO S3 GIẢ
// ========================================

const KEY_ID = 'testkeyid0001'
const SECRET = 'test-secret-key-0001'
const objects = new Map<string, Buffer>()
const requests: string[] = []
let server: Server
let endpoint = ''

beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = []

    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const body = Buffer.concat(chunks)
      const path = request.url ?? ''
      const amz = String(request.headers['x-amz-date'])
      const date = new Date(
        `${amz.slice(0, 4)}-${amz.slice(4, 6)}-${amz.slice(6, 8)}T${amz.slice(9, 11)}:${amz.slice(11, 13)}:${amz.slice(13, 15)}Z`
      )
      const payload = String(request.headers['x-amz-content-sha256'])
      const expected = s3.signRequest({
        method: request.method!, host: request.headers.host!, path, payloadHash: payload,
        keyId: KEY_ID, secretKey: SECRET, region: 'us-east-1', date
      }).authorization

      requests.push(`${request.method} ${path}`)

      if (request.headers.authorization !== expected) {
        response.writeHead(403).end('<Error><Code>AccessDenied</Code></Error>')
      } else if (request.method === 'PUT') {
        // Như S3 thật: nội dung phải đúng mã băm đã ký
        if (createHash('sha256').update(body).digest('hex') !== payload) {
          response.writeHead(400).end()
          return
        }

        objects.set(path, body)
        response.writeHead(200).end()
      } else if (!path.startsWith('/music/')) {
        response.writeHead(404).end('<Error><Code>NoSuchBucket</Code></Error>')
      } else {
        const found = objects.get(path)

        if (found) response.writeHead(200).end(found)
        else response.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>')
      }
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

const target = (): { endpoint: string; bucket: string; keyId: string; secretKey: string } =>
  ({ endpoint, bucket: 'music', keyId: KEY_ID, secretKey: SECRET })

interface Device {
  home: string
  folder: string
}

const device = (name: string): Device => ({ home: createTempUserData(name), folder: createTempUserData(`${name}-dl`) })

async function use(machine: Device): Promise<void> {
  userData.path = machine.home
  await lib.initLibrary()
}

const run = (machine: Device, signal = new AbortController().signal): ReturnType<typeof sync.runSync> =>
  sync.runSync(target(), machine.folder, {
    authorize: async (filePath) => fs.realpath(filePath).catch(() => null),
    lookupVideo: async () => ({ status: 'offline' }),
    lock: (task) => task(),
    onProgress: () => undefined,
    signal
  })

const puts = (): number => requests.filter((line) => line.startsWith('PUT /music/files/')).length

describe('đồng bộ hai máy', () => {
  const laptop = device('laptop')
  const phone = device('phone')
  let songPath = ''
  const data = wav(1, 440, { TIT2: 'Shared Song', TPE1: 'Someone' })

  it('máy 1 tải lên file + link; chạy lại không tải lên lần nữa', async () => {
    await use(laptop)

    const dir = createTempUserData('music-src')
    songPath = await fs.realpath(dir).then((real) => join(real, 'shared.wav'))
    await fs.writeFile(songPath, data)

    const { scanSong } = await import('../../src/main/services/scanService')
    await lib.addSongs([await scanSong(songPath)])
    await lib.addLinkSong('jNQXAC9IVRw', { title: 'A link', author: 'ch', thumbnail: null })
    await lib.editSongs([songPath], { title: 'Tên đã sửa' })

    const first = await run(laptop)

    expect(first).toMatchObject({ uploaded: 2, downloaded: 0, failed: [], remoteSongs: 2, remoteBytes: data.length })
    expect(puts()).toBe(1)

    const second = await run(laptop)

    expect(second).toMatchObject({ uploaded: 0, downloaded: 0 })
    expect(puts()).toBe(1)
  })

  it('máy 2 tải về đúng nội dung, tên đã sửa, cả link', async () => {
    await use(phone)

    const outcome = await run(phone)

    expect(outcome).toMatchObject({ uploaded: 0, downloaded: 2, failed: [] })

    const songs = await lib.getLibrarySongs(() => true)
    const file = songs.find((song) => song.format !== 'YouTube')!

    expect(songs.map((song) => song.title).sort()).toEqual(['A link', 'Tên đã sửa'])
    expect(file.filePath.endsWith('shared.wav')).toBe(true)
    expect((await fs.readFile(file.filePath)).equals(data)).toBe(true)
    expect((await fs.readdir(phone.folder))).toEqual(['shared.wav'])
  })

  it('xoá ở máy 2: không tải về lại, máy 1 và kho còn nguyên', async () => {
    await lib.removeSongs(lib.getStoredFilePaths())

    expect(await run(phone)).toMatchObject({ uploaded: 0, downloaded: 0 })
    expect(lib.getStoredFilePaths()).toEqual([])

    await use(laptop)

    expect(await run(laptop)).toMatchObject({ uploaded: 0, downloaded: 0, remoteSongs: 2 })
    expect(lib.getStoredFilePaths()).toHaveLength(2)
  })

  it('nội dung trên kho bị tráo → bị từ chối, không để lại file; máy mới thử lại được sau', async () => {
    const key = [...objects.keys()].find((path) => path.startsWith('/music/files/'))!
    const original = objects.get(key)!
    const tablet = device('tablet')

    objects.set(key, Buffer.from(original).fill(7, 100, 200))
    await use(tablet)

    const bad = await run(tablet)

    expect(bad.failed).toHaveLength(1)
    expect(await fs.readdir(tablet.folder)).toEqual([])

    objects.set(key, original)

    expect(await run(tablet)).toMatchObject({ downloaded: 1, failed: [] })
  })

  it('sai khoá / sai kho / manifest hỏng → dừng, KHÔNG ghi đè danh sách trên kho', async () => {
    await expect(s3.getText({ ...target(), secretKey: 'wrong-secret-key' }, 'x')).rejects.toMatchObject({ status: 403 })
    await expect(s3.getText({ ...target(), bucket: 'nope' }, 'x')).rejects.toThrow('NoSuchBucket')
    expect(await s3.getText(target(), 'missing.json')).toBeNull()

    const key = '/music/sao-library.json'
    const good = objects.get(key)!

    objects.set(key, Buffer.from('broken'))
    await use(laptop)
    await expect(run(laptop)).rejects.toThrow()
    expect(objects.get(key)!.toString()).toBe('broken')
    objects.set(key, good)
  })

  it('huỷ ngay → không làm gì thêm', async () => {
    const controller = new AbortController()

    controller.abort()
    await use(device('cancel'))
    await expect(run({ home: userData.path, folder: createTempUserData('c-dl') }, controller.signal)).rejects.toThrow()
    expect(existsSync(join(userData.path, 'library.json'))).toBe(false)
  })

  it('cấu hình: khoá được mã hoá trên đĩa, giao diện không đọc lại được', async () => {
    userData.path = createTempUserData('config')

    const parsed = config.parseSyncInput(target())!

    await config.saveSyncTarget(parsed)

    expect(await fs.readFile(join(userData.path, 'sync.json'), 'utf8')).not.toContain(SECRET)
    expect(JSON.stringify(await config.getSyncConfigView())).not.toContain(SECRET)
    expect((await config.getSyncTarget())?.secretKey).toBe(SECRET)
    expect(config.parseSyncInput({ ...target(), bucket: '../x' })).toBeNull()

    await config.removeSyncTarget()

    expect(await config.getSyncTarget()).toBeNull()
  })
})
