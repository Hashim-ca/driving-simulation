# Site survey format (site_<zone>.json)
Trace what is really on the ground and on the roofs, from the aerial photo and street photos, in game metres.
Tool: `cd data/raw && python3 ../tools/crop.py x0 x1 z0 z1 NAME.png [plan]` gives the USGS aerial with a labelled metre grid; add `plan` to lay the current game plan over it (buildings red with ids, kerbs yellow, grass green, trees blue dots, shops blue squares). Crops of 60–90 m show about the most detail (pixels are 0.4 m). Tall roofs lean a few metres toward the upper left in the photo; the red outlines are the true ground positions, so correct for that lean. +x is right (toward the bay), +z is down (toward King St).
Street-level photos: Panoramax (https://api.panoramax.xyz, open licence; search with bbox or place_distance, then view pictures) and building/listing pages. If a site refuses, leave it and move on. Use photos of buildings and streets only, never of people, and save no photos. Record facts only.
{
 "ground":[{"t":"lawn|planting|hedge|brick|concrete|stone|asphalt|parking|deck|gravel|dirt|play|court|pool|track|driveway","p":[[x,z],...],"c":"#hex or null","note":""}],   // later items lie on top of earlier ones
 "parking":[{"p":[[x,z],...],"stall_yaw_deg":0,"rows":[[x1,z1,x2,z2,stalls],...]}],     // lots with their stall rows
 "buildings":[{"id":"B123|W012|#341","wall":"#hex","trim":"#hex","material":"","floors":n,"floor_h":m,
    "roof":[{"p":[[x,z],...],"top":metres above ground,"kind":"flat|hip|gable|barrel|sawtooth|shed|terrace","c":"#hex","parapet":m}],
    "front":[{"edge":"n|s|e|w|ne|nw|se|sw","windows":"what and how many per floor","bays":n,"balconies":"none|recessed|projecting, which floors","entrance":[x,z],"ground":"what is at street level","awning":"","note":""}],
    "features":[],"look":"two or three precise sentences an artist can build from","src":[],"conf":"high|medium|low"}],
 "lines":[{"t":"fence|railing|wall|gate|hedge|stairs|ramp|bollards|guardrail","p":[[x,z],...],"h":m,"c":"#hex"}],
 "trees_add":[[x,z,"species or type",height_m,crown_diameter_m],...],"trees_remove":[[x,z],...],
 "objects":[{"t":"shelter|kiosk|sculpture|fountain|planter|umbrella|dumpster|tent|bench|statue|flagpole|other","x":0,"z":0,"yaw":0,"size":[w,h,d],"note":""}],
 "errors":["what in the current game plan is wrong here and the correction"],
 "sources":[]
}
Directions: n = toward -z, s = toward +z, e = toward +x, w = toward -x (game axes, not compass).
Only record what you can see or a source states; say "not visible" rather than guess. Do not name or target private residents, and don't record which people live where.
