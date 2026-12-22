# SoMa game map: research output format
Frame: metres; +x = toward 2nd St (NE), +z = toward King St (SE). 3rd St is x≈0, 2nd St x≈+280..298, 4th St x≈-285. Bryant z≈-256, Brannan z≈-63, Townsend z≈129, King z≈240-262.
Write a JSON array to the output path you were given, one object per building you could learn something about:
{ "id":"B123",                      // from the zone file
  "wall":"#hex", "trim":"#hex",     // main facade colour and trim/window frame colour, daylight
  "material":"brick|painted_brick|concrete|stucco|metal|glass|wood|corrugated|stone",
  "windows":"industrial_grid|punched|ribbon|curtain|bay|garage|arched|few",
  "roof":"flat|sawtooth|gable|barrel", "features":["fire_escape","cornice","loading_dock","roll_up_door","mural","awning","balconies","roof_deck","ghost_sign","solar","water_tank","billboard"],
  "shops":[{"name":"", "kind":"cafe|restaurant|bar|gym|shop|office|gallery|market|bank|salon|hotel|club|garage|vacant|other", "street":"facing street", "number":"", "sign":"#hex", "signtext":"#hex", "awning":"#hex or null", "status":"open|closed|unsure", "src":"url or 'dataset'"}],
  "landmark":"one line only if notable", "conf":"high|medium|low" }
Only state what a source supports. Leave a field out instead of guessing. Never name private residents or put a home business run by a person into shops.
