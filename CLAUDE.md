# Guitar practice app

A practice app for the owner and a few friends. Everything is in `index.html` (vanilla JS, no build step), served by GitHub Pages at https://awsome229.github.io/guitar-practice/. This repo is public: no secrets, emails or addresses in it.

The app is edited from more than one computer. **Run `git pull --rebase` before starting, and publish when a change is done** so nothing is left on one machine. This file holds the rules for both; when the owner corrects something, update it here.

## Tools
First time on a computer: `cd tools && npm install`, then `npx playwright-core install chromium` if it has no Chromium.

| Command | What it does |
|---|---|
| `node tools/web.mjs charts "song artist"` | Ultimate Guitar versions, most ratings first |
| `node tools/web.mjs chart <path>` | chords, sections, strum, tabs and shapes of one version |
| `node tools/web.mjs videos "song guitar lesson strumming"` | YouTube results |
| `node tools/web.mjs lesson <id> [--from 5:50 --to 7:00]` | whether it can be embedded, its chapters, and where the strum is spelled out |
| `node tools/web.mjs text <url>` | text of any page, e.g. `https://songbpm.com/@artist/song-name` for tempo and key |
| `node tools/web.mjs check` | tests every song and screen |
| `node tools/web.mjs shot <file.png> [--light] --js "go('songs')"` | app at iPhone size; look at the picture after any visible change |
| `tools/publish.sh "message"` | bumps versions, checks, pushes, waits until it's live |

Publishing straight to `main` is the normal way to finish a change here; the owner expects it live without being asked. Put scratch screenshots in `shots/` (ignored by git). On Linux the text comes out wider than on an iPhone, which has Apple's font. If a site refuses, say so and use another source; don't work around the block.

## Adding a song
The owner only has to name it. The `add-song` skill (`/add-song`) runs the whole thing and goes straight to live. Do all of this:
1. **Chart.** `charts`, then `chart` on the free Chords version with the most ratings (about 4.5 and up). Never write chords or a strum from memory: that went wrong before. Don't go around paid (Official/Pro) content. If the owner asks for a certain version (capo, easier shapes), find that one.
2. **Cross-check** chords, strum, capo and tempo with a lesson or a second source. Where they disagree, keep the best-supported one and tell the owner to check it by ear. If no source gives the strum, use a starter and label it as one.
3. **Lesson.** Every strum should get a `v:` video that is a lesson **for that song** and teaches **that strum**. A title proves nothing: use `lesson` and compare the downs and ups. Start it where the strum is taught. `canEmbed` must be true. If there is no such lesson, leave `v` out; never borrow another song's.
4. **Add it** to `SONGS`, before the 12-bar blues entry, plus its styles in `SG`.
5. **Check** with `check` (every song must pass, and see where it lands in difficulty), then `shot` with the song open, then publish.
6. **Tell the owner** what was used and how many ratings it had, what's uncertain, and what wasn't tested.

Never put lyrics in the app. People paste their own into "My lyrics", which stays on their device.

### Song fields
- `n` name, `a` artist, `capo`, `bpm`, `tun` tuning note, `ug` chart path, `src:[version, ratings]`, `c` every chord used, `x` one short playing note.
- `key` the key of the shapes as played, not as they sound with the capo: `G`, or `Em` for minor. `chart` prints the sounding key, so take the capo off it. It drives the Nashville numbers step for the goal song. A key outside C, G, D, A, E and their relative minors needs a row in `KEYS`.
- `pats:[["Start with", i]]` the beginner pattern, an index into `PT`.
- `st:[{n, p, b, v}]` strums. `p` has one letter per slot: `D` down, `U` up, `-` miss, `x`/`z` muted down/up, `A`/`B` accented down/up. `b` is slots per beat: 2 eighths, 3 shuffle, 4 sixteenths. Saved edits are stored by position, so add new strums at the end.
- `ch` on a strum: the chords it is played over, drawn as the progression map (one box per bar, a chord named only where it changes) above the strum, which is shown once and not per bar, and played by the strum player. Bars split by `|`, chords by spaces; `Am:3` lasts 3 beats, a bare chord shares the rest of the bar. Example `Am G|C`. `m` = beats per bar if not 4. From a source, never from memory; `check` makes every bar add up.
- `s:[[name, [chords]]]` short loops for practice sessions.
- `parts` the full chart: `Name: row / row`, joined with `\n`. A row is `|bars|` or the chords of one line. `TAB0` points into `tabs`.
- `tabs` tab text, 6 lines each. Keep the chart's riffs. Double every backslash. Stacked notes get their chord name automatically.
- `sh` shapes for this song only. `df` overrides the difficulty score.
- A new chord goes in `CH`: `f` frets low E to high e (-1 = skip), `n` fingers (`T` = thumb), `b:[fret, from string, to string]` for a barre. `chart` prints these as `f`, `n` and `barre`; give the barred strings finger 1, which it shows as 0.
- An easier stand-in for a hard chord goes in `EZ`, which labels it "Easier Bm" in every song that needs it.

