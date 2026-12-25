const KEY = 'marble-adventure-3d.save.v2'
const LEGACY_KEY = 'marble-adventure-3d.save.v1'
const STAGES = 10
const defaults = { music: 0.32, sfx: 0.65, muted: false, sensitivity: 1, quality: 'auto' }

export const skins = [
  { name: 'スカイブルー', requirement: '最初から', base: '#1265ed', stripe: '#ffffff', accent: '#ffbf22' },
  { name: 'さくらソーダ', requirement: 'スター 3個', base: '#fa427a', stripe: '#fff3ee', accent: '#61f2ed' },
  { name: 'ミントリーフ', requirement: '3ステージクリア', base: '#00ad89', stripe: '#deff73', accent: '#ecfff9' },
  { name: '星空グレープ', requirement: 'スター 12個', base: '#783ee6', stripe: '#ff9bd6', accent: '#f4ecff' },
  { name: '黒曜の王冠', requirement: '全ステージクリア', base: '#202340', stripe: '#ffbd27', accent: '#fff6bd' },
  { name: 'サンライズ', requirement: 'スター 30個', base: '#ffac12', stripe: '#fffceb', accent: '#ef3b23' },
]

const isTime = t => Number.isFinite(t) && t > 0
const cleared = record => record.best !== null || record.legacyBest !== null
const inRange = (i, length) => Number.isInteger(i) && i >= 0 && i < length

export function medal(seconds, [gold, silver]) {
  if (!isTime(seconds)) return null
  return seconds <= gold ? 'gold' : seconds <= silver ? 'silver' : 'bronze'
}

function settingsFrom(patch, previous = defaults) {
  const next = { ...previous }
  for (const [key, min, max] of [['music', 0, 1], ['sfx', 0, 1], ['sensitivity', 0.4, 2]]) {
    const value = patch?.[key]
    if (Number.isFinite(value)) next[key] = Math.max(min, Math.min(max, value))
  }
  if (typeof patch?.muted === 'boolean') next.muted = patch.muted
  if (['auto', 'high', 'low'].includes(patch?.quality)) next.quality = patch.quality
  return next
}

function browserStorage() {
  try { return globalThis.localStorage } catch { return null }
}

function parse(raw) {
  try { return JSON.parse(raw) } catch { return null }
}

export class Progress {
  #storage
  #original
  #legacySource
  #needsBackup = false
  records = Array.from({ length: STAGES }, () => ({ best: null, legacyBest: null, stars: [false, false, false] }))
  settings = { ...defaults }
  skin = 0
  saved = false

  constructor(storage = browserStorage()) {
    if (!storage) return
    try { this.#original = storage.getItem(KEY) } catch { return }
    const data = parse(this.#original)
    // 読み取れない版は上書きせず、このセッション中だけ遊べるようにする。
    if (data?.version != null && data.version !== 2) return
    this.#storage = storage
    this.saved = true

    this.records.forEach((record, i) => {
      const source = data?.records?.[i]
      if (isTime(source?.best)) record.best = source.best
      if (isTime(source?.legacyBest)) record.legacyBest = source.legacyBest
      if (Array.isArray(source?.stars)) record.stars = record.stars.map((_, j) => source.stars[j] === true)
    })
    this.settings = settingsFrom(data?.settings)
    if (this.unlocked(data?.skin)) this.skin = data.skin
    if (this.#snapshot() === this.#original) return

    // 初回移行、または破損した新データの救出。旧版の保存先には書き込まない。
    this.#needsBackup = this.#original !== null
    try { this.#legacySource = storage.getItem(LEGACY_KEY) } catch {
      this.#storage = null
      this.saved = false
      return
    }
    const legacy = parse(this.#legacySource)
    if (!legacy || (legacy.version != null && legacy.version !== 1)) return
    this.records.forEach((record, i) => {
      const source = legacy.records?.[i]
      if (isTime(source?.best)) record.legacyBest ??= source.best
      if (Array.isArray(source?.stars)) record.stars = record.stars.map((star, j) => star || source.stars[j] === true)
    })
    this.settings = settingsFrom(data?.settings, settingsFrom(legacy.settings))
    const skin = this.unlocked(data?.skin) ? data.skin : legacy.skin
    if (this.unlocked(skin)) this.skin = skin
  }

  get cleared() { return this.records.filter(cleared).length }
  get starCount() { return this.records.reduce((n, record) => n + record.stars.filter(Boolean).length, 0) }

  accessible(i) {
    return inRange(i, STAGES) && (i === 0 || cleared(this.records[i - 1]))
  }

  unlocked(i) {
    switch (i) {
      case 0: return true
      case 1: return this.starCount >= 3
      case 2: return this.cleared >= 3
      case 3: return this.starCount >= 12
      case 4: return this.cleared === STAGES
      case 5: return this.starCount === STAGES * 3
      default: return false
    }
  }

  collect(i, j) {
    if (!this.accessible(i) || !inRange(j, 3) || this.records[i].stars[j]) return false
    this.records[i].stars[j] = true
    this.#save()
    return true
  }

  finish(i, seconds) {
    if (!this.accessible(i) || !isTime(seconds)) return false
    const record = this.records[i]
    if (record.best !== null && seconds >= record.best) return false
    record.best = seconds
    this.#save()
    return true
  }

  configure(patch) {
    this.settings = settingsFrom(patch, this.settings)
    this.#save()
  }

  equip(i) {
    if (!this.unlocked(i)) return false
    this.skin = i
    this.#save()
    return true
  }

  #snapshot() {
    return JSON.stringify({ version: 2, records: this.records, settings: this.settings, skin: this.skin })
  }

  #save() {
    this.saved = false
    if (!this.#storage) return
    try {
      // 他のタブで更新された記録や破損前の原文を無断で消さない。
      if (this.#storage.getItem(KEY) !== this.#original) return
      if (this.#legacySource !== undefined && this.#storage.getItem(LEGACY_KEY) !== this.#legacySource) return
      if (this.#needsBackup) {
        const recoveryKey = KEY + '.recovery'
        const previous = this.#storage.getItem(recoveryKey)
        if (previous === null) this.#storage.setItem(recoveryKey, this.#original)
        else if (previous !== this.#original) return
        this.#needsBackup = false
      }
      const next = this.#snapshot()
      this.#storage.setItem(KEY, next)
      this.#original = next
      this.#legacySource = undefined
      this.saved = true
    } catch {
      // 容量不足・アクセス拒否時もメモリ上の記録は保持し、次の変更時に再試行する。
    }
  }
}
