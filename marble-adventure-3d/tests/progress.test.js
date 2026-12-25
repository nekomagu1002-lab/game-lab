import test from 'node:test'
import assert from 'node:assert/strict'
import { Progress, medal, skins } from '../src/progress.js'

const key = 'marble-adventure-3d.save.v2'
const legacyKey = 'marble-adventure-3d.save.v1'
const backup = key + '.recovery'
function storage(raw = null) {
  const values = new Map([[key, raw]])
  return {
    getItem: k => values.get(k) ?? null,
    setItem: (k, value) => values.set(k, String(value)),
  }
}

test('初回はステージ1と既定スキンのみ解放、読み込みだけで書き込まない', () => {
  const db = storage()
  const p = new Progress(db)
  assert.equal(db.getItem(key), null)
  assert.equal(p.saved, true)
  assert.equal(p.records.length, 10)
  assert.equal(p.cleared, 0)
  assert.equal(p.starCount, 0)
  assert.deepEqual(p.records[0], { best: null, legacyBest: null, stars: [false, false, false] })
  assert.equal(p.accessible(0), true)
  assert.equal(p.accessible(1), false)
  assert.equal(p.skin, 0)
  assert.deepEqual(skins.map((_, i) => p.unlocked(i)), [true, false, false, false, false, false])
  assert.equal(p.equip(1), false)
})

test('スター0個・銅メダルだけでも全ステージを順番にクリアできる', () => {
  const db = storage()
  for (let i = 0; i < 10; ++i) {
    const p = new Progress(db)
    assert.equal(p.cleared, i)
    assert.equal(p.accessible(i), true)
    assert.equal(p.accessible(i + 1), false)
    assert.equal(p.finish(i, 3600), true)
    assert.equal(p.unlocked(2), i >= 2)
    assert.equal(p.unlocked(4), i === 9)
  }
  const resumed = new Progress(db)
  assert.equal(resumed.cleared, 10)
  assert.equal(resumed.starCount, 0)
  assert.equal(resumed.unlocked(5), false)
  assert.equal(db.getItem(backup), null)
})

test('スターはクリア前に保存し、再取得や再読み込みで重複しない', () => {
  const db = storage()
  const p = new Progress(db)
  assert.equal(p.collect(0, 1), true)
  assert.equal(p.collect(0, 1), false)
  const resumed = new Progress(db)
  assert.equal(resumed.collect(0, 1), false)
  assert.equal(resumed.starCount, 1)
  assert.equal(resumed.cleared, 0)
  assert.deepEqual(resumed.records[0].stars, [false, true, false])
  assert.deepEqual(resumed.records[1].stars, [false, false, false])
})

test('スターの解放境界とスキンの再装備、全30個コンプリート', () => {
  const db = storage()
  const p = new Progress(db)
  for (let i = 0; i < 10; ++i) {
    for (let j = 0; j < 3; ++j) {
      assert.ok(p.collect(i, j))
      const count = i * 3 + j + 1
      assert.equal(p.starCount, count)
      assert.equal(p.unlocked(1), count >= 3)
      assert.equal(p.unlocked(3), count >= 12)
      assert.equal(p.unlocked(5), count === 30)
    }
    p.finish(i, 80)
  }
  assert.ok(p.equip(5))
  assert.equal(new Progress(db).skin, 5)
  assert.ok(p.equip(0))
  assert.equal(new Progress(db).skin, 0)
})

test('自己ベストは短縮時のみ更新し金・銀の境界を含める', () => {
  const db = storage()
  const p = new Progress(db)
  const limits = [60, 120]
  assert.equal(medal(p.records[0].best, limits), null)
  for (const [t, result] of [[9999, 'bronze'], [120.01, 'bronze'], [120, 'silver'], [60.01, 'silver'], [60, 'gold']]) {
    assert.ok(p.finish(0, t))
    assert.equal(medal(new Progress(db).records[0].best, limits), result)
  }
  assert.equal(p.finish(0, 60), false)
  assert.equal(p.finish(0, 130), false)
  assert.equal(new Progress(db).records[0].best, 60)
})

test('範囲外と無効なタイムは進行や保存に影響しない', () => {
  const db = storage()
  const p = new Progress(db)
  for (const i of [-1, 0.5, '0', 10, Infinity, NaN, null]) {
    assert.equal(p.collect(0, i), false)
    assert.equal(p.finish(i, 10), false)
    assert.equal(p.accessible(i), false)
    assert.equal(p.equip(i), false)
  }
  for (const time of [null, -1, 0, '2', Infinity, NaN]) {
    assert.equal(p.finish(0, time), false)
    assert.equal(medal(time, [1, 2]), null)
  }
  assert.equal(db.getItem(key), null)
})

