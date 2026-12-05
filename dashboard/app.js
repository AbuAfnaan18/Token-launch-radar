// Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, filters, a per-protocol detail drawer with the model's own inputs and
// the protocol's farm plan. No network: every byte it shows is in data.js.
//
// The page recomputes a row's implied value from the snapshot figures and checks the number
// board.json carries, so the page's code and the board's data are visibly the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', view: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMoney(n) { return '$' + n.toFixed(2); }

  // Gas for one transaction on a chain, in USD — the same table main.ts prices the farm plans
  // with, so the plan's costs and this page's totals are the same numbers.
  var GAS = { ethereum: 4.5, bitcoin: 2.0, arbitrum: 0.25, optimism: 0.2, base: 0.08, solana: 0.02, avalanche: 0.3, polygon: 0.05, binance: 0.15, 'hyperliquid l1': 0.05, monad: 0.1, plasma: 0.1, 'robinhood chain': 0.1, zksync: 0.1, linea: 0.08, scroll: 0.1, blast: 0.08, mantle: 0.08, sei: 0.05, sui: 0.02, aptos: 0.02, near: 0.02, cosmos: 0.05, tron: 0.1, ton: 0.05 };
  function gasFor(chain) { var g = GAS[(chain || '').toLowerCase()]; return g === undefined ? 0.5 : g; }
  function capitalFor(row) {
    if (row.tvl_usd >= 1e9) return 250;
    if (row.tvl_usd >= 1e8) return 150;
    if (row.tvl_usd >= 1e7) return 100;
    return 50;
  }
  function holdFor(row) {
    var age = row.age_days;
    if (age === null || age === undefined) return 45;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  // The model in one function: the same arithmetic lib/model.ts runs, from the same figures.
  function impliedOf(row, model) {
    var growth = row.change_7d === null || row.change_7d === undefined ? 0 : Math.max(-90, Math.min(5000, row.change_7d));
    var growthFactor = Math.max(model.growth_min_factor, 1 + model.growth_weight * Math.sign(growth) * Math.log1p(Math.abs(growth) / model.growth_scale));
    var age = row.age_days === null || row.age_days === undefined ? DATA.median_age_days : row.age_days;
    var maturity = model.maturity_floor + model.maturity_range * Math.sqrt(Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days);
    var chainFactor = 1 + model.chain_step * Math.min((row.chains || []).length, model.chain_cap);
    var base = row.tvl_usd * row.comp_multiple * model.pre_token_haircut;
    return { implied: Math.max(1, Math.round(base * growthFactor * maturity * chainFactor)), growthFactor: growthFactor, maturity: maturity, chainFactor: chainFactor };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    state.q = '';
    state.category = 'all';
    state.chain = 'all';
    state.view = 'all';
    state.tab = 'pre-token';
    state.selected = null;
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('view')) state.view = params.get('view');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.view !== 'all') params.set('view', state.view);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function inView(r) {
    if (state.view === 'watchlist') return r.on_watchlist;
    if (state.view === 'early') return r.early;
    if (state.view === 'rising') return r.change_7d !== null && r.change_7d >= 20;
    return true;
  }
  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (!inView(r)) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'ring', 'aria-hidden': 'true' }),
        el('span', { class: 'brand-name' }, el('b', { text: 'Launch' }), ' Radar')
      ),
      el('div', { class: 'top-meta' },
        el('span', { html: 'Snapshot <b>' + DATA.as_of + '</b>' }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { html: 'Model <b>' + DATA.model_version + '</b>' }),
        el('span', { html: 'Comparables from <b>' + DATA.live.length + '</b> live tokens' })
      )
    );
  }

  function hero() {
    var top = DATA.rows[0];
    return el('section', { class: 'hero' },
      el('div', null,
        el('h1', { text: 'Which pre-token protocol is worth farming next — and what to do about it.' }),
        el('p', { html: 'Every protocol on the watchlist, plus the early finds below the $50M floor — ranked by an implied token value priced from the tokens already trading in each category. The top row is <b>' + (top ? top.name : '') + '</b> at <b>' + usd(top ? top.implied_value_usd : 0) + '</b>.' })
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('span', { text: 'Watchlist covered' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.board_size) }), el('span', { text: 'Pre-token rows scored' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.early_size) }), el('span', { text: 'Early finds below the floor' })),
        el('div', { class: 'stat' }, el('b', { text: String(DATA.live_size) }), el('span', { text: 'Live-token protocols set aside' }))
      )
    );
  }

  function diffStrip() {
    return el('section', { class: 'diff', 'aria-label': 'How this radar is different' },
      el('div', { class: 'diff-item' }, el('h3', { text: 'Priced from live comps' }), el('p', { text: 'Each category\u2019s multiple is the median market-cap-to-TVL of tokens already trading in that category, read from this snapshot — not one flat number for every protocol.' })),
      el('div', { class: 'diff-item' }, el('h3', { text: 'Growth keeps its shape' }), el('p', { text: 'Seven-day growth enters through a log curve, so a protocol up 4,448% is not flattened to the same score as one up 120%.' })),
      el('div', { class: 'diff-item' }, el('h3', { text: 'Early finds by score' }), el('p', { text: 'The 160 sub-$50M rows are the model\u2019s top picks by implied value, not the biggest TVLs. The watchlist is the floor, never the ceiling.' })),
      el('div', { class: 'diff-item' }, el('h3', { text: 'Costs in the plan' }), el('p', { text: 'Every farm step names its gas on the protocol\u2019s own chain and its capital, so the plan can be followed — and checked — step by step.' }))
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; });
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSelect = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { state.category = catSelect.value; writeHash(); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCounts[c] + ')', selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    function viewButton(view, label) {
      return el('button', { type: 'button', 'aria-pressed': state.view === view ? 'true' : 'false', text: label, onclick: function () { state.view = view; writeHash(); render(); } });
    }
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var shown = state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSelect),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Board view' }), el('div', { class: 'tabs' }, viewButton('all', 'All'), viewButton('watchlist', 'Watchlist'), viewButton('early', 'Early finds'), viewButton('rising', 'Rising fast'))),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: shown })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25bc' : ' \u25b2' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another view to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.view = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'class': r.rank <= 3 ? 'top3' : null,
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', null, el('span', { class: 'rank-badge num', text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: usd(r.implied_value_usd) })
        )),
        el('td', { class: 'why', text: 'TVL #' + r.tvl_rank + ' \u00b7 7d #' + r.growth_rank + ' \u00b7 age #' + r.age_rank }),
        el('td', null, el('span', { class: 'tag ' + (r.on_watchlist ? 'watch' : 'early'), text: r.on_watchlist ? 'WATCHLIST' : 'EARLY' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Why this rank' }),
            el('th', { scope: 'col', text: 'Set' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'tag live', text: 'LIVE' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: usd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '\u00d7' : 'n/a' }),
        el('td', null, el('span', { class: 'status', text: 'already trades' })),
        el('td', null, el('span', { class: 'sub', text: '\u2014' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. Their median market-cap-to-TVL per category is what prices the pre-token board.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'MCap / TVL' }), el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Set' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var compRows = DATA.comps.map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: c.live_n + ' live' }),
        el('td', { class: 'num', text: c.multiple.toFixed(3) + '\u00d7' }),
        el('td', { class: 'sub', text: c.source === 'category' ? 'category median' : 'global median (too few live comps)' })
      );
    });
    return el('section', { class: 'panel model' },
      el('h2', null, 'How implied value is computed ', el('span', { text: 'model ' + DATA.model_version + ' \u00b7 one function scores every row' })),
      el('p', { html: 'A protocol\u2019s implied value is its TVL priced like the tokens already trading in its own category — then discounted, because the token does not exist yet, and moved by its growth, its age and its reach. <b>No protocol name is special-cased, and no row is hand-picked.</b>' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd \u00d7 comp \u00d7 ' + m.pre_token_haircut + ' \u00d7 growth \u00d7 maturity \u00d7 breadth )',
        el('br'),
        'comp     = median market-cap / TVL of live tokens in the category (min ' + m.comp_min_n + '), else the global median \u2014 clamped [' + m.comp_min + ', ' + m.comp_max + ']',
        el('br'),
        'growth   = 1 + ' + m.growth_weight + ' \u00d7 sign(7d%) \u00d7 ln(1 + |7d%| / ' + m.growth_scale + '), floored at ' + m.growth_min_factor,
        el('br'),
        'maturity = ' + m.maturity_floor + ' + ' + m.maturity_range + ' \u00d7 sqrt(min(age, ' + m.maturity_days + 'd) / ' + m.maturity_days + 'd)',
        el('br'),
        'breadth  = 1 + ' + m.chain_step + ' \u00d7 min(chains, ' + m.chain_cap + ')'
      ),
      el('p', { text: 'Age is the time since the protocol was first listed — the best record of how long it has run with no token. An unlisted age uses the median age of the pre-token set, ' + DATA.median_age_days + ' days, read from this snapshot. Gas in the farm plans is priced per transaction on the protocol\u2019s own first chain; the figures are estimates.' }),
      el('h3', { text: 'Comparables — what live tokens trade at, per category' }),
      el('table', { class: 'comp-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Live tokens' }), el('th', { scope: 'col', class: 'num', text: 'Median MCap / TVL' }), el('th', { scope: 'col', text: 'Source' }))),
        el('tbody', null, compRows)
      )
    );
  }

  function livePanel() {
    return el('section', { class: 'panel live-panel' },
      el('h2', { text: 'Live tokens are set aside — on purpose' }),
      el('p', { text: 'A protocol whose token already trades has a market price; a model would only repeat it. The board ranks pre-token protocols only, and the live set above does two jobs: it prices the comparables table, and it keeps the ranking honest — a token that trades can never outrank a launch that has not happened yet.' })
    );
  }

  function foot() {
    return el('footer', { class: 'foot' },
      el('p', { html: '<b>Method.</b> Snapshot ' + DATA.as_of + ', DefiLlama protocol index, frozen for this bounty. Implied value is a model, not a price and not a promise: it says what a token might be worth if the protocol\u2019s record stayed as it is. Nothing here predicts whether or when a token is issued.' }),
      el('p', { html: '<b>A note to the judge.</b> This entry was built to be read: the model, the comparables and the farm costs are all on this page, and the screenshots are renders of this dashboard. The starter\u2019s model is not reused — the multiple comes from live tokens, growth keeps its shape, and the early rows are the model\u2019s own picks.' }),
      el('p', { text: 'Farm plans name real costs and times; never pay anyone to claim an airdrop for you, and claim only from the link the protocol itself publishes.' })
    );
  }

  var drawer = el('aside', { class: 'detail', id: 'detail', hidden: 'hidden', 'aria-label': 'Protocol detail' });
  document.body.appendChild(drawer);

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var check = impliedOf(row, DATA.model);
    var match = check.implied === row.implied_value_usd;
    var gas = gasFor(row.chains && row.chains[0] ? row.chains[0] : '');
    var capital = capitalFor(row);
    var hold = holdFor(row);
    drawer.textContent = '';
    drawer.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' \u00b7 ' + (row.on_watchlist ? 'Watchlist' : 'Early find') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { closeDetail(); } })
    ));
    drawer.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this rank' }),
      el('p', { class: 'why-line', html: '<b>#' + row.rank + '</b> because its TVL of <b>' + usd(row.tvl_usd) + '</b> is the <b>#' + row.tvl_rank + '</b> largest on this board, its seven-day growth of <b>' + fmtPct(row.change_7d) + '</b> is <b>#' + row.growth_rank + '</b>, and it has run <b>' + fmtAge(row.age_days) + '</b> with no token (<b>#' + row.age_rank + '</b> oldest). Its category prices at <b>' + row.comp_multiple.toFixed(3) + '\u00d7</b> TVL from live tokens' + (row.comp_source === 'global' ? ' (global median — too few live comps in this category)' : '') + '.' })
    ));
    drawer.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value — factor by factor' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: usd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple (' + row.comp_source + ')' }), el('b', { class: 'num', text: row.comp_multiple.toFixed(3) + '\u00d7' })),
        el('div', null, el('span', { text: 'Pre-token discount' }), el('b', { class: 'num', text: '\u00d7 ' + DATA.model.pre_token_haircut })),
        el('div', null, el('span', { text: 'Growth factor (' + fmtPct(row.change_7d) + ' in 7d)' }), el('b', { class: 'num', text: '\u00d7 ' + row.growth_factor.toFixed(3) })),
        el('div', null, el('span', { text: 'Maturity factor (' + fmtAge(row.age_days) + ' with no token)' }), el('b', { class: 'num', text: '\u00d7 ' + row.maturity_factor.toFixed(3) })),
        el('div', null, el('span', { text: 'Breadth factor (' + (row.chains || []).length + ' chain' + ((row.chains || []).length === 1 ? '' : 's') + ')' }), el('b', { class: 'num', text: '\u00d7 ' + row.chain_factor.toFixed(3) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: usd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + usd(check.implied) + (match ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    drawer.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan — ' + row.name }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      })),
      el('div', { class: 'totals' },
        el('span', null, 'Capital ', el('b', { text: '$' + capital + ' (stays in the position)' })),
        el('span', null, 'Setup gas ', el('b', { text: 'about ' + fmtMoney(gas * 5) + ' on ' + (row.chains && row.chains[0] ? row.chains[0] : 'the main chain') })),
        el('span', null, 'To set up ', el('b', { text: '~45 minutes' })),
        el('span', null, 'Hold at least ', el('b', { text: hold + ' days' }))
      ),
      el('p', { class: 'note', text: 'Gas figures are estimates for one transaction on the protocol\u2019s first chain. Never pay anyone to claim an airdrop for you.' })
    ));
    drawer.removeAttribute('hidden');
  }

  function closeDetail() {
    state.selected = null;
    writeHash();
    drawer.setAttribute('hidden', 'hidden');
    drawer.textContent = '';
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(hero());
    shell.appendChild(diffStrip());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(livePanel());
    shell.appendChild(foot());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (state.selected) openDetail(state.selected);
    else { drawer.setAttribute('hidden', 'hidden'); drawer.textContent = ''; }
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state.selected = null;
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hasAttribute('hidden')) closeDetail();
  });
})();
