// Seksek ↔ Firebase köprüsü.
// Oyun kodu `claude.use("room" | "db" | "user")` arayüzünü kullanır (Claude'daki web sürümüyle aynı kod).
// Bu dosya aynı arayüzü Firebase ile sağlar:
//   user → Anonim Firebase girişi (uid)
//   db   → Cloud Firestore (sıralama: scores/{uid}, bildirimler: reports/{uid})
//   room → Realtime Database (online odalar: rooms/{oda}/peers, ev, st)
(function () {
  'use strict';
  var cfg = window.SEKSEK_FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey || !window.firebase) return; // yapılandırma yoksa çevrimdışı oyun

  firebase.initializeApp(cfg);

  // App Check: yalnızca mağaza uygulamasında (iOS App Attest / Android Play Integrity).
  // Jeton yerel eklentiden alınır ve Firebase istekleriyle birlikte gönderilir.
  try {
    var Cap = window.Capacitor;
    if (Cap && Cap.isNativePlatform && Cap.isNativePlatform() && firebase.appCheck && firebase.appCheck.CustomProvider) {
      var AC = (Cap.Plugins && Cap.Plugins.FirebaseAppCheck) || (Cap.registerPlugin && Cap.registerPlugin('FirebaseAppCheck'));
      if (AC && AC.getToken) {
        var acReady = AC.initialize ? AC.initialize({}).catch(function (e) { console.warn('appcheck init', e); }) : Promise.resolve();
        var provider = new firebase.appCheck.CustomProvider({
          getToken: function () {
            return acReady.then(function () { return AC.getToken({ forceRefresh: false }); }).then(function (r) {
              return { token: r.token, expireTimeMillis: r.expireTimeMillis || (Date.now() + 30 * 60 * 1000) };
            });
          }
        });
        firebase.appCheck().activate(provider, true);
      }
    }
  } catch (e) { console.warn('appcheck', e); }

  var auth = firebase.auth();
  var fs = firebase.firestore();
  var rtdb = firebase.database();
  var TS = firebase.database.ServerValue.TIMESTAMP;
  var serverOffset = 0;
  rtdb.ref('.info/serverTimeOffset').on('value', function (s) { serverOffset = s.val() || 0; });

  // Anonim giriş; başarısız olursa (internet yok) sonraki çağrıda yeniden dener.
  var authP = null;
  function ensureAuth() {
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    if (!authP) {
      authP = new Promise(function (res) {
        var off = auth.onAuthStateChanged(function (u) {
          off();
          if (u) return res(u);
          auth.signInAnonymously().then(function (c) { res(c.user); }).catch(function (e) { console.warn('auth', e); res(null); });
        });
      }).then(function (u) { if (!u) authP = null; return u; });
    }
    return Promise.race([authP, new Promise(function (r) { setTimeout(function () { r(null); }, 10000); })]);
  }

  function uid() { return auth.currentUser && auth.currentUser.uid; }

  function joinRoom(name) {
    if (!/^seksek-[a-z0-9]{4}$/.test(name)) return Promise.reject({ code: 'invalid_argument', message: 'room name' });
    var me = uid();
    if (!me) return Promise.reject({ code: 'upstream_error', message: 'not signed in' });
    var base = rtdb.ref('rooms/' + name);
    var meRef = base.child('peers/' + me);
    var mine = {}, list = [], evH = {}, pH = [], connected = true;
    var joinTs = Date.now() + serverOffset - 1000;

    function selfPeer() { return Object.freeze({ peer: me, by: me, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, mine)), updatedAt: Date.now() }); }
    function firePeers() {
      var snap = { peers: list, joined: [], left: [], updated: [] };
      pH.forEach(function (f) { try { f(snap); } catch (e) { console.error(e); } });
    }
    function deliver(m) {
      if (!m || typeof m.topic !== 'string' || typeof m.peer !== 'string') return;
      var msg = { topic: m.topic, data: m.data, peer: m.peer, by: m.peer, isMe: m.peer === me, sameTab: m.peer === me, kind: 'viewer', guest: false };
      (evH[m.topic] || []).forEach(function (f) { try { f(msg); } catch (e) { console.error(e); } });
    }

    var peersRef = base.child('peers');
    function onPeersVal(s) {
      var v = s.val() || {};
      list = Object.keys(v).map(function (k) {
        var p = v[k] || {};
        return Object.freeze({ peer: k, by: k, isMe: k === me, sameTab: k === me, kind: 'viewer', guest: false, presence: Object.freeze(p.p || {}), updatedAt: p.ts || 0 });
      });
      if (!list.some(function (p) { return p.sameTab; })) list.push(selfPeer());
      list = Object.freeze(list);
      firePeers();
    }
    var evQuery = base.child('ev').orderByChild('ts').startAt(joinTs);
    function onEv(s) { deliver(s.val()); }
    var stRef = base.child('st');
    function onSt(s) { var m = s.val(); if (m && m.peer !== me) deliver(m); }
    function onConn(s) { connected = !!s.val(); }
    var connRef = rtdb.ref('.info/connected');

    meRef.onDisconnect().remove();
    peersRef.on('value', onPeersVal);
    evQuery.on('child_added', onEv);
    stRef.on('value', onSt);
    connRef.on('value', onConn);

    var room = {
      name: name,
      emit: function (topic, data) {
        var msg = { topic: topic, data: data === undefined ? null : JSON.parse(JSON.stringify(data)), peer: me, ts: TS };
        // Oyun durumu (k:"st") saniyede birkaç kez gelir: tek kayda yazılır, liste büyümez.
        var p;
        if (data && data.k === 'st') p = stRef.set(msg);
        else {
          // Olay mesajları 30 sn sonra gönderen tarafından silinir; oda verisi büyümez.
          var ref = base.child('ev').push();
          p = ref.set(msg).then(function () { setTimeout(function () { ref.remove().catch(function () {}); }, 30000); });
        }
        return Promise.resolve(p).then(function () {}, function (e) { console.warn('emit', e); });
      },
      on: function (topic, fn) {
        (evH[topic] = evH[topic] || []).push(fn);
        return function () { evH[topic] = (evH[topic] || []).filter(function (f) { return f !== fn; }); };
      },
      presence: function (patch) {
        Object.keys(patch || {}).forEach(function (k) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; });
        return meRef.set({ p: mine, ts: TS }).then(function () {}, function (e) { console.warn('presence', e); });
      },
      peers: function () { return list.length ? list : Object.freeze([selfPeer()]); },
      onPeers: function (fn) {
        pH.push(fn);
        setTimeout(function () { fn({ peers: room.peers(), joined: [], left: [], updated: [] }); }, 0);
        return function () { pH = pH.filter(function (f) { return f !== fn; }); };
      },
      connected: function () { return connected; },
      onConnection: function (fn) { setTimeout(function () { fn(connected); }, 0); return function () {}; },
      leave: function () {
        peersRef.off('value', onPeersVal); evQuery.off('child_added', onEv); stRef.off('value', onSt); connRef.off('value', onConn);
        var others = list.filter(function (p) { return !p.sameTab; }).length;
        meRef.onDisconnect().cancel();
        // Son çıkan oyuncu önce olayları ve durumu, sonra kendini siler; oda kaydı tamamen kalkar.
        var clean = others === 0 ? base.update({ ev: null, st: null }).catch(function () {}) : Promise.resolve();
        return clean.then(function () { return meRef.remove(); }).then(function () {}, function () {});
      }
    };
    return Promise.resolve(room);
  }

  var userApi = {
    id: function () { return Promise.resolve(uid() || null); },
    isOwner: function () { return Promise.resolve(false); },
    canEdit: function () { return Promise.resolve(false); },
    can: function () { return Promise.resolve(true); }
  };

  window.claude = {
    use: function (name) {
      return ensureAuth().then(function (u) {
        if (!u) return null;
        if (name === 'user') return userApi;
        if (name === 'db') return fs;
        if (name === 'room') return { join: joinRoom };
        return null;
      });
    }
  };

  // "Verilerimi sil": skor ve bildirim kayıtları oyun tarafından silinir; burada anonim hesap da silinir
  // ve temiz bir yeni anonim kimlikle devam edilir.
  window.SEKSEK_HOOKS = {
    deleteAccount: function () {
      var u = auth.currentUser;
      var p = u ? u.delete().catch(function () { return auth.signOut(); }) : Promise.resolve();
      return p.then(function () { authP = null; return ensureAuth(); }).then(function (n) { return n ? n.uid : null; });
    }
  };
})();
