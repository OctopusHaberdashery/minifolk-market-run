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

Since 0.4 the depot has an office across the driveway. Order clerks key in what customers telephone through before
the floor can pick it, until an EDI link takes the typing over late in the game. Sales reps drive out to win new
customers and look in on the ones you have, and buyers go round the farms opening talks and haggling for better
terms. On the warehouse floor, everybody now walks straight to their next job, stepping round the racks. Saves from
earlier versions carry over: the office arrives staffed, and everything that could be signed still can be.

Since 0.5 there is an **Ultra** quality setting for playing on a PC (Settings, Graphics). It draws the ground and every
sprite much sharper, supersamples the picture, puts more traffic and more people on the streets, and adds shadows that
follow the sun, drifting cloud shadows, glints on the water, exhaust, headlight beams and tail lights, rain splashes and
birds. It is only offered on a device with a mouse; phones and tablets keep Low, Medium and High.

0.6 adds ten things. **Freshness**: every case has a shelf life, pickers take the oldest first, crisp cases sell for a
little more and tired ones for less, and **inspectors** at the dock send poor cases back. **Ripening rooms** take
tomatoes, bananas, avocados, peaches, pears and mangoes in green and send them out ready to eat. **Forklifts** move a
pallet at a time and charge at the dock wall, with high-bay racking to go with them. Pickers now slip up, so a
**checker** counts each order before it leaves; a wrong one means a refund and a credit note for the office. The year has
four **seasons** of six days, with produce in and out of season and four holidays. A **rival**, Thistle & Co., holds some
of the customers and courts yours after late orders. Big accounts put work out to **tender**. Everyone on the **team**
has a knack, can be trained, takes tea breaks and can be promoted to lead. On a **PC** there is a keyboard (press K for
the list), hover tips, pause and double speed, and fullscreen. And a new company can be a **scenario** or the **weekly
challenge**, while a voyage to the second city takes one keepsake along. Saves from earlier versions carry over.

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

## Putting it on a PC

```
python pwa/desktop.py
```

makes `dist/minifolk-market-run-html5.zip`: the whole game as one page in a zip, the shape Itch.io wants for an HTML5
game (set it to play in the browser, fullscreen button on). Unzipped, the page also opens straight from the disk.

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
| `web/js/office.js` | Added in 0.4: order clerks and the EDI link, sales reps, buyers, and carrying older saves over |
| `web/js/plus.js` | Added in 0.6: freshness, inspectors, ripening rooms, forklifts, checkers and credits, seasons, the rival, tenders, staff knacks and training, scenarios |
| `web/js/figure.js` | The Minifolk themselves |
| `web/js/render.js` | Camera, the baked ground, the depot with its lift-off roof |
| `web/js/render2.js` | The train, boats, lifting bridge, weather, planned rounds and cold room |
| `web/js/render3.js` | The office wing, the company cars, and reps and buyers out on a call |
| `web/js/render4.js` | Added in 0.5: the Ultra picture for a PC (sun shadows, cloud shadows, glinting water, exhaust, beams, splashes, birds) |
| `web/js/render5.js` | Added in 0.6: ripening rooms, forklifts, the tea urn, the rival's flags, and the colours of the seasons |
| `web/js/audio.js` | Music, effects and ambience |
| `web/js/ui.js` | HUD, panels, menus, touch input |
| `web/js/ui2.js` | Panels and messages for everything in `more.js` |
| `web/js/ui3.js` | Panels and messages for the office |
| `web/js/ui4.js` | Panels and messages for everything in `plus.js`, the calendar, and the scenario picker |
| `web/js/pc.js` | Added in 0.6: keyboard, hover tips, pause and double speed, fullscreen |
| `web/js/main.js` | Start-up and the main loop |

## Pacing

`node dev/run-bot.js 30` plays the whole game without a browser, using the autoplayer in `web/dev/bot.js`, and prints
when each level was reached. The level sizes in `data.js` (`LEVEL_CASES`) were set from it: the autoplayer takes about
16 to 18 hours, a person 17 to 20. Change `PACE` in `data.js` to stretch or squeeze the whole game.