test('設定は部分更新、数値制限、型検査のうえ再読み込みできる', () => {
  const db = storage()
  const p = new Progress(db)
  p.configure({ music: 0, muted: true, quality: 'high' })
  p.configure({ music: NaN, sfx: 5, sensitivity: -3, muted: 'false', quality: 'ultra', other: 1 })
  assert.deepEqual(new Progress(db).settings, { music: 0, sfx: 1, sensitivity: 0.4, muted: true, quality: 'high' })
  p.configure({ music: 0.82, sfx: -1, quality: 'low', sensitivity: 3 })
  assert.deepEqual(new Progress(db).settings, { music: 0.82, sfx: 0, sensitivity: 2, muted: true, quality: 'low' })
})

test('破損内容を救出し未解放スキンを解除、原文は初回変更まで退避しない', () => {
  const raw = JSON.stringify({ records: [{ best: 48, stars: [true, 1, true, true] }, { best: -1 }, null], skin: 5,
    settings: { music: 0.8, quality: 'broken' } })
  const db = storage(raw)
  const p = new Progress(db)
  assert.equal(p.skin, 0)
  assert.equal(p.starCount, 2)
  assert.equal(p.cleared, 1)
  assert.equal(p.settings.quality, 'auto')
  assert.equal(p.settings.music, 0.8)
  assert.equal(db.getItem(key), raw)
  assert.equal(db.getItem(backup), null)
  p.collect(0, 1)
  assert.equal(db.getItem(backup), raw)
  assert.equal(new Progress(db).starCount, 3)
})

test('不正JSON・想定外の形式・深すぎる配列からでも再開できる', () => {
  for (const raw of ['{', '', 'null', 'true', '42', '['.repeat(15000) + ']'.repeat(15000)]) {
    const db = storage(raw)
    const p = new Progress(db)
    p.finish(0, 44)
    assert.equal(new Progress(db).records[0].best, 44)
    assert.equal(db.getItem(backup), raw)
  }
})

test('容量不足で退避失敗時は原文を保護し、次回保存時に未保存分も反映する', () => {
  const db = storage('{')
  const set = db.setItem
  db.setItem = () => { throw new Error('Quota exceeded') }
  const p = new Progress(db)
  assert.ok(p.collect(0, 0))
  assert.equal(p.saved, false)
  assert.equal(db.getItem(key), '{')
  db.setItem = set
  p.finish(0, 42)
  assert.equal(p.saved, true)
  assert.equal(new Progress(db).starCount, 1)
  assert.equal(db.getItem(backup), '{')
})

test('ストレージ拒否や未来の保存形式でもメモリ上で継続し、上書きしない', () => {
  const raw = '{"version":3}'
  const future = storage(raw)
  for (const db of [null, future, { getItem() { throw new Error('Blocked') } }]) {
    const p = new Progress(db)
    assert.equal(p.saved, false)
    assert.ok(p.collect(0, 0))
    assert.ok(p.finish(0, 100))
    assert.ok(p.accessible(1))
    assert.equal(p.saved, false)
  }
  assert.equal(future.getItem(key), raw)
})

test('同じセーブが別タブで更新された場合は古い記録で上書きしない', () => {
  const db = storage()
  const first = new Progress(db)
  const second = new Progress(db)
  first.finish(0, 90)
  second.finish(0, 120)
  assert.equal(second.saved, false)
  assert.equal(new Progress(db).records[0].best, 90)
})

const legacySettings = { music: 0.45, sfx: 0.1, muted: true, sensitivity: 1.25, quality: 'high' }
function legacySave(n, skin = 0) {
  return JSON.stringify({
    version: 1,
    records: Array.from({ length: 10 }, (_, i) =>
      ({ best: i < n ? 80 + i : null, stars: [i < n, i < n, i < n] })),
    settings: legacySettings, skin,
  })
}

