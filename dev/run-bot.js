// Pacing test: plays the whole game with the autoplayer, without a browser.   node dev/run-bot.js [hours] [seed-runs]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const fake = () => new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : fake(), apply: () => fake(), set: () => true });
global.window = global; global.document = { createElement: () => fake(), getElementById: () => fake(), documentElement: fake() };
global.localStorage = { getItem: () => null, setItem() { }, removeItem() { } };
global.performance = global.performance || { now: () => Date.now() };
const js = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const src = ['js/data.js', 'js/art.js', 'js/map.js', 'js/sim.js', 'js/traffic.js', 'js/events.js', 'js/more.js', 'js/office.js', 'js/plus.js', 'dev/bot.js'].map(js).join('\n;\n') +
  `\n;genWorld(); newGame(-1); const t0 = Date.now(); const rep = botRun(${+process.argv[2] || 30}, 0.05, ${process.argv[3] ? 1 : 0}); console.log(JSON.stringify(rep, null, 1)); console.log('took ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');`;
vm.runInThisContext(src, { filename: 'market-run-bundle.js' });
