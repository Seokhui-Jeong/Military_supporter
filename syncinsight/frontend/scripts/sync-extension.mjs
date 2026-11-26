// 크롬 확장(저장소 extension/)을 도우미 사이트에서 내려받을 수 있게 public/ 에 넣는다.  npm run sync-extension
//   public/yebigun-helper-extension.zip  확장 (dev/ 제외, 압축을 풀면 yebigun-helper-extension/ 폴더)
//   public/mock-portal.html              포털 입력 연습 화면 (extension/dev/mock-portal.html 복사)
//   src/lib/extensionInfo.ts             확장 버전·파일 이름 (화면이 씀, 자동 생성)
//   src/lib/bookmarklet.ts               북마클릿 「포털 자동 입력」 javascript: 주소 (fill-portal.js + bookmarklet/runner.js, 자동 생성)
// extension/ 을 고치면 이 명령을 다시 돌리고 결과 파일을 함께 커밋한다. --check 는 쓰지 않고 맞는지만 본다 (npm test가 실행).
// 외부 라이브러리 없이 Node 22 기본 기능(zlib)으로 zip을 만든다. 같은 내용이면 같은 zip이 나오도록 날짜를 고정한다.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FRONT = path.resolve(HERE, '..')
const EXT = path.resolve(FRONT, '../../extension')
const PUBLIC = path.join(FRONT, 'public')
const ZIP_NAME = 'yebigun-helper-extension.zip'
const FOLDER = 'yebigun-helper-extension'

function listFiles(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => !(base === '' && ['dev', 'bookmarklet'].includes(d.name)) && !d.name.startsWith('.'))
    .flatMap((d) => (d.isDirectory() ? listFiles(path.join(dir, d.name), `${base}${d.name}/`) : [`${base}${d.name}`]))
    .sort()
}

/** 파일 목록 → zip 바이트 (deflate, UTF-8 이름, 날짜 고정) */
function makeZip(entries) {
  const DOS_TIME = 0                                  // 00:00:00
  const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1 // 2026-01-01
  const locals = []
  const centrals = []
  let offset = 0
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8')
    const comp = zlib.deflateRawSync(data, { level: 9 })
    const crc = zlib.crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8)
    local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12); local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28)
    locals.push(local, nameBuf, comp)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(8, 10); central.writeUInt16LE(DOS_TIME, 12); central.writeUInt16LE(DOS_DATE, 14); central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)
    offset += local.length + nameBuf.length + comp.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

/** 확장 파일(ES 모듈)을 Node 설정과 상관없이 읽는다: export를 떼고 vm에서 실행해 이름을 꺼낸다 */
function loadExtModule(file, names) {
  const src = fs.readFileSync(path.join(EXT, file), 'utf8').replace(/^\s*import .*$/gm, '').replace(/^export /gm, '')
  return vm.runInNewContext(`${src}\n;({ ${names.join(', ')} })`, {})
}
/** 북마클릿용: 줄 전체 주석과 「공백 2칸 이상 + //」 뒤 주석을 지운다 (줄바꿈은 그대로, 세미콜론 없는 코드라서) */
const stripComments = (code) => code.split('\n')
  .filter((l) => !/^\s*\/\//.test(l))
  .map((l) => l.replace(/\s{2,}\/\/\s.*$/, ''))
  .join('\n')
  .replace(/\/\*\*[\s\S]*?\*\//g, '')

const { PORTAL_MAP } = loadExtModule('portal-map.js', ['PORTAL_MAP'])
const { fillPortal, mergeResults } = loadExtModule('fill-portal.js', ['fillPortal', 'mergeResults'])
const runner = fs.readFileSync(path.join(EXT, 'bookmarklet/runner.js'), 'utf8')
const code = stripComments(runner)
  .replace('__FIELDS__', () => JSON.stringify(PORTAL_MAP.fields))
  .replace('__FILL__', () => stripComments(fillPortal.toString()))
  .replace('__MERGE__', () => stripComments(mergeResults.toString()))
  .trim()
const bookmarklet = `javascript:${encodeURIComponent(code)}`

const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'))
const files = listFiles(EXT)
const zip = makeZip(files.map((f) => ({ name: `${FOLDER}/${f}`, data: fs.readFileSync(path.join(EXT, f)) })))

const outputs = [
  [path.join(PUBLIC, ZIP_NAME), zip],
  [path.join(PUBLIC, 'mock-portal.html'), fs.readFileSync(path.join(EXT, 'dev/mock-portal.html'))],
  [path.join(FRONT, 'src/lib/extensionInfo.ts'), Buffer.from(`// 자동 생성 (npm run sync-extension). 직접 고치지 말 것.
/** public/ 에 넣은 크롬 확장 버전 (저장소 extension/manifest.json) */
export const EXT_VERSION = '${manifest.version}'
/** 확장 zip 파일 이름 (public/) */
export const EXT_ZIP = '${ZIP_NAME}'
/** 포털 입력 연습 화면 (public/) */
export const MOCK_PORTAL = 'mock-portal.html'
`)],
  [path.join(FRONT, 'src/lib/bookmarklet.ts'), Buffer.from(`// 자동 생성 (npm run sync-extension). 직접 고치지 말 것. 원본: extension/fill-portal.js, extension/bookmarklet/runner.js
/** 북마크바로 끌어다 놓는 「포털 자동 입력」 (설치 없이 포털 칸 채우기). 확장 v${manifest.version}과 같은 칸 채우기 코드 */
export const BOOKMARKLET = ${JSON.stringify(bookmarklet)}
`)],
]

// --check: 쓰지 않고, 저장된 파일이 extension/ 과 맞는지만 확인 (테스트·CI용)
if (process.argv.includes('--check')) {
  const stale = outputs.filter(([f, data]) => !fs.existsSync(f) || !fs.readFileSync(f).equals(data)).map(([f]) => path.relative(FRONT, f))
  if (stale.length) {
    console.error(`extension/ 과 다름: ${stale.join(', ')} → npm run sync-extension 을 실행하고 함께 커밋하세요`)
    process.exit(1)
  }
  console.log('확장 배포 파일이 extension/ 과 같음')
} else {
  fs.mkdirSync(PUBLIC, { recursive: true })
  for (const [f, data] of outputs) fs.writeFileSync(f, data)
  console.log(`확장 v${manifest.version}: 파일 ${files.length}개 → public/${ZIP_NAME} (${zip.length} bytes), public/mock-portal.html, 북마클릿 ${bookmarklet.length}자`)
}
