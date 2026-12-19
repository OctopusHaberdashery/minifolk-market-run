// Minifolk Market Run — panels, alerts and messages for what 0.6 added (the rules are in plus.js).
'use strict';

Object.assign(UPG_ICON, { highbay: 'rack', charger: 'bolt', ethylene: 'banana', foodbank: 'heart' });
Object.assign(NIGHT_LINES, { qc: 'Sent back a load nobody else would have spotted.', check: 'Counted every order twice and found them all right.' });
const pct = v => Math.round(v * 100) + '%';
const daysText = d => (d < 0.95 ? Math.max(1, Math.round(d * 24)) + ' hours' : (Math.round(d * 10) / 10) + (d < 1.05 ? ' day' : ' days'));

// ---------------------------------------------------------------- numbers that tick while a panel is open
function liveVal4(a, b) {
  switch (a) {
    case 'room': { const r = roomAt(b); return r ? roomUsed(r) + ' / ' + roomCap(r) + ' cases' : ''; }
    case 'roomb': { const r = roomAt(b); return r ? roomUsed(r) / roomCap(r) : 0; }
    case 'fresh': { const r = RT.rackAt[b]; if (!r || !r.stock) return 'Empty'; const g = rackAge(r), left = lifeOf(r.p) * (1 - g.f); return (g.f > TIRED ? 'Tired: the oldest case has ' : 'The oldest case keeps another ') + daysText(left) + (g.f > TIRED ? ' left' : '') + (g.tired ? ' · ' + g.tired + ' marked down' : '') + (g.ripe ? ' · ' + g.ripe + ' ripe' : ''); }
    case 'freshb': { const r = RT.rackAt[b]; return r && r.stock ? 1 - rackAge(r).f : 0; }
    case 'en': { const w = findWorker(b); return w && w.en != null ? (w.brk ? 'Having a cup of tea' : w.en > 0.6 ? 'Fresh as a daisy' : w.en > 0.2 ? 'Getting on with it' : 'Ready for a cup of tea') : ''; }
    case 'enb': { const w = findWorker(b); return w ? w.en || 0 : 0; }
    case 'batb': { const w = findWorker(b); return w ? w.bat || 0 : 0; }
    case 'tend': { const of = S.tender.offer; return of ? 'Bids close in ' + fmtTime(Math.max(1, of.until - S.t)) : 'Closed'; }
    case 'wob': { const cs = S.cust[b]; return cs && cs.wob ? fmtTime(Math.max(1, cs.wob - S.t)) + ' to change their mind' : ''; }
  }
  return '';
}

