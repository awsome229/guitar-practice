// Looks things up and checks the app with a real browser. Run `node tools/web.mjs` for the commands.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const UG = 'https://tabs.ultimate-guitar.com/tab/';
const [cmd, ...args] = process.argv.slice(2);
const flag = n => { const i = args.indexOf('--' + n); return i < 0 ? null : (args[i + 1] ?? ''); };
const has = n => args.includes('--' + n);
const USAGE = `node tools/web.mjs <command>
  charts "song artist"           Ultimate Guitar versions, most ratings first
  chart <path>                   chords, sections, strum, tabs, shapes of one version (never lyrics)
  videos "song guitar lesson"    YouTube results
  lesson <id> [--from 5:50 --to 7:00]   chapters, embeddable or not, and the lines where the strum is spelled out
  text <url>                     visible text of any page (tempo sites, articles)
  check                          tests every song in the app; run after every change
  shot <out.png> [--light] [--js "go('songs')"]   app at iPhone size; --js runs first, what it returns is printed`;

const launch = () => chromium.launch({ headless: true, channel: 'chromium' }).catch(() => chromium.launch({ headless: true, channel: 'chrome' })); // or an installed Google Chrome
const secs = t => t.split(':').reduce((a, b) => a * 60 + +b, 0);

async function open(b, url, light = true) {
  const p = await b.newPage();
  if (light) await p.route('**/*', r => ['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue());
  const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  if (!r || r.status() >= 400) throw new Error(`${url} answered ${r && r.status()}. Say so and use another source; don't work around a block.`);
  return p;
}

function serve() {
  const type = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/json' };
  const s = http.createServer((q, a) => {
    const f = path.join(ROOT, path.normalize(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'text/plain' }); fs.createReadStream(f).pipe(a);
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s)));
}

async function withApp(b, fn) {
  const s = await serve();
  try {
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: has('light') ? 'light' : 'dark', serviceWorkers: 'block' });
    const p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(String(e)));
    await p.goto(`http://127.0.0.1:${s.address().port}/`, { waitUntil: 'load' });
    await p.evaluate(() => { prof = cleanProf({ name: 'Test', lv: 1, sty: ['indie'], goal: SONGS[0].n }); saveProf(); go('home'); });
    const out = await fn(p);
    if (errors.length) { console.error('Page errors:', errors); process.exitCode = 1; }
    return out;
  } finally { s.close(); s.closeAllConnections(); }
}

