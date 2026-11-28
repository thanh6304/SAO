import { describe, expect, it } from 'vitest'

import * as Q from '../../src/renderer/src/services/queue'

// ========================================
// Hàng đợi / shuffle / repeat / ngữ cảnh
// ========================================

// random cố định để kết quả xáo trộn lặp lại được
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

const lib = ['a', 'b', 'c', 'd', 'e']
const all: Q.IsPlayable = () => true

function play(state: Q.QueueState | null): Q.QueueState {
  expect(state).not.toBeNull()
  return state!
}

// Chạy "hết bài → bài kế" liên tục, trả về thứ tự đã phát
function drain(state: Q.QueueState, library = lib, isPlayable: Q.IsPlayable = all, max = 20): string[] {
  const order: string[] = []

  for (let i = 0; i < max; i++) {
    const next = Q.advance(state, library, isPlayable, true)

    if (!next) break

    state = next
    order.push(state.current!)
  }

  return order
}

describe('phát tuần tự', () => {
  const s = Q.startFrom(Q.initialQueueState, lib, 'b')

  it('đi hết danh sách rồi dừng', () => {
    expect(drain(s)).toEqual(['c', 'd', 'e'])
  })

  it('bài cuối, repeat off → không có next', () => {
    expect(Q.advance(Q.startFrom(s, lib, 'e'), lib, all)).toBeNull()
  })

  it('bài đầu, repeat off → không có previous', () => {
    expect(Q.retreat(Q.startFrom(s, lib, 'a'), lib, all)).toBeNull()
  })

  it('previous', () => {
    expect(play(Q.retreat(s, lib, all)).current).toBe('a')
  })
})

describe('bỏ qua file bị mất', () => {
  const missing: Q.IsPlayable = (filePath) => filePath !== 'c' && filePath !== 'd'

  it('next bỏ qua', () => {
    expect(drain(Q.startFrom(Q.initialQueueState, lib, 'b'), lib, missing)).toEqual(['e'])
  })

  it('previous bỏ qua', () => {
    expect(play(Q.retreat(Q.startFrom(Q.initialQueueState, lib, 'e'), lib, missing)).current).toBe('b')
  })
})

describe('repeat', () => {
  const all1 = Q.cycleRepeat(Q.startFrom(Q.initialQueueState, lib, 'd'))
  const one = Q.cycleRepeat(all1)

  it('off → all → one → off', () => {
    expect(all1.repeat).toBe('all')
    expect(one.repeat).toBe('one')
    expect(Q.cycleRepeat(one).repeat).toBe('off')
  })

  it('repeat all quay vòng', () => {
    expect(drain(all1, lib, all, 6)).toEqual(['e', 'a', 'b', 'c', 'd', 'e'])
  })

  it('repeat all: previous từ bài đầu → bài cuối', () => {
    expect(play(Q.retreat(Q.startFrom(all1, lib, 'a'), lib, all)).current).toBe('e')
  })

  it('repeat one: bài tự hết → phát lại chính nó', () => {
    expect(play(Q.advance(one, lib, all, true)).current).toBe('d')
  })

  it('repeat one: bấm Next vẫn sang bài khác', () => {
    expect(play(Q.advance(one, lib, all, false)).current).toBe('e')
  })

  it('repeat all, thư viện chỉ 1 bài → phát lại', () => {
    const single = Q.cycleRepeat(Q.startFrom(Q.initialQueueState, ['x'], 'x'))

    expect(play(Q.advance(single, ['x'], all, true)).current).toBe('x')
  })

  it('repeat all, chỉ 1 bài còn phát được → phát lại', () => {
    const state = Q.cycleRepeat(Q.startFrom(Q.initialQueueState, lib, 'b'))

    expect(play(Q.advance(state, lib, (f) => f === 'b', true)).current).toBe('b')
  })

  it('repeat off, chỉ 1 bài → dừng', () => {
    expect(Q.advance(Q.startFrom(Q.initialQueueState, lib, 'b'), lib, (f) => f === 'b', true)).toBeNull()
  })
})