Songs is the tab people use most: it has the raised button in the tab bar, and the goal song sits on top as a big card. Below it is an alphabetical grid of squares, three across on a phone, so there is little scrolling. A square shows the name, artist, progress once there is some, and an accent-colour plus; difficulty is only on the song's page. It grows into the full song page (`openSong()`) and shrinks back. `songDiff()` sets each song's label (Easy up to 21, Medium up to 38, then Hard). If a new song lands somewhere silly, set `df`.

## Look and wording
- Read `DESIGN.md` before any visual work. It describes apple.com, so where it differs from iOS (dark mode, system blue, iOS controls) keep iOS. One accent colour, 44 pt touch targets.
- **No text that explains how the app works.** If something confuses people, fix how it behaves. Text that teaches guitar is welcome.
- Reactions are emoji only. Icons on buttons are drawn SVGs, not emoji. The emoji on practice steps, streaks and greetings are there on purpose.
- Lists are one grouped card with dividers, not a card per row. The Songs grid is the exception; the owner asked for squares.
- Run new UI past the slop-patterns check and a UI review before showing it, if those plugins are installed.

## How learning works
- Learned = rated Smooth on 2 different days. Tempo skills start 20 BPM under target, +5 per Smooth, -5 per Rough, and only count at the target.
- After that, reviews are timed by FSRS 4.5 (`fsrs()`, `FW`): Rough = Again, Getting there = Hard, Smooth = Good. Mastered = 30+ days of stability. Two Roughs drop a stage.
- `GH` holds the last 60 ratings. Success of 85% or more allows 5 skills in progress, under 60% allows 3, otherwise 4. A session that was more than half Rough makes the next one lighter.
- Stuck (14+ days, no Smooth in the last 5 ratings) = 10 BPM slower, at most weekly.
- Left out on purpose: difficulty learned from the group (too few people) and automatic session length (it would override their choice).
- Friends have real progress saved. Never change `SK` fields, skill ids or song names without migrating what people already have.
- The curriculum covers all the fundamentals, not just the songs people ask for.

## Chord builder
On the Learn tab (`build_()`): tap frets to place fingers, tap above the nut for open or not played. Drag across a fret, or tap its number, for a barre (`cbB`; `cbBar()` works out which strings it covers); taking a finger off falls back to the barre. `cbRead()` names the shape from `QB`, which is `QL` plus rarer chords; a new type also needs its full name in `QN`. A shape that isn't a chord offers the three closest from `CH` (`cbNear()`); tapping one puts it on the fretboard. Tab labels use only `QL`, so they don't change.

## Tuner
On the Tools tab (`tuner_()`), modelled on GuitarTuna: a bubble on a trail, a headstock with a button per string, and Auto. Tapping a string plays its note and tunes only that one. In tune = within 5 cents, held for 5 readings. `tnHear()` keeps outside sounds out: 60-1000 Hz only, louder than the room (`T.floor`), 5 steady readings (real talking reaches 3) before a sound counts, and a different string only takes over with a new, louder pluck. Measured on real recordings: talking showed a pitch 98% of the time before, 0% after. Loud music can still get through. It starts listening by itself only where the microphone is already allowed. The headstock is Classic (3 + 3) or Fender (6 in line), saved in `gp_head`; both mirror for left-handed players. A new tuning is one line in `TUN`, thickest string first (`♭`/`♯`, octave last); `check` tests that every string of it is heard right. The choice is saved by name in `gp_tun`, so don't rename tunings.

## Group features
Accounts, feed and riffs use the owner's Supabase project; the tables and access rules are in `supabase-setup.sql`. The key in `index.html` is the public one. The app must keep working without any Claude subscription.

## Still to do (bring up when it fits)
- Tab parts for more songs, e.g. the Brown Eyed Girl and Sweet Home Alabama intros.
- CAGED step 4: the pentatonic box that goes with each shape.
- Lessons for second strums, e.g. the choruses of Riptide and Wonderwall.
