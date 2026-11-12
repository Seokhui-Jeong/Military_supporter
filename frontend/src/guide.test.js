import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reserveYear } from './guide.js'

test('연차와 훈련 대상', () => {
  assert.equal(reserveYear(2026, 2026).status, 'none')
  assert.deepEqual([reserveYear(2020, 2026).year, reserveYear(2020, 2026).status], [6, 'basic'])
  assert.equal(reserveYear(2019, 2026).status, 'check')
  assert.equal(reserveYear(2018, 2026).status, 'check')
  assert.equal(reserveYear(2017, 2026).status, 'over')
})

test('잘못된 입력', () => {
  assert.equal(reserveYear('abcd', 2026).status, 'invalid')
  assert.equal(reserveYear(2030, 2026).status, 'invalid')
})