// ---------------------------------------------------------------- the team
function plusTeamCard(role) {
  const st = S.stats;
  if (role === 'recv') {
    const n = S.forks, mx = forkMax(), full = n >= FORK_MAX || (n >= mx && S.level >= FORK_LVL);
    return `<div class="card ${S.level < FORK_LVL ? 'locked' : ''}"><div class="row">${iconImg('forklift', 'lg')}<div class="grow"><div class="t">Forklifts · ${n}</div><div class="s">A receiver on a forklift moves a whole pallet at a time (${Math.max(24, Math.round(carryOf('recv') * 2.5))} cases) and drives half as fast again as walking. It stops to charge now and then.${n >= mx && n < FORK_MAX && S.level >= FORK_LVL ? ' One for each receiver, and a charger for each on the dock wall: a bigger team or building takes more.' : ''}</div></div>${full ? '<span class="chip ok">All bought</span>' : buyBtn('fork', '', forkCost(n), 'Buy', needLv(FORK_LVL))}</div></div>`;
  }
  if (role === 'qc') return `<div class="card"><div class="row">${iconImg('clipboard', 'lg')}<div class="grow"><div class="t">What they have found</div><div class="s">${fmt(st.loads)} loads looked over · ${fmt(st.rejected)} poor cases sent back to the farm, with a credit for each · ${fmt(st.poor)} got on to the racks unseen.</div></div></div><p class="s" style="margin:.4rem 0 0">A load nobody looks at has a few poor cases in it, more from a Good-grade farm than a Prize-winning one, and more out of season. Poor cases are tired almost at once: they sell marked down, or go off on the rack.</p></div>`;
  if (role === 'check') return `<div class="card"><div class="row">${iconImg('check', 'lg')}<div class="grow"><div class="t">Accuracy · ${pct(accuracy())}</div><div class="s">${fmt(st.checks)} orders checked · ${fmt(st.caught)} wrong cases caught on the staging floor · ${fmt(st.wrong)} orders went out wrong.</div></div></div><p class="s" style="margin:.4rem 0 0">Pickers slip up now and then, less with a supervisor, less when trained, more when they are tired. A wrong order means a refund and a credit note for the office to type. A checked order never goes out wrong. Drivers give the checker ${CHECK_WAIT} seconds before they take an order anyway.</p></div>`;
  return '';
}
function plusRoleText(w) {
  return w.role === 'qc' ? '<p class="s">Looks every load over at the dock door. The receivers wait a moment for the nod.</p>' : '<p class="s">Works along the staging floor with a clipboard, oldest order first.</p>';
}
function plusWorkerCard(w) {
  const tr = TRAITS[w.trait], g = w.gr || 0; let h = '';
  if (tr) h += `<div class="card"><div class="row">${iconImg('star', 'lg')}<div class="grow"><div class="t">${tr.name}</div><div class="s">${tr.text}</div></div></div></div>`;
  h += `<div class="card"><div class="row">${iconImg('book', 'lg')}<div class="grow"><div class="t">${GRADE_NAME[g]} ${ros3(g)}</div><div class="s">${g >= 3 ? 'Nothing more a course can teach.' : 'A course makes ' + esc(w.name) + ' 3% quicker on their feet, 6% quicker with their hands and less likely to slip up.'}</div></div>${g >= 3 ? '<span class="chip ok">Expert</span>' : buyBtn('train', w.id, trainCost(w), 'Train')}</div></div>`;
  if (FLOOR[w.role]) h += `<div class="card"><div class="row">${iconImg('cup', 'lg')}<div class="grow"><div class="t" data-live="en:${w.id}"></div>${liveBar('enb:' + w.id)}<div class="s">A tea break by the lockers every few minutes. Rested people are quicker; tired ones are slower and make mistakes.</div></div></div></div>`;
  if (w.fork) h += `<div class="card"><div class="row">${iconImg('forklift', 'lg')}<div class="grow"><div class="t">Drives a forklift</div>${liveBar('batb:' + w.id)}<div class="s">Battery. It goes on charge at the dock wall when it runs low.</div></div></div></div>`;
  if (LEAD_ROLES.includes(w.role) && supAllowed(w.role)) {
    const ok = canPromote(w), lead = ROLES[w.role].lead;
    h += `<div class="card"><div class="row">${iconImg('clipboard', 'lg')}<div class="grow"><div class="t">${w.promo ? 'Finishing up, then taking the clipboard' : 'Promote to ' + lead}</div><div class="s">${w.promo ? '' : ok ? `Half the price of hiring one in, and ${esc(w.name)} already knows the floor. You will be one ${ROLES[w.role].name.toLowerCase()} short.` : 'Somebody with a badge or a course behind them can be promoted for half the price of hiring a lead in.'}</div></div>${w.promo ? '' : ok ? buyBtn('promote', w.id, promoCost(w.role), 'Promote') : ''}</div></div>`;
  }
  return h;
}

