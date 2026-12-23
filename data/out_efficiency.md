# Efficiency, 23 December

How it was measured. No phone and no graphics chip here, so three gauges:

- **reads**: texture reads per pixel of the screen, counted by the shaders themselves at 11 places (390 x 844). Branches that are not taken do not count, hidden layers do. No noise.
- **maths**: arithmetic in a shader after optimising it (SPIR-V), all branches counted.
- **chip ms**: processor time of the software renderer. Noisy, and it runs both sides of every branch, so it does not see savings behind an `if`.

Pictures: 16 still views, 5 drives of 8 pictures, one slide with smoke, before against after.

| What | Before | After | Seen in the pictures |
|---|---|---|---|
| Reads per pixel, middle of 11 places | 12.3 | 10.3 | less than one level of 255 on average |
| 2nd Street | 9.5 | 6.0 | |
| 3rd Street | 9.4 | 7.0 | |
| 4th Street | 9.0 | 5.7 | |
| Brannan Street, under trees | 16.0 | 14.6 | |
| Mirror image on rough and shiny things | 3 to 4 reads, two arcs | 1 read of a small cube | same blur steps |
| Sun filter | 9 reads always | 5 where they settle it and no tree is near | same edges |
| `Math.hypot` | 88 ns | 4.5 ns | |

Draw order: solid things first (car, walls, ground), then what has holes, leaves last. The engine began with the leaves. A phone's chip can skip hidden pixels only in this order. How much that saves cannot be known without a phone.

Found on the way: in the driver's-seat view all other cars had lost most of their mirror image. They took over the dimming meant for the player's hood. They are brighter now.
