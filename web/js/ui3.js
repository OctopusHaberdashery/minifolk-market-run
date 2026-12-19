// Minifolk Market Run — the office in the menus (0.4): the Team tabs for clerks, reps and buyers, what the Customers and
// Farms lists say about calls and terms, the alerts, and what the office's happenings look and sound like.
'use strict';

Object.assign(SUP_TEXT, {
  desk: 'Left alone, clerks key in whichever slip is on top of the pile. An office manager has the most pressing order typed up first, and the keys fly 20% quicker.',
  sell: 'Left alone, a rep drives out to one address and straight back. A sales manager plans a round of three calls: the prospects you want soonest, then the customers nearest to them.',
  buy: 'Left alone, a buyer visits one farm, any farm, and comes home. A head buyer takes in two a trip, and goes where a better price is worth the most.',
});
Object.assign(UPG_ICON, { desk_hand: 'clipboard', edi: 'server', sell_pitch: 'basket', sell_up: 'ledger', buy_talk: 'tag', buy_deal: 'handshake' });
Object.assign(LIMIT, { ring: 1.4, keys: 0.22, edi: 0.5, knock: 0.6, cardoor: 0.4, lead: 0.8, deal: 0.8 });
Object.assign(NIGHT_LINES, { desk: 'Kept the order book straight without one crossing-out.', sell: 'Was on the telephone to a night market before anyone else was up.', buy: 'Was at the farm gate before the dew was off the grass.' });
const OFFICE_PLAN = {
  desk: 'The office manager hands over the most pressing slip first.',
  sell: 'The sales manager plans a round of three calls, nearest first.',
  buy: 'The head buyer plans two farms a trip, where a better price counts most.',
};