// ---------------------------------------------------------------- the depot
function plusDepotCards() {
  const st = S.stats; let tired = 0, n = 0; for (const r of S.racks) { tired += rackAge(r).tired; n += r.stock; }
  let h = `<div class="card ${S.level < ROOM_LVL ? 'locked' : ''}"><div class="row">${iconImg('banana', 'lg')}<div class="grow"><div class="t">Ripening rooms · ${S.rooms.length}/${ROOM_MAX}</div><div class="s">${S.level < ROOM_LVL ? 'From ' + lvl1(ROOM_LVL) + '.' : 'Tomatoes, bananas, avocados, peaches, pears and mangoes come in green. A spell in a ripening room and they go out ready to eat, for ' + pct(RIPE_PAY) + ' more. Tap an empty spot on the floor to build one (' + fmt(roomCost(S.rooms.length)) + ' coins).'}</div></div></div></div>`;
  h += `<div class="card"><div class="row">${iconImg('clock', 'lg')}<div class="grow"><div class="t">Freshness</div><div class="s">${fmt(n)} cases on the racks, ${tired ? tired + ' of them tired and marked down' : 'none of them tired'}. ${fmt(st.spoiled)} have gone off so far${upLv('foodbank') ? ', ' + fmt(st.bank) + ' given to the food bank' : ''}. Pickers always take the oldest first. Crisp cases sell for ${pct(CRISP_PAY)} more, tired ones for ${pct(TIRED_CUT)} less, and the cold room keeps everything twice as long.</div></div></div></div>`;
  return h;
}
function plusRackCard(r) {
  return `<div class="card"><div class="row">${iconImg('clock', 'lg')}<div class="grow"><div class="t">${PROD[r.p].name} keep ${daysText(lifeOf(r.p))}${isCold(r.slot) ? ', twice that in here' : ''}</div><div class="s" data-live="fresh:${r.slot}"></div>${liveBar('freshb:' + r.slot)}</div></div></div>`;
}
function plusSlotExtra() {
  if (S.level < ROOM_LVL) return '';
  const full = S.rooms.length >= ROOM_MAX;
  return `<div class="sec">Or something else</div><div class="card"><div class="row">${iconImg('banana', 'lg')}<div class="grow"><div class="t">A ripening room</div><div class="s">Holds ${ROOM_CAP[0]} cases of green fruit while it ripens. ${full ? 'You have as many as the depot can run.' : ''}</div></div>${full ? '' : buyBtn('room', '', roomCost(S.rooms.length), 'Build')}</div></div>`;
}
PANELS.room = {
  valid: p => !!roomAt(p.id),
  head(p) { const r = roomAt(p.id); return `${iconImg('banana')}<h2>Ripening room<small>Size ${r.lv + 1} of ${ROOM_CAP.length}</small></h2>`; },
  body(p) {
    const r = roomAt(p.id), top = r.lv >= ROOM_CAP.length - 1, rd = ripeDays();
    let h = `<div class="card"><div class="row"><div class="grow"><div class="t" data-live="room:${r.slot}"></div>${liveBar('roomb:' + r.slot, 'big')}</div></div></div>`;
    h += r.lots.length ? r.lots.map(l => { const f = clamp((S.day - l[2]) / rd, 0, 1); return `<div class="hbar">${iconImg(l[0])}<span class="nm">${l[1]} ${PROD[l[0]].name.toLowerCase()}</span><div class="trk"><i style="width:${(f * 100).toFixed(0)}%"></i></div><span class="v">${f >= 1 ? 'Ripe' : daysText(rd * (1 - f))}</span></div>`; }).join('') : '<p class="s">Empty. The next load of green fruit comes here, once the racks can spare it.</p>';
    h += `<div class="card"><div class="row">${iconImg('rack', 'lg')}<div class="grow"><div class="t">${top ? 'As big as they come' : 'A bigger room'}</div><div class="s">${top ? `Holds ${roomCap(r)} cases.` : `Holds ${ROOM_CAP[r.lv + 1]} cases instead of ${roomCap(r)}.`}</div></div>${top ? '<span class="chip ok">Best</span>' : buyBtn('uproom', r.slot, roomUpCost(r), 'Build')}</div></div>`;
    return h + `<p class="s">A load takes ${daysText(rd)} to ripen. When it is ready a receiver carries it to its rack, and it sells for ${pct(RIPE_PAY)} more. If the racks are nearly bare, fruit skips the room and goes out green.</p>`;
  },
  click(a, v, el) { plusClick(a, v, el); },
};

