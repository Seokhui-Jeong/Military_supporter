/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API 기본 경로 (기본값 /api/tools/yebigun-helper). 위젯을 다른 주소에 넣을 때만 바꾼다 */
  readonly VITE_HELPER_API_BASE?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