// what somebody in the office is up to, in words
function callTask(w) {
  const tr = w.trip; if (!tr || !tr.calls) return 'On the road';
  if (tr.i >= tr.calls.length) return 'Driving back to the office';
  const c = tr.calls[tr.i], name = callName(c), talking = w.veh && w.veh.callAt;
  if (c.kind === 'farm') return talking ? (S.farms[c.id] ? `Haggling over terms at ${name}` : `Opening talks at ${name}`) : `Driving out to ${name}`;
  return talking ? (S.cust[c.id] && S.cust[c.id].signed ? `Looking in on ${name}` : `Making the pitch at ${name}`) : `Driving to ${name}`;
}
// what a clerk is doing, and for whom
function deskTask(w) {
  if (!w.slip) return 'Fetching ' + (w.keys.length > 1 ? w.keys.length + ' slips' : 'a slip') + ' from the tray';
  const o = deskOrder(w); if (!o || !CUST[o.c]) return 'Keying in an order';
  return `${w.pose === 'type' ? 'Keying in' : 'Carrying the slip for'} ${o.n} cases for ${CUST[o.c].name}` + (w.slip > 1 ? ` (${w.slip - 1} more in hand)` : '');
}
function rawStatus(o, when) { const w = clerkOn(o); return (w ? `${w.name} is keying it in` : 'On the telephone, waiting for a clerk') + ' · ' + when; }
function officeIdleText(w) {
  if (w.role === 'desk') return paperless() ? 'Looking after customers on the telephone' : 'Waiting for the telephone to ring';
  if (w.role === 'sell') return 'Between calls: nobody to see just now';
  return 'Between visits: every farm is settled for now';
}
function officeCard(role) {
  const st = S.stats, tile = (b, t) => `<div class="tile"><b>${b}</b>${t}</div>`;
  let t = '';
  if (role === 'desk') {
    const sh = ediShare();
    t = tile(rawOrders(), 'slips in the tray') + tile(fmt(st.keyed), 'keyed by hand') + tile(sh ? Math.round(sh * 100) + '%' : 'None', 'arrive by EDI');
    return `<div class="tiles">${t}</div>` + (paperless() ? `<p class="s">The EDI link takes every order now. Your clerks look after customers instead: each one adds 1 point to the tip for an on-time order.</p>` : `<p class="s">Customers telephone their orders in. Nobody can pick one until a clerk has keyed it. Standing orders are already on file.</p>`);
  }
  if (role === 'sell') {
    let wait = 0, ready = 0; for (const c of CUSTOMERS) { const cs = S.cust[c.id]; if (cs && cs.signed) continue; if (custAvail(c) && custReady(c)) ready++; else if (c.lvl <= S.level + 1 && townOpen(c) && !custReady(c)) wait++; }
    t = tile(wait, 'waiting for a call') + tile(ready, 'ready to sign') + tile(fmt(st.visits), 'accounts looked in on');
    return `<div class="tiles">${t}</div><p class="s">A business that has not heard of you will not sign until a rep has called. Reps also look in on customers you have: the order after a visit is ${Math.round((upsellMult() - 1) * 100)}% bigger.</p>`;
  }
  let wait = 0, best = 0, n = 0; for (const d of PRODUCTS) { const f = S.farms[d.id]; if (f) { n++; if ((f.deal || 0) >= DEAL_MAX) best++; } else if (d.i <= S.level + 1 && !farmReady(d.id)) wait++; }
  t = tile(wait, 'farms to open talks with') + tile(fmt(st.deals), 'times terms improved') + tile(best + '/' + n, 'at the best terms');
  return `<div class="tiles">${t}</div><p class="s">A new farm will not sign until a buyer has opened talks. Buyers also keep calling on the farms you use: each step of better terms makes every case worth ${Math.round(dealPay() * 100)}% more.</p>`;
}
function officeWorkerCard(w) {
  if (w.role === 'desk') return `<div class="card"><div class="row">${iconImg('phone', 'lg')}<div class="grow"><div class="t">${paperless() ? 'Customer care' : 'Order desk'}</div><div class="s">${paperless() ? 'With every order arriving by EDI, ' + esc(w.name) + ' looks after customers: 1 point on every tip.' : 'Keys a two-line order in about ' + fmtTime(Math.max(1, Math.round(keyTime(w, { lines: [0, 0] })))) + '. A typing course is under Team.'}</div></div></div></div>`;
  const car = w.role === 'sell' ? 'repcar' : 'buycar';
  return `<div class="card"><div class="row"><img class="bimg" style="height:2.2rem" src="${vehURL(car)}"><div class="grow"><div class="t">${w.role === 'sell' ? 'Company hatchback' : 'Buyers\' estate car'}</div><div class="s">${w.role === 'sell' ? 'Calls on businesses that are not customers yet, and looks in on the ones that are.' : 'Opens talks with new farms, and presses the ones you use for better terms.'}</div></div></div></div>`;
}
// a customer nobody has called on yet
function prospectCard(c, ct, sel, fb) {
  const on = S.workers.find(w => w.role === 'sell' && w.calls && w.calls.some(q => q.id === c.id)), reps = countOf('sell');
  const s = on ? `${esc(on.name)} is on the way to call on them.` : reps ? 'On the list: a rep will call when one is free.' : 'They have not heard of you. Somebody has to call on them first.';
  return `<div class="card ${sel}"><div class="row">${iconImg(ct.icon, 'lg')}<div class="grow"><div class="t">${esc(c.name)}${rivalLine(c)}</div><div class="s">${ct.name} · ${s}${leadNeed(c) > 1 ? ' Two calls, as they buy from ' + RIVAL + ' now.' : ''}</div></div>${fb}${reps ? `<span class="chip">${iconImg('handshake', 'sm')}Needs a call</span>` : '<button class="btn sm" data-a="goto" data-v="team:sell">Hire a rep</button>'}</div></div>`;
}
function farmTalkCard(pd, wf, sel) {
  const on = S.workers.find(w => w.role === 'buy' && w.calls && w.calls.some(q => q.id === pd.id)), n = countOf('buy');
  const s = on ? `${esc(on.name)} is on the way to open talks.` : n ? 'A buyer will drive out when one is free.' : 'Nobody has spoken to this farm yet. That is a job for a buyer.';
  return `<div class="card ${sel}"><div class="row">${iconImg(pd.id, 'lg')}<div class="grow"><div class="t">${pd.name} farm</div><div class="s">Sells for ${iconImg('coin', 'sm')}${pd.price} a case. ${s}</div></div>${findBtn(wf.cx, wf.cy, 0.5)}${n ? `<span class="chip">${iconImg('tag', 'sm')}Talks first</span>` : '<button class="btn sm" data-a="goto" data-v="team:buy">Hire a buyer</button>'}</div></div>`;
}
function termsLine(f) {
  const d = f.deal || 0;
  return `<div class="s">${iconImg('tag', 'sm')} ${DEAL_NAME[d]}${d ? ` · +${Math.round(dealPay() * d * 100)}% a case` : ''}${d < DEAL_MAX ? ` · ${f.dv || 0} of ${DEAL_VISITS[d]} visits towards ${DEAL_NAME[d + 1].toLowerCase()}` : ''}</div>`;
}
function officeAlerts(add) {
  const raw = rawOrders();
  if (raw >= 4 && !paperless()) { UI.rawT = (UI.rawT || 0) + 1; if (UI.rawT > 10) add('bad', 'phone', `${raw} orders waiting to be keyed in`, 'team:desk'); } else UI.rawT = 0;
  const p = PRODUCTS.find(d => d.i <= S.level && !S.farms[d.id] && !farmReady(d.id));
  if (p && !countOf('buy')) add('bad', 'tag', `The ${p.one.toLowerCase()} farm is waiting for a buyer`, 'team:buy');
  else if (!countOf('sell') && CUSTOMERS.some(c => custAvail(c) && !custReady(c))) add('good', 'handshake', 'New customers are waiting for a sales rep', 'team:sell');
}