// ---------------------------------------------------------------- customers: the rival, and tenders
function plusCustTop() {
  let h = '';
  if (rivalOn()) {
    const sh = rivalShare(), tot = Math.max(1, sh.mine + sh.theirs);
    h += `<div class="card"><div class="row">${iconImg('flag', 'lg')}<div class="grow"><div class="t">You ${pct(sh.mine / tot)} · ${RIVAL} ${pct(sh.theirs / tot)}</div><div class="bar"><i style="width:${(sh.mine / tot * 100).toFixed(0)}%"></i></div><div class="s">Of the businesses you could be serving. Theirs take two calls from a rep and cost a quarter more to sign. Two late orders running and ${RIVAL} comes knocking on one of yours. Won ${S.rival.won}, lost ${S.rival.lost}.</div></div></div></div>`;
    for (const id in S.cust) { const cs = S.cust[id]; if (cs.signed && cs.wob && W.cust[id]) h += `<div class="card sel"><div class="row">${iconImg('warn', 'lg')}<div class="grow"><div class="t">${esc(CUST[id].name)} is listening to ${RIVAL}</div><div class="s">Get their next order there on time, or send a rep round. <span data-live="wob:${id}"></span>.</div></div>${findBtn(W.cust[id].x, W.cust[id].y - 40, 0.55)}</div></div>`; }
  }
  const of = S.tender.offer;
  if (of && CUST[of.c]) {
    h += `<div class="card sel"><div class="row">${iconImg('ledger', 'lg')}<div class="grow"><div class="t">Tender: ${esc(CUST[of.c].name)}</div><div class="s">${of.q} cases a day for ${of.days} days, on top of their usual orders. Deliver at least four in five on time for a bonus of half the contract; fall short and there is a penalty. <span data-live="tend"></span>.</div></div></div><div class="row wrap" style="margin-top:.4rem">${[0, 1, 2].map(k => `<button class="btn sm ${k === 1 ? 'green' : ''}" data-a="bid" data-v="${k}">${BID_NAME[k]} +${pct(BID_PREM[k])} · ${pct(bidOdds(k))} chance</button>`).join('')}</div><p class="s" style="margin:.3rem 0 0">A richer price is harder to win. Stars with the customer and more reps on the road both help.</p></div>`;
  }
  for (const ct of S.tender.live) if (CUST[ct.c]) h += `<div class="card"><div class="row">${iconImg('ledger', 'lg')}<div class="grow"><div class="t">Contract: ${esc(CUST[ct.c].name)}</div><div class="s">${ct.q} cases a day at +${pct(ct.prem)} · ${ct.days - ct.left} of ${ct.days} days sent · ${ct.ok} on time${ct.late ? ', ' + ct.late + ' late' : ''} · needs ${Math.ceil(ct.days * 0.8)}</div></div></div></div>`;
  let sore = 0; for (const id in S.cust) if (S.cust[id].sore) sore++;
  if (sore) h += `<p class="s">${sore} ${sore === 1 ? 'customer is' : 'customers are'} waiting for a credit note after a wrong order, and ordering a fifth less until the office types it.</p>`;
  return h;
}
function rivalLine(c) { return rivalHolds(c) ? `<br><span class="chip" style="font-size:.78rem;margin-top:.15rem">${iconImg('flag', 'sm')}${S.rival.held[c.id] ? 'Went to ' + RIVAL : 'Buys from ' + RIVAL}</span>` : ''; }

