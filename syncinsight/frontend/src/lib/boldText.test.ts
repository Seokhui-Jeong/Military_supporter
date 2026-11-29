import { describe, expect, it } from 'vitest'
import { splitBold } from './boldText'

describe('splitBold', () => {
  it('**굵게**만 나눈다', () => {
    expect(splitBold('훈련 때는 **전투복**을 입고 **신분증**을 챙겨요.')).toEqual([
      { bold: false, text: '훈련 때는 ' }, { bold: true, text: '전투복' }, { bold: false, text: '을 입고 ' },
      { bold: true, text: '신분증' }, { bold: false, text: '을 챙겨요.' },
    ])
  })
  it('짝이 없거나 줄을 넘는 별표는 그대로 둔다', () => {
    expect(splitBold('a ** b')).toEqual([{ bold: false, text: 'a ** b' }])
    expect(splitBold('**a\nb**')).toEqual([{ bold: false, text: '**a\nb**' }])
  })
})