const commands = {
  async charts(b) {
    const p = await open(b, 'https://www.ultimate-guitar.com/search.php?search_type=title&value=' + encodeURIComponent(args[0]));
    await p.waitForFunction(() => window.UGAPP?.store?.page?.data);
    const rows = await p.evaluate(() => (UGAPP.store.page.data.results || []).filter(x => x.tab_url && /\/tab\//.test(x.tab_url) && x.type !== 'Official')
      .sort((a, c) => (c.votes || 0) - (a.votes || 0)).slice(0, 25)
      .map(x => `${x.type} v${x.version}  ${(x.rating || 0).toFixed(2)} (${x.votes || 0})  ${x.song_name} - ${x.artist_name}  ${x.tab_url.replace(/^.*\/tab\//, '')}`));
    console.log(rows.join('\n') || 'Nothing found.');
  },

  async chart(b) {
    const p = await open(b, args[0].startsWith('http') ? args[0] : UG + args[0]);
    await p.waitForFunction(() => window.UGAPP?.store?.page?.data?.tab_view?.wiki_tab);
    console.log(JSON.stringify(await p.evaluate(() => {
      const { tab_view: tv, tab: t } = UGAPP.store.page.data;
      // Ultimate Guitar's strum codes -> the app's letters
      const S = { 1: 'D', 101: 'U', 202: '-', 203: '-', 201: 'x', 2: 'x', 102: 'z', 3: 'A', 103: 'B' };
      const isTab = l => /^\s*[eBGDAEbgda]\s*[|:]?[-\d\w/\\~()^.|*]*-{2,}/.test(l);
      const parts = [], tabs = [], notes = []; let cur, tb;
      for (const l of (tv.wiki_tab.content || '').replace(/\r|\[\/?tab\]/g, '').split('\n')) {
        if (isTab(l)) {
          if (!tb) { tabs.push(tb = []); (cur ||= (parts.push({ n: 'Start', r: [] }), parts.at(-1))).r.push('TAB' + (tabs.length - 1)); }
          tb.push(l.replace(/\[\/?ch\]/g, '').trimEnd()); continue;
        }
        tb = null;
        const h = l.match(/^\s*\[([A-Za-z][^\]]{0,30})\]\s*$/);
        if (h && !/\[ch\]/.test(l)) { parts.push(cur = { n: h[1], r: [] }); continue; }
        const ch = s => [...s.matchAll(/\[ch\]([^[]*)\[\/ch\]/g)].map(m => m[1]).join(' ');
        if (/\[ch\]/.test(l)) {
          const bare = l.replace(/\[ch\][^[]*\[\/ch\]/g, '');
          const row = bare.includes('|') ? '|' + l.split('|').map(ch).filter(Boolean).join('|') + '|' : ch(l);
          const x = bare.match(/\bx\s?(\d)\b/i);
          (cur ||= (parts.push({ n: 'Start', r: [] }), parts.at(-1))).r.push(row + (x ? ` (x${x[1]})` : ''));
        } else if (/^\W*(tuning|capo|bpm|tempo|tune|strum)\b/i.test(l)) notes.push(l.trim().slice(0, 90)); // a lyric line is dropped, never printed
      }
      const shapes = {};
      for (const [k, v] of Object.entries(tv.applicature || {})) if (v?.[0]) shapes[k] = { // low E to high e, as the app's CH wants them
        f: v[0].frets.slice().reverse(), n: v[0].fingers.slice().reverse(), barre: (v[0].listCapos || []).map(c => [c.fret, 5 - c.lastString, 5 - c.startString]) };
      const m = tv.meta || {};
      return { song: t.song_name, artist: t.artist_name, src: [t.version, t.votes], rating: +(+t.rating).toFixed(2), capo: m.capo || 0, key: m.tonality, tuning: m.tuning?.value, notes,
        strum: (tv.strummings || []).map(s => ({ n: s.part, bpm: s.bpm, b: s.is_triplet ? 3 : s.denuminator / 4, p: s.measures.map(x => S[x.measure] || `[${x.measure}]`).join('') })),
        parts: parts.map(x => x.n + ': ' + x.r.join(' / ')), tabs: tabs.map(x => x.join('\n')), shapes };
    }), null, 1));
  },

  async videos(b) {
    const p = await open(b, 'https://www.youtube.com/results?search_query=' + encodeURIComponent(args[0]));
    await p.waitForSelector('a[href*="/watch?v="]', { timeout: 20000 }); await p.waitForTimeout(1500);
    console.log((await p.evaluate(() => {
      const o = {};
      document.querySelectorAll('a[href*="/watch?v="]').forEach(a => {
        const id = a.href.match(/v=([\w-]{11})/)?.[1], t = (a.getAttribute('aria-label') || a.title || a.innerText).replace(/\s+/g, ' ').trim();
        if (id && t.length > (o[id]?.length || 7)) o[id] = t.slice(0, 160);
      });
      return Object.entries(o).slice(0, 15).map(x => x.join('  '));
    })).join('\n'));
  },

  async lesson(b) {
    const p = await open(b, 'https://www.youtube.com/watch?v=' + args[0]);
    await p.waitForFunction(() => window.ytInitialPlayerResponse?.videoDetails);
    const d = await p.evaluate(() => { const r = ytInitialPlayerResponse, v = r.videoDetails; return { title: v.title, channel: v.author, views: v.viewCount, seconds: v.lengthSeconds, canEmbed: !!r.playabilityStatus?.playableInEmbed, chapters: (v.shortDescription || '').split('\n').filter(l => /\d:\d\d/.test(l)).slice(0, 25) }; });
    console.log(JSON.stringify(d, null, 1));
    await p.waitForTimeout(2500);
    await p.locator('#description-inline-expander #expand').first().click({ timeout: 8000 }).catch(() => {});
    const btn = p.locator('button', { hasText: /show transcript/i }).first();
    if (!await btn.click({ timeout: 8000 }).then(() => true, () => false)) return console.log('No transcript: this lesson\'s strum can\'t be confirmed.');
    const seg = 'ytd-transcript-segment-renderer,transcript-segment-view-model';
    if (!await p.waitForSelector(seg, { timeout: 15000 }).then(() => true, () => false)) return console.log('Transcript did not load: this lesson\'s strum can\'t be confirmed.');
    const lines = (await p.$$eval(seg, e => e.map(x => x.innerText.trim().split('\n').map(s => s.trim()).filter(Boolean)))).map(x => [x[0], x.at(-1)]);
    const from = flag('from'), to = flag('to');
    const pick = from ? lines.filter(x => secs(x[0]) >= secs(from) && secs(x[0]) <= (to ? secs(to) : 1e9))
      : lines.filter(x => (x[1].match(/\b(down|up|miss|mute|chuck)s?\b/gi) || []).length > 1 || /strum/i.test(x[1]));
    console.log(pick.map(x => `${x[0]} (${secs(x[0])}s)  ${x[1]}`).join('\n') || 'The teacher never spells the strum out.');
  },

  async text(b) {
    const p = await open(b, args[0]); await p.waitForTimeout(2500);
    console.log((await p.evaluate(() => document.body.innerText)).replace(/\n{3,}/g, '\n\n').slice(0, 5000));
  },

  async check(b) {
    const r = await withApp(b, p => p.evaluate(() => {
      const bad = [], seen = {};
      SONGS.forEach((s, i) => {
        const no = m => bad.push(`${s.n}: ${m}`);
        (s.parts || '').split('\n').forEach(l => l.slice(l.indexOf(': ') + 2).replace(/\|/g, ' ').split(/ \/ | /).forEach(c => {
          if (/^TAB\d*$/.test(c)) { if (!s.tabs?.[+c.slice(3)]) no(`${c} has no tab`); }
          else if (c && !(s.sh?.[c] || CH[c])) no(`no diagram for ${c}`);
          else if (c && !s.c.includes(c)) no(`${c} is missing from its chord list`);
        }));
        (s.st || []).forEach(q => {
          if (!okPat(q.p) || q.p.length % q.b) no(`bad strum "${q.p}"`);
          if (q.ch != null) { // chords under the strum: every bar must add up to m beats and land on slots
            const m = q.m || 4;
            if (q.p.length % (m * q.b) && (m * q.b) % q.p.length) no(`strum "${q.n}" neither fills whole ${m}-beat bars nor fits evenly into one`);
            String(q.ch).split('|').forEach(bar => {
              let fx = 0, fr = 0;
              bar.trim().split(/ +/).forEach(x => {
                const k = x.lastIndexOf(':'), c = k > 0 ? x.slice(0, k) : x, n = k > 0 ? +x.slice(k + 1) : 0;
                if (k > 0 && !(n > 0)) no(`bad beats in "${x}"`);
                if (!(s.sh?.[c] || CH[c])) no(`no diagram for ${c}`); else if (!s.c.includes(c)) no(`${c} is missing from its chord list`);
                if (n) { fx += n; if ((n * q.b) % 1) no(`${x} does not land on a strum slot`); } else fr++;
              });
              if (fr ? fx >= m || ((m - fx) / fr * q.b) % 1 : fx !== m) no(`bar "${bar.trim()}" of "${q.n}" does not fill ${m} beats evenly`);
            });
          }
          if (q.v) { if (!/^[\w-]{11}\?start=\d+$/.test(q.v)) no(`bad lesson "${q.v}"`); const id = q.v.slice(0, 11); if (seen[id] && seen[id] !== s.n) no(`lesson also used by ${seen[id]}`); seen[id] = s.n; }
        });
        if (SONGS.findIndex(x => x.n === s.n) !== i) no('is in the list twice');
        if (!SG[s.n] && !s.u) no('has no styles in SG');
        if (!s.u && !KEYS[nMajor(s.key || '')]) no(`key "${s.key}" is missing or not in KEYS`);
        else if (/undefined/.test(nashStep(s))) no('its Nashville numbers do not work out');
        try { songHTML(s, i); stepBody({ k: 'song', id: s.n }); prof.goal = s.n; [10, 20, 30].forEach(plan); } catch (e) { no(e.message); }
      });
      Object.keys(VIEWS).filter(v => !['sess', 'done'].includes(v)).forEach(v => { try { go(v); } catch (e) { bad.push(`screen ${v}: ${e.message}`); } });
      go('songs'); openSong(1); if (document.querySelector('#song').hidden || document.querySelector('#song-n').textContent !== SONGS[1].n) bad.push('Tapping a song does not open it');
      go('home'); if (!document.querySelector('#song').hidden) bad.push('An open song stays over other tabs');
      TUN.forEach((t, i) => { // every string of every tuning, 20 cents flat, must be heard as itself (a plucked-string-like wave through the real pitch code)
        tnSet(i); if (TS.length !== 6 || TS.some(s => !(s.f > 60 && s.f < 400))) bad.push(`tuning ${t[0]} has a bad note`);
        TS.forEach((s, k) => { const f = s.f * 2 ** (-20 / 1200), x = Float32Array.from({ length: 4096 }, (_, n) => [1, .8, .5, .3].reduce((a, v, h) => a + v * Math.sin(2 * Math.PI * f * (h + 1) * n / 48000), 0) / 5);
          const c = 1200 * Math.log2(yin(x, 48000, TS[0].f * .84) / s.f); if (Math.abs(c + 20) > 3) bad.push(`tuner hears ${s.n}${s.o} in ${t[0]} ${c.toFixed(1)} cents off instead of -20`); });
      });
      tnSet(0); tool = 'tuner'; go('tools'); const msg = () => document.querySelector('#tn-msg').textContent, on = () => document.querySelector('#tn-n button.cur')?.getAttribute('aria-label');
      tnShow(107.5, true); if (msg() !== 'Tune up' || on() !== 'String 5, A2') bad.push('Tuner does not say to tune a flat A up');
      tnShow(112, true); if (msg() !== 'Tune down') bad.push('Tuner does not say to tune a sharp A down');
      document.querySelector('#tn-tu').click(); document.querySelector('[data-tu="3"]').click(); tnShow(73.42, true);
      if (msg() !== 'In tune' || on() !== 'String 6, D2' || sg('gp_tun') !== 'Drop D') bad.push('Changing to Drop D does not retune the low string');
      ['1', '0'].forEach(h => [true, false].forEach(l => { lefty = l; go('tools'); document.querySelector(`[data-hd="${h}"]`).click(); tnShow(82.41, true);
        if (new Set([...document.querySelectorAll('#tn-n button')].map(b => b.dataset.ts)).size !== 6 || document.querySelectorAll('.tn-s').length !== 6 || on() !== 'String 6, D2') bad.push(`Headstock ${h} (left-handed: ${l}) is missing a string`); }));
      tnSet(0); { // the tuner follows plucks and ignores the room: 12 kHz sound, one reading every 60 ms, as in tunerTick
        const SR = 12000, tone = (f, amp, from, to, decay) => { let ph = 0; return n => { const t = n / SR; if (t < from || t > to) return 0; ph += 2 * Math.PI * (typeof f === 'function' ? f(t) : f) / SR; return amp * Math.exp(-(t - from) * decay) * (Math.sin(ph) + .5 * Math.sin(2 * ph) + .3 * Math.sin(3 * ph)); }; };
        const hear = (secs, ...src) => { const x = new Float32Array(secs * SR).map((_, n) => src.reduce((a, g) => a + g(n), 0) + .0003 * Math.sin(n * n)), T = { hist: [], alt: [], floor: 1, low: 0, last: -1e9 }, out = []; for (let i = 1024; i < x.length; i += 720) out.push(tnHear(T, x.subarray(i - 1024, i), SR, i / 12)); return out; };
        const is = (v, f) => v && Math.abs(cents(v, f)) < 10, voice = t => 140 + 35 * Math.sin(t * 5) + 12 * Math.sin(t * 13), at = t => Math.round((t * SR - 1024) / 720);
        if (hear(6, tone(voice, .05, .5, 6, 0)).filter(Boolean).length > 3) bad.push('Tuner reacts to a talking voice');
        const a = hear(5, tone(110, .1, 1, 5, 1), tone(voice, .012, 0, 5, 0)); if (!a[at(1.6)] || a.some(v => v && Math.abs(cents(v, 110)) > 40)) bad.push('Talking pulls the tuner off a ringing string');
        const b = hear(4, tone(110, .1, 1, 4, 1), tone(196, .03, 2.5, 2.7, 0)); if (b.some(v => v && !is(v, 110))) bad.push('A short noise makes the tuner jump');
        const c = hear(4, tone(110, .1, 1, 2.5, 1), tone(146.83, .1, 2.5, 4, 1)); if (!is(c[at(2)], 110) || !is(c[at(3.1)], 146.83)) bad.push('Tuner is slow to follow a new string');
        const d = hear(40, tone(120, .02, 1, 40, 0)); if (d.at(-1)) bad.push('A steady hum holds the tuner forever');
      }
      go('build'); ['clear', '0|0', '1|3', '2|2', '4|1'].forEach(k => document.querySelector(`[data-cb="${k}"]`).click()); if (document.querySelector('.cbr b').textContent !== 'C') bad.push('Chord builder does not recognise a C');
      document.querySelector('[data-cb="4|2"]').click(); document.querySelector('[data-cb="=C"]')?.click(); if (document.querySelector('.cbr b').textContent !== 'C') bad.push('Chord builder does not offer C for a C with one finger off');
      const cbDo = (...k) => { k.forEach(x => document.querySelector(`[data-cb="${x}"]`).click()); return document.querySelector('.cbr b').textContent + document.querySelectorAll('.cbb .ba').length; };
      if ([cbDo('clear', 'b|1', '1|3', '2|3', '3|2'), cbDo('3|2'), cbDo('b|3'), cbDo('b|3'), cbDo('clear', 'b|2', '0|0', '0|0', '1|0', '5|0')].join() !== 'F6,Fm6,Gm116,Em110,A3') bad.push('Chord builder gets barres wrong');
      if (['G D/F# Em7 Cadd9 F Cm'.split(' ').map(c => nNum(c, 'G')).join(' '), nChord('♭7', 'C'), nChord('4', 'D'), nMajor('Em')].join() !== '1 5 6m 4 ♭7 4m,Bb,G,G') bad.push('Nashville numbers come out wrong');
      if ((pgHTML(chSlots('G|G|C D', 4, 2), 2, 8).match(/ chg/g) || []).length !== 3) bad.push('Progression map marks the wrong chord changes');
      return { bad, order: SONGS.slice().sort((a, c) => songDiff(a) - songDiff(c)).map(s => `${diffName(songDiff(s)).padEnd(7)}${String(songDiff(s)).padEnd(6)}${s.n}${(s.st || []).some(q => q.v) ? '' : '   (no lesson)'}`) };
    }));
    console.log(r.order.join('\n') + '\n');
    if (r.bad.length) { console.error('PROBLEMS\n' + r.bad.join('\n')); process.exitCode = 1; } else console.log(`All ${r.order.length} songs and every screen pass.`);
  },

  async shot(b) {
    const out = path.resolve(args[0]), js = flag('js');
    await withApp(b, async p => {
      if (js) { const v = await p.evaluate(`(async()=>{${/\breturn\b/.test(js) ? js : js + ';'}})()`); if (v !== undefined) console.log(JSON.stringify(v, null, 1)); }
      await p.waitForTimeout(1200); fs.mkdirSync(path.dirname(out), { recursive: true }); await p.screenshot({ path: out });
    });
    console.log('Saved ' + out);
  },
};

if (!commands[cmd] || (!['check'].includes(cmd) && !args[0])) { console.log(USAGE); process.exit(cmd ? 1 : 0); }
const browser = await launch();
try { await commands[cmd](browser); } catch (e) { console.error(String(e.message || e)); process.exitCode = 1; } finally { await browser.close(); }
