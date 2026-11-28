// Global Dominion — dialogs: events, diplomatic proposals, calls to arms, coups, independence movements,
// peace conferences, territorial exchanges and organisation founding.
import { G, C, owned, provName, tagAt, atWar, sideOf } from '../game/core.js';
import { h, clear, $, fmtMoney, fmtPct, fmtNum, fmtDate } from '../util.js';
import { flagEl } from './flags.js';
import { answerPlayerEvent } from '../game/events.js';
import { execute, ACTIONS, act, createFaction, ORG_TYPES, evaluate, addOpinion } from '../game/diplomacy.js';
import { joinWar, finishPlayerPeace, endWar } from '../game/war.js';
import { changeGovernment, releaseNation, startRebellion, ideologyShares } from '../game/politics.js';
import { IDEO_INFO, IDEOLOGIES } from '../data/countries.js';

export class Dialogs {
  constructor(app) { this.app = app; this.stack = $('#eventStack'); }
  modal(build, opts = {}) {
    const m = $('#modal'), box = $('#modalBox');
    clear(box); m.classList.remove('hidden'); document.body.classList.add('modal-open');
    const close = () => { m.classList.add('hidden'); document.body.classList.remove('modal-open'); clear(box); opts.onClose?.(); };
    build(box, close);
    if (!opts.sticky) m.onclick = e => { if (e.target === m) close(); };
    else m.onclick = null;
    return close;
  }
  confirm(text, yes) {
    this.modal((b, close) => {
      b.append(h('h3', null, text), h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '12px' } },
        h('button', { class: 'btn', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { close(); yes(); } }, 'Confirm')));
    });
  }
  prompt(title, value, done) {
    this.modal((b, close) => {
      const inp = h('input', { type: 'text', value: value || '', style: { width: '100%' } });
      b.append(h('h3', null, title), inp, h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, h('button', { class: 'btn', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { close(); done(inp.value); } }, 'OK')));
      setTimeout(() => inp.focus(), 50);
    });
  }
  // ----------------------------------------------------------------------------- event popups
  eventCard(title, icon, text, options, opts = {}) {
    const app = this.app;
    if (app.settings.pauseOnEvents) app.pauseFor('event');
    const card = h('div', { class: 'event' });
    const done = () => { card.remove(); if (!this.stack.children.length) app.resumeFrom('event'); };
    card.append(h('div', { class: 'eh' }, opts.flag ? flagEl(opts.flag) : null, title), h('div', { class: 'eimg' }, icon), h('div', { class: 'eb' }, text));
    for (const o of options) card.append(h('button', { class: 'btn opt' + (o.primary ? ' primary' : ''), tip: o.tip || '', onclick: () => { done(); o.fn(); } }, o.text, o.sub ? h('small', null, o.sub) : null));
    this.stack.append(card);
    app.audio?.sfx('event');
  }
  showQueuedEvents() {
    const st = G.state;
    for (const pe of [...st.pendingEvents]) {
      if (pe.shown) continue;
      pe.shown = true;
      const icon = /war|Invasion|Strike|Attack|Barbarossa|Revolution|Civil/i.test(pe.title) ? '⚔' : /Ultimatum|Demands|Pact|Agreement/i.test(pe.title) ? '📜' : /Election|Party/i.test(pe.title) ? '🗳' : '📰';
      this.eventCard(pe.title, icon, pe.desc, pe.options.map(o => ({ text: o.text, sub: o.tip.join(' · '), fn: () => { const lines = answerPlayerEvent(pe, o.i); if (lines?.length) this.app.flash(lines.join(', ')); this.app.refreshAll(); } })), { flag: C(pe.tag) });
    }
  }
  systemEvent(e) {
    const st = G.state, app = this.app;
    const me = st.player && C(st.player);
    switch (e.id) {
      case 'proposal': {
        const from = C(e.from), A = ACTIONS[e.action];
        const ev = evaluate(e.action, e.from, e.to, e.params);
        this.eventCard(`Proposal from ${from.name}`, '🤝', `${from.name} (${from.leader.name}) proposes: ${A.name}${e.params?.faction ? ' — ' + e.params.faction.name : ''}${e.params?.provs ? ` (${e.params.provs.map(provName).join(', ')})` : ''}.`, [
          { text: 'Accept', primary: true, fn: () => { app.flash(execute(e.action, e.from, e.to, e.params)); app.refreshAll(); } },
          { text: 'Decline', fn: () => { addOpinion(e.from, e.to, -10, 'Rejected our proposal', 0.5, 30); if (e.action === 'cede' || e.action === 'puppet') G.state.justifications.push({ by: e.from, target: e.to, goal: 'claims', start: st.day, done: st.day }); } },
        ], { flag: from });
        break;
      }
      case 'call_to_arms': {
        const w = st.wars.find(x => x.id === e.war); if (!w) return;
        const from = C(e.from);
        const enemy = e.side === 'attackers' ? w.leaderD : w.leaderA;
        this.eventCard(`Call to Arms: ${w.name}`, '⚔', `${from.name} asks us to join the war against ${C(enemy).name}${e.side === 'defenders' ? ', honouring our commitment to defend them' : ''}.`, [
          { text: 'Join the war', primary: true, fn: () => { joinWar(w, e.side, st.player); app.refreshAll(); } },
          { text: 'Refuse', sub: 'Their opinion of us will fall sharply', fn: () => addOpinion(e.from, st.player, -40, 'Ignored call to arms', 0.5) },
        ], { flag: from });
        break;
      }
      case 'coup_threat': {
        const i = e.ideo;
        this.eventCard('Plot Against the Government', '🗡', `${IDEO_INFO[i].name} conspirators within the army are preparing to seize power. Our position is precarious.`, [
          { text: 'Purge the conspirators', sub: '−10% stability, −100 political power', fn: () => { me.stab = Math.max(0.02, me.stab - 0.1); me.pp = Math.max(0, me.pp - 100); me.ideoDrift = [...(me.ideoDrift || []), { ideo: i, amount: -0.02, until: st.day + 180 }]; } },
          { text: `Hand power to them (${IDEO_INFO[i].name})`, fn: () => { changeGovernment(me, i, 'coup'); app.refreshAll(); } },
        ], { flag: me });
        break;
      }
      case 'radical_victory': {
        const p = me.parties[e.party];
        this.eventCard('Election Upset', '🗳', `${p.name} (${IDEO_INFO[e.ideo].name}) has won the election. Its leaders promise to transform the state.`, [
          { text: 'Respect the result', sub: `Government becomes ${IDEO_INFO[e.ideo].name}`, fn: () => { me.ruling = e.party; changeGovernment(me, e.ideo, 'election'); app.refreshAll(); } },
          { text: 'Annul the election', sub: '−20% stability, −15% approval', fn: () => { me.stab = Math.max(0.02, me.stab - 0.2); me.approval = Math.max(0.02, me.approval - 0.15); } },
        ], { flag: me });
        break;
      }
      case 'independence': {
        const r = C(e.nat);
        this.eventCard(`Independence Movement: ${r.baseName}`, '✊', `The people of ${r.baseName} (${e.provs.length} provinces, unrest ${fmtPct(e.unrest, 0)}) demand independence.`, [
          { text: 'Grant independence', sub: 'They become a free nation (+stability, +international opinion)', fn: () => { releaseNation(e.nat, e.provs, { from: st.player, how: 'independence' }); me.stab = Math.min(1, me.stab + 0.04); app.refreshAll(); } },
          { text: 'Grant independence as our puppet', fn: () => { releaseNation(e.nat, e.provs, { from: st.player, how: 'released', puppetOf: st.player }); app.refreshAll(); } },
          { text: 'Suppress the movement', sub: e.unrest > 0.7 ? 'Risk of armed rebellion!' : '−5% stability', fn: () => { me.stab = Math.max(0.02, me.stab - 0.05); if (e.unrest > 0.7 && G.rng() < 0.5) startRebellion(me, e.nat, e.provs); } },
        ], { flag: me });
        break;
      }
      case 'peace_offer': {
        const w = st.wars.find(x => x.id === e.war); if (!w) return;
        const from = C(e.from);
        this.eventCard(`Peace Offer`, '🕊', `${from.name} offers ${e.type === 'white' ? 'a white peace, restoring pre-war borders' : 'to surrender'} in the ${w.name}.`, [
          { text: 'Accept', primary: true, fn: () => { endWar(w, e.type === 'white' ? null : sideOf(w, st.player)); app.refreshAll(); } },
          { text: 'Fight on', fn: () => {} },
        ], { flag: from });
        break;
      }
    }
  }
  // ----------------------------------------------------------------------------- peace conference
  peaceConference(warId, winnerSide) {
    const st = G.state, app = this.app;
    const w = st.wars.find(x => x.id === warId); if (!w) return;
    app.pauseFor('peace');
    const loserSide = winnerSide === 'attackers' ? 'defenders' : 'attackers';
    const losers = [...new Set([...w[loserSide], ...(w.cap || []).filter(t => !w[winnerSide].includes(t))])].filter(t => C(t)?.alive);
    const me = st.player;
    const deal = { by: me, winnerSide, provinces: {}, puppets: [], govs: {}, releases: [], reparations: {}, annexAll: [] };
    const pr = st.prov;
    this.modal((b, close) => {
      b.append(h('h2', null, `Peace Conference — ${w.name}`));
      b.append(h('p', { class: 'muted' }, 'As a victor you dictate terms. Occupied provinces can be annexed, given to allies or returned. Unclaimed occupied land returns to its owner. Allies take what they occupy.'));
      for (const L of losers) {
        const lc = C(L);
        const occ = owned(L).filter(p => tagAt(pr.ctrl[p]) && tagAt(pr.ctrl[p]) !== L);
        const mineOcc = occ.filter(p => tagAt(pr.ctrl[p]) === me);
        const card = h('div', { class: 'card' });
        card.append(h('div', { class: 'row' }, flagEl(lc), h('b', { class: 'grow' }, lc.name), h('span', { class: 'muted' }, `${occ.length}/${owned(L).length} provinces occupied`)));
        const opts = h('div', { class: 'row wrap' });
        const toggle = (label, on, off, isOn) => { const btn = h('button', { class: 'btn small' + (isOn() ? ' on' : ''), onclick: () => { isOn() ? off() : on(); btn.classList.toggle('on', isOn()); } }, label); return btn; };
        opts.append(toggle(`Annex our occupation (${mineOcc.length})`, () => mineOcc.forEach(p => deal.provinces[p] = me), () => mineOcc.forEach(p => delete deal.provinces[p]), () => mineOcc.length && mineOcc.every(p => deal.provinces[p] === me)));
        opts.append(toggle('Allies keep their occupation', () => occ.filter(p => tagAt(pr.ctrl[p]) !== me).forEach(p => deal.provinces[p] = tagAt(pr.ctrl[p])), () => occ.filter(p => tagAt(pr.ctrl[p]) !== me).forEach(p => delete deal.provinces[p]), () => occ.some(p => tagAt(pr.ctrl[p]) !== me && deal.provinces[p])));
        opts.append(toggle('Annex entire country', () => deal.annexAll.push(L), () => deal.annexAll.splice(deal.annexAll.indexOf(L), 1), () => deal.annexAll.includes(L)));
        opts.append(toggle('Make puppet', () => deal.puppets.push(L), () => deal.puppets.splice(deal.puppets.indexOf(L), 1), () => deal.puppets.includes(L)));
        opts.append(toggle(`Install ${IDEO_INFO[C(me).gov].name}`, () => deal.govs[L] = C(me).gov, () => delete deal.govs[L], () => !!deal.govs[L]));
        opts.append(toggle(`Reparations (${fmtMoney(lc.gdp * 0.1)})`, () => deal.reparations[L] = lc.gdp * 0.1, () => delete deal.reparations[L], () => !!deal.reparations[L]));
        // releasable nations inside the loser
        const rel = new Map();
        for (const p of owned(L)) { const nat = G.world.provinces[p].nat; if (nat !== L && C(nat) && !C(nat).alive && !lc.coreNats.includes(nat)) { if (!rel.has(nat)) rel.set(nat, []); rel.get(nat).push(p); } }
        for (const [nat, ps] of rel) opts.append(toggle(`Release ${C(nat).baseName} (${ps.length})`, () => deal.releases.push({ nat, provs: ps, from: L }), () => { deal.releases = deal.releases.filter(r => r.nat !== nat); }, () => deal.releases.some(r => r.nat === nat)));
        card.append(opts);
        b.append(card);
      }
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, h('button', { class: 'btn primary big', onclick: () => { close(); finishPlayerPeace(warId, deal); app.resumeFrom('peace'); app.refreshAll(); } }, 'Sign the Treaty')));
    }, { sticky: true });
  }
  // ----------------------------------------------------------------------------- exchanges & organisations
  exchange(target) {
    const st = G.state, app = this.app, me = st.player;
    const mine = owned(me).filter(p => st.prov.ctrl[p] === C(me).idx);
    const theirs = owned(target);
    const deal = { offer: [], ask: [], money: 0 };
    this.modal((b, close) => {
      b.append(h('h3', null, `Territorial exchange with ${C(target).name}`));
      const pick = (title, list, arr) => { const box = h('div', { class: 'card scroll', style: { maxHeight: '220px' } }, h('h4', null, title)); for (const p of list.slice(0, 120)) { const cb = h('input', { type: 'checkbox', onchange: e => { e.target.checked ? arr.push(p) : arr.splice(arr.indexOf(p), 1); upd(); } }); box.append(h('label', { class: 'row' }, cb, provName(p), h('span', { class: 'muted' }, fmtNum(st.prov.pop[p])))); } return box; };
      const money = h('input', { type: 'number', min: 0, step: 1, value: 0, style: { width: '120px' } });
      const verdict = h('div', { class: 'card' });
      const upd = () => { deal.money = Math.max(0, +money.value || 0) * 1e9; const ev = evaluate('exchange', me, target, deal); clear(verdict).append(h('b', { class: ev.accept ? 'good' : 'bad' }, ev.accept ? 'They would accept' : 'They would refuse'), h('div', { class: 'muted' }, ev.reasons.map(([t, v]) => `${v > 0 ? '+' : ''}${v} ${t}`).join(' · '))); };
      money.addEventListener('input', upd);
      b.append(h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' } }, pick('We give', mine, deal.offer), pick('We receive', theirs, deal.ask)));
      b.append(h('div', { class: 'row' }, 'Plus money (billions $): ', money), verdict);
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, h('button', { class: 'btn', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { const r = act('exchange', me, target, deal); app.flash(r.msg); close(); app.refreshAll(); } }, 'Propose')));
      upd();
    });
  }
  createOrg(type) {
    const st = G.state, app = this.app, me = C(st.player);
    this.prompt(`Name of the new ${ORG_TYPES[type].name}`, `${me.adj} ${type === 'economic' ? 'Economic Community' : type === 'research' ? 'Science Council' : type === 'political' ? 'Concord' : 'Alliance'}`, name => {
      if (me.pp < 75) return app.flash('Needs 75 political power.');
      if (type === 'military' && me.faction) return app.flash('Leave your current military faction first.');
      me.pp -= 75;
      createFaction(name, type, me.tag, []);
      app.flash(`${name} founded. Invite members from the diplomacy screen.`);
      app.refreshAll();
    });
  }
}
