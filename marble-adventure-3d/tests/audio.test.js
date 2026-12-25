import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GameAudio } from '../src/audio.js';

test('Web Audio がなくても全操作を続けられる', () => {
  const audio = new GameAudio();
  audio.unlock();
  audio.configure({ music: -1, sfx: 2, muted: false });
  audio.scene(9);
  audio.roll(9, true, 'ice');
  audio.play('goal');
  audio.suspend(true);
  audio.pause(true);
  assert.equal(audio.music, 0);
  assert.equal(audio.sfx, 1);
  assert.equal(audio.timer, undefined);
});

test('再生拒否を処理し、次の操作で再試行できる', async () => {
  const audio = new GameAudio();
  let attempts = 0;
  audio.ctx = {
    state: 'suspended',
    async resume() { attempts++; throw new Error('blocked'); }
  };
  audio.unlock();
  audio.unlock();
  await audio.waking;
  audio.unlock();
  await audio.waking;
  assert.equal(attempts, 2);
});

test('音楽は32小節で循環し、長時間停止後に古い音をまとめて鳴らさない', () => {
  const audio = new GameAudio();
  const calls = [];
  audio.ctx = { currentTime: 3600 };
  audio.next = 0;
  audio.step = 255;
  audio.beat = (step, t) => calls.push([step, t]);
  audio.schedule();
  assert.equal(audio.step, 0);
  assert.deepEqual(calls, [[255, 3600.02]]);
});

// Windows: $env:AUDIO_BROWSER='chrome'; node --test tests/audio.test.js
if (process.env.AUDIO_BROWSER) {
  test('実ブラウザの OfflineAudioContext で全曲と効果音を合成', async t => {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ channel: process.env.AUDIO_BROWSER });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const source = await readFile(new URL('../src/audio.js', import.meta.url));
    const stats = await page.evaluate(async url => {
      const { GameAudio } = await import(url);
      const rate = 24000;
      const results = [];
      async function render(index, sound) {
        const audio = new GameAudio();
        audio.scene(index);
        audio.configure({ music: sound ? 0 : 1, sfx: 1 });
        const seconds = sound ? 2 : Math.ceil(audio.interval * 256);
        const ctx = new OfflineAudioContext(1, rate * seconds, rate);
        // Offline rendering starts later, after all sources have been queued.
        Object.defineProperty(ctx, 'state', { value: 'running' });
        window.AudioContext = function () { return ctx; };
        audio.unlock();
        ctx.onstatechange = null;
        clearInterval(audio.timer);
        if (sound === 'roll') audio.roll(12, true, 'ice');
        else if (sound) audio.play(sound);
        else {
          for (let i = audio.step; i <= 256; i++) {
            audio.beat(i % 256, .05 + i * audio.interval);
          }
        }
        const samples = (await ctx.startRendering()).getChannelData(0);
        let peak = 0;
        let minimumRms = Infinity;
        for (let s = 0; s < seconds; s++) {
          let power = 0;
          for (let i = s * rate; i < (s + 1) * rate; i++) {
            peak = Math.max(peak, Math.abs(samples[i]));
            power += samples[i] ** 2;
          }
          minimumRms = Math.min(minimumRms, Math.sqrt(power / rate));
        }
        results.push({ name: sound ?? index, peak, minimumRms });
      }
      for (let index = -1; index < 10; index++) await render(index);
      for (const sound of ['click', 'start', 'jump', 'land', 'star', 'checkpoint',
        'goal', 'fall', 'boost', 'spring', 'crack', 'break', 'skin', 'retry', 'medal', 'roll']) {
        await render(-1, sound);
      }
      return results;
    }, 'data:text/javascript;base64,' + source.toString('base64'));
    for (const { name, peak, minimumRms } of stats) {
      assert.ok(peak > .01 && peak < .99, name + ' peak=' + peak);
      if (typeof name === 'number') assert.ok(minimumRms > .002, name + ' RMS=' + minimumRms);
    }
    t.diagnostic('Max peak ' + Math.max(...stats.map(r => r.peak)).toFixed(3));
  });
}
