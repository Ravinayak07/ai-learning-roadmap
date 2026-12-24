// Guest checkmarks keep their original key. Each signed-in user has a separate
// cache, including edits that still need to reach the database.
window.createRoadmapProgress = function (onChange) {
  "use strict";
  const config = window.ROADMAP_SYNC;
  const guestKey = "ai-roadmap-progress-v1";
  const returnKey = "ai-roadmap-login-return";
  const $ = (id) => document.getElementById(id);
  const dialog = $("account-dialog");
  const enabled = config && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname));
  const callback = enabled && takeCallback();
  let client, account, retryTimer;
  let loading = !!enabled, notice = "", guestSaved = true;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  function checks(obj) {
    return Object.fromEntries(Object.entries(obj || {}).filter(([key, value]) =>
      /^[a-zA-Z0-9_-]{1,100}$/.test(key) && value === true));
  }

  const guest = { done: checks(read(guestKey).done) };

  function statusText(a) {
    if (!a) return guestSaved ? "Progress is saved in this browser." :
      "Browser storage is unavailable. Export your progress to keep a copy.";
    if (a.error) return a.saved ? "Changes saved on this device. Sync failed. Retry when you’re online." :
      "Sync failed and browser storage is unavailable. Export your progress before closing this page.";
    return !a.ready || a.busy || a.pending ? "Syncing progress…" : "Progress synced across devices.";
  }

  function update() {
    const a = account;
    const status = statusText(a);
    $("storage-note").textContent = status;
    const label = a ? (a.error ? "Retry sync" : "Account") : enabled ? "Sign in" : "Progress";
    $("account-label").textContent = label;
    $("account-btn").setAttribute("aria-label", a ? label + " for " + a.name : enabled ? "Sign in with GitHub" : "Progress and backups");
    $("account-btn").toggleAttribute("data-unsaved", !!a?.error);
    $("account-heading").textContent = a ? a.name : "Save your progress";
    let message = "Sign in with GitHub to keep lessons, projects and skills in sync across devices.";
    if (!config) message = "GitHub sign-in hasn’t been configured for this site. You can still export your progress and import it on another device.";
    else if (!enabled) message = "GitHub sign-in needs HTTPS or a local web server. You can still use a progress backup here.";
    $("account-status").textContent = notice || (loading ? "Checking your session…" : a ? status : message);
    $("github-login").hidden = !!a || !enabled || loading;
    $("github-login").textContent = client ? "Sign in with GitHub" : "Retry connection";
    $("sync-now").hidden = $("sign-out").hidden = !a;
    $("sync-now").disabled = !!a?.busy;
    $("sync-now").textContent = a?.error ? "Retry sync" : "Sync now";
    $("guest-export").hidden = !!a || (!!client && !notice);
    const count = a ? Object.keys(guest.done).filter((key) => !a.done[key]).length : 0;
    $("guest-transfer").hidden = !count || !a.ready || a.busy || !!a.error;
    $("guest-count").textContent = `This browser has ${count} guest checkmark${count === 1 ? "" : "s"} missing from your account. Copying keeps the guest version here.`;
  }

  // A replacement supersedes earlier work. Ordinary edits change only the
  // specified keys, including a null tombstone when a checkbox is cleared.
  function combine(earlier, later) {
    if (!later || !earlier) return later || earlier;
    if (later.replace) return later;
    return { replace: earlier.replace, changes: { ...earlier.changes, ...later.changes } };
  }

  function cache(a) {
    a.saved = write(a.key, { done: a.done, pending: combine(a.flight, a.pending) });
  }

  function edit(changes, replace = false) {
    const target = account || guest;
    target.done = checks(replace ? changes : { ...target.done, ...changes });
    if (!account) {
      guestSaved = write(guestKey, { version: 1, done: guest.done });
      update();
      return;
    }
    account.pending = combine(account.pending, { replace, changes });
    cache(account);
    sync(account);
  }

  async function sync(a) {
    if (!a || a !== account || a.busy) return;
    clearTimeout(retryTimer);
    a.busy = true;
    a.error = false;
    a.flight = a.pending;
    a.pending = null;
    update();
    let changed = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const { data, error } = await client.rpc("sync_roadmap_progress", {
        account_id: a.id, changes: a.flight?.changes || {}, replace_all: !!a.flight?.replace
      }).abortSignal(controller.signal);
      if (a !== account) return;
      if (error || !data || typeof data !== "object" || Array.isArray(data)) throw new Error("Sync failed");
      const latest = checks(a.pending?.replace ? a.pending.changes : { ...data, ...a.pending?.changes });
      changed = Object.keys(latest).length !== Object.keys(a.done).length ||
        Object.keys(latest).some((key) => !a.done[key]);
      a.ready = true;
      a.done = latest;
      a.flight = null;
      cache(a);
    } catch {
      if (a !== account) return;
      a.pending = combine(a.flight, a.pending);
      a.flight = null;
      a.error = true;
      retryTimer = setTimeout(() => sync(a), 30000);
    } finally {
      clearTimeout(timeout);
      a.busy = false;
      if (a === account) {
        if (a.pending && !a.error) sync(a);
        else update();
      }
    }
    if (changed) onChange();
  }

  function switchAccount(user) {
    if (account?.id === user?.id) return;
    clearTimeout(retryTimer);
    if (account && !account.pending && !account.flight) {
      try { localStorage.removeItem(account.key); } catch {}
    }
    account = null;
    notice = "";
    if (user) {
      const key = guestKey + ":" + user.id;
      const saved = read(key);
      const name = user.user_metadata?.user_name || user.user_metadata?.preferred_username;
      account = {
        key, id: user.id, name: name ? "@" + name : "GitHub account",
        done: checks(saved.done), pending: saved.pending, saved: true, busy: false
      };
      // Keep network work outside the auth library's session lock.
      setTimeout(sync, 0, account);
    }
    update();
    onChange();
  }

  function loadClient() {
    return new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js";
      tag.integrity = "sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p";
      tag.crossOrigin = "anonymous";
      tag.onload = resolve;
      tag.onerror = reject;
      document.head.append(tag);
    });
  }

  // Restore the original hash before the router renders, even after a denial.
  function takeCallback() {
    const url = new URL(location.href);
    const code = url.searchParams.get("code");
    const denied = url.searchParams.has("error") || /^#error=/.test(url.hash);
    if (!code && !denied) return null;
    let back;
    try {
      back = sessionStorage.getItem(returnKey);
      sessionStorage.removeItem(returnKey);
    } catch {}
    history.replaceState(null, "", url.pathname + (back?.startsWith("#/") ? back : "#/"));
    return { code, denied };
  }

  async function connect() {
    loading = true;
    notice = "";
    update();
    try {
      if (!window.supabase) await loadClient();
      client = window.supabase.createClient(config.url, config.key, {
        auth: { flowType: "pkce", detectSessionInUrl: false, storageKey: "ai-roadmap-auth-" + new URL(config.url).hostname }
      });
      if (callback) {
        const { code, denied } = callback;
        const result = !denied && await client.auth.exchangeCodeForSession(code);
        if (denied || result.error) {
          notice = "GitHub sign-in didn’t finish. Your guest progress is still here. Try signing in again.";
        }
        if ((notice || Object.keys(guest.done).length) && !dialog.open) dialog.showModal();
      }
      client.auth.onAuthStateChange((event, session) => {
        loading = false;
        switchAccount(session?.user);
        update();
      });
    } catch {
      loading = false;
      client = null;
      notice = "Couldn’t connect to sign-in. Your guest progress is available on this device.";
      update();
    }
  }

  async function login() {
    if (!client) return connect();
    try {
      sessionStorage.setItem(returnKey, location.hash || "#/");
      localStorage.setItem(returnKey, "test");
      localStorage.removeItem(returnKey);
      $("github-login").disabled = true;
      const { error } = await client.auth.signInWithOAuth({
        provider: "github", options: { redirectTo: location.origin + location.pathname }
      });
      if (error) throw error;
    } catch {
      notice = "Sign-in couldn’t start. Check your connection and allow browser storage, then retry.";
      $("github-login").disabled = false;
      update();
    }
  }

  function start() {
    $("account-btn").onclick = () => { update(); dialog.showModal(); };
    dialog.onclick = (event) => { if (event.target === dialog) dialog.close(); };
    $("github-login").onclick = login;
    $("guest-export").onclick = () => { dialog.close(); $("export-btn").click(); };
    $("copy-guest").onclick = () => {
      if (!account) return;
      edit(Object.fromEntries(Object.entries(guest.done).filter(([id]) => !account.done[id])));
      onChange();
    };
    $("sync-now").onclick = () => { notice = ""; sync(account); };
    $("sign-out").onclick = async () => {
      if (account?.flight || account?.pending) {
        if (!confirm("Some changes are still waiting to sync. Sign out anyway?")) return;
      }
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        dialog.close();
      } catch {
        notice = "Couldn’t sign out. Check your connection and try again.";
        update();
      }
    };
    window.addEventListener("online", () => sync(account));
    window.addEventListener("pageshow", () => { $("github-login").disabled = false; });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(account); });
    update();
    if (enabled) connect();
  }

  return {
    start,
    get done() { return (account || guest).done; },
    get accountId() { return account?.id; },
    setDone: (id, on) => edit({ [id]: on ? true : null }),
    replace: (done) => edit(checks(done), true)
  };
};
