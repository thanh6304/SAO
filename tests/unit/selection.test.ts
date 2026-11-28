import { describe, expect, it } from 'vitest'

import * as S from '../../src/renderer/src/services/selection'

// ========================================
// Chọn nhiều bài (Ctrl / Shift + click, Ctrl + A)
// ========================================

const list = ['a', 'b', 'c', 'd', 'e']
const paths = (selection: S.Selection): string[] => [...selection.paths].sort()

describe('Ctrl + click', () => {
  it('thêm rồi bỏ; bài vừa bấm thành mốc', () => {
    let s = S.clickSelect(S.emptySelection, list, 'b', 'toggle')
    s = S.clickSelect(s, list, 'd', 'toggle')

    expect(paths(s)).toEqual(['b', 'd'])
    expect(s.anchor).toBe('d')

    s = S.clickSelect(s, list, 'b', 'toggle')
    expect(paths(s)).toEqual(['d'])
  })
})

describe('Shift + click', () => {
  it('chọn dải từ mốc, theo cả hai chiều', () => {
    const anchored = S.clickSelect(S.emptySelection, list, 'b', 'toggle')

    expect(paths(S.clickSelect(anchored, list, 'd', 'range'))).toEqual(['b', 'c', 'd'])
    expect(paths(S.clickSelect(S.clickSelect(S.emptySelection, list, 'd', 'toggle'), list, 'a', 'range')))
      .toEqual(['a', 'b', 'c', 'd'])
  })

  it('Shift + click lần nữa THAY dải cũ, mốc giữ nguyên', () => {
    let s = S.clickSelect(S.emptySelection, list, 'c', 'toggle')
    s = S.clickSelect(s, list, 'e', 'range')
    s = S.clickSelect(s, list, 'a', 'range')

    expect(paths(s)).toEqual(['a', 'b', 'c'])
    expect(s.anchor).toBe('c')
  })

  it('Ctrl + Shift + click thêm dải vào selection hiện có', () => {
    let s = S.clickSelect(S.emptySelection, list, 'a', 'toggle')
    s = S.clickSelect(s, list, 'd', 'toggle')
    s = S.clickSelect(s, list, 'e', 'range-add')

    expect(paths(s)).toEqual(['a', 'd', 'e'])
  })

  it('chưa có mốc → chỉ chọn bài vừa bấm', () => {
    const s = S.clickSelect(S.emptySelection, list, 'c', 'range')

    expect(paths(s)).toEqual(['c'])
    expect(s.anchor).toBe('c')
  })

  it('dải tính theo thứ tự ĐANG HIỂN THỊ (vd. đã sắp xếp lại)', () => {
    const sorted = ['e', 'c', 'a', 'd', 'b']
    const s = S.clickSelect(S.clickSelect(S.emptySelection, sorted, 'c', 'toggle'), sorted, 'd', 'range')

    expect(paths(s)).toEqual(['a', 'c', 'd'])
  })
})

describe('chọn hết / dọn / thứ tự', () => {
  it('Ctrl + A', () => {
    expect(paths(S.selectAll(list))).toEqual(list)
  })

  it('bỏ bài đã bị xoá; mốc bị xoá thì bỏ mốc', () => {
    const s = S.clickSelect(S.selectAll(list), list, 'c', 'toggle') // bỏ c, mốc = c
    const pruned = S.pruneSelection({ ...s, anchor: 'b' }, (p) => p !== 'b')

    expect(paths(pruned)).toEqual(['a', 'd', 'e'])
    expect(pruned.anchor).toBeNull()
  })

  it('pruneSelection không đổi gì → trả lại đúng object cũ (React không re-render)', () => {
    const s = S.selectAll(list)

    expect(S.pruneSelection(s, () => true)).toBe(s)
  })

  it('thứ tự thao tác = thứ tự hiển thị, không phải thứ tự bấm chọn', () => {
    let s = S.clickSelect(S.emptySelection, list, 'e', 'toggle')
    s = S.clickSelect(s, list, 'a', 'toggle')
    s = S.clickSelect(s, list, 'c', 'toggle')

    expect(S.orderedSelection(s, list)).toEqual(['a', 'c', 'e'])
    expect(S.orderedSelection(s, ['c', 'x'])).toEqual(['c', 'e', 'a'])
  })
})
