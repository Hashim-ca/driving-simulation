# The order of the start, 24 December

What it was: map, then city, then models, then shaders, one after the other, and at the end the driver's cabin. The usual load test opens the page with `?test`, which skips the cabin; players waited for it.

Processor time of the page's main thread in the old build, one run: city 6.8 s, people and cars 1.9, sky and water 1.3, shaders 0.6, cabin 0.2. In the cabin stage nearly everything was waiting (4 and 9 s of wall time in two runs on a busy machine, 0.2 s of work).

| Change | Why |
|---|---|
| Cabin built beside the other work, its shaders made with all the others | the stage of its own is gone |
| Downloads begin at the top of the page | they no longer wait for engine and scripts |
| One worker unpacks the models, at most two ahead of the page | the pieces are handed over, not copied |
| Garage, light and shaders beside the city | they need nothing of it |
| Each bundle is used as soon as it is there | on a slow line the last ones come late |

Two faults on the way. The garage opened when the worker had sent the last model, not when the page had parsed it: the start failed, in Safari's engine too. Found by the joined build failing; `tests/order.py` now forces such orders. And the city's worker lacked `water.js` and took a default height, 2.1 m off.

Read in the source of WebKit: Safari holds back only requests of low priority while two others are under way, so ordinary `fetch` calls are not limited there. The low priority of the later loading pictures therefore works for us.

Not done: keeping finished results in the browser for a second visit; new weights for the bar measured on a quiet machine (SHARES in `main.js` are estimates).