// ---------------------------------------------------------------- the office: quality, and the calendar
function qualityBody() {
  const st = S.stats, tot = st.onTime + st.late;
  let h = `<div class="tiles"><div class="tile"><b>${pct(accuracy())}</b>orders right</div><div class="tile"><b>${tot ? pct(st.onTime / tot) : '—'}</b>on time</div><div class="tile"><b>${fmt(st.spoiled)}</b>cases gone off</div>
    <div class="tile"><b>${fmt(st.rejected)}</b>sent back at the dock</div><div class="tile"><b>${fmt(st.caught)}</b>mistakes caught</div><div class="tile"><b>${fmt(st.refund)}</b>coins refunded</div>
    <div class="tile"><b>${fmt(st.ripe)}</b>cases ripened</div><div class="tile"><b>${fmt(st.credits)}</b>credit notes typed</div><div class="tile"><b>${fmt(st.tenders)}</b>contracts seen through</div></div>`;
  if (S.slips > 0) h += `<p class="p">${S.slips} credit ${S.slips === 1 ? 'note is' : 'notes are'} waiting to be typed. ${paperless() ? '' : 'A clerk does it between orders.'}</p>`;
  h += '<div class="sec">How to keep these up</div><p class="s"><b>Inspectors</b> stop poor cases at the dock. <b>Checkers</b> stop wrong orders at the staging floor. A <b>cold room</b> and quick turnover stop cases going off. <b>Ripening rooms</b> turn green fruit into ready-to-eat. All four are under Team and Depot.</p>';
  return h + '<div class="btns"><button class="btn sm" data-a="goto" data-v="team:qc">Inspectors</button><button class="btn sm" data-a="goto" data-v="team:check">Checkers</button><button class="btn sm" data-a="goto" data-v="calendar">Calendar</button></div>';
}
PANELS.calendar = {
  head: () => `${iconImg(SEASON_ICON[seasonNow()])}<h2>${dateText()}<small>${clockOf()} · ${WXK[S.wx.k].name || ''}</small></h2>`,
  body() {
    const s = seasonNow(), h0 = holidayNow(), nx = holidayNext(), mine = Object.keys(S.farms).sort((a, b) => PROD[a].i - PROD[b].i);
    const best = mine.filter(p => seasonPay(p) > 1), poor = mine.filter(p => seasonPay(p) < 1);
    let h = '';
    if (h0) h += `<div class="card sel"><div class="row">${iconImg('bunting', 'lg')}<div class="grow"><div class="t">Today: ${h0.name}</div><div class="s">${h0.text}</div></div></div></div>`;
    if (nx) h += `<div class="card"><div class="row">${iconImg('gift', 'lg')}<div class="grow"><div class="t">${nx.h.name} in ${nx.days} ${nx.days === 1 ? 'day' : 'days'}</div><div class="s">${nx.h.text} Have the racks full.</div></div></div></div>`;
    if (MOD.season != null) h += `<p class="p">It is always ${SEASONS[s].toLowerCase()} here.</p>`;
    h += `<div class="sec">At its best in ${SEASONS[s].toLowerCase()}</div><div class="row wrap">${best.map(p => `<span class="chip ok">${iconImg(p, 'sm')}${PROD[p].name} +10%</span>`).join('') || '<span class="s">Nothing you stock yet.</span>'}</div>`;
    if (poor.length) h += `<div class="sec">Out of season</div><div class="row wrap">${poor.map(p => `<span class="chip">${iconImg(p, 'sm')}${PROD[p].name} −8%</span>`).join('')}</div>`;
    h += '<div class="sec">The year</div>' + [2, 3, 0, 1].map(k => { const hol = HOLS.find(q => q.s === k); return `<div class="hbar">${iconImg(SEASON_ICON[k])}<span class="nm" style="${k === s ? 'font-weight:800' : ''}">${SEASONS[k]}</span><span class="s" style="flex:1">${PRODUCTS.filter(p => PEAK[p.id] === k && p.i <= S.level + 2).slice(0, 5).map(p => iconImg(p.id, 'sm')).join('')}${hol ? ' · ' + hol.name + ', day ' + hol.d : ''}</span></div>`; }).join('');
    return h + `<p class="s">A season is ${SEASON_LEN} days and a year is ${YEAR}. Produce in season sells for more, loads quicker at the farm and comes in sounder. Out of season it is the other way about.</p>`;
  },
};

