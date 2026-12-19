'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const fake = () => new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : fake(), apply: () => fake(), set: () => true });
global.window = global; global.document = { createElement: () => fake(), getElementById: () => fake(), documentElement: fake() };
global.localStorage = { getItem: () => null, setItem() { }, removeItem() { } };
const js = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const src = ['js/data.js', 'js/art.js', 'js/map.js', 'js/sim.js', 'js/traffic.js', 'js/events.js', 'js/more.js', 'js/office.js', 'js/plus.js', 'dev/bot.js'].map(js).join('\n;\n') + '\n;' + fs.readFileSync(process.argv[2], 'utf8');
vm.runInThisContext(src, { filename: 'market-run-bundle.js' });
