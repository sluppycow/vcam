# r18 gas station detail (branch r18-gas, base db0c322)
New files: src/gasdetail.js (entry, called at end of buildMap), gasatlas.js (procedural product atlas + instanced stock), gasshelves.js (shelves, price rails/tags, cooler, wall units, pallet, clip strips), gascounter.js, gasenv.js, gasoutside.js, gassigns.js, gasutil.js.
Tools: tools/r18shots.cjs (iPhone UA, touch, DPR3, 844x390, LOW; shots|perf), r18draws.cjs, r18stat.cjs, r18walk.cjs, r18prof.cjs.
Perf (SwiftShader, box load ~7, ~2 fps so very noisy), alternated base/after x2: fps entrance 2.41/2.14 -> 1.75/2.18, aisle1 2.0/1.99 -> 1.51/1.47, shelfBag 2.02/1.96 -> 1.47/1.59, cooler 1.89/1.87 -> 1.74/1.79, counter 2.91/3.26 -> 2.76/2.80, pumps 5.08/4.93 -> 4.72/4.51.
Draw calls per frame: base 586/541/251/136/239/263 -> after 572/526/245/125/230/261 (equal or fewer). Total scene tris (unculled) 1.29-1.38M -> 1.45-1.48M.
Walk check (tools/r18walk.cjs): all aisle/counter/cooler/clerk/north-wall paths clear at r=0.3; all robber/hostage spawn spots free. Only the closed backroom door blocks, same as base.
