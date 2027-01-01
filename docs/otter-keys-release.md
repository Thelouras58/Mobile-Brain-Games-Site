# Otter Keys web MVP

The indexable landing page is /games/otter-keys/. It links to the standalone noindex player at /play/otter-keys/. The homepage and games directory link to the landing page. Jekyll generates its self-canonical URL, social tags, WebApplication description and sitemap entry. The English page has a Greek play instruction and the player has Greek labels. There is no separate Greek landing page or hreflang pair.

## Keyword research

English-language public web search snapshot on 1 January 2027 UTC. Queries were sampled through web search without location pinning. These are examples surfaced for the English-language market, not Google position or volume estimates.

| Query | Representative results | Implication |
| --- | --- | --- |
| piano games for beginners online | [Pianu](https://www.playpianu.com/) and its beginner tutorials | Broad intent mixes games, lessons and familiar songs. Specify free beginner keyboard practice in the title and introduction. |
| online piano learning game beginner free | [PianoKite](https://pianokite.com/lessons/), [Doli Piano](https://dolipiano.com/), [Learn Piano Easy](https://learn-piano-easy.app/) | Strong course and song competition. Avoid promises about reading sheet music, repertoire or a complete course. |
| learn piano notes game online | [Okyla Note Rain](https://okylalabs.com/en/play/), [Fifths](https://fifths.io/tools/piano-notes/), [Acorda’t](https://www.acordat.cat/en/games/piano-notes), [EveryGoodNote](https://everygoodnote.com/) | Direct match for keyboard landmarks, but many search results teach staff reading. Use concrete keys, ear matching and rhythm in copy to set expectations. |
| παιχνίδι πιάνου για αρχάριους νότες | [Partitoura lessons](https://www.partitoura.gr/mathima-pianou-1.html) | Greek demand and competition remain too lightly sampled for a separate localized landing page. |

Primary cluster is **online piano game for beginners**. Supporting phrases are **learn piano notes game**, **piano rhythm game** and **beginner ear training**. The title and H1 target the broader play intent, and the body explains what learners can actually do. Revisit the cluster after the page accumulates enough impressions. No volume, ranking or organic traffic is guaranteed.

### Additional query check

Resampled four phrases on 1 January 2027 UTC through the public web search index, in English without a fixed location. The primary phrase still fits the whole game. The other phrases fit specific exercises.

- **Piano game for beginners** surfaced [Ultimidi](https://www.ultimidi.com/), which offers a much larger course and MIDI support. Otter Keys has a narrower promise: start with one key and work through ear, memory and beat exercises in the browser.
- **Piano memory game** surfaced [Foony Piano Memory](https://freegames.gg/game/piano-memory) and [PalPie Piano Memory](https://palpie.com/piano-memory), both focused on recalling a growing sequence. Use “play a short tune from memory” to describe Tune and the later trips, where the recall task follows a guided example.
- **Listen and repeat piano notes** surfaced [pitchd.](https://pitchd.net/) and [PianoKitty](https://pianokitty.com/features/listen-repeat), which specialize in recalling melodies. Echo asks the player to match one pitch, while Tune asks them to copy and recall a phrase.
- **Piano rhythm game for beginners** surfaced [ButtonBass Piano Drop](https://www.buttonbass.com/PianoDrop.html), which uses falling notes and song timing. Describe the Otter Keys exercises as keeping a steady beat and leaving a silent beat at a self-selected pace.

## Measurement and maintenance

Use the landing URL as the Search Console page filter after indexing. Review impressions, clicks, CTR and query mix after 28 days and by market when data is sufficient. Monitor indexing and the sitemap separately from ranking. There are no tags on the Otter Keys landing or player. Evaluate coarse, consent-reviewed gameplay totals separately only if more data is needed. Avoid player identifiers, full note sequences, advertising and child profiling.

The player was built from Otter Keys with Flutter and dart2js using the /play/otter-keys/ base href, locked packages and local CanvasKit resources. Retain the Chromium and general CanvasKit variants and the webparagraph fallback. Exclude source maps, symbol debug files, unused renderer artifacts and the deprecated Flutter service worker. The site wrapper suppresses indexing of the player. Local browser saves are isolated under the otter_keys. prefix. Run bundle exec rake test and start a local server to check the homepage, landing CTA and player before a future release.

Use a fresh cache for deployment smoke tests. Confirm HTTP 200 for the landing, player, JavaScript, local Wasm, both screenshots and sitemap. Check that builds stop pulling old assets and that a player can still save and load progress.

## Beginner polish review · 2 January 2027

| Public evidence | Otter Keys decision |
| --- | --- |
| [Kids Piano](https://play.google.com/store/apps/details?id=com.sonlam.kidspiano) describes a child-friendly keyboard, play-along material and progression from simple to advanced. | Keep one familiar keyboard and use a temporary cue for C–E. Fade it for recall. |
| [Ultimidi](https://www.ultimidi.com/) shows a highlighted first note, beat feedback and replay of tricky material. | Make C visibly pulse in the existing beat demonstration, including when muted. The written count and explicit rest remain. |
| [PianoKite](https://pianokite.com/lessons/) describes one skill at a time and practice with forgiving retries. | Add an Encore with two short original C–G contours. Learners watch, copy with cues and then repeat independently. Encore opens after three River trips, including for existing players who already reached that milestone. |

In production, the next key after the first C and the piano during a muted beat example were both visually neutral. In staging, a sampled point on the target key changed from near-white to gold in both cases. The note names, written prompts, focus outline and existing retry behavior remain available. Staged Chrome verified the launch and all eight visible keys at 320×568, 390×740, 568×195 and 1280×800. Local progress uses the same web storage prefix, with a separate completion count for Encore. Original synthesized audio and the public catalogue icon and ordering are unchanged.

The test pass included the desktop journey from C through the third River and Encore unlock, the mobile-size journey through the first River, and both new tunes from an existing three-pearl save on desktop and mobile-size Chrome. In the first-touch browser trace, the first oscillator was scheduled about 3 ms after input. This is a browser scheduling sample. Physical speaker onset and spoken screen-reader output remain unverified. Both notes of a C/E overlap registered in the browser analyser and mute disconnected the audio bus. No new analytics, remote resources or accounts are required.
