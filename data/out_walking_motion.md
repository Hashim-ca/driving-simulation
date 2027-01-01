# A hurried crossing at Second and Brannan

A pedestrian who accepts a gap against the sign checks for approaching traffic over the crossing length at 1.4 times their base pace plus two seconds (`dares` in src/sim.js). In 6e9db11 they aimed for 1.5 times base while short of signal time, then dropped to ordinary pace with 4 m left or as soon as the next walk interval began. Even on an empty street that spent part of the allowance used to judge the gap.

Keep the existing 1.5 target for that decision until the crossing ends. This is an assumption for the game's hurried subset. It leaves a little time for accelerating from rest. It also means they can hurry longer than necessary if the sign changes. The target cannot guarantee a clearance time. Steering, other people, vehicles and evasive action still intervene. Ordinary starts, gap checks, the two-second margin and the car's assistance are unchanged.

## Field observations and limits

- [Muley et al., 2018, sections 5 and 5.2.3](https://www.sciencedirect.com/science/article/pii/S1877050918304642) tracked 211 pedestrians at three signalized crossings in Qatar. Mean crossing speeds were 1.55 m/s on green or flashing green (50 people) and 1.51 m/s for single-stage crossings on red (85), with no significant difference (p = .238). They report mean exit speeds on red of 1.49 m/s for single-stage and 1.23 m/s for two-stage crossings. Direction mattered too. These are group averages with different sample sizes. They give no basis for a universal slowdown at a fixed distance or for making everyone on red faster.
- [Polish field study, Table 1, city area rows](https://www.mdpi.com/1996-1073/14/12/3559) reports 1.47 and 1.52 m/s on the first and second roadway portions for ages 20–60 at crossings with an island (1,543 observations). These are separate roadway portions. They do not measure the last few strides of an individual on an uninterrupted crossing.
- [SF Planning's conceptual intersection plan](https://sfpublicworks.org/sites/default/files/2621-Two%20Way%20Cycletrack_Section.pdf#page=1) shows Second at Brannan with a two-way cycle track option. [Public Works' project description](https://sfpublicworks.org/index.php/project/second-street-improvements-project) identifies one-way tracks in each direction and wider sidewalks between Harrison and Townsend. The concept is useful for orientation only. Distances below come from the game, with no claim of surveyed kerb positions, local signal timing or measured San Francisco walking speeds.

## Mapped replay

Measured with the setup in `node tests/folk.js` on 6e9db11 and with the pace change. One p0 walker (base 1.377 m/s), from rest at either end of each mapped path, no traffic, player stationary well away. Advance the signal and pedestrian at 30 Hz. Phase 40 stays red, phase 65 turns green during the walk, phase 0 starts green. Time from the first cross step to the first loop step in seconds, excluding the wait. Both directions gave the same times to the displayed precision.

| Sim.walks index | Length (m) | Red before | Change during walk before | Both hurried cases after | Green both builds |
|---|---:|---:|---:|---:|---:|
| 39 | 20.74 | 11.23 | 13.63 | 10.40 | 15.20 |
| 40 | 17.42 | 9.63 | 11.23 | 8.80 | 12.77 |
| 41 | 19.67 | 10.73 | 12.87 | 9.87 | 14.40 |
| 42 | 17.80 | 9.83 | 11.50 | 8.97 | 13.07 |

All 16 gap starts reached 2.066 m/s and previously fell to 1.377 m/s with 1–3 m remaining. They held 2.066 m/s there after the change. The eight ordinary starts stayed at 1.377 m/s. The test allows 0.05 m/s for steering (assumed), checks the starting signal and requires completion. This isolates a pace decision, without measuring how often it occurs in a crowd.
