---
name: add-song
description: Add a song to the guitar practice app end to end — research the chart, strum, chord timing, tempo and lesson from real sources, build it into index.html, check it, and publish it live. Use whenever the owner names a song to add ("add Wonderwall", "/add-song Hey There Delilah").
---

# Add a song

The owner only names the song. Take it all the way to live without asking; their answer was "straight to live after research and building". The rules in `CLAUDE.md` (Adding a song, Song fields) apply; this is the order to do them in. Never write chords, strums or timing from memory.

## 0. Start
`git pull --rebase`. Several songs at once: give each song to its own general-purpose subagent for steps 1 to 4, with this file and `CLAUDE.md` as its instructions, and have it return the fields plus sources and doubts. One song: do it yourself.

## 1. Chart
`node tools/web.mjs charts "song artist"`, then `chart` on the free Chords version with the most ratings (about 4.5 and up). Note version and ratings for `src`. If the owner asked for a certain version (capo, easier shapes), find that one.

## 2. Cross-check
Chords, strum, capo and tempo against a lesson or songbpm (`text https://songbpm.com/@artist/song-name`). Where sources disagree, keep the best-supported one and note it for the owner. No strum anywhere: use a starter from `PT` and name it as one.

## 3. Lesson
`videos "song guitar lesson strumming"`, then `lesson <id>` on candidates. It must be for this song, teach this strum (compare the downs and ups), and have `canEmbed: true`. Start `v` where the strum is taught. None fits: leave `v` out.

## 4. Chord timing
For every strum, `ch`: the chord loop it is played over. Bars split by `|`, chords by spaces; `Am:3` lasts 3 beats, a bare chord shares what is left of the bar. `m` only if not 4 beats a bar. Sources: bar lines in the chart, the lesson's counting, the chart's own notes. If no source settles it, leave `ch` out and tell the owner.

## 5. Build
Add to `SONGS` before the 12-bar blues entry, its styles to `SG`, new shapes to `CH`, easier stand-ins to `EZ`. New strums go at the end of `st` (saved edits are stored by position).

## 6. Check and look
`node tools/web.mjs check` must pass; see where it lands in difficulty and set `df` if it's silly. Then `shot shots/<song>.png` with the song open and look at the picture.

## 7. Publish and report
`tools/publish.sh "Add <song>"`. Tell the owner: the chart version and its ratings, the lesson, what's uncertain (check by ear), and what wasn't tested.
