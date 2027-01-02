# A phone drive without pictures

## Contract

Use a fresh game page with `?diagnostics=1&ads=7&weather=clear&wet=0`. Include the classic script `diagnostics.js` and call `await window.DriveDiagnostics.run({ onProgress, signal })` once after canvas `c` exists, ideally before loading the game. Both arguments are optional. Progress is plain text. The page must still reach its ordinary automatic start. The sampler waits for READY, SOMA and body.drive. The test query would turn off automatic rendering, the cabin preload and adaptive quality. The ads seed fixes billboards and bypasses Keep’s worker cache, though HTTP caches still count. Keep the screen on and the page visible.

The host must isolate the session before startup, suppress gameplay controls and preference writes (including Pace), skip restoring and saving or deleting soma.place and disable automatic reload on context loss. Keep the original page’s place across the outbound navigation too. Leave via clean navigation after success, failure or cancellation. A teleport changes traffic, physics and camera state that cannot all be put back. The sampler removes listeners and draw instrumentation and releases the pedals. It never stores or transmits anything. Ordinary asset requests and cache behavior belong to the host.

Version 1 resolves with status complete, failed or aborted, a fixed failure code or null, load and scenes. An abort signal yields cancelled. Earlier complete scenes survive interruptions. Missing cabin gives a skipped seat row. A browser process killed by the OS cannot report its own death. Timeout assumptions are 120 s to enter driving and 20 s per scene. They require an event loop that can still run timers.

## Workload and cost

Assumptions for a short run are 1.2 s to settle each cut and 5 s measured per scene, about 25 s total after startup. The route takes the South Park and waterfront views from tests/scenes/perf.jsx and puts the street drive in the northbound lane near the tests/shot.py example in AGENTS.md. Compare chase and seat on the same stretch. South Park includes trees and close buildings. The waterfront stays parked with moving traffic and water. Elsewhere apply 55% gas through input.tg until 9 m/s then coast. Normal traffic, braking for people, fixed physics steps and adaptive quality remain active. Traffic and the simulation time covered can vary. Check maxSpeedMps and the actual quality before comparing runs. The same phone can warm up during the sequence.

- gapMs is the elapsed time between consecutive PlayCanvas frameend events. workMs spans frameupdate to frameend including submission and possible waits. Both use nearest ranks on sorted samples. fps is completed intervals divided by elapsed seconds. over50, over100 and over250 count inclusive, overlapping thresholds in ms, chosen to expose hitches even at 24 Hz. No assumption about physical display refresh or presentation timestamps.
- start and end give drawing buffer width and height in pixels, sample count, Pace ratio, work tier, detail reach multiplier, zero-based rung and targetHz. changes counts observed rung transitions. fenceMs is the game's existing rolling fence estimate or null, including polling delay and queueing. It can predate the scene.
- maxDraws and maxTriangles are per-frame maxima. The counter follows PlayCanvas 2.24.2 WebglGraphicsDevice.draw including instanced triangle lists, native multi-draw and its loop fallback. It counts submitted work before clipping. It excludes raw GL outside the device and other primitive topologies from triangle totals. Review the hook on engine upgrades. Shaders.made counts program creation via the game hook, taken counts prebuilt programs used. latePrograms is the made delta during sampling, including transitions in the overall total. None is a compiler duration.
- load marksMs and driveMs are milliseconds from navigation to the observed stages and first observed drive. Calling late overstates driveMs. resources and transferBytes cover visible resource timing entries at observation, excluding navigation. Zero totals become null. Worker requests, cross-origin restrictions, caching and buffer limits prevent interpreting this as total network use. Only fixed stage names are copied.
- heapBytes is optional Chromium JS heap data. graphicsBytes sums PlayCanvas texture and buffer accounting. Both are snapshots in bytes. Neither measures total process memory, physical GPU residency or the loading peak.

The sampler adds two 1,200-entry Float32 buffers (9,600 bytes total, cap chosen for 240 Hz over five seconds), two clock reads per frame and an extra function call per device draw with a loop over batched commands. No extra draws, readbacks, shader programs or forced sync. The script alone measured 4,488 bytes minified with esbuild, 2,253 bytes gzipped versus zero before inclusion. No listener or draw hook runs until called.

## Sources and verification

[High Resolution Time](https://www.w3.org/TR/hr-time-3/) specifies a monotonic, potentially coarsened clock. [Resource Timing](https://www.w3.org/TR/resource-timing-2/) defines transferSize and privacy restrictions. [HTML visibility](https://html.spec.whatwg.org/multipage/interaction.html#page-visibility) and [WebKit’s power guidance](https://webkit.org/blog/8970/how-web-content-can-affect-power-usage/) explain why a hidden run ends immediately. [Apple’s Low Power Mode guide](https://support.apple.com/en-us/101604) documents 30 s Auto-Lock. WebKit’s [Performance interface](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/Performance.idl) exposes no performance.memory. [WebGL 2](https://registry.khronos.org/webgl/specs/latest/2.0/) and [WEBGL_multi_draw](https://registry.khronos.org/webgl/extensions/WEBGL_multi_draw/) define instance counts and draw lists.

Run `node tests/diagnostics.js` for controlled clock, counters, privacy and interruption tests. These run in Node only. Device validation requires opening the isolated page on the phone.

A smoke run injected the script into a build of 64b47ba in Chromium with SwiftShader at 390 × 700, touch emulation, no packed city. It completed all four scenes. Max draws by scene were 166, 189, 190 and 153. Triangle maxima were 445643, 482941, 457950 and 472934, within the project ceilings of 350 calls and 900000 triangles in those samples. The hook counted 94 programs at entry and zero added. Software rendering produced only 6–7 samples per scene. This checks hook wiring, not phone speed. No physical iPhone, Safari, full host navigation or matched on-device overhead comparison was tested here.

## Sending a report

Under Driving settings tap Run performance test. Keep the page visible while it loads and runs the four scenes. On completion, use Share report or Copy to send the text to chat. Back to drive reloads the prior query and restores the car position when session storage is available. The test does not restore traffic or momentum. The unchecked option sends nothing. Checking Send this test authorizes one completed run to post to the same site. Interrupted runs stay on the phone. The receiver requires the separate personal-site patch. Its daily network code is a keyed hash of the date and network address, separate from the measurement data. Browser sharing needs a fresh user gesture after the drive ends ([Web Share specification, share method](https://www.w3.org/TR/web-share/#share-method)). Where clipboard access is denied the text is selected for manual copy.

The report contains the code and map fingerprint, test outcome and numeric measurements. No screenshots, route history, user agent or page address are included. Stalls over 100 ms count frame gaps of at least that duration. A dropped tab or an OS kill can prevent a report. The phone runs the on-device workload, while build and simulation regression tests run separately in Node.

Run `python3 tests/phone_report.py dist` after building. The test intercepts sharing locally, checks the manual copy fallback and returns from a dry benchmark to a wet drive.

## Finding the test on a phone

The street-name gesture in gauge.js opens the live meter. The benchmark was
at the bottom of Driving settings. Give it a visible FPS report button in the
unused repair space, using the same paused dialog and one-shot consent.
Hide the shortcut when the moving, damage or navigation UI needs the space.
Settings still offers the test. The 88 × 44 CSS pixel target follows the
[W3C enhanced target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html)
of at least 44 × 44. The location and visibility rules are design choices.

The supplied e4eed5f36b8c seat sample had 68 of 83 frame intervals at least
50 ms, none at least 100 ms. Reporting only the latter missed every hitch.
Show the existing 50 ms count and denominator. At a target of 60 Hz that
threshold spans three frame periods. Keep both counts in the shared data.