describe('hàng đợi người dùng', () => {
  const base = Q.playNext(Q.addToQueue(Q.startFrom(Q.initialQueueState, lib, 'a'), 'e'), 'd')

  it('Play next chèn đầu, Add to queue thêm cuối', () => {
    expect(base.upNext).toEqual(['d', 'e'])
  })

  it('nhiều bài: giữ đúng thứ tự đã chọn', () => {
    expect(Q.playNext(base, ['x', 'y', 'z']).upNext).toEqual(['x', 'y', 'z', 'd', 'e'])
    expect(Q.addToQueue(base, ['x', 'y']).upNext).toEqual(['d', 'e', 'x', 'y'])
  })

  it('phát hàng đợi trước, rồi tiếp tục ngữ cảnh từ chỗ cũ', () => {
    expect(drain(base)).toEqual(['d', 'e', 'b', 'c', 'd', 'e'])
  })

  it('bài từ hàng đợi không đổi anchor; previous quay về bài ngữ cảnh', () => {
    const s = play(Q.advance(base, lib, all))

    expect(s.current).toBe('d')
    expect(s.anchor).toBe('a')
    expect(play(Q.retreat(s, lib, all)).current).toBe('a')
  })

  it('bài hàng đợi bị mất → bỏ qua', () => {
    const s = Q.addToQueue(Q.startFrom(Q.initialQueueState, lib, 'a'), 'c')

    expect(drain(s, lib, (f) => f !== 'c')).toEqual(['b', 'd', 'e'])
  })

  const xyz = Q.addToQueue(Q.addToQueue(Q.addToQueue(Q.initialQueueState, 'x'), 'y'), 'z')

  it('move / remove / clear', () => {
    expect(Q.moveInQueue(xyz, 0, 2).upNext).toEqual(['y', 'z', 'x'])
    expect(Q.moveInQueue(xyz, 2, 0).upNext).toEqual(['z', 'x', 'y'])
    expect(Q.moveInQueue(xyz, 0, 9)).toBe(xyz)
    expect(Q.removeFromQueue(xyz, 1).upNext).toEqual(['x', 'z'])
    expect(Q.clearQueue(xyz).upNext).toEqual([])
  })
})

describe('shuffle', () => {
  const s = Q.toggleShuffle(Q.startFrom(Q.initialQueueState, lib, 'c'), lib, seeded(7))

  it('bài hiện tại đứng đầu, thứ tự xáo đủ mọi bài', () => {
    expect(s.shuffle).toBe(true)
    expect(s.shuffledOrder![0]).toBe('c')
    expect([...s.shuffledOrder!].sort()).toEqual(lib)
  })

  it('phát hết phần còn lại đúng một lần, theo thứ tự đã xáo', () => {
    expect(drain(s)).toEqual(s.shuffledOrder!.slice(1))
  })

  it('tắt shuffle: tiếp tục theo thứ tự thư viện', () => {
    const off = Q.toggleShuffle(play(Q.advance(s, lib, all)), lib)

    expect(off.shuffledOrder).toBeNull()
    expect(drain(off)).toEqual(lib.slice(lib.indexOf(off.anchor!) + 1))
  })

  it('bấm bài khi đang shuffle: xáo lại, bài đó đứng đầu', () => {
    const s2 = Q.startFrom({ ...Q.initialQueueState, shuffle: true }, lib, 'e', seeded(3))

    expect(s2.shuffledOrder![0]).toBe('e')
    expect(s2.shuffledOrder).toHaveLength(5)
  })

  it('import bài mới khi đang shuffle → nối vào cuối', () => {
    const s2 = Q.startFrom({ ...Q.initialQueueState, shuffle: true }, lib, 'e', seeded(3))

    expect(Q.contextOrder(s2, [...lib, 'f']).at(-1)).toBe('f')
  })

  it('bật shuffle khi đang phát bài từ hàng đợi: bài ĐANG PHÁT đứng đầu, không lặp lại', () => {
    const fromQueue = play(Q.advance(Q.playNext(Q.startFrom(Q.initialQueueState, lib, 'a'), 'd'), lib, all))
    const shuffled = Q.toggleShuffle(fromQueue, lib, seeded(5))

    expect(shuffled.shuffledOrder![0]).toBe('d')
    expect(Q.upcomingFromContext(shuffled, lib, all, 10)).not.toContain('d')
  })
})