// ---------------------------------------------------------------- what the office's happenings look and sound like
function onGameEvent3(e) {
  const near = CAM.z > 0.42, open = R.roofA < 0.5;
  switch (e.t) {
    case 'ring': {
      const c = W.cust[e.o.c]; AUDIO.world('ring', lotX(3.45), lotY(OFF.y0));
      if (c) { AUDIO.world('ring', c.x, c.y); if (near && inView(c.x, c.y, 100)) fxText(c.x, c.y - c.h * 0.5, 'Ring ring', '#e6dcfa', 'phone'); }
      if (near && open) fxText(lotX(3.45), lotY(OFF.y0) - 30, CUST[e.o.c] ? CUST[e.o.c].name : 'An order', '#e6dcfa', 'phone');
      break;
    }
    case 'edi': AUDIO.world('edi', lotX(12.05), lotY(OFF.y0)); if (near && open) fxText(lotX(12.05), lotY(OFF.y0) - 34, 'By EDI', '#b9f2c2', 'server'); break;
    case 'keyed': {
      const c = W.cust[e.o.c]; AUDIO.world('keys', e.x, e.y); if (near && open && e.by) fxText(e.x, e.y, 'Keyed in', '#e6dcfa', 'clipboard');
      if (c && CAM.z > 0.3 && inView(c.x, c.y, 100)) fxText(c.x, c.y - c.h * 0.5, 'Order taken', '#c8f0a8', 'check');
      break;
    }
    case 'knock': AUDIO.world('knock', e.x, e.y); break;
    case 'carback': AUDIO.world('cardoor', e.x, e.y); break;
    case 'lead': {
      const c = CUST[e.c]; if (e.left > 0) { if (CAM.z > 0.3) fxText(e.x, e.y, 'One more call', '#bfeee8', 'handshake'); break; }
      AUDIO.sfx('lead'); fxRing(e.x, e.y + 30, '#bfeee8', 60); fxText(e.x, e.y, S.level >= c.lvl ? 'Ready to sign!' : 'Won over', '#bfeee8', 'handshake');
      toast(`${esc(e.w.name)} has won over <b>${esc(c.name)}</b>. ${S.level >= c.lvl ? 'They are ready to sign: look under Customers.' : 'They will sign as soon as you reach ' + lvl1(c.lvl) + '.'}`, false, 'handshake'); break;
    }
    case 'visit': AUDIO.world('tip', e.x, e.y); if (CAM.z > 0.3) fxText(e.x, e.y, 'Bigger order next', '#bfeee8', 'handshake'); break;
    case 'talks': {
      const pd = PROD[e.p]; AUDIO.sfx('lead'); fxRing(e.x, e.y + 30, '#ffe9a0', 70);
      toast(`${esc(e.w.name)} has opened talks with the <b>${pd.one.toLowerCase()} farm</b>. ${S.level >= pd.i ? 'They are ready to sign: look under Farms.' : 'They will sign as soon as you reach ' + lvl1(pd.i) + '.'}`, false, 'tag'); break;
    }
    case 'deal': {
      const pd = PROD[e.p]; AUDIO.sfx('deal'); fxBurst(e.x, e.y + 30, '#f8d048', 14, 100); fxText(e.x, e.y, DEAL_NAME[e.lv], '#ffe48a', 'tag');
      toast(`${esc(e.w.name)} has talked the ${pd.one.toLowerCase()} farm round to <b>${DEAL_NAME[e.lv].toLowerCase()}</b>. Every case of ${pd.name.toLowerCase()} is now worth ${Math.round(dealPay() * e.lv * 100)}% more.`, false, 'tag'); break;
    }
    case 'haggle': if (CAM.z > 0.3) fxText(e.x, e.y, e.left + (e.left === 1 ? ' more visit' : ' more visits'), '#ffe9a0', 'tag'); break;
    default: onGameEvent4(e);
  }
}

