# Charts

`npm run charts` measures the game's own code without a browser, writes the numbers to [data.json](data.json) and draws everything on this page, once for light and once for dark pages. It takes a few minutes and needs only Node.

Three things need a browser or a longer test, so they're recorded by hand in [`scripts/charts/recorded.json`](../../scripts/charts/recorded.json), with the command that measures them again: the cost of a frame, the sound of a passing car, and the size of old builds.

The engine, pulled through its gears. Each bright line is a tone of the exhaust. It climbs with the revs and drops at each shift.

<picture><source media="(prefers-color-scheme: dark)" srcset="engine-spectrogram-dark.svg"><img src="engine-spectrogram-light.svg" width="640" alt="The engine, pulled through its gears"></picture>

The same engine at 4,500 rpm. A flat six fires three times per turn, so 3, 6 and 9 lead. The tones between them are the growl.

<picture><source media="(prefers-color-scheme: dark)" srcset="engine-orders-dark.svg"><img src="engine-orders-light.svg" width="640" alt="The same engine at 4,500 rpm"></picture>

What one rear tire can hold. Grip grows with the slip angle, peaks and falls off slowly. Three times the load gives less than three times the grip.

<picture><source media="(prefers-color-scheme: dark)" srcset="tyre-grip-dark.svg"><img src="tyre-grip-light.svg" width="640" alt="What one rear tire can hold"></picture>

Four minutes of hard driving, one dot every tenth of a second. Braking takes grip away from turning, so the dots stay inside a circle.

<picture><source media="(prefers-color-scheme: dark)" srcset="friction-circle-dark.svg"><img src="friction-circle-light.svg" width="640" alt="Four minutes of hard driving, one dot every tenth of a second"></picture>

A turbo engine and an electric motor in the gearbox. The motor pushes hardest at low revs, before the turbo wakes up.

<picture><source media="(prefers-color-scheme: dark)" srcset="engine-power-dark.svg"><img src="engine-power-light.svg" width="640" alt="A turbo engine and an electric motor in the gearbox"></picture>

Full gas from a standstill. Each tooth is a gear.

<picture><source media="(prefers-color-scheme: dark)" srcset="gear-sawtooth-dark.svg"><img src="gear-sawtooth-light.svg" width="640" alt="Full gas from a standstill"></picture>

The car against published road tests of real ones, measured the same way.

<picture><source media="(prefers-color-scheme: dark)" srcset="road-tests-dark.svg"><img src="road-tests-light.svg" width="640" alt="The car against published road tests of real ones, measured the same way"></picture>

Into a wall at 35 mph, next to published crash tests. Peak and depth match. The stop is too short.

<picture><source media="(prefers-color-scheme: dark)" srcset="crash-pulse-dark.svg"><img src="crash-pulse-light.svg" width="640" alt="Into a wall at 35 mph, next to published crash tests"></picture>

The nose from above after a wall and after a pole. The pole puts the same energy into a narrow strip and digs deeper.

<picture><source media="(prefers-color-scheme: dark)" srcset="crash-shapes-dark.svg"><img src="crash-shapes-light.svg" width="640" alt="The nose from above after a wall and after a pole"></picture>

Two of the 59 laws the sound is held against: how a passing car gets louder with speed and softer with distance.

<picture><source media="(prefers-color-scheme: dark)" srcset="sound-laws-dark.svg"><img src="sound-laws-light.svg" width="640" alt="Two of the 59 laws the sound is held against: how a passing car gets louder with speed and softer with distance"></picture>

What one frame costs at six places. The dashed lines are the limits I set for phones.

<picture><source media="(prefers-color-scheme: dark)" srcset="frame-cost-dark.svg"><img src="frame-cost-light.svg" width="640" alt="What one frame costs at six places"></picture>

What a first visit downloads. The city kept growing, and packing paid for it.

<picture><source media="(prefers-color-scheme: dark)" srcset="download-size-dark.svg"><img src="download-size-light.svg" width="640" alt="What a first visit downloads"></picture>
