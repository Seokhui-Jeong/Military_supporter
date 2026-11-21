import { describe, expect, it } from 'vitest'
import { readResponse } from './client'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('readResponse', () => {
  it('Backend 경유 성공: data만 꺼낸다', async () => {
    const r = await readResponse<{ items: number[] }>(json({ success: true, code: '200', message: 'SUCCESS', data: { items: [1] } }))
    expect(r).toEqual({ items: [1] })
  })
  it('Core 직결: 원래 응답 그대로', async () => {
    expect(await readResponse(json({ items: [] }))).toEqual({ items: [] })
  })
  it('Backend 실패: message를 그대로 보여 준다', async () => {
    await expect(readResponse(json({ success: false, code: '422', message: '입력값이 올바르지 않습니다.', data: null }, 422)))
      .rejects.toThrow('입력값이 올바르지 않습니다.')
  })
  it('Core가 꺼져 Backend가 502를 줄 때도 message', async () => {
    await expect(readResponse(json({ success: false, code: '502', message: 'Core에 연결하지 못했습니다.' }, 502)))
      .rejects.toThrow('Core에 연결하지 못했습니다.')
  })
  it('success:false면 HTTP 200이어도 실패', async () => {
    await expect(readResponse(json({ success: false, code: 'E1', message: '권한이 없습니다.', data: null }))).rejects.toThrow('권한이 없습니다.')
  })
  it('FastAPI detail 오류', async () => {
    await expect(readResponse(json({ detail: '모르는 서식' }, 404))).rejects.toThrow('요청 실패 (404) 모르는 서식')
  })
  it('JSON이 아닌 502·500 (개발 서버 프록시가 서버를 못 찾음)', async () => {
    await expect(readResponse(new Response('Bad Gateway', { status: 502 }))).rejects.toThrow('서버에 연결할 수 없어요')
    await expect(readResponse(new Response('', { status: 500 }))).rejects.toThrow('서버에 연결할 수 없어요')
  })
  it('서버는 켜져 있는데 처리 중 오류 (FastAPI 500 글자 응답, 예: DB 연결 실패)', async () => {
    await expect(readResponse(new Response('Internal Server Error', { status: 500 }))).rejects.toThrow('서버 처리 중 오류가 났어요 (500)')
  })
  it('토큰이 있으면 Authorization: Bearer', async () => {
    const { getTrainingTypes, setAuthToken } = await import('./client')
    const seen: Array<Record<string, string>> = []
    const orig = globalThis.fetch
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      seen.push(init?.headers as Record<string, string>)
      return json({ success: true, code: '200', message: 'SUCCESS', data: { items: [] } })
    }) as typeof fetch
    try {
      setAuthToken('abc'); await getTrainingTypes()
      setAuthToken(null); await getTrainingTypes()
    } finally {
      globalThis.fetch = orig
    }
    expect(seen[0].Authorization).toBe('Bearer abc')
    expect(seen[1].Authorization).toBeUndefined()
  })
})