test('旧版の全クリア・スター・スキン・設定を移行し、タイムとメダルは新コース専用にする', () => {
  const db = storage()
  const raw = legacySave(10, 5)
  db.setItem(legacyKey, raw)
  const p = new Progress(db)
  assert.equal(db.getItem(key), null)
  assert.equal(p.cleared, 10)
  assert.equal(p.starCount, 30)
  assert.equal(p.skin, 5)
  assert.deepEqual(p.settings, legacySettings)
  assert.ok(skins.every((_, i) => p.unlocked(i)))
  for (let i = 0; i < 10; ++i) {
    assert.ok(p.accessible(i))
    assert.equal(p.records[i].legacyBest, 80 + i)
    assert.equal(medal(p.records[i].best, [90, 120]), null)
  }
  assert.equal(p.finish(9, 140), true)
  assert.equal(p.cleared, 10)
  assert.equal(JSON.parse(db.getItem(key)).version, 2)
  const loaded = new Progress(db)
  assert.deepEqual(loaded.records[9], { best: 140, legacyBest: 89, stars: [true, true, true] })
  assert.equal(medal(loaded.records[9].best, [90, 120]), 'bronze')
  assert.equal(loaded.skin, 5)
  assert.equal(loaded.equip(4), true)
  assert.equal(db.getItem(legacyKey), raw)
  assert.equal(db.getItem(backup), null)
})

test('旧版途中から継続し、未クリア面のスターと新旧通算のスキン条件を保持する', () => {
  const db = storage()
  const old = JSON.parse(legacySave(2, 1))
  old.records[2].stars[1] = true
  const raw = JSON.stringify(old)
  db.setItem(legacyKey, raw)
  const p = new Progress(db)
  assert.equal(p.accessible(2), true)
  assert.equal(p.accessible(3), false)
  assert.equal(p.skin, 1)
  assert.equal(p.unlocked(2), false)
  assert.equal(p.starCount, 7)
  assert.equal(p.collect(2, 1), false)
  assert.equal(p.collect(2, 0), true)
  assert.equal(p.finish(2, 53), true)
  const loaded = new Progress(db)
  assert.ok(loaded.accessible(3))
  assert.equal(loaded.cleared, 3)
  assert.equal(loaded.starCount, 8)
  assert.ok(loaded.unlocked(2))
  assert.equal(db.getItem(legacyKey), raw)
})

test('旧版に後で加えた変更は初回移行済みの新版を置き換えない', () => {
  const db = storage()
  db.setItem(legacyKey, legacySave(1))
  const p = new Progress(db)
  p.configure({ quality: 'low' })
  db.setItem(legacyKey, legacySave(10, 5))
  p.finish(1, 31)
  assert.ok(p.saved)
  const loaded = new Progress(db)
  assert.equal(loaded.settings.quality, 'low')
  assert.equal(loaded.cleared, 2)
  assert.equal(loaded.records[1].best, 31)
  assert.equal(loaded.starCount, 3)
})

test('移行中の別タブ更新や容量不足でも旧版の原文は変更しない', () => {
  const db = storage()
  db.setItem(legacyKey, legacySave(1))
  const p = new Progress(db)
  const raw = legacySave(5, 3)
  db.setItem(legacyKey, raw)
  p.finish(0, 55)
  assert.equal(p.saved, false)
  const q = new Progress(db)
  db.setItem = () => { throw new Error('Quota exceeded') }
  assert.ok(q.finish(5, 55))
  assert.equal(q.saved, false)
  assert.equal(q.cleared, 6)
  assert.equal(db.getItem(key), null)
  assert.equal(db.getItem(legacyKey), raw)
})

test('新版JSONが壊れても旧版から進行を救出し、旧版・新版双方の原文を保護する', () => {
  const db = storage('{broken v2')
  const raw = legacySave(3, 2)
  db.setItem(legacyKey, raw)
  const p = new Progress(db)
  assert.equal(p.skin, 2)
  assert.equal(p.cleared, 3)
  assert.ok(p.finish(3, 54))
  assert.equal(db.getItem(legacyKey), raw)
  assert.equal(db.getItem(backup), '{broken v2')
  assert.equal(new Progress(db).cleared, 4)
})

test('旧版の破損した記録は有効な項目だけ引き継ぎ、破損原文を保つ', () => {
  const db = storage()
  const raw = JSON.stringify({version: 1, records: [{best: 122}, {best: -8, stars: [true, 1]}], skin: 4})
  db.setItem(legacyKey, raw)
  const p = new Progress(db)
  assert.equal(p.cleared, 1)
  assert.equal(p.skin, 0)
  assert.equal(p.starCount, 1)
  assert.equal(p.records[1].legacyBest, null)
  assert.equal(p.finish(1, 55), true)
  assert.equal(db.getItem(legacyKey), raw)
})
