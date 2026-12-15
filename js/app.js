(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var nfs = {};
  function fmt(x, d) {
    d = d == null ? 1 : d;
    if (!nfs[d]) nfs[d] = new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
    return nfs[d].format(x);
  }
  function nice(x) {
    var a = Math.abs(x);
    if (a >= 100) return fmt(x, 0);
    if (a >= 1) return fmt(x, 1);
    if (a === 0) return '0';
    return fmt(x, a < 0.01 ? 4 : 3);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  document.title = APP.title + ' — ' + APP.subtitle.split('·').pop().trim();
  $('#app-title').textContent = APP.title;
  $('#app-sub').textContent = APP.subtitle;

  /* ---------------- peta ---------------- */
  var B = L.latLngBounds(APP.bounds);
  var map = L.map('map', {
    zoomControl: false, preferCanvas: true, minZoom: 9, maxZoom: 17, zoomSnap: 0.5, zoomDelta: 0.5,
    wheelPxPerZoomLevel: 110, wheelDebounceTime: 30, maxBounds: B.pad(3), maxBoundsViscosity: 0.7,
    attributionControl: true
  });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  map.createPane('rasters').style.zIndex = 250;
  map.createPane('points').style.zIndex = 450;

  var isNarrow = function () { return window.matchMedia('(max-width: 760px)').matches; };
  function fitHome(animate) {
    var panel = $('#panel'), pw = isNarrow() ? 0 : panel.offsetWidth + 30;
    var ph = isNarrow() ? Math.min(panel.offsetHeight, window.innerHeight * 0.56) + 10 : 0;
    map.fitBounds(B, { paddingTopLeft: [pw + 10, 20], paddingBottomRight: [20, ph + 20], animate: !!animate });
  }

  var bases = {
    sat: L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', { maxZoom: 20, maxNativeZoom: 20, keepBuffer: 3, attribution: 'Imagery &copy; Google' }),
    osm: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, keepBuffer: 3, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
  };
  var curBase = 'sat';
  bases.sat.addTo(map);
  document.querySelectorAll('[data-base]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-base');
      if (k === curBase) return;
      map.removeLayer(bases[curBase]); bases[k].addTo(map); bases[k].bringToBack(); curBase = k;
      document.querySelectorAll('[data-base]').forEach(function (x) {
        var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on);
      });
    });
  });
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

  /* ---------------- lapisan ---------------- */
  var state = {};                // id -> {def, layer, on, opacity}
  var zTop = 10;
  var busyCount = 0;
  function busy(d) { busyCount += d; $('#busy').hidden = busyCount <= 0; }

  function makeLayer(def) {
    if (def.kind === 'points') {
      var rend = L.canvas({ pane: 'points', padding: 0.3 });
      return L.geoJSON(json_Titik_Longsor, {
        pane: 'points',
        pointToLayer: function (f, ll) {
          return L.circleMarker(ll, { renderer: rend, radius: 3.6, color: '#101010', weight: 1, fillColor: '#ffffff', fillOpacity: 0.95 });
        },
        onEachFeature: function (f, l) {
          var c = f.geometry.coordinates;
          l.bindPopup('<b>Titik longsor #' + f.properties.id + '</b><br>Lintang ' + c[1].toFixed(5) + '<br>Bujur ' + c[0].toFixed(5));
        }
      });
    }
    var o = L.imageOverlay(def.file, B, {
      pane: 'rasters', opacity: state[def.id].opacity, interactive: false, zIndex: ++zTop,
      className: (def.kind === 'class' || def.kind === 'cat') ? 'px' : '', alt: ''
    });
    o.on('load error', function () { if (o._pending) { o._pending = false; busy(-1); } });
    return o;
  }

  function setOn(id, on, opts) {
    var s = state[id]; if (!s || s.on === on) return;
    s.on = on;
    if (on) {
      if (!s.layer) s.layer = makeLayer(s.def);
      if (s.def.kind !== 'points') {
        if (!s.layer._pending && !s.layer._loadedOnce) { s.layer._pending = true; s.layer._loadedOnce = true; busy(1); }
        s.layer.setZIndex(++zTop);
      }
      s.layer.addTo(map);
    } else if (s.layer) {
      map.removeLayer(s.layer);
    }
    s.el.classList.toggle('on', on);
    if (on) s.el.classList.remove('closed');
    s.input.checked = on;
    if (on && !(opts && opts.noScroll)) {
      var body = $('#p-body');
      setTimeout(function () {
        var r = s.el.getBoundingClientRect(), br = body.getBoundingClientRect();
        if (r.bottom > br.bottom - 10 || r.top < br.top) body.scrollTop += (r.top - br.top) - 70;
      }, 30);
    }
  }

  /* ---------------- legenda ---------------- */
  function legend(def) {
    var h = '';
    if (def.kind === 'class') {
      var mx = Math.max.apply(null, def.items.map(function (i) { return i.pct; }));
      h = '<div class="lg">' + def.items.slice().reverse().map(function (i) {
        return '<div class="lg-row"><span class="lg-sw" style="background:' + i.color + '"></span><span class="lg-name">' + esc(i.label) +
          '</span><span class="lg-val"><b>' + fmt(i.pct, 1) + '%</b> luas · ' + fmt(i.km2, 1) + ' km²</span>' +
          '<span class="lg-bar"><i style="width:' + (100 * i.pct / mx).toFixed(1) + '%"></i></span></div>';
      }).join('') + '<div class="lg-total">Total area studi: ' + fmt(def.total_km2, 1) + ' km²</div></div>';
    } else if (def.kind === 'cat') {
      h = '<div class="lg"><div class="lg-cat">' + def.items.map(function (i) {
        return '<div class="it"><span class="lg-sw" style="width:14px;height:14px;background:' + i.color + '"></span>' + esc(i.label) +
          '<span class="v">' + fmt(i.pct, 1) + '%</span></div>';
      }).join('') + '</div><div class="lg-note">Persentase = porsi luas wilayah. Arti tiap kode mengikuti tabel atribut data asli.</div></div>';
    } else if (def.kind === 'aspect') {
      h = '<div class="lg"><div class="grad" style="background:linear-gradient(to right,' + def.stops.join(',') + ')"></div>' +
        '<div class="grad-lbl"><span>U 0°</span><span>T 90°</span><span>S 180°</span><span>B 270°</span><span>U 360°</span></div>' +
        '<div class="lg-note">U = utara, T = timur, S = selatan, B = barat.</div></div>';
    } else if (def.kind === 'cont') {
      var mid = (def.lo + def.hi) / 2, clip;
      if (def.id === 'LSM_index') clip = 'Skala penuh 0–1.';
      else if (def.id === 'slope') clip = 'Warna dipotong pada persentil ke-99,5 agar nilai ekstrem tidak mendominasi.';
      else clip = 'Warna dipotong pada persentil ke-1 dan ke-99 agar nilai ekstrem tidak mendominasi.';
      h = '<div class="lg"><div class="grad" style="background:linear-gradient(to right,' + def.stops.join(',') + ')"></div>' +
        '<div class="grad-lbl"><span>' + nice(def.lo) + '</span><span>' + nice(mid) + '</span><span>' + nice(def.hi) + '</span></div>' +
        '<div class="lg-note">Satuan: ' + esc(def.unit) + '. ' + clip + ' Rentang data: ' + nice(def.dmin) + ' sampai ' + nice(def.dmax) + ' (median ' + nice(def.dmed) + ').</div></div>';
    } else if (def.kind === 'points') {
      h = '<div class="lg"><div class="lg-note" style="margin:0"><span class="dot"></span>Titik longsor historis (klik titik untuk koordinat)</div></div>';
    }
    return h;
  }

  var CHIP = {
    class: 'linear-gradient(90deg,#2b83ba,#abdda4,#ffffbf,#fdae61,#d7191c)',
    cat: 'conic-gradient(#1f77b4,#ff7f0e,#2ca02c,#d62728,#9467bd,#1f77b4)'
  };
  function chipBg(def) {
    if (def.kind === 'cont' || def.kind === 'aspect') return 'linear-gradient(90deg,' + def.stops.join(',') + ')';
    if (def.kind === 'points') return 'radial-gradient(circle,#fff 38%,#101010 42%,#101010 52%,transparent 56%)';
    return CHIP[def.kind];
  }

  var GROUPS = { cnn: 'Hasil CNN', fak: 'Faktor pengkondisi (11 prediktor)', dat: 'Data longsor (sekunder)' };
  var list = $('#layer-list'), lastG = '';
  APP.layers.forEach(function (def) {
    state[def.id] = { def: def, layer: null, on: false, opacity: def.id === 'LSM_class' ? 0.9 : (def.kind === 'points' ? 1 : 0.85) };
    if (def.group !== lastG) {
      var g = document.createElement('div'); g.className = 'grp'; g.textContent = GROUPS[def.group]; list.appendChild(g); lastG = def.group;
    }
    var el = document.createElement('div'); el.className = 'layer';
    el.innerHTML =
      '<label class="l-row"><input type="checkbox" aria-label="Tampilkan ' + esc(def.title) + '"><span class="sw"></span>' +
      '<span class="l-txt"><div class="l-title">' + esc(def.title) + '</div><div class="l-sub">' + esc(def.sub) + '</div></span>' +
      '<span class="chip" style="background:' + chipBg(def) + '"></span>' +
      '<button class="chev" type="button" aria-label="Ciutkan atau buka keterangan"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></label>' +
      '<div class="l-detail">' +
      (def.kind === 'points' ? '' : '<div class="op"><span>Transparansi</span><input type="range" min="10" max="100" value="' + Math.round(state[def.id].opacity * 100) + '" aria-label="Opasitas ' + esc(def.title) + '"><output>' + Math.round(state[def.id].opacity * 100) + '%</output></div>') +
      '<h3>Legenda</h3>' + legend(def) +
      '<h3>Fungsi data</h3><p>' + esc(def.fungsi) + '</p>' +
      '<h3>Pengaruh pada hasil</h3><p>' + esc(def.pengaruh) + '</p>' +
      (def.model ? '<p class="model"><b>Pada model ini:</b> ' + esc(def.model) + '</p>' : '') +
      '</div>';
    list.appendChild(el);
    var s = state[def.id]; s.el = el; s.input = $('input[type=checkbox]', el);
    s.input.addEventListener('change', function () { setOn(def.id, s.input.checked); });
    $('.chev', el).addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); el.classList.toggle('closed'); });
    var rg = $('input[type=range]', el);
    if (rg) rg.addEventListener('input', function () {
      s.opacity = rg.value / 100; $('output', el).textContent = rg.value + '%';
      if (s.layer && s.layer.setOpacity) s.layer.setOpacity(s.opacity);
    });
    if (def.file) {   // pra-muat gambar saat kursor mendekat, supaya terasa instan
      var pre = false;
      el.addEventListener('pointerenter', function () { if (!pre) { pre = true; new Image().src = def.file; } }, { once: true });
    }
  });

  $('#btn-hide-all').addEventListener('click', function () { Object.keys(state).forEach(function (k) { setOn(k, false, { noScroll: true }); }); });

  /* ---------------- tentang ---------------- */
  (function () {
    var a = APP.about, box = $('#about-box');
    box.innerHTML = '<h3>Metode</h3><ul>' + a.metode.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<h3>Kinerja model</h3><ul>' + a.kinerja.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<h3>Catatan</h3><p class="warn">' + esc(a.catatan) + '</p>' +
      '<h3>Sumber data</h3><p>' + esc(a.sumber) + '</p>';
    $('#btn-about').addEventListener('click', function () {
      var open = box.hidden; box.hidden = !open; this.setAttribute('aria-expanded', open);
      if (open) setTimeout(function () { $('#p-body').scrollTop = $('#p-body').scrollHeight; }, 20);
    });
  })();

  /* ---------------- panel & kontrol ---------------- */
  $('#btn-collapse').addEventListener('click', function () {
    var c = $('#panel').classList.toggle('collapsed'); this.setAttribute('aria-expanded', !c);
  });
  $('#z-in').addEventListener('click', function () { map.zoomIn(); });
  $('#z-out').addEventListener('click', function () { map.zoomOut(); });
  $('#z-home').addEventListener('click', function () { fitHome(true); });

  var cc = $('#coords'), raf = 0;
  map.on('mousemove', function (e) {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; cc.textContent = e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5); });
  });

  /* ---------------- ukur jarak ---------------- */
  var mb = $('#z-measure'), mbox = $('#measure'), mtxt = $('#measure-text');
  var mPts = [], mLine = null, mDots = L.layerGroup(), measuring = false;
  function mUpdate() {
    var d = 0; for (var i = 1; i < mPts.length; i++) d += mPts[i - 1].distanceTo(mPts[i]);
    mtxt.textContent = mPts.length < 2 ? 'Klik peta untuk menambah titik' : 'Jarak: ' + (d >= 1000 ? fmt(d / 1000, 2) + ' km' : fmt(d, 0) + ' m');
    if (mLine) mLine.setLatLngs(mPts);
  }
  function mClick(e) {
    mPts.push(e.latlng);
    L.circleMarker(e.latlng, { radius: 4, color: '#fff', weight: 2, fillColor: '#2c7fd1', fillOpacity: 1, interactive: false }).addTo(mDots);
    mUpdate();
  }
  function mStop(clear) {
    measuring = false; mb.setAttribute('aria-pressed', 'false'); map.off('click', mClick); map.getContainer().style.cursor = '';
    map.doubleClickZoom.enable();
    if (clear) { mPts = []; mDots.clearLayers(); if (mLine) { map.removeLayer(mLine); mLine = null; } mbox.hidden = true; }
  }
  mb.addEventListener('click', function () {
    if (measuring) { mStop(true); return; }
    measuring = true; mb.setAttribute('aria-pressed', 'true'); mbox.hidden = false; mPts = []; mDots.addTo(map);
    mLine = L.polyline([], { color: '#2c7fd1', weight: 3, dashArray: '6 6', interactive: false }).addTo(map);
    map.on('click', mClick); map.getContainer().style.cursor = 'crosshair'; map.doubleClickZoom.disable(); mUpdate();
  });
  $('#measure-undo').addEventListener('click', function () {
    if (!mPts.length) return; mPts.pop(); var l = mDots.getLayers(); if (l.length) mDots.removeLayer(l[l.length - 1]); mUpdate();
  });
  $('#measure-clear').addEventListener('click', function () { mStop(true); });

  /* ---------------- awal ---------------- */
  fitHome(false);
  setOn('LSM_class', true, { noScroll: true });
  window.__APP = { map: map, state: state };   // untuk pengujian
})();