// ---------------------------------------------------------------- buttons anywhere
function plusClick(a, v, el) {
  if (a === 'train') tryBuy(el, () => trainWorker(+v));
  else if (a === 'promote') { if (tryBuy(el, () => promote(+v))) toast('Promoted. They will finish what they are doing and pick up the clipboard.', false, 'clipboard'); }
  else if (a === 'fork') tryBuy(el, () => buyFork());
  else if (a === 'uproom') tryBuy(el, () => upRoom(+v));
  else if (a === 'bid') { AUDIO.sfx('buy'); bidTender(+v); renderPanel(true); }
  else return false;
  return true;
}
function plusAlerts(add) {
  const of = S.tender.offer; if (of && CUST[of.c]) add('good', 'ledger', 'A tender: ' + esc(CUST[of.c].name), 'customers:home');
  for (const id in S.cust) if (S.cust[id].signed && S.cust[id].wob) { add('bad', 'flag', esc(CUST[id].name) + ' may leave', 'customers:' + (CUST[id].town || 'home')); break; }
  if (S.slips >= 4 && !paperless()) add('bad', 'ledger', S.slips + ' credit notes to type', 'office:quality');
}

// what a level opens up, for the level-up card and the Goals tab
function plusUnlocks(L, out) {
  if (L === ROLES.check.lvl) out.push(['check', 'Checkers']);
  if (L === ROOM_LVL) out.push(['banana', 'Ripening rooms']);
  if (L === ROLES.qc.lvl) out.push(['clipboard', 'Inspectors']);
  if (L === RIVAL_LVL) out.push(['flag', 'A rival: ' + RIVAL]);
  if (L === TENDER_LVL) out.push(['ledger', 'Tenders']);
  if (L === FORK_LVL) out.push(['forklift', 'Forklifts']);
}

