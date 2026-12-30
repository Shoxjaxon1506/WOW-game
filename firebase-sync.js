/* Firebase Auth & Cloud Firestore Sync (non-module compat mode) */
(function () {
  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyB_it1rgVW7yKPHPxu6uFBbNSW12X7rpDg",
    authDomain: "world-of-words-a07ef.firebaseapp.com",
    projectId: "world-of-words-a07ef",
    storageBucket: "world-of-words-a07ef.firebasestorage.app",
    messagingSenderId: "1009463451252",
    appId: "1:1009463451252:web:1f0dffdb9fd7495d1f7b21",
    measurementId: "G-Y9976DW3SP"
  };

  var app = null;
  var auth = null;
  var db = null;
  var ready = false;
  var syncTimer = null;
  var nativeUid = "";
  var syncLocked = true; // Locked until cloud profile finishes restoring at least once!
  var profileUnsub = null;
  var tournUnsub = null;

  try {
    if (window.firebase && typeof window.firebase.initializeApp === "function") {
      if (!window.firebase.apps || !window.firebase.apps.length) {
        app = window.firebase.initializeApp(FIREBASE_CONFIG);
      } else {
        app = window.firebase.app();
      }
      if (typeof window.firebase.auth === "function") {
        auth = window.firebase.auth();
      }
      if (typeof window.firebase.firestore === "function") {
        db = window.firebase.firestore();
        ready = true;
      }
    }
  } catch (err) {
    ready = false;
  }

  function serverTime() {
    try {
      if (window.firebase && window.firebase.firestore && window.firebase.firestore.FieldValue) {
        return window.firebase.firestore.FieldValue.serverTimestamp();
      }
    } catch (e) {}
    return new Date().toISOString();
  }

  function getUid() {
    try {
      if (auth && auth.currentUser) return auth.currentUser.uid;
      if (nativeUid) return nativeUid;
      return null;
    } catch (e) {
      return nativeUid || null;
    }
  }

  function ensureAnonAuth(cb) {
    if (!auth) return cb(null);
    if (auth.currentUser) return cb(auth.currentUser);
    if (typeof auth.signInAnonymously === "function") {
      auth.signInAnonymously()
        .then(function (res) { cb(res && res.user ? res.user : null); })
        .catch(function () { cb(null); });
    } else {
      cb(null);
    }
  }

  function syncStateNow(state) {
    if (!ready || !db || !state) return;
    var uid = getUid();
    if (!uid) return;
    try {
      var activeLang = state.lang || "uz";
      var lp = (state.progressByLang && state.progressByLang[activeLang]) || {};
      var payload = {
        playerName: String(state.playerName || "Player").slice(0, 40),
        accountType: (state.account && state.account.type) || "guest",
        email: (state.account && state.account.email) || "",
        lang: activeLang,
        coins: Number(state.coins) || 0,
        diamonds: Number(state.diamonds) || 0,
        stars: Number(state.stars) || 0,
        dailyStars: (function(){ var d = new Date(Date.now()+5*3600*1000); var tk = d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0"); return state.dailyStarsDate === tk ? (Number(state.dailyStars) || 0) : 0; })(),
        dailyStarsDate: String(state.dailyStarsDate || ""),
        totalWordsFound: Number(state.totalWordsFound) || 0,
        currentLevelIdx: Number(lp.currentLevelIdx) || 0,
        completedCount: Number(lp.completedLevels) || 0,
        referralCode: state.referralCode || "",
        referredByCode: state.referredByCode || "",
        referralStartGames: (typeof state.referralStartGames === "number") ? state.referralStartGames : -1,
        myReferralBonusClaimed: !!state.myReferralBonusClaimed,
        claimedReferralUids: Array.isArray(state.claimedReferralUids) ? state.claimedReferralUids.slice(-200) : [],
        floatingGiftNextAt: Number(state.floatingGiftNextAt) || 0,
        lastSpinDate: String(state.lastSpinDate || ""),
        spinAdDate: String(state.spinAdDate || ""),
        spinAdCount: Number(state.spinAdCount) || 0,
        adCoinsDate: String(state.adCoinsDate || ""),
        adCoinsCount: Number(state.adCoinsCount) || 0,
        dailyStreak: Number(state.dailyStreak) || 0,
        lastDailyDate: String(state.lastDailyDate || ""),
        lastDailyLbClaimDate: String(state.lastDailyLbClaimDate || ""),
        lastDailyLbSeenDate: String(state.lastDailyLbSeenDate || ""),
        dailyQuests: (state.dailyQuests && typeof state.dailyQuests === "object") ? {
          date: String(state.dailyQuests.date || ""),
          progress: {
            games: Number((state.dailyQuests.progress && state.dailyQuests.progress.games) || 0),
            spins: Number((state.dailyQuests.progress && state.dailyQuests.progress.spins) || 0),
            words: Number((state.dailyQuests.progress && state.dailyQuests.progress.words) || 0)
          },
          claimed: (state.dailyQuests.claimed && typeof state.dailyQuests.claimed === "object") ? state.dailyQuests.claimed : {},
          bonusClaimed: !!state.dailyQuests.bonusClaimed
        } : null,
        refundedWithdrawIds: Array.isArray(state.refundedWithdrawIds) ? state.refundedWithdrawIds.slice(-50) : [],
        updatedAt: serverTime()
      };
      db.collection("users").doc(uid).set(payload, { merge: true }).catch(function () {});
      if (state.referralCode && /^WOW-\d{4,6}$/.test(state.referralCode)) {
        db.collection("referrals").doc(state.referralCode).set({
          ownerUid: uid,
          ownerName: payload.playerName,
          updatedAt: serverTime()
        }, { merge: true }).catch(function () {});
      }
      if (state.referredByCode && /^WOW-\d{4,6}$/.test(state.referredByCode)) {
        var totalGames = Math.max(payload.completedCount, payload.currentLevelIdx);
        var refUpdate = {
          uid: uid,
          friendCode: String(state.referredByCode).toUpperCase(),
          playerName: payload.playerName,
          gamesCompleted: totalGames,
          updatedAt: serverTime()
        };
        if (typeof state.referralStartGames === "number" && state.referralStartGames >= 0) {
          refUpdate.gamesAtRef = state.referralStartGames;
          refUpdate.gamesSinceRef = Math.max(0, totalGames - state.referralStartGames);
        }
        db.collection("referralUses").doc(uid).set(refUpdate, { merge: true }).catch(function () {});
      }
    } catch (e) {}
  }

  window.WoWFirebase = {
    isReady: function () { return ready || !!(window.AndroidGoogleAuth && typeof window.AndroidGoogleAuth.signIn === "function"); },
    getConfig: function () { return FIREBASE_CONFIG; },
    setUid: function (uid) {
      if (uid) nativeUid = String(uid);
    },

    signInWithCustomToken: function (token) {
      if (!ready || !auth || !token) return Promise.resolve({ ok: false });
      return auth.signInWithCustomToken(String(token))
        .then(function (cred) {
          var u = cred && cred.user;
          if (u && u.uid) nativeUid = u.uid;
          return { ok: !!(u && u.uid), uid: u ? u.uid : "" };
        })
        .catch(function (err) {
          return { ok: false, error: (err && err.code) || "error" };
        });
    },

    getUser: function () {
      if (auth && auth.currentUser) return auth.currentUser;
      if (nativeUid) return { uid: nativeUid };
      return null;
    },

    signInWithGoogle: function () {
      return new Promise(function (resolve, reject) {
        // Native Android APK: NEVER use signInWithPopup/Redirect (it breaks inside WebView)
        if (window.AndroidGoogleAuth && typeof window.AndroidGoogleAuth.signIn === "function") {
          window.__onNativeGoogleAuth = function (res) {
            window.__onNativeGoogleAuth = null;
            if (res && res.ok) {
              var finish = function (finalUid) {
                nativeUid = finalUid || res.uid || "";
                resolve({
                  uid: nativeUid,
                  name: res.name || "Google User",
                  email: res.email || ""
                });
              };
              // Authenticate the JS Firebase Auth SDK so Firestore rules see request.auth != null
              if (res.idToken && auth && window.firebase && window.firebase.auth && window.firebase.auth.GoogleAuthProvider) {
                try {
                  var cred = window.firebase.auth.GoogleAuthProvider.credential(res.idToken);
                  auth.signInWithCredential(cred)
                    .then(function (authRes) {
                      finish(authRes && authRes.user ? authRes.user.uid : res.uid);
                    })
                    .catch(function () { finish(res.uid); });
                  return;
                } catch (e) {}
              }
              finish(res.uid);
            } else {
              reject(new Error((res && res.error) || "cancelled"));
            }
          };
          try {
            window.AndroidGoogleAuth.signIn();
          } catch (err) {
            window.__onNativeGoogleAuth = null;
            reject(err);
          }
          return;
        }
        if (!auth || !window.firebase || !window.firebase.auth || !window.firebase.auth.GoogleAuthProvider) {
          return reject(new Error("firebase-unavailable"));
        }
        try {
          var provider = new window.firebase.auth.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: "select_account" });
          auth.signInWithPopup(provider)
            .then(function (result) {
              var u = result && result.user;
              resolve({
                uid: u ? u.uid : "",
                name: (u && u.displayName) || "Google User",
                email: (u && u.email) || ""
              });
            })
            .catch(function (err) { reject(err); });
        } catch (err) {
          reject(err);
        }
      });
    },

    signOut: function () {
      nativeUid = "";
      syncLocked = true;
      try { if (profileUnsub) { profileUnsub(); profileUnsub = null; } } catch (e) {}
      try {
        if (window.AndroidGoogleAuth && typeof window.AndroidGoogleAuth.signOut === "function") {
          window.AndroidGoogleAuth.signOut();
        }
        if (auth && typeof auth.signOut === "function") {
          return auth.signOut().catch(function () {});
        }
      } catch (e) {}
      return Promise.resolve();
    },

    syncState: function (state) {
      if (!ready || !db || !getUid() || syncLocked) return;
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(function () {
        if (!syncLocked) syncStateNow(state);
      }, 2000);
    },

    setSyncLocked: function (locked) {
      syncLocked = !!locked;
      if (syncLocked && syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
    },

    isSyncLocked: function () {
      return syncLocked;
    },

    claimPromoReferralBonus: function (friendCode) {
      if (!ready || !db) return Promise.resolve({ diamonds: 200, promo: false });
      var clean = String(friendCode || "").trim().toUpperCase();
      var myUid = getUid();
      if (!clean || !myUid) return Promise.resolve({ diamonds: 200, promo: false });
      var promoRef = db.collection("promoReferrals").doc(clean);
      return db.runTransaction(function (tx) {
        return tx.get(promoRef).then(function (snap) {
          if (!snap || !snap.exists) return { diamonds: 200, promo: false };
          var d = snap.data() || {};
          if (!d.active) return { diamonds: 200, promo: false };
          var excluded = Array.isArray(d.excludedUids) ? d.excludedUids : [];
          var claimed = Array.isArray(d.claimedUids) ? d.claimedUids.slice() : [];
          var maxSlots = Number(d.maxSlots) || 0;
          var bonusD = Number(d.bonusDiamonds) || 1000;
          if (excluded.indexOf(myUid) !== -1) return { diamonds: 200, promo: false };
          if (claimed.indexOf(myUid) !== -1) return { diamonds: 200, promo: false };
          if (claimed.length >= maxSlots) return { diamonds: 200, promo: false };
          claimed.push(myUid);
          tx.update(promoRef, { claimedUids: claimed });
          return { diamonds: bonusD, promo: true, slot: claimed.length, maxSlots: maxSlots };
        });
      }).catch(function () {
        return { diamonds: 200, promo: false };
      });
    },

    flushSyncNow: function (state) {
      if (!syncLocked && state) {
        if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
        syncStateNow(state);
      }
    },

    loadProfile: function (uid) {
      if (!ready || !db || !uid) return Promise.resolve({ __error: "firebase-not-ready" });
      var attempt = function (triesLeft) {
        return db.collection("users").doc(uid).get({ source: "server" })
          .catch(function (e1) {
            return db.collection("users").doc(uid).get().catch(function (e2) {
              throw (e2 || e1);
            });
          })
          .then(function (snap) {
            if (snap && snap.exists) return snap.data();
            return { __newUser: true };
          })
          .catch(function (err) {
            if (triesLeft > 0) {
              return new Promise(function (resolve) {
                setTimeout(function () { resolve(attempt(triesLeft - 1)); }, 1500);
              });
            }
            var code = (err && (err.code || err.message)) || "unknown";
            return { __error: String(code).slice(0, 48) };
          });
      };
      return attempt(2);
    },

    watchProfile: function (uid, onUpdate) {
      if (!ready || !db || !uid || typeof onUpdate !== "function") return;
      try {
        if (profileUnsub) { profileUnsub(); profileUnsub = null; }
        profileUnsub = db.collection("users").doc(uid).onSnapshot(function (snap) {
          if (!snap || !snap.exists) return;
          // Ignore local optimistic writes from this same device
          if (snap.metadata && snap.metadata.hasPendingWrites) return;
          // Cancel any stale queued write so it never overwrites a live Firebase Console edit
          if (syncTimer) {
            clearTimeout(syncTimer);
            syncTimer = null;
          }
          onUpdate(snap.data() || {});
        }, function () {});
      } catch (e) {}
    },

    submitWithdraw: function (record, state) {
      if (!ready || !db || !record) return;
      var send = function (uid) {
        if (!uid) return;
        db.collection("withdrawRequests").add({
          uid: uid,
          playerName: (state && state.playerName) || "Player",
          email: (state && state.account && state.account.email) || "",
          diamonds: Number(record.diamonds) || 0,
          grossUsd: String(record.grossUsd || "0"),
          feeUsd: String(record.feeUsd || "0"),
          netUsd: String(record.usd || "0"),
          method: String(record.method || "humo"),
          methodLabel: String(record.methodLabel || "HUMO"),
          destMasked: String(record.dest || ""),
          destFull: String(record.destFull || ""),
          status: "pending",
          createdAt: serverTime()
        }).catch(function () {});
      };
      var uid = getUid();
      if (uid) send(uid);
      else ensureAnonAuth(function (u) { if (u) send(u.uid); });
    },

    submitVipRequest: function (rec, state) {
      if (!ready || !db || !rec) return Promise.resolve({ ok: false, reason: "offline" });
      var send = function (uid) {
        return db.collection("vipRequests").add({
          uid: uid || ((state && state.account && state.account.uid) || ""),
          playerName: String(rec.playerName || (state && state.playerName) || "Player").slice(0, 60),
          email: String((state && state.account && state.account.email) || ""),
          lang: String((state && state.lang) || "uz"),
          plan: String(rec.plan || "vip1"),
          planLabel: String(rec.planLabel || "VIP1"),
          days: Number(rec.days) || 7,
          diamonds: Number(rec.diamonds) || 300,
          usd: String(rec.usd || "0.99"),
          amountLabel: String(rec.amountLabel || "$0.99"),
          receiptBase64: String(rec.receiptBase64 || ""),
          status: "pending",
          source: "telegram_mini_app",
          createdAt: serverTime()
        }).then(function (docRef) {
          return { ok: true, id: docRef.id };
        }).catch(function (err) {
          return { ok: false, reason: (err && err.code) || "error" };
        });
      };
      var uid = getUid();
      if (uid) return send(uid);
      return new Promise(function (resolve) {
        ensureAnonAuth(function (u) {
          send(u ? u.uid : "").then(resolve);
        });
      });
    },

    getVipRequestStatus: function (reqId) {
      if (!ready || !db || !reqId) return Promise.resolve(null);
      return db.collection("vipRequests").doc(String(reqId)).get({ source: "server" })
        .catch(function () { return db.collection("vipRequests").doc(String(reqId)).get(); })
        .then(function (snap) {
          if (!snap || !snap.exists) return null;
          var d = snap.data() || {};
          return {
            id: snap.id,
            status: d.status || "pending",
            plan: d.plan || "vip1",
            planLabel: d.planLabel || "VIP1",
            days: Number(d.days) || 7,
            diamonds: Number(d.diamonds) || 0
          };
        })
        .catch(function () { return null; });
    },

    createLinkCode: function (state) {
      if (!ready || !db || !state) return Promise.resolve({ ok: false, reason: "offline" });
      var code = String(Math.floor(100000 + Math.random() * 900000));
      var activeLang = state.lang || "uz";
      var lp = (state.progressByLang && state.progressByLang[activeLang]) || {};
      var snapData = {
        code: code,
        used: false,
        tgUid: (state.account && state.account.uid) || "",
        playerName: String(state.playerName || "Player").slice(0, 40),
        coins: Number(state.coins) || 0,
        diamonds: Number(state.diamonds) || 0,
        stars: Number(state.stars) || 0,
        dailyStars: Number(state.dailyStars) || 0,
        dailyStarsDate: String(state.dailyStarsDate || ""),
        totalWordsFound: Number(state.totalWordsFound) || 0,
        currentLevelIdx: Number(lp.currentLevelIdx) || 0,
        completedCount: Number(lp.completedLevels) || 0,
        referralCode: String(state.referralCode || ""),
        referredByCode: String(state.referredByCode || ""),
        referralStartGames: (typeof state.referralStartGames === "number") ? state.referralStartGames : -1,
        myReferralBonusClaimed: !!state.myReferralBonusClaimed,
        claimedReferralUids: Array.isArray(state.claimedReferralUids) ? state.claimedReferralUids.slice(-200) : [],
        vipUntil: Number(state.vipUntil) || 0,
        vipPlusUntil: Number(state.vipPlusUntil) || 0,
        vipProUntil: Number(state.vipProUntil) || 0,
        dailyStreak: Number(state.dailyStreak) || 0,
        lastDailyDate: String(state.lastDailyDate || ""),
        floatingGiftNextAt: Number(state.floatingGiftNextAt) || 0,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        createdAt: serverTime()
      };
      return db.collection("linkCodes").doc(code).set(snapData)
        .then(function () { return { ok: true, code: code }; })
        .catch(function (err) { return { ok: false, reason: (err && err.code) || "error" }; });
    },

    consumeLinkCode: function (code) {
      if (!ready || !db) return Promise.resolve({ ok: false, reason: "offline" });
      var clean = String(code || "").replace(/\D/g, "");
      if (clean.length !== 6) return Promise.resolve({ ok: false, reason: "format" });
      var myUid = getUid() || "google_user";
      var ref = db.collection("linkCodes").doc(clean);
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (snap) {
          if (!snap || !snap.exists) return { ok: false, reason: "not_found" };
          var d = snap.data() || {};
          if (d.used) return { ok: false, reason: "used" };
          if (d.expiresAt && Number(d.expiresAt) < Date.now()) return { ok: false, reason: "expired" };
          tx.update(ref, { used: true, usedByUid: myUid, usedAt: serverTime() });
          return { ok: true, data: d };
        });
      }).catch(function (err) {
        return { ok: false, reason: (err && err.code) || "error" };
      });
    },

    fetchMyWithdrawals: function () {
      if (!ready || !db) return Promise.resolve([]);
      var uid = getUid();
      if (!uid) return Promise.resolve([]);
      return db.collection("withdrawRequests")
        .where("uid", "==", uid)
        .limit(15)
        .get()
        .then(function (snap) {
          var list = [];
          snap.forEach(function (doc) {
            var d = doc.data() || {};
            list.push({
              id: doc.id,
              usd: d.netUsd || d.grossUsd || "0.00",
              diamonds: Number(d.diamonds) || 0,
              methodLabel: d.methodLabel || "",
              dest: d.destMasked || "",
              status: d.status || "pending"
            });
          });
          return list;
        })
        .catch(function () { return []; });
    },

    registerReferralCode: function (code, state) {
      if (!ready || !db || !code) return Promise.resolve(false);
      var clean = String(code).trim().toUpperCase();
      if (!/^WOW-\d{4,6}$/.test(clean)) return Promise.resolve(false);
      var uid = getUid();
      if (!uid) return Promise.resolve(false);
      return db.collection("referrals").doc(clean).set({
        ownerUid: uid,
        ownerName: (state && state.playerName) || "O'yinchi",
        updatedAt: serverTime()
      }, { merge: true }).then(function () { return true; }).catch(function () { return false; });
    },

    checkReferralExists: function (friendCode) {
      if (!ready || !db) return Promise.resolve({ exists: false, reason: "offline" });
      var clean = String(friendCode || "").trim().toUpperCase();
      if (!/^WOW-\d{4,6}$/.test(clean)) return Promise.resolve({ exists: false, reason: "format" });
      return db.collection("referrals").doc(clean).get({ source: "server" })
        .catch(function () { return db.collection("referrals").doc(clean).get(); })
        .then(function (snap) {
          if (!snap || !snap.exists) return { exists: false, reason: "not_found" };
          var d = snap.data() || {};
          return { exists: true, code: clean, ownerName: d.ownerName || "" };
        })
        .catch(function (err) {
          return { exists: false, reason: "error", detail: (err && err.code) || "" };
        });
    },

    verifyReferralCode: function (friendCode, myOwnCode) {
      if (!ready || !db) return Promise.resolve({ ok: false, reason: "offline" });
      var clean = String(friendCode || "").trim().toUpperCase();
      var myCode = String(myOwnCode || "").trim().toUpperCase();
      if (!/^WOW-\d{4,6}$/.test(clean)) return Promise.resolve({ ok: false, reason: "format" });
      var myUid = getUid();
      return db.collection("referrals").doc(clean).get({ source: "server" })
        .catch(function () { return db.collection("referrals").doc(clean).get(); })
        .then(function (snap) {
          if (!snap || !snap.exists) {
            return { ok: false, reason: "not_found" };
          }
          var d = snap.data() || {};
          if (myUid && d.ownerUid && d.ownerUid === myUid) {
            return { ok: false, reason: "self" };
          }
          // Block mutual/circular referrals: check BOTH referralUses/{ownerUid} AND users/{ownerUid}
          if (d.ownerUid && myCode) {
            var p1 = db.collection("referralUses").doc(d.ownerUid).get({ source: "server" })
              .catch(function () { return db.collection("referralUses").doc(d.ownerUid).get(); })
              .then(function (s) { return s && s.exists ? String((s.data() || {}).friendCode || "").trim().toUpperCase() : ""; })
              .catch(function () { return ""; });
            var p2 = db.collection("users").doc(d.ownerUid).get({ source: "server" })
              .catch(function () { return db.collection("users").doc(d.ownerUid).get(); })
              .then(function (s) { return s && s.exists ? String((s.data() || {}).referredByCode || "").trim().toUpperCase() : ""; })
              .catch(function () { return ""; });
            return Promise.all([p1, p2]).then(function (codes) {
              if (codes[0] === myCode || codes[1] === myCode) {
                return { ok: false, reason: "mutual" };
              }
              return { ok: true, code: clean, ownerUid: d.ownerUid || "", ownerName: d.ownerName || "O'yinchi" };
            });
          }
          return { ok: true, code: clean, ownerUid: d.ownerUid || "", ownerName: d.ownerName || "O'yinchi" };
        })
        .catch(function () { return { ok: false, reason: "error" }; });
    },

    registerReferralUse: function (friendCode, state) {
      if (!ready || !db || !friendCode) return Promise.resolve(false);
      var uid = getUid();
      if (!uid) return Promise.resolve(false);
      var activeLang = (state && state.lang) || "uz";
      var lp = (state && state.progressByLang && state.progressByLang[activeLang]) || {};
      var totalGames = Math.max(Number(lp.completedLevels) || 0, Number(lp.currentLevelIdx) || 0);
      var startGames = (state && typeof state.referralStartGames === "number") ? state.referralStartGames : totalGames;
      var sinceRef = Math.max(0, totalGames - startGames);
      return db.collection("referralUses").doc(uid).set({
        uid: uid,
        friendCode: String(friendCode).trim().toUpperCase(),
        myCode: (state && state.referralCode) || "",
        playerName: (state && state.playerName) || "O'yinchi",
        gamesCompleted: totalGames,
        gamesAtRef: startGames,
        gamesSinceRef: sinceRef,
        createdAt: serverTime(),
        updatedAt: serverTime()
      }, { merge: true }).then(function () { return true; }).catch(function () { return false; });
    },

    fetchMyReferrals: function (myCode) {
      if (!ready || !db || !myCode) return Promise.resolve([]);
      var clean = String(myCode).trim().toUpperCase();
      return db.collection("referralUses")
        .where("friendCode", "==", clean)
        .limit(50)
        .get({ source: "server" })
        .catch(function () {
          return db.collection("referralUses").where("friendCode", "==", clean).limit(50).get();
        })
        .then(function (snap) {
          var list = [];
          snap.forEach(function (doc) { list.push(doc.data()); });
          return list;
        })
        .catch(function () { return []; });
    },

    fetchLeaderboard: function (maxCount, todayStr) {
      if (!ready || !db) return Promise.resolve([]);
      var today = String(todayStr || "");
      return db.collection("users")
        .orderBy("stars", "desc")
        .limit(50)
        .get()
        .then(function (snap) {
          var list = [];
          snap.forEach(function (doc) {
            var d = doc.data() || {};
            var ds = (today && d.dailyStarsDate === today) ? (Number(d.dailyStars) || 0) : 0;
            if (ds <= 0) return;
            list.push({
              uid: doc.id,
              name: d.playerName || "O'yinchi",
              stars: ds,
              totalStars: Number(d.stars) || 0,
              completedCount: Number(d.completedCount) || 0
            });
          });
          list.sort(function (a, b) {
            if (b.stars !== a.stars) return b.stars - a.stars;
            return b.totalStars - a.totalStars;
          });
          return list.slice(0, maxCount || 10);
        })
        .catch(function () { return []; });
    },

    syncTournamentTicket: function (tourn, state) {
      if (!ready || !db || !tourn) return;
      var uid = getUid();
      if (!uid) return;
      var cycleId = "cycle_" + String(tourn.startedAt || 0);
      db.collection("tournaments").doc(cycleId).collection("entries").doc(uid).set({
        uid: uid,
        playerName: (state && state.playerName) || "Player",
        tickets: Number(tourn.myTickets) || 0,
        updatedAt: serverTime()
      }, { merge: true }).catch(function () {});
    },

    fetchTournamentState: function (tourn) {
      if (!ready || !db || !tourn) return Promise.resolve(null);
      var uid = getUid();
      var cycleId = "cycle_" + String(tourn.startedAt || 0);
      return db.collection("tournaments").doc(cycleId).collection("entries")
        .get({ source: "server" })
        .catch(function () { return db.collection("tournaments").doc(cycleId).collection("entries").get(); })
        .then(function (snap) {
          var players = 0;
          var totalTickets = 0;
          var myTickets = 0;
          snap.forEach(function (doc) {
            var d = doc.data() || {};
            var tk = Number(d.tickets) || 0;
            if (tk > 0) {
              players += 1;
              totalTickets += tk;
              if (uid && doc.id === uid) myTickets = tk;
            }
          });
          return { players: players, totalTickets: totalTickets, myTickets: myTickets };
        })
        .catch(function () { return null; });
    },

    watchTournamentState: function (tourn, onUpdate) {
      if (!ready || !db || !tourn || typeof onUpdate !== "function") return;
      try {
        var uid = getUid();
        var cycleId = "cycle_" + String(tourn.startedAt || 0);
        if (tournUnsub) { tournUnsub(); tournUnsub = null; }
        tournUnsub = db.collection("tournaments").doc(cycleId).collection("entries")
          .onSnapshot(function (snap) {
            var players = 0;
            var totalTickets = 0;
            var myTickets = 0;
            snap.forEach(function (doc) {
              var d = doc.data() || {};
              var tk = Number(d.tickets) || 0;
              if (tk > 0) {
                players += 1;
                totalTickets += tk;
                if (uid && doc.id === uid) myTickets = tk;
              }
            });
            onUpdate({ players: players, totalTickets: totalTickets, myTickets: myTickets });
          }, function () {});
      } catch (e) {}
    },

    deleteAccountData: function (referralCode) {
      syncLocked = true;
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
      if (profileUnsub) { try { profileUnsub(); } catch (e) {} profileUnsub = null; }
      if (tournUnsub) { try { tournUnsub(); } catch (e) {} tournUnsub = null; }
      var tasks = [];
      var uid = getUid();
      if (ready && db && uid) {
        tasks.push(db.collection("users").doc(uid).delete().catch(function () {}));
        tasks.push(db.collection("referralUses").doc(uid).delete().catch(function () {}));
        var refClean = String(referralCode || "").trim().toUpperCase();
        if (/^WOW-\d{4,6}$/.test(refClean)) {
          tasks.push(db.collection("referrals").doc(refClean).delete().catch(function () {}));
        }
      }
      return Promise.all(tasks).then(function () {
        if (ready && auth && auth.currentUser && typeof auth.currentUser.delete === "function") {
          return auth.currentUser.delete().catch(function () {});
        }
      }).then(function () {
        if (window.AndroidGoogleAuth && typeof window.AndroidGoogleAuth.signOut === "function") {
          try { window.AndroidGoogleAuth.signOut(); } catch (e) {}
        }
        if (auth && typeof auth.signOut === "function") {
          try { auth.signOut(); } catch (e) {}
        }
        cachedUid = "";
        return { ok: true };
      }).catch(function () {
        return { ok: true };
      });
    }
  };
})();
