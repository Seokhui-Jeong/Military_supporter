// public/ 의 확장 zip·연습 화면이 저장소 extension/ 과 같은지 (npm run sync-extension 을 잊지 않았는지)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { EXT_VERSION, EXT_ZIP, MOCK_PORTAL } from './extensionInfo'
import { isOlder } from './version'

const FRONT = path.resolve(__dirname, '../..')
const EXT = path.resolve(FRONT, '../../extension')

/** zip 안 파일 하나 꺼내기 (중앙 디렉터리 기준) */
function readZipEntry(zip: Buffer, name: string): Buffer | null {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  let p = zip.readUInt32LE(end + 16)
  const count = zip.readUInt16LE(end + 10)
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(p + 10)
    const csize = zip.readUInt32LE(p + 20)
    const nlen = zip.readUInt16LE(p + 28)
    const elen = zip.readUInt16LE(p + 30)
    const clen = zip.readUInt16LE(p + 32)
    const off = zip.readUInt32LE(p + 42)
    const n = zip.subarray(p + 46, p + 46 + nlen).toString('utf8')
    if (n === name) {
      const start = off + 30 + zip.readUInt16LE(off + 26) + zip.readUInt16LE(off + 28)
      const data = zip.subarray(start, start + csize)
      return method === 8 ? zlib.inflateRawSync(data) : data
    }
    p += 46 + nlen + elen + clen
  }
  return null
}

describe('크롬 확장 배포 파일', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'))

  it('화면이 아는 버전 = extension/manifest.json', () => {
    expect(EXT_VERSION).toBe(manifest.version)
  })
  it('zip 안의 확장이 extension/ 과 같다', () => {
    const zip = fs.readFileSync(path.join(FRONT, 'public', EXT_ZIP))
    for (const f of ['manifest.json', 'portal-map.js', 'portal-panel.js', 'background.js', 'helper-bridge.js']) {
      expect(readZipEntry(zip, `yebigun-helper-extension/${f}`)?.toString('utf8'), f).toBe(fs.readFileSync(path.join(EXT, f), 'utf8'))
    }
    expect(readZipEntry(zip, 'yebigun-helper-extension/dev/mock-portal.html')).toBeNull()
  })
  it('포털 입력 연습 화면 = extension/dev/mock-portal.html', () => {
    expect(fs.readFileSync(path.join(FRONT, 'public', MOCK_PORTAL), 'utf8')).toBe(fs.readFileSync(path.join(EXT, 'dev/mock-portal.html'), 'utf8'))
  })
})

describe('isOlder', () => {
  it('버전 비교', () => {
    expect(isOlder('0.2.0', '0.3.0')).toBe(true)
    expect(isOlder('0.3.0', '0.3.0')).toBe(false)
    expect(isOlder('0.10.0', '0.3.0')).toBe(false)
    expect(isOlder('0.3', '0.3.1')).toBe(true)
  })
})