// ---------------------------------------------------------------- a company carried over from before the office
function officeNote(then) {
  const m = S.office && S.office.moved;
  if (!m || !UI.inGame || modalOpen()) { if (then) then(); return; }
  S.office.moved = null; UI.paused = true; AUDIO.sfx('quest');
  const card = (icon, t, s) => `<div class="card" style="text-align:left"><div class="row">${iconImg(icon, 'lg')}<div class="grow"><div class="t">${t}</div><div class="s">${s}</div></div></div></div>`;
  modal(`<div class="burst">${iconImg('phone', 'xl')}</div><h2>The office has opened</h2><p class="p">A new wing has gone up across the driveway, and your company has moved in just as you left it. Nothing you had has been lost.</p>
    ${card('clipboard', `${m.clerks} order ${m.clerks === 1 ? 'clerk has' : 'clerks have'} started, on the house`, 'Orders now come in by telephone, and a clerk keys each one before it can be picked. ' + (m.typing ? 'Yours come ready trained for a company of your size. ' : '') + 'Later on an EDI link takes the typing over.')}
    ${m.field ? card('handshake', 'A sales rep and a buyer, on the house', 'Reps call on businesses before they will sign, and look in on your customers so they order more. Buyers open talks with new farms and haggle for better terms.') : card('handshake', 'Sales reps and buyers', 'Before long, new customers and farms will want a visit before they sign. Reps and buyers can be hired under Team.')}
    ${card('check', 'Everybody you could already sign still can be', 'Every customer and farm that was open to you has been called on for you.')}
    <div class="btns"><button class="btn green" data-a="ok">Show me round</button></div>`, () => {
    closeModal(); UI.paused = false; saveGame(); flyTo({ x: lotX(13), y: lotY(20.4), z: clamp(CAM.vw / (23 * T), 0.45, 1) }, 1.6);
    if (then) setTimeout(then, 4200);
  });
}
// a new company: point out the clerk, who is out of sight of the shed
function officeHello() {
  if (!UI.inGame || S.playTime > 60) return;
  const w = workersOf('desk')[0]; if (!w) return;
  toast(`Orders come in by telephone. <b>${esc(w.name)}</b> keys them in at the office across the driveway, and then they can be picked.`, false, 'phone');
}
;(window.__stage = window.__stage || []).push('ui3.js loaded');
