// public/ 의 확장 zip·연습 화면·북마클릿이 저장소 extension/ 과 같은지 (npm run sync-extension 을 잊지 않았는지)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { BOOKMARKLET } from './bookmarklet'
import { EXT_VERSION } from './extensionInfo'
import { isOlder } from './version'

const FRONT = path.resolve(__dirname, '../..')
const EXT = path.resolve(FRONT, '../../extension')

describe('크롬 확장·북마클릿 배포 파일', () => {
  it('npm run sync-extension 결과가 최신 (extension/ 과 같음)', () => {
    expect(() => execFileSync(process.execPath, ['scripts/sync-extension.mjs', '--check'], { cwd: FRONT, stdio: 'pipe' })).not.toThrow()
  })
  it('화면이 아는 버전 = extension/manifest.json', () => {
    expect(EXT_VERSION).toBe(JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version)
  })
  it('북마클릿: javascript: 주소이고 문법 오류가 없으며 포털 칸 13개를 안다', () => {
    expect(BOOKMARKLET.startsWith('javascript:')).toBe(true)
    const code = decodeURIComponent(BOOKMARKLET.slice('javascript:'.length))
    expect(() => new Function(code)).not.toThrow()
    for (const label of ['군별', '군번', '계급', '역종', '주특기', '병과', '전역구분', '전역직책', '입대일자', '전역일자', '전역부대', '전입일자', '전입사유']) {
      expect(code).toContain(`"label":"${label}"`)
    }
    expect(code).not.toMatch(/__FIELDS__|__FILL__|__MERGE__/)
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