// ---------------------------------------------------------------- things that happen
function onGameEvent4(e) {
  const near = CAM.z > 0.42, open = R.roofA < 0.5, see = near && open;
  switch (e.t) {
    case 'spoil': if (see) fxText(e.x, e.y, '−' + e.n + (e.bank ? ' to the food bank' : ' gone off'), e.bank ? '#bfeee8' : '#ffb4a8', e.p); if (e.n >= 10 && !UI.spoilT) { UI.spoilT = 1; setTimeout(() => { UI.spoilT = 0; }, 90000); toast(`${e.n} cases of <b>${PROD[e.p].name.toLowerCase()}</b> sat too long and went off. A smaller rack, or the cold room, would save them.`, true, e.p); } break;
    case 'reject': AUDIO.world('shelf', e.x, e.y); if (see) fxText(e.x, e.y, e.n + ' sent back', '#bfeee8', 'clipboard'); break;
    case 'passed': if (see) fxText(e.x, e.y, 'Sound', '#d8f5c8', 'check'); break;
    case 'caught': AUDIO.world('stage', e.x, e.y); if (see) fxText(e.x, e.y, e.n + ' put right', '#ffe9a0', 'check'); break;
    case 'checked': if (see) fxText(e.x, e.y, 'All there', '#d8f5c8', 'check'); break;
    case 'wrong': AUDIO.sfx('error'); if (CAM.z > 0.25) fxText(e.x, e.y, e.n + ' wrong: −' + fmt(e.coins), '#ffb4a8', 'warn'); if (!UI.wrongT) { UI.wrongT = 1; setTimeout(() => { UI.wrongT = 0; }, 120000); toast(`<b>${esc(CUST[e.c].name)}</b> got ${e.n} wrong ${e.n === 1 ? 'case' : 'cases'} and wants ${fmt(e.coins)} coins back. A checker on the staging floor would have caught it.`, true, 'warn'); } break;
    case 'credit': if (near) fxText(e.x, e.y, 'Credit note sent', '#e6dcfa', 'ledger'); break;
    case 'forklift': AUDIO.sfx('buy'); fxRing(e.x, e.y, '#f8c838', 60); break;
    case 'trained': AUDIO.sfx('badge'); fxRing(e.x, e.y + 30, '#bfeee8', 40); fxText(e.x, e.y, GRADE_NAME[e.w.gr || 0], '#bfeee8', 'book'); break;
    case 'promoted': AUDIO.sfx('hire'); celebrate({ title: e.name + ' is now ' + (/^[AEIOU]/.test(ROLES[e.role].lead) ? 'an ' : 'a ') + ROLES[e.role].lead, sub: 'Promoted from the floor', icon: 'clipboard' }); break;
    case 'courted': AUDIO.sfx('ring'); toast(`<b>${esc(CUST[e.c].name)}</b> has had two late orders running, and ${RIVAL} has come knocking. Get the next one there on time, or send a rep round.`, true, 'flag'); break;
    case 'stayed': if (CAM.z > 0.25) fxText(e.x, e.y, 'Staying with you', '#d8f5c8', 'heart'); break;
    case 'lost': AUDIO.sfx('error'); toast(`<b>${esc(CUST[e.c].name)}</b> has gone over to ${RIVAL}. A rep can win them back.`, true, 'flag'); break;
    case 'poached': AUDIO.sfx('lead'); if (CAM.z > 0.25) fxText(e.x, e.y, 'Won from ' + RIVAL, '#ffe9a0', 'flag'); break;
    case 'tender': AUDIO.sfx('ring'); toast(`<b>${esc(CUST[e.c].name)}</b> is putting a few days' business out to tender. Bid under Customers.`, false, 'ledger'); break;
    case 'tenderwon': AUDIO.sfx('deal'); celebrate({ title: 'Tender won!', sub: `${CUST[e.c].name}: ${e.days} days at +${pct(e.prem)}`, icon: 'ledger' }); break;
    case 'tenderlost': toast(e.late ? `The tender from <b>${esc(CUST[e.c].name)}</b> closed without a bid from you. ${RIVAL} took it.` : `${RIVAL} undercut you for <b>${esc(CUST[e.c].name)}</b>'s tender. A keener price next time?`, true, 'ledger'); break;
    case 'ctpay': if (CAM.z > 0.25) fxText(e.x, e.y, 'Contract +' + fmt(e.coins), '#ffe9a0', 'ledger'); break;
    case 'ctdone': AUDIO.sfx('deal'); celebrate({ title: 'Contract seen through', sub: `${CUST[e.c].name}: ${e.ok} of ${e.days} on time · +${fmt(e.coins)} coins`, icon: 'ledger' }); break;
    case 'ctfail': AUDIO.sfx('error'); toast(`The contract with <b>${esc(CUST[e.c].name)}</b> fell short: ${e.ok} of ${e.days} on time. A penalty of ${fmt(e.coins)} coins.`, true, 'ledger'); break;
    case 'season': flushChunks(); if (typeof seasonArt === 'function') seasonArt(); AUDIO.sfx('town'); celebrate({ title: SEASONS[e.s], sub: (inSeason().filter(p => S.farms[p]).map(p => PROD[p].name).slice(0, 3).join(', ') || 'A new season') + (inSeason().some(p => S.farms[p]) ? ' at their best' : ''), icon: SEASON_ICON[e.s] }); break;
    case 'holiday': AUDIO.sfx('town'); celebrate({ title: e.h.name, sub: e.h.text, icon: 'bunting' }); break;
    case 'weekdone': weekDone(e); break;
  }
}