describe('xoá bài khỏi thư viện', () => {
  const s = Q.addToQueue(Q.startFrom(Q.initialQueueState, lib, 'c'), 'd')

  it('xoá bài đang phát: anchor lùi về bài trước, next đi tiếp đúng chỗ', () => {
    const p = Q.pruneRemoved(s, lib, ['a', 'b', 'd', 'e'])

    expect(p.current).toBeNull()
    expect(p.anchor).toBe('b')
    expect(play(Q.advance(p, ['a', 'b', 'd', 'e'], all)).current).toBe('d')
  })

  it('xoá bài trong hàng đợi', () => {
    expect(Q.pruneRemoved(s, lib, ['a', 'b', 'c', 'e']).upNext).toEqual([])
  })

  it('xoá anchor là bài đầu → next bắt đầu từ đầu', () => {
    const p = Q.pruneRemoved(Q.startFrom(Q.initialQueueState, lib, 'a'), lib, ['b', 'c'])

    expect(p.anchor).toBeNull()
    expect(play(Q.advance(p, ['b', 'c'], all)).current).toBe('b')
  })
})

describe('panel "sắp phát"', () => {
  const s = Q.startFrom(Q.initialQueueState, lib, 'c')

  it('repeat off / all / chưa phát gì / giới hạn', () => {
    expect(Q.upcomingFromContext(s, lib, all, 10)).toEqual(['d', 'e'])
    expect(Q.upcomingFromContext(Q.cycleRepeat(s), lib, all, 10)).toEqual(['d', 'e', 'a', 'b'])
    expect(Q.upcomingFromContext(Q.initialQueueState, lib, all, 10)).toEqual(lib)
    expect(Q.upcomingFromContext(s, lib, all, 1)).toEqual(['d'])
  })
})

describe('ngữ cảnh (album / kết quả tìm kiếm / playlist)', () => {
  const album = ['d', 'b']
  const s = Q.startFrom(Q.initialQueueState, lib, 'd', undefined, album)

  it('phát trong album rồi dừng, không chạy sang thư viện', () => {
    expect(drain(s)).toEqual(['b'])
  })

  it('repeat all vòng trong album', () => {
    expect(drain(Q.cycleRepeat(s), lib, all, 4)).toEqual(['b', 'd', 'b', 'd'])
  })

  it('previous trong album', () => {
    expect(play(Q.retreat(Q.startFrom(Q.initialQueueState, lib, 'b', undefined, album), lib, all)).current).toBe('d')
  })

  it('panel chỉ hiện bài trong album', () => {
    expect(Q.upcomingFromContext(s, lib, all, 10)).toEqual(['b'])
  })

  it('bài mới import KHÔNG nối vào ngữ cảnh album, nhưng có nối vào ngữ cảnh thư viện', () => {
    expect(Q.contextOrder(s, [...lib, 'f'])).toEqual(album)
    expect(Q.contextOrder(Q.startFrom(Q.initialQueueState, lib, 'a'), [...lib, 'f']).at(-1)).toBe('f')
  })

  it('shuffle chỉ xáo trong ngữ cảnh', () => {
    expect([...Q.toggleShuffle(s, lib, seeded(9)).shuffledOrder!].sort()).toEqual([...album].sort())

    const started = Q.startFrom({ ...Q.initialQueueState, shuffle: true }, lib, 'b', seeded(2), ['a', 'b', 'c'])

    expect(started.shuffledOrder![0]).toBe('b')
    expect(started.shuffledOrder).toHaveLength(3)
  })

  it('danh sách đã sắp xếp / lọc: đi theo thứ tự hiển thị', () => {
    expect(drain(Q.startFrom(Q.initialQueueState, lib, 'e', undefined, ['e', 'c', 'a']))).toEqual(['c', 'a'])
  })

  it('xoá bài khỏi thư viện → dọn khỏi ngữ cảnh; bấm bài thư viện → ngữ cảnh về null', () => {
    expect(Q.pruneRemoved(s, lib, ['a', 'c', 'd', 'e']).context).toEqual(['d'])
    expect(Q.startFrom(s, lib, 'a').context).toBeNull()
  })
})
