/* Academy per-property session consumer. No bearer tokens, browser storage,
   cross-origin credential requests, or authorization decisions. */
(function () {
  "use strict";
  var optIn = document.querySelector('meta[name="swa-identity-shell-session"][content="enabled"]');
  var origin = window.location.origin;
  var host = window.location.hostname.toLowerCase();
  // Portal owns its existing MSAL bridge until a separate BFF migration.
  if (!optIn || window.location.protocol !== "https:" || !/^(?:[a-z0-9-]+\.)?skunkworksacademy\.com$/.test(host)
      || host === "portal.skunkworksacademy.com" || window.SKUNKWORKS_ACADEMY_PROPERTY_SESSION) return;
  var account = null, csrf = "", generation = 0, pending = false, signingOut = false, expiryTimer, lastCheck = 0;
  var autoBootstrap = !!document.querySelector('meta[name="swa-identity-auto-bootstrap"][content="enabled"]');
  var coordinated = !!document.querySelector('meta[name="swa-identity-coordinated-logout"][content="enabled"]');
  // Non-secret per-tab flag only. Never store identity, roles or credentials.
  var attemptedKey = "swa-sso-attempted-v1";
  var navigation = new URL(window.location.href);
  var interactionRequired = navigation.searchParams.get("swa_sso") === "interaction_required";
  if (interactionRequired) {
    try {
      window.sessionStorage.setItem(attemptedKey, "1");
      navigation.searchParams.delete("swa_sso");
      window.history.replaceState(window.history.state,"",navigation.pathname + navigation.search + navigation.hash);
    } catch (_error) { /* marker remains if storage is unavailable */ }
  }
  function attemptSilent() {
    if (!autoBootstrap || interactionRequired || signingOut) return;
    try {
      if (window.sessionStorage.getItem(attemptedKey)) return;
      window.sessionStorage.setItem(attemptedKey,"1");
      if (window.sessionStorage.getItem(attemptedKey) !== "1") return;
      var url = new URL(loginUrl());
      url.searchParams.set("mode","silent");
      window.location.assign(url.href);
    } catch (_error) { /* blocked storage/navigation means explicit sign-in */ }
  }
  var api = { owns: function (value) { return value === account && !!account; }, refresh: refresh };
  window.SKUNKWORKS_ACADEMY_PROPERTY_SESSION = api;
  function publish(next) {
    if (window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT && window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT !== account) return;
    account = Object.freeze(next);
    window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT = account;
    window.dispatchEvent(new Event("skunkworksacademy:account-change"));
  }
  function returnPath() {
    var current = new URL(window.location.href);
    // Never carry provider callback data or sensitive query values into login.
    var path = current.pathname;
    if (!path.startsWith("/") || path.startsWith("//") || /\\|%2f|%5c/i.test(path) || /^\/(?:auth(?:\/|$)|session(?:\/|$))/i.test(path)) return "/";
    return path + current.searchParams.toString().replace(/.*/, function () {
      var allowed = new URLSearchParams();
      ["workspace","account","q","category","filter","page"].forEach(function (key) {
        var value = current.searchParams.get(key);
        if (value !== null && value.length <= 200) allowed.set(key,value);
      });
      return allowed.size ? "?" + allowed.toString() : "";
    });
  }
  function loginUrl() {
    var target = new URL("/auth/login", origin);
    target.searchParams.set("returnTo", returnPath());
    return target.href;
  }
  function clear(status) {
    csrf = "";
    window.clearTimeout(expiryTimer);
    publish({source:"property-session",authenticated:false,status:status,loginUrl:loginUrl()});
  }
  async function request(path, options) {
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 8000);
    try {
      return await window.fetch(new URL(path, origin).href, Object.assign({
        credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal
      }, options));
    } finally { window.clearTimeout(timer); }
  }
  async function refresh() {
    if (pending || signingOut) return;
    var id = ++generation;
    pending = true;
    lastCheck = Date.now();
    try {
      var response = await request("/session", {headers:{"Accept":"application/json"}});
      if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || "")
          || !/\bno-store\b/i.test(response.headers.get("cache-control") || "")) throw new Error("session unavailable");
      var data = await response.json();
      if (id !== generation) return;
      if (data && data.authenticated === false) { var wasSignedIn = account && account.authenticated; clear("anonymous"); if (!wasSignedIn) attemptSilent(); return; }
      var expires = Date.parse(data && data.sessionExpiresAt);
      if (!data || data.authenticated !== true || typeof data.subject !== "string" || !data.subject.trim()
          || !Number.isFinite(expires) || expires <= Date.now() || typeof data.csrfToken !== "string" || !data.csrfToken) throw new Error("invalid session");
      csrf = data.csrfToken;
      // A recognised session should not be automatically restored after revocation.
      try { window.sessionStorage.setItem(attemptedKey,"1"); } catch (_error) {}
      window.clearTimeout(expiryTimer);
      expiryTimer = window.setTimeout(function () { clear("anonymous"); void refresh(); }, Math.min(expires-Date.now(),2147483647));
      publish({source:"property-session",authenticated:true,status:"authenticated",
        userName:typeof data.displayName === "string" ? data.displayName.trim().slice(0,120) : "",
        profileUrl:"https://portal.skunkworksacademy.com/?account=profile",
        settingsUrl:"https://portal.skunkworksacademy.com/?account=settings",
        coordinatedLogout:coordinated, signOut:logout});
    } catch (_error) { if (id === generation) clear("unavailable"); }
    finally { if (id === generation) pending = false; }
  }
  async function logout() {
    if (!csrf || !account || !account.authenticated) return;
    var token = csrf;
    signingOut = true;
    try { window.sessionStorage.setItem(attemptedKey,"1"); } catch (_error) {}
    ++generation; pending = false;
    clear("checking");
    try {
      var response = await request(coordinated ? "/auth/logout-all" : "/auth/logout", {method:"POST",headers:{"X-CSRF-Token":token}});
      if (coordinated) {
        if (response.status !== 200) throw new Error("coordinated logout failed");
        var result = await response.json();
        var target = new URL(result.logoutUrl);
        if (target.origin !== "https://login.microsoftonline.com" || target.pathname !== "/338a8916-80d9-467c-a94a-7f61d04ef7d5/oauth2/v2.0/logout" || target.search || target.hash || target.username || target.password) throw new Error("invalid IdP logout target");
        clear("anonymous");
        window.location.assign(target.href);
      } else {
        if (response.status !== 204) throw new Error("logout failed");
        clear("anonymous");
      }
    } catch (_error) { clear("unavailable"); }
    finally { signingOut = false; }
    // Re-query the server even after a failed logout; do not claim revocation.
    void refresh();
  }
  clear("checking");
  void refresh();
  window.addEventListener("pageshow",function(){if(Date.now()-lastCheck>1000)void refresh();});
  window.addEventListener("focus",function(){if(Date.now()-lastCheck>1000)void refresh();});
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&Date.now()-lastCheck>1000)void refresh();});
  window.setInterval(function(){if(document.visibilityState!=="hidden")void refresh();},60000);
})();