// ---------------------------------------------------------------- starting a company: which kind?
const WEEK_KEY = 'minifolk_market_run_weekly';
function weekBest(wk) { try { const d = JSON.parse(localStorage.getItem(WEEK_KEY) || '{}'); return d.wk === wk ? d.best || 0 : 0; } catch (e) { return 0; } }
function weekDone(e) {
  const best = weekBest(e.wk), beat = e.score > best;
  if (beat) { try { localStorage.setItem(WEEK_KEY, JSON.stringify({ wk: e.wk, best: e.score })); } catch (err) { } }
  UI.paused = true;
  modal(`<div class="burst">${iconImg('rosette', 'xl')}</div><h2>${fmt(e.score)} cases</h2><p class="p">That is your score for this week's challenge: every case delivered in the first ${Math.round(WEEK_LEN / 60)} minutes.<br><br>${beat ? (best ? `Your best this week was ${fmt(best)}. A new record!` : 'The first score of the week. Can you beat it?') : `Your best this week is still ${fmt(best)}.`}<br>The company is yours to keep playing.</p><div class="btns"><button class="btn green" data-a="ok">Carry on</button></div>`, () => { closeModal(); UI.paused = false; });
}
function modeName(m) { return !m || m.id === 'classic' ? '' : SCEN[m.id] ? SCEN[m.id].name : ''; }
function pickStart(slot) {
  const wk = weekNow(), rules = weekRules(wk), best = weekBest(wk);
  const card = (id, text) => `<div class="card slot" data-a="${id}" style="cursor:pointer">${iconImg(id === 'classic' ? 'apple' : id === 'thin' ? 'coin' : id === 'heat' ? 'sun' : 'rosette', 'xl')}<div class="grow"><div class="t">${SCEN[id].name}</div><div class="s">${text}</div></div><button class="btn sm ${id === 'classic' ? 'green' : ''}" data-a="${id}">Start</button></div>`;
  modal(`<h2>What kind of company?</h2>${card('classic', SCEN.classic.text)}${card('thin', SCEN.thin.text)}${card('heat', SCEN.heat.text)}${card('week', `<b>${WEEK_RULES[rules[0]].name}</b> and <b>${WEEK_RULES[rules[1]].name.toLowerCase()}</b>: ${WEEK_RULES[rules[0]].text}, and ${WEEK_RULES[rules[1]].text}. The same for everyone until Monday. Your score is the cases you deliver in the first ${Math.round(WEEK_LEN / 60)} minutes.${best ? ' Your best: ' + fmt(best) + '.' : ''}`)}<div class="btns"><button class="btn" data-a="back">Back</button></div>`, a => {
    if (a === 'back') { closeModal(); return; }
    if (!SCEN[a]) return;
    closeModal(); startGame(slot, true, a === 'week' ? { id: 'week', wk, rules } : { id: a });
  });
}
// what comes along on a voyage, on top of the scrapbook
function pickKeepsake() {
  const left = Object.keys(PERKS).filter(k => !perk(k)); if (!left.length) { voyage(); return; }
  const three = left.slice(0, 3); UI.paused = true;
  modal(`<div class="burst">${iconImg('gift', 'xl')}</div><h2>One keepsake</h2><p class="p">Something from ${cityName()} to take along. It stays with this company from city to city.</p>${three.map(k => `<div class="card slot" data-a="${k}" style="cursor:pointer">${iconImg(k === 'tips' ? 'heart' : k === 'legs' ? 'boots' : k === 'purse' ? 'coin' : k === 'fresh' ? 'snow' : 'book', 'xl')}<div class="grow"><div class="t">${PERKS[k].name}</div><div class="s">${PERKS[k].text}</div></div><button class="btn sm green" data-a="${k}">Take</button></div>`).join('')}`, a => { if (!PERKS[a]) return; closeModal(); UI.paused = false; voyage(a); });
}

// ---------------------------------------------------------------- a company carried over from before 0.6
function plusNote(then) {
  const done = () => { if (then) then(); };
  if (!S.plus || !S.plus.moved) { done(); return; }
  S.plus.moved = 0; UI.paused = true;
  modal(`<div class="burst">${iconImg('leaf', 'xl')}</div><h2>New in the depot</h2><p class="p" style="text-align:left">Your company has come through to 0.6 as it was. A few things are new:<br><br>
    <b>Freshness.</b> Every case has a shelf life now. Pickers take the oldest first; crisp cases sell for a little more and tired ones for less.<br>
    <b>Inspectors and checkers</b> can be hired under Team, to stop poor cases at the dock and wrong orders at the door.<br>
    <b>Ripening rooms and forklifts</b> are under Depot and Team.<br>
    <b>The seasons</b> turn every ${SEASON_LEN} days. Tap the clock for the calendar.<br>
    <b>${RIVAL}</b> is after the same customers, and big accounts now put work out to <b>tender</b>.<br>
    <b>Your team</b> each have a knack, can be trained, and can be promoted to lead.<br><br>Nobody you could already sign has gone to the rival behind your back.</p><div class="btns"><button class="btn green" data-a="ok">Lovely</button></div>`, () => { closeModal(); UI.paused = false; saveGame(); done(); }, () => { closeModal(); UI.paused = false; done(); });
}
;(window.__stage = window.__stage || []).push('ui4.js loaded');
