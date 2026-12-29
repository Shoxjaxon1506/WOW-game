/* Telegram Mini App Bridge (non-module, safe no-op on Android APK & normal Chrome) */
(function () {
  var tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  var active = !!(tg && tg.initData && String(tg.initData).length > 0);

  if (active) {
    try {
      tg.ready();
      tg.expand();
      if (typeof tg.setHeaderColor === "function") tg.setHeaderColor("#4f8cff");
      if (typeof tg.setBackgroundColor === "function") tg.setBackgroundColor("#dcecff");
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
      var bot = String(botUsername || "").replace(/^@/, "");
      var link = bot
        ? ("https://t.me/" + bot + "?startapp=" + encodeURIComponent(clean))
        : "";
      var text = "World of Words! Men bilan o‘ynang va bonus olmos oling! Kod: " + clean;
      var shareUrl = "https://t.me/share/url?url=" + encodeURIComponent(link || "https://t.me/" + bot) + "&text=" + encodeURIComponent(text);
      try {
        tg.openTelegramLink(shareUrl);
        return true;
      } catch (e) {
        return false;
      }
    }
  };
})();
