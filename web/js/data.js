// Minifolk Market Run — the numbers: produce, customers, vehicles, costs and levels.
'use strict';

const VERSION = '0.1';
const T = 48;                      // world units per tile
const DAY_LEN = 540;               // seconds in a game day
const SAVE_KEY = s => 'minifolk_market_run_save_' + s;
const SETTINGS_KEY = 'minifolk_market_run_settings';

// ---------------------------------------------------------------- small helpers
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[(Math.random() * arr.length) | 0];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString('en-US');
  if (n < 1e6) return (n / 1000).toFixed(n < 1e5 ? 1 : 0) + 'k';
  if (n < 1e9) return (n / 1e6).toFixed(2) + 'M';
  return (n / 1e9).toFixed(2) + 'B';
}
function fmtTime(s) {
  s = Math.max(0, Math.round(s));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm' + (s % 60 ? ' ' + (s % 60) + 's' : '');
  return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// a round, friendly price: 1,234 -> 1,200
function nice(n) {
  if (n < 20) return Math.max(1, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

// ---------------------------------------------------------------- produce
// kind: how its farm is drawn (tree orchard, rows, vines, tall stalks, patch, bushes, shed)
const PRODUCTS = [
  { id: 'apple', name: 'Apples', one: 'Apple', col: '#d8463a', kind: 'tree', cat: 'fruit' },
  { id: 'carrot', name: 'Carrots', one: 'Carrot', col: '#f08a2a', kind: 'row', cat: 'veg' },
  { id: 'lettuce', name: 'Lettuce', one: 'Lettuce', col: '#8cc84a', kind: 'row', cat: 'veg' },
  { id: 'tomato', name: 'Tomatoes', one: 'Tomato', col: '#e8392e', kind: 'vine', cat: 'veg' },
  { id: 'potato', name: 'Potatoes', one: 'Potato', col: '#c09a5a', kind: 'row', cat: 'veg' },
  { id: 'orange', name: 'Oranges', one: 'Orange', col: '#f5a020', kind: 'tree', cat: 'fruit' },
  { id: 'strawberry', name: 'Strawberries', one: 'Strawberry', col: '#e83a50', kind: 'row', cat: 'fruit' },
  { id: 'onion', name: 'Onions', one: 'Onion', col: '#b0588a', kind: 'row', cat: 'veg' },
  { id: 'corn', name: 'Sweetcorn', one: 'Sweetcorn', col: '#f2d03a', kind: 'tall', cat: 'veg' },
  { id: 'banana', name: 'Bananas', one: 'Banana', col: '#f6dc4a', kind: 'tree', cat: 'fruit' },
  { id: 'pepper', name: 'Peppers', one: 'Pepper', col: '#e85a2a', kind: 'vine', cat: 'veg' },
  { id: 'grape', name: 'Grapes', one: 'Grape', col: '#7a4ab0', kind: 'vine', cat: 'fruit' },
  { id: 'broccoli', name: 'Broccoli', one: 'Broccoli', col: '#3f8a3a', kind: 'row', cat: 'veg' },
  { id: 'lemon', name: 'Lemons', one: 'Lemon', col: '#f4e04a', kind: 'tree', cat: 'fruit' },
  { id: 'watermelon', name: 'Watermelons', one: 'Watermelon', col: '#3f9a4a', kind: 'patch', cat: 'fruit' },
  { id: 'mushroom', name: 'Mushrooms', one: 'Mushroom', col: '#d8c0a0', kind: 'shed', cat: 'veg' },
  { id: 'blueberry', name: 'Blueberries', one: 'Blueberry', col: '#4a5ac8', kind: 'bush', cat: 'fruit' },
  { id: 'avocado', name: 'Avocados', one: 'Avocado', col: '#5a7a3a', kind: 'tree', cat: 'veg' },
  { id: 'pineapple', name: 'Pineapples', one: 'Pineapple', col: '#e8b83a', kind: 'patch', cat: 'fruit' },
  { id: 'peach', name: 'Peaches', one: 'Peach', col: '#f5a070', kind: 'tree', cat: 'fruit' },
];
const PROD = {};
PRODUCTS.forEach((p, i) => { p.i = i; p.price = Math.round(5 * Math.pow(1.3, i)); PROD[p.id] = p; });

// a yardstick for prices: roughly what a company at level L has to spend
const WL = L => 70 * Math.pow(1.55, L);

// ---------------------------------------------------------------- farms
const TRUCK_CAP = [12, 20, 32, 50, 80, 120];
const TRUCK_NAME = ['Pickup', 'Long-bed pickup', 'Stake truck', 'Farm lorry', 'Big lorry', 'Road train'];
const FARM_TRUCKS_MAX = 3;
const farmCost = p => p.i === 0 ? 0 : nice(WL(p.i) * 0.9);
const farmTruckCost = (p, lv) => nice(WL(p.i) * 0.5 * Math.pow(3.1, lv) + 40 * Math.pow(3.4, lv));          // cost of going from lv to lv + 1
const farmExtraCost = (p, n) => nice(WL(p.i) * 2.2 * Math.pow(7, n - 1) + 400 * Math.pow(7, n - 1));           // a second, third truck (n = how many it has now)

// ---------------------------------------------------------------- the warehouse
// interior size in tiles for each stage, the level it opens at and what it costs
const STAGES = [
  { w: 10, h: 6, lvl: 0, cost: 0, name: 'Starter shed' },
  { w: 12, h: 8, lvl: 2, cost: 900, name: 'Extended shed' },
  { w: 16, h: 10, lvl: 6, cost: 5000, name: 'Depot' },
  { w: 20, h: 12, lvl: 11, cost: 90000, name: 'Distribution hall' },
  { w: 24, h: 14, lvl: 16, cost: 900000, name: 'Regional hub' },
];
const RACK_CAP = [24, 48, 80, 130, 200, 300];
const rackCost = n => nice(28 * Math.pow(1.21, n) + 6 * n);                       // n = racks already owned
const rackUpCost = (p, lv) => nice((60 + p.price * 14) * Math.pow(3.2, lv));       // from lv to lv + 1
const DOOR_COST = [0, 260, 2600, 26000, 240000, 2200000];
const DOORS_MAX = 6;

// ---------------------------------------------------------------- the team
const ROLES = {
  recv: { name: 'Receiver', plural: 'Receivers', col: '#4f7fb8', base: 55, grow: 2.05, max: 12, lead: 'Receiving Lead', does: 'Unloads the farm trucks and stocks the racks.' },
  pick: { name: 'Picker', plural: 'Pickers', col: '#5aa335', base: 40, grow: 1.95, max: 16, lead: 'Floor Supervisor', does: 'Picks cases to order and stages them for delivery.' },
  drive: { name: 'Driver', plural: 'Drivers', col: '#d8463a', base: 70, grow: 2.1, max: 14, lead: 'Dispatcher', does: 'Loads up and delivers around Marigold.' },
};
const hireCost = (role, n) => nice(ROLES[role].base * Math.pow(ROLES[role].grow, n - 1));       // n = how many there are now
const SUP_AT = 5;                  // a lead can be hired once a team has this many
const SUP_COVER = 5;               // and looks after this many (plus the Leadership course)
const supCost = (role, n) => nice(2400 * Math.pow(7, n) * (role === 'drive' ? 1.3 : 1));
const WALK = 62;                   // walking speed, units a second
const HANDLE = 0.55;               // seconds to handle one case

// vehicles a driver can be given
const VEH = [
  { id: 'bike', name: 'Bicycle', cap: 4, speed: 96, cost: 0, lvl: 0 },
  { id: 'trike', name: 'Cargo Trike', cap: 8, speed: 104, cost: 140, lvl: 1 },
  { id: 'scooter', name: 'Scooter & Trailer', cap: 14, speed: 150, cost: 1300, lvl: 4 },
  { id: 'van', name: 'Delivery Van', cap: 30, speed: 172, cost: 14000, lvl: 8 },
  { id: 'box', name: 'Box Truck', cap: 64, speed: 164, cost: 160000, lvl: 12 },
  { id: 'lorry', name: 'Electric Lorry', cap: 130, speed: 182, cost: 1900000, lvl: 16 },
];

// ---------------------------------------------------------------- improvements bought once for the whole company
// cost(k): price of level k + 1 when at level k. lvl(k): company level needed for it.
const UPG = {
  recv_carry: { group: 'recv', name: 'Receiving gear', tiers: ['By hand', 'Hand truck', 'Platform cart', 'Pallet jack', 'Electric jack', 'Forklift forks'], vals: [2, 4, 7, 12, 20, 32], cost: k => nice(130 * Math.pow(9.5, k)), lvl: k => [1, 4, 8, 12, 16][k], desc: v => 'Receivers move ' + v + ' cases a trip.' },
  recv_speed: { group: 'recv', name: 'Sturdy boots', max: 5, cost: k => nice(180 * Math.pow(5.2, k)), lvl: k => k * 3, desc: () => 'Receivers walk 12% faster a pair.' },
  recv_hand: { group: 'recv', name: 'Dock scanners', max: 5, cost: k => nice(240 * Math.pow(5.4, k)), lvl: k => 1 + k * 3, desc: () => 'Receivers handle each case 15% quicker a step.' },
  pick_carry: { group: 'pick', name: 'Picking gear', tiers: ['By hand', 'Basket trolley', 'Picking cart', 'Pallet jack', 'Electric jack', 'Order picker'], vals: [2, 4, 7, 12, 20, 32], cost: k => nice(110 * Math.pow(9.5, k)), lvl: k => [1, 4, 8, 12, 16][k], desc: v => 'Pickers carry ' + v + ' cases a trip.' },
  pick_speed: { group: 'pick', name: 'Springy trainers', max: 5, cost: k => nice(160 * Math.pow(5.2, k)), lvl: k => k * 3, desc: () => 'Pickers walk 12% faster a pair.' },
  pick_hand: { group: 'pick', name: 'Wrist scanners', max: 5, cost: k => nice(220 * Math.pow(5.4, k)), lvl: k => 1 + k * 3, desc: () => 'Pickers handle each case 15% quicker a step.' },
  drive_load: { group: 'drive', name: 'Loading ramps', max: 5, cost: k => nice(260 * Math.pow(5.6, k)), lvl: k => 2 + k * 3, desc: () => 'Drivers load and drop off 18% quicker a step.' },
  drive_tune: { group: 'drive', name: 'Tune-ups', max: 5, cost: k => nice(320 * Math.pow(5.8, k)), lvl: k => 3 + k * 3, desc: () => 'Every vehicle is 8% faster a step.' },
  lead: { group: 'office', name: 'Leadership course', max: 3, cost: k => nice(30000 * Math.pow(12, k)), lvl: k => 8 + k * 4, desc: () => 'Each lead looks after one more of the team.' },
  brand: { group: 'office', name: 'Painted crates', max: 10, cost: k => nice(320 * Math.pow(3.6, k)), lvl: k => k * 2, desc: () => 'Customers pay 10% more a step for your smart-looking cases.' },
  catalogue: { group: 'office', name: 'Seasonal catalogue', max: 8, cost: k => nice(700 * Math.pow(4.4, k)), lvl: k => 2 + k * 2, desc: () => 'Every order is 15% bigger a step.' },
  shelves: { group: 'office', name: 'Staging shelves', max: 2, cost: k => nice(9000 * Math.pow(60, k)), lvl: k => 6 + k * 8, desc: () => 'Each staging spot holds one more order.' },
};
for (const k in UPG) { UPG[k].id = k; if (UPG[k].tiers) UPG[k].max = UPG[k].tiers.length - 1; }

// ---------------------------------------------------------------- customers
// size: cases in an order. cool: seconds between orders. lines: how many kinds of produce. want: which produce.
const CTYPES = {
  cafe: { name: 'Café', size: [2, 4], cool: [14, 24], lines: [1, 2], want: 'fruit', w: 2, icon: 'cup' },
  grocer: { name: 'Corner Grocer', size: [4, 7], cool: [24, 40], lines: [1, 3], want: 'all', w: 3, icon: 'basket' },
  diner: { name: 'Diner', size: [4, 7], cool: [24, 38], lines: [1, 3], want: 'veg', w: 3, icon: 'fork' },
  juice: { name: 'Juice Bar', size: [3, 6], cool: [20, 34], lines: [1, 2], want: 'fruit', w: 2, icon: 'glass' },
  bakery: { name: 'Bakery', size: [3, 6], cool: [22, 36], lines: [1, 2], want: 'fruit', w: 2, icon: 'loaf' },
  pizza: { name: 'Pizzeria', size: [5, 9], cool: [26, 40], lines: [2, 3], want: 'veg', w: 3, icon: 'pizza' },
  bistro: { name: 'Bistro', size: [7, 12], cool: [28, 44], lines: [2, 4], want: 'all', w: 3, icon: 'cloche' },
  school: { name: 'School', size: [12, 20], cool: [40, 60], lines: [2, 4], want: 'all', w: 6, icon: 'bell' },
  market: { name: 'Supermarket', size: [20, 34], cool: [40, 64], lines: [3, 6], want: 'all', w: 6, icon: 'cart' },
  hotel: { name: 'Hotel', size: [14, 24], cool: [36, 56], lines: [3, 5], want: 'all', w: 3, icon: 'key' },
  hospital: { name: 'Hospital', size: [18, 30], cool: [40, 60], lines: [3, 5], want: 'all', w: 6, icon: 'cross' },
  hall: { name: 'Market Hall', size: [60, 100], cool: [50, 80], lines: [4, 7], want: 'all', w: 6, icon: 'crate' },
};
// The ids are kept in saves: never reuse or renumber them.
const CUSTOMERS = [
  { id: 'c0', name: 'Bean & Leaf Café', type: 'cafe', lvl: 0 },
  { id: 'c1', name: 'Corner Crate Grocer', type: 'grocer', lvl: 0 },
  { id: 'c2', name: 'Sunny Side Diner', type: 'diner', lvl: 1 },
  { id: 'c3', name: 'Squeeze Juice Bar', type: 'juice', lvl: 1 },
  { id: 'c4', name: 'Rolling Pin Bakery', type: 'bakery', lvl: 2 },
  { id: 'c5', name: 'Slice of Heaven', type: 'pizza', lvl: 3 },
  { id: 'c6', name: 'Little Sprout School', type: 'school', lvl: 3 },
  { id: 'c7', name: 'Green Basket Grocer', type: 'grocer', lvl: 4 },
  { id: 'c8', name: 'The Copper Pot', type: 'bistro', lvl: 5 },
  { id: 'c9', name: 'Dandelion Café', type: 'cafe', lvl: 5 },
  { id: 'c10', name: 'Fresh Fields Market', type: 'market', lvl: 6 },
  { id: 'c11', name: 'Taco Trellis', type: 'diner', lvl: 7 },
  { id: 'c12', name: 'Maple Court Hotel', type: 'hotel', lvl: 7 },
  { id: 'c13', name: 'Salad Days', type: 'diner', lvl: 8 },
  { id: 'c14', name: 'Hillside Hospital', type: 'hospital', lvl: 9 },
  { id: 'c15', name: 'Pip\'s Pantry', type: 'grocer', lvl: 9 },
  { id: 'c16', name: 'Noodle Nook', type: 'diner', lvl: 10 },
  { id: 'c17', name: 'Big Barrow Market', type: 'market', lvl: 11 },
  { id: 'c18', name: 'Riverside Bistro', type: 'bistro', lvl: 11 },
  { id: 'c19', name: 'Honeybun Bakery', type: 'bakery', lvl: 12 },
  { id: 'c20', name: 'Marigold Academy', type: 'school', lvl: 13 },
  { id: 'c21', name: 'Orchard Lane Juicery', type: 'juice', lvl: 13 },
  { id: 'c22', name: 'Grand Larder Hotel', type: 'hotel', lvl: 14 },
  { id: 'c23', name: 'Pepper Mill Pizzeria', type: 'pizza', lvl: 15 },
  { id: 'c24', name: 'Harvest Home Market', type: 'market', lvl: 15 },
  { id: 'c25', name: 'Greenhouse Grill', type: 'bistro', lvl: 16 },
  { id: 'c26', name: 'Clover Clinic', type: 'hospital', lvl: 17 },
  { id: 'c27', name: 'Golden Sheaf Market', type: 'market', lvl: 18 },
  // Port Pomelo
  { id: 'p0', name: 'Pomelo Quay Market Hall', type: 'hall', lvl: 9, town: 'pomelo' },
  { id: 'p1', name: 'Seagull Suppers', type: 'bistro', lvl: 9, town: 'pomelo' },
  { id: 'p2', name: 'Lighthouse Larder', type: 'market', lvl: 10, town: 'pomelo' },
  { id: 'p3', name: 'Tidepool Hotel', type: 'hotel', lvl: 11, town: 'pomelo' },
  { id: 'p4', name: 'Boardwalk Juice', type: 'juice', lvl: 12, town: 'pomelo' },
  // Plumstead
  { id: 'q0', name: 'Plumstead Market Hall', type: 'hall', lvl: 13, town: 'plum' },
  { id: 'q1', name: 'Plum Pudding Bakery', type: 'bakery', lvl: 13, town: 'plum' },
  { id: 'q2', name: 'Stationside Market', type: 'market', lvl: 14, town: 'plum' },
  { id: 'q3', name: 'The Gilded Gage', type: 'hotel', lvl: 15, town: 'plum' },
  { id: 'q4', name: 'Plumstead Primary', type: 'school', lvl: 16, town: 'plum' },
  // Fennel Peak
  { id: 'f0', name: 'Summit Market Hall', type: 'hall', lvl: 17, town: 'fennel' },
  { id: 'f1', name: 'Fondue Lodge', type: 'bistro', lvl: 17, town: 'fennel' },
  { id: 'f2', name: 'Snowcap Supplies', type: 'market', lvl: 18, town: 'fennel' },
  { id: 'f3', name: 'Edelweiss Hotel', type: 'hotel', lvl: 19, town: 'fennel' },
  { id: 'f4', name: 'Peak Clinic', type: 'hospital', lvl: 19, town: 'fennel' },
];
const CUST = {}; CUSTOMERS.forEach((c, i) => { c.i = i; CUST[c.id] = c; });
const custCost = c => c.id === 'c0' ? 0 : nice(WL(c.lvl) * 0.32 * (0.6 + CTYPES[c.type].size[1] / 22) + 14);
const STAR_AT = [3, 10, 25, 60, 140];        // on-time orders for each loyalty star
const STAR_SIZE = 0.28;                       // each star makes orders this much bigger
const TIP = 0.25;                             // paid on top when an order arrives on time

// ---------------------------------------------------------------- other towns, each reached by its own kind of truck
const TOWNS = [
  { id: 'pomelo', name: 'Port Pomelo', truck: 'Chiller Truck', veh: 'chiller', lvl: 9, fee: 16000, mult: 1.7, blurb: 'A breezy harbour town down the south road. Everything has to arrive cold.' },
  { id: 'plum', name: 'Plumstead', truck: 'Highway Hauler', veh: 'hauler', lvl: 13, fee: 380000, mult: 2.1, blurb: 'A busy market town a long way out east. Only a big rig makes the trip worth it.' },
  { id: 'fennel', name: 'Fennel Peak', truck: 'Mountain Rig', veh: 'rig', lvl: 17, fee: 7000000, mult: 2.6, blurb: 'High in the northern hills. The pass needs chunky tyres and a brave driver.' },
];
const TOWN = {}; TOWNS.forEach((t, i) => { t.i = i; TOWN[t.id] = t; });
const HAUL_CAP = [70, 110, 170, 260, 400];
const HAUL_MAX = 2;                           // trucks a town can have
const haulCost = (t, n) => nice(t.fee * 0.45 * Math.pow(5, n));                  // n = trucks it has now
const haulUpCost = (t, lv) => nice(t.fee * 0.5 * Math.pow(3.4, lv));
const HAUL_SPEED = 205;

// ---------------------------------------------------------------- levels
// To reach the next level: deliver `total` cases, `newest` of them the newest produce (or to a town, late on).
// The sizes come from dev/run-bot.js: an autoplayer that never rests takes 4 minutes over the first level and an
// hour over the last, about 13 hours in all, which is 15 to 20 for a person. PACE stretches or squeezes the lot.
const PACE = 1;
const LEVEL_CASES = [20, 58, 95, 220, 400, 550, 890, 1500, 1800, 2300, 2900, 4300, 6000, 8100, 9800, 11000, 14000, 17000, 20000, 22000, 28000, 33000, 37000, 40000];
const LEVELS = [];
for (let L = 0; L < LEVEL_CASES.length; L++) {
  const total = nice(LEVEL_CASES[L] * PACE);
  const lv = { total, newest: Math.max(5, nice(total * (L === 0 ? 0.5 : L <= 6 ? 0.1 : L <= 12 ? 0.045 : 0.015))) };
  if (L >= 20) { lv.newest = 0; lv.town = ['pomelo', 'plum', 'fennel', 'all'][L - 20]; lv.townN = nice(total * [0.08, 0.06, 0.03, 0.035][L - 20]); }
  LEVELS.push(lv);
}
const LEVEL_MAX = LEVELS.length;

// ---------------------------------------------------------------- names
const NAMES = ['Pip', 'Dot', 'Bram', 'Wren', 'Juno', 'Moss', 'Tilly', 'Bix', 'Odie', 'Fern', 'Lark', 'Nib', 'Posy', 'Rue', 'Sol', 'Tam', 'Vee', 'Wick', 'Yarrow', 'Zuzu', 'Ash', 'Birdie', 'Clem', 'Dill', 'Elm', 'Fig', 'Gus', 'Hob', 'Ivy', 'Jem', 'Kit', 'Lulu', 'Mab', 'Ned', 'Oats', 'Pax', 'Quill', 'Rolo', 'Sage', 'Tuck', 'Uma', 'Vim', 'Wilf', 'Xan', 'Yew', 'Zed', 'Bo', 'Cob', 'Dab', 'Eck', 'Flo', 'Gil', 'Hetty', 'Ike', 'Jot', 'Koko', 'Lev', 'Mim', 'Nell', 'Otto'];

// ---------------------------------------------------------------- the lot the warehouse stands on (tiles)
const LX0 = 77, LY0 = 95, LW = 38, LH = 18;       // the lot
const GATE_N = s => IX0 + STAGES[s].w + 4.2;       // the delivery gate onto the street behind the depot, in lot tiles
const IX0 = 7, IY0 = 2;                           // where the inside starts, in lot tiles
;(window.__stage = window.__stage || []).push('data.js loaded');
