# Street lighting after dark

## Sources

- The [SFPUC streetlight requirements, July 2023, p. 3 §13–15](https://www.sfpuc.gov/sites/default/files/documents/20230701Streetlight-Requirements.pdf) specify 3000 K LED fixtures for new projects and review both average illuminance and uniformity. Existing streetlights vary. The linear warm white in the shader is an assumed colour match under the game's blue evening light.
- The [CIE photometric distance law](https://cie.co.at/eilvterm/17-25-104) gives the cosine of incidence and the inverse-square falloff for a point source.
- Positions are the heads of the actual lamp meshes in `street.js`, including arm reach and the two separate lanterns on twin posts. See `out_streetlife.md` for the pole survey and mounting-height references. Gap-filling poles are generated. Lamp positions in the game do not all have surveyed coordinates.

## Approximation

All brightnesses below are assumed for the game's exposure. They have no lux calibration. The power coefficients are 62 and 36 for tall and short cobra heads, 28 per twin lantern and 11 for short decorative heads. The softening term of 9 square metres prevents a singularity up near a luminaire. The assumed downward distribution tapers between direction cosines 0.55 and 0.23, with a second soft cutoff out to 26 m. The peak contribution of any one head is limited to 1.45. A small share, about five per cent, stands in for light scattered off nearby surfaces.

Two layers use the existing 3 m probe grid. The first samples at street level and the other 4.5 m higher. Each stores the summed direction to the sources weighted by light, plus the total incident strength. A surface facing away receives much less. The top fades out by 9 m. The ground under each lamp sets its mounting height. Sloping streets are locally level in this calculation.

The two layers occupy 827,200 extra bytes at 470 × 220. They share the existing array texture. Night usually adds one filtered read on level roads and two on façades, people and cars. Daytime skips both. No added geometry, passes or individually moving lights. Glass keeps its own room shading. The light stays in the same place if the camera turns or the lamp goes off screen.

This approximation omits cast shadows, precise luminaire photometry and the effect of intervening walls. Opposing lamp directions can cancel on a vertical surface. For visual checks compare a low view on Second at x 278, z 110 looking north, and the same drive in wet darkness and daylight. The nearest cobra head is over x 281.04, z 86.15. The next head is near x 283.09, z 54.63.
