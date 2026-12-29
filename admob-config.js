/* Google AdMob Configuration (World of Words) */
(function () {
  var CONFIG = {
    // Play Marketga chiqquncha xavfsizlik uchun true qoldiring (akkaunt bloklanmasligi uchun)
    testMode: true,
    appId: "ca-app-pub-7665434366868036~4623323907",
    live: {
      rewarded: "ca-app-pub-7665434366868036/5773588193",
      interstitial: "ca-app-pub-7665434366868036/3606910657"
    },
    test: {
      rewarded: "ca-app-pub-3940256099942544/5224354917",
      interstitial: "ca-app-pub-3940256099942544/1033173712"
    }
  };

  function getUnitId(kind) {
    var set = CONFIG.testMode ? CONFIG.test : CONFIG.live;
    return kind === "interstitial" ? set.interstitial : set.rewarded;
  }

  window.WoWAdMob = {
    config: CONFIG,
    getUnitId: getUnitId,
    isNativeReady: function () {
      return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob);
    },
    showAd: function (kind, onComplete) {
      var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
      if (!plugin) return false;
      var adId = getUnitId(kind);
      try {
        if (kind === "interstitial" && typeof plugin.prepareInterstitial === "function") {
          plugin.prepareInterstitial({ adId: adId, isTesting: !!CONFIG.testMode })
            .then(function () { return plugin.showInterstitial(); })
            .then(function () { if (typeof onComplete === "function") onComplete(); })
            .catch(function () { if (typeof onComplete === "function") onComplete(); });
          return true;
        }
        if (kind !== "interstitial" && typeof plugin.prepareRewardVideoAd === "function") {
          plugin.prepareRewardVideoAd({ adId: adId, isTesting: !!CONFIG.testMode })
            .then(function () { return plugin.showRewardVideoAd(); })
            .then(function () { if (typeof onComplete === "function") onComplete(); })
            .catch(function () { if (typeof onComplete === "function") onComplete(); });
          return true;
        }
      } catch (e) {}
      return false;
    }
  };
})();
