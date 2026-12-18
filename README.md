# Minifolk Market Run

**[▶ Play in your browser](https://octopushaberdashery.github.io/minifolk-market-run/)** (installs to an iPhone or iPad home screen: open it in Safari, tap Share, then Add to Home Screen)

<img src="pwa/icon-512.png" width="128" alt="Minifolk Market Run icon">

*A fresh little produce company.* A cosy management game for iPad and iPhone, set in the same world as Minifolk Meadows.

Farm trucks bring produce to your depot. Receivers stock the racks, pickers pick each customer's order, and drivers
deliver it around the town of Marigold: by bicycle to begin with, by long lorry in the end. Grow from one rack of
apples to a regional hub with 28 kinds of produce that feeds five more towns.

Marigold has a life of its own. Its streets bend, cross a river and meet at a roundabout; cars, buses and lorries obey
traffic lights, stop signs and each other. Parades, protests, roadworks and broken traffic lights close roads, and
your drivers have to find another way round.

Since 0.3 there is weather and a rush hour, an ambulance everybody pulls over for, a goods train with a level crossing
and a bridge that lifts for the river barge. The city grows as its traders do well. Customers have regulars with
favourite produce and standing orders, the depot has a cold room and a floor that can be re-slotted, and the fleet has
a dispatch board, a garage and a choice of livery. A barge, a train and a coaster carry loads to the far towns, a night
crew trades while the game is closed, and once Marigold is won a second city, Clementine Bay, waits across the water.

## Playing it

Open `web/index.html` from a local web server:

```
python -m http.server 8775 --directory web
```

then visit http://localhost:8775. Add `?dev=8` to the address to run the company eight times faster.

## Putting it on an iPad or iPhone

```
python pwa/build.py
```

bundles the game into `pwa/build/`: one page, an icon set and a service worker. Host that folder on any https address,
open it in Safari, then Share → Add to Home Screen. It opens full screen and works offline. Saves live on the device.

## How it is put together

Plain JavaScript on a 2D canvas, no libraries and no image or sound files: every picture is drawn and every sound is
made by the code.

| File | What it holds |
| --- | --- |
| `web/js/data.js` | Produce, prices, customers, upgrades, levels |
| `web/js/art.js` | Icons and sprites |
| `web/js/map.js` | Both cities, their farms, the five far towns, the railway and quay, and the road graph with its lanes and junctions |
| `web/js/sim.js` | The company: trucks, racks, orders, the team, saving |
| `web/js/traffic.js` | Everything that drives or walks: lane following, lights, right of way, rerouting |
| `web/js/events.js` | What goes on in town: parades, protests, roadworks, heatwaves, market days |
| `web/js/more.js` | Added in 0.3: weather, growth, regulars, the garage, freight lines, slotting, the night shift, the second city |
| `web/js/figure.js` | The Minifolk themselves |
| `web/js/render.js` | Camera, the baked ground, the depot with its lift-off roof |
| `web/js/render2.js` | The train, boats, lifting bridge, weather, planned rounds and cold room |
| `web/js/audio.js` | Music, effects and ambience |
| `web/js/ui.js` | HUD, panels, menus, touch input |
| `web/js/ui2.js` | Panels and messages for everything in `more.js` |
| `web/js/main.js` | Start-up and the main loop |

## Pacing

`node dev/run-bot.js 30` plays the whole game without a browser, using the autoplayer in `web/dev/bot.js`, and prints
when each level was reached. The level sizes in `data.js` (`LEVEL_CASES`) were set from it: the autoplayer takes about
15 to 17 hours, a person 17 to 20. Change `PACE` in `data.js` to stretch or squeeze the whole game.
