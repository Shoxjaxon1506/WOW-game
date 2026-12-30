/* Telegram Mini App Bridge (non-module, safe no-op on Android APK & normal Chrome) */
(function () {
  var tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  var hasTgPlatform = !!(tg && tg.platform && tg.platform !== "unknown");
  var hasTgUser = !!(tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id);
  var active = !!(tg && ((tg.initData && String(tg.initData).length > 0) || hasTgUser || hasTgPlatform));

  // Telegram Mini App Visa card details (used ONLY inside Telegram Mini App, never in Play Market APK)
  window.WOW_TG_VISA = {
    number: "4916 9903 5817 3810",
    holder: "SHOHJAHON MUSAXONOV"
  };

  // Telegram Mini App Adsgram Block IDs (get free from https://partner.adsgram.ai)
  window.WOW_ADSGRAM = {
    rewardedBlockId: "68946",
    interstitialBlockId: ""
  };

  // Render.com backend URL for Telegram -> Firebase Auth (/api/tg-auth)
  window.WOW_TG_AUTH_URL = "https://wow-admin-bot.onrender.com";

  function updateSafeInsets() {
    if (!active || !tg) return;
    try {
      var saTop = (tg.safeAreaInset && Number(tg.safeAreaInset.top)) || 0;
      var csaTop = (tg.contentSafeAreaInset && Number(tg.contentSafeAreaInset.top)) || 0;
      var total = Math.max(0, saTop + csaTop);
      if (tg.isFullscreen && total < 86) total = 86;
      else if (total < 14) total = 14;
      document.documentElement.style.setProperty("--tg-top-pad", Math.round(total) + "px");
      document.documentElement.classList.toggle("tg-fullscreen", !!tg.isFullscreen);
    } catch (e) {}
  }

  if (active) {
    try {
      document.documentElement.classList.add("tg-mini-app");
      tg.ready();
      tg.expand();
      if (typeof tg.setHeaderColor === "function") tg.setHeaderColor("#4f8cff");
      if (typeof tg.setBackgroundColor === "function") tg.setBackgroundColor("#dcecff");
      updateSafeInsets();
      if (typeof tg.onEvent === "function") {
        tg.onEvent("viewportChanged", updateSafeInsets);
        tg.onEvent("safeAreaChanged", updateSafeInsets);
        tg.onEvent("contentSafeAreaChanged", updateSafeInsets);
        tg.onEvent("fullscreenChanged", updateSafeInsets);
      }
    } catch (e) {}
  }

  function mapLang(code) {
    var c = String(code || "").toLowerCase();
    if (c.indexOf("ru") === 0) return "ru";
    if (c.indexOf("en") === 0) return "en";
    return "uz";
  }

  window.WoWTelegram = {
    isMiniApp: function () {
      return active;
    },

    getUser: function () {
      if (!active || !tg.initDataUnsafe || !tg.initDataUnsafe.user) return null;
      var u = tg.initDataUnsafe.user;
      var fullName = [u.first_name || "", u.last_name || ""].join(" ").trim() || u.username || ("TG-" + u.id);
      return {
        id: String(u.id || ""),
        uid: "tg_" + String(u.id || ""),
        name: fullName.slice(0, 40),
        username: String(u.username || ""),
        lang: mapLang(u.language_code)
      };
    },

    getStartParam: function () {
      if (!active || !tg.initDataUnsafe) return "";
      return String(tg.initDataUnsafe.start_param || "").trim();
    },

    getInitData: function () {
      if (!active || !tg || !tg.initData) return "";
      return String(tg.initData);
    },

    authFirebase: function (onDone) {
      var authUrl = String(window.WOW_TG_AUTH_URL || "").trim().replace(/\/+$/, "");
      var initData = (active && tg && tg.initData) ? String(tg.initData) : "";
      if (!active) { if (typeof onDone === "function") onDone(false, "", "not_mini_app"); return; }
      if (!authUrl) { if (typeof onDone === "function") onDone(false, "", "no_auth_url"); return; }
      if (!initData) { if (typeof onDone === "function") onDone(false, "", "no_init_data"); return; }
      if (!window.WoWFirebase || typeof window.WoWFirebase.signInWithCustomToken !== "function") {
        if (typeof onDone === "function") onDone(false, "", "no_firebase");
        return;
      }
      fetch(authUrl + "/api/tg-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData: initData })
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (data) {
            return { status: r.status, data: data };
          });
        })
        .then(function (resp) {
          var data = resp.data || {};
          if (!data.ok || !data.token) {
            var rsn = "http_" + resp.status + "_" + (data.error || "fail");
            if (typeof onDone === "function") onDone(false, "", rsn);
            return;
          }
          window.WoWFirebase.signInWithCustomToken(data.token).then(function (res) {
            if (res && res.ok) {
              if (typeof onDone === "function") onDone(true, res.uid, "");
            } else {
              if (typeof onDone === "function") onDone(false, "", "fb_" + ((res && res.error) || "fail"));
            }
          });
        })
        .catch(function (err) {
          if (typeof onDone === "function") onDone(false, "", "net_" + ((err && err.message) || "err"));
        });
    },

    cloudSet: function (key, value) {
      if (!active || !tg.CloudStorage || typeof tg.CloudStorage.setItem !== "function") return;
      try {
        tg.CloudStorage.setItem(String(key), String(value));
      } catch (e) {}
    },

    cloudGet: function (key, cb) {
      if (!active || !tg.CloudStorage || typeof tg.CloudStorage.getItem !== "function") {
        if (typeof cb === "function") cb(null);
        return;
      }
      try {
        tg.CloudStorage.getItem(String(key), function (err, val) {
          if (typeof cb === "function") cb(err ? null : (val || null));
        });
      } catch (e) {
        if (typeof cb === "function") cb(null);
      }
    },

    haptic: function (kind) {
      if (!active || !tg.HapticFeedback) return;
      try {
        if (kind === "win" || kind === "good") tg.HapticFeedback.notificationOccurred("success");
        else if (kind === "bad") tg.HapticFeedback.notificationOccurred("error");
        else tg.HapticFeedback.impactOccurred("light");
      } catch (e) {}
    },

    shareReferral: function (code, botUsername) {
      if (!active || !tg.openTelegramLink) return false;
      var clean = String(code || "").trim();
      var bot = String(botUsername || "Worlld_of_Words_bot").replace(/^@/, "");
      var link = "https://t.me/" + bot + "?startapp=" + encodeURIComponent(clean);
      var text = "World of Words! Men bilan o‘ynang va bonus olmos oling! Kod: " + clean;
      var shareUrl = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(text);
      try {
        tg.openTelegramLink(shareUrl);
        return true;
      } catch (e) {
        return false;
      }
    },

    showAd: function (kind, onComplete) {
      if (!active || !window.Adsgram || typeof window.Adsgram.init !== "function") return false;
      var cfg = window.WOW_ADSGRAM || {};
      var blockId = (kind === "interstitial" && cfg.interstitialBlockId) ? cfg.interstitialBlockId : cfg.rewardedBlockId;
      if (!blockId) return false;
      try {
        var controller = window.Adsgram.init({ blockId: String(blockId) });
        controller.show()
          .then(function (result) {
            if (!result || result.done !== false) {
              if (typeof onComplete === "function") onComplete();
            }
          })
          .catch(function () {
            // Ad skipped or unavailable; do not grant reward for skipped rewarded ad
          });
        return true;
      } catch (e) {
        return false;
      }
    }
  };
})();
