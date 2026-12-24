# Shaders while loading, 24 December

## What Safari does (read in WebKit's source, versions 16.4 to 26; not measured on a phone)
| Step | Where | Does the page wait? |
|---|---|---|
| `compileShader`, `linkProgram`, draws, uploads | sent to the graphics process | no |
| any question: linked? finished? where is this uniform? (up to 26.3 one trip for each uniform and attribute), `readPixels`, `checkFramebufferStatus`, `fenceSync` | graphics process | yes, and for all that was sent before |
| Metal library of a program | at the link; from Safari 17 on several at a time | only if asked |
| the chip's own code (pipeline) | at the first draw, one after the other, for each layout of points, blend mode and picture format | only if asked afterwards |

- `KHR_parallel_shader_compile` is there in all of them. WebKit bug 251514 (a link blocks) is still open, but the code since Safari 17 compiles the libraries in tasks of their own.
- Since Safari 17 the graphics process keeps the chip's code for 64 to 96 programs only; at the 97th it forgets the 32 not used for longest. The game had 130 kinds of draw while loading.
- Another game that sent all links at once and asked only for COMPLETION_STATUS reports 1.9 s to 0.75 s in Safari on a Mac: https://github.com/zhyuka/derekzhou.com/pull/59 (no iPhone figure there either).
- Not read: https://github.com/Mira190/blue-hour/issues/27 (an iPhone case with 22 s of compiling, by its title); the fetch service was at its limit.

## What was done
- `shaders.json`: finished texts of all programs, 48 KB gzip. Sent off when the engine stands; then each is drawn with once, a triangle without size into a hidden picture of the same format.
- 119 programs, 19 of them with exactly the same two texts as another: made once. Four sizes of window bay were four programs, now a uniform; both cabin screens share one.
- Uniform names come from the file: about 1 500 questions instead of 16 000.
- A file that no longer fits the code is left out by the build (`scripts/mark.mjs`); `npm test` fails then.

## The long task of 1.1 s
Not the engine's start. It is the page asking whether a program is linked while the software chip still blurs the sky (`prefilterSamples`, 1.8 s in one run). A real graphics chip does that quickly; with the programs begun early nobody asks at that moment.

## Thrown away
- Drawing the early triangles on the canvas itself: Safari then waits for the chip at every screen refresh.
- Fences to learn when a draw is done: a question that waits, in Safari. There the clock decides.
- Joining the wall kinds (brick, painted, concrete): that would put a branch into every pixel.
- Making shadow programs equal by cutting out unused lines: two fewer at most.
