import { connectStream } from "./sse.js";
import { createRibbon } from "./ribbon.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
// Inline SVG from trusted markup in this file (icons only, never user data).
const svg = (markup, cls = "") => {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${markup}</svg>`;
  return t.content.firstChild;
};
const ICON = {
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.98-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
};
const MARK = {
  x: '<path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.6l5.24 6.93zM17.6 20.64h2.04L6.49 3.24H4.3z"/>',
  youtube: '<path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6z"/>',
  linkedin: '<path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05a3.74 3.74 0 0 1 3.37-1.85c3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56zM22.22 0H1.77C.8 0 0 .77 0 1.73v20.54C0 23.23.8 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>',
};
const WEB_MARK = '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>';
const PLATFORM = { x: "X", youtube: "YouTube", linkedin: "LinkedIn", web: "Website" };

let stream = null;
let count = 0;
let me = null;
let team = []; // team users, to show emails instead of ids

// "x" | "youtube" | "linkedin" | "web", plus a readable handle.
function parseUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const handle = u.pathname.replace(/^\/(in\/)?/, "").replace(/\/$/, "") || host;
    const platform = host.includes("youtube") ? "youtube"
      : host === "x.com" || host.endsWith("twitter.com") ? "x"
      : host.includes("linkedin") ? "linkedin" : "web";
    return { platform, handle, short: host + u.pathname.replace(/\/$/, "") };
  } catch {
    return { platform: "web", handle: url || "(no URL)", short: "" };
  }
}
const markIcon = (platform) => (MARK[platform] ? svg(MARK[platform], "mark") : svg(WEB_MARK));

// --- theme ---
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("theme", theme);
  $("theme").setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  ribbon.refreshColors();
}
$("theme").addEventListener("click", () =>
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"),
);
// Follow the system setting until the user picks a theme here.
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!localStorage.getItem("theme")) {
    document.documentElement.dataset.theme = e.matches ? "dark" : "light";
    ribbon.refreshColors();
  }
});

// --- phone drawer ---
function setDrawer(open) {
  $("side").classList.toggle("open", open);
  $("scrim").hidden = false;
  $("scrim").classList.toggle("on", open);
  $("menu").setAttribute("aria-expanded", String(open));
  if (open) $("side").querySelector("a, button")?.focus();
}
$("menu").addEventListener("click", () => setDrawer(true));
$("scrim").addEventListener("click", () => setDrawer(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("side").classList.contains("open")) { setDrawer(false); $("menu").focus(); }
});
$("nav").addEventListener("click", () => setDrawer(false));

// --- live events ---
const ribbonLabel = (name, data) => {
  if (name === "profile_created") {
    const who = data.created_by === me?.email ? "You" : String(data.created_by ?? "Someone").split("@")[0];
    return `${who} added ${parseUrl(data.profile_url).handle}`;
  }
  if (name === "profile_deleted") {
    return `Profile #${data.profile_id} removed`;
  }
  if (name === "profile_updated") {
    const who = data.updated_by === me?.email ? "You" : String(data.updated_by ?? "Someone").split("@")[0];
    return `${who} updated ${parseUrl(data.profile_url).handle}`;
  }
  if (name === "connected") return "Connected";
  return name[0].toUpperCase() + name.slice(1);
};
const ribbon = createRibbon($("ribbon"), $("tip"), { label: ribbonLabel });
$("theme").setAttribute("aria-label", document.documentElement.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");

function logEvent(name, data) {
  // Kicked or refused by the server: stop for good. The library rejects a
  // reconnect after stream-error anyway (HTTP 400).
  if (name === "stream-error") {
    stream?.close();
    stream = null;
    setStatus("disconnected");
  }
  // Missed events could not be replayed: reload the whole list.
  if (name === "stream-reset") loadProfiles();
  if (name === "connected") renderChannels(data.channels);
  // Any profile change by anyone in the team: refetch the list.
  // On delete there is nothing to flash — just reload.
  if (name.startsWith("profile_")) {
    loadProfiles(name === "profile_deleted" ? undefined : data.profile_id);
  }
  ribbon.push(name, data);
  const tag = el("span", { className: "tag" }, el("i"), name);
  tag.dataset.event = name;
  const payload = el("code", {
    textContent: JSON.stringify(data),
    title: JSON.stringify(data, null, 2),
  });
  const time = el("td", { textContent: new Date().toLocaleTimeString([], { hour12: false }) });
  $("events").prepend(el("tr", { className: "new" }, time, el("td", {}, tag), el("td", {}, payload)));
  $("count").textContent = $("nav-events").textContent = ++count;
  $("empty").hidden = true;
}

function renderChannels(channels) {
  $("channels").replaceChildren(...channels.map((c) => el("span", { textContent: c })));
}

function setStatus(status) {
  const state = status === "connected" ? "live" : status === "disconnected" ? "off" : "wait";
  const label = status[0].toUpperCase() + status.slice(1);
  $("status").textContent = label;
  $("toggle").dataset.state = state;
  $("toggle-text").textContent = state === "live" ? "Live" : state === "off" ? "Offline" : label;
  $("toggle").setAttribute("aria-label", state === "off" ? "Live connection is off. Connect" : `Live connection: ${label}. Disconnect`);
  $("sig-sub").textContent = state === "off"
    ? "Offline. Turn the stream on to see events arrive"
    : state === "live" ? "Last five minutes on your team's channel" : `${label}`;
  if (status === "reconnecting…") ribbon.push("reconnecting", {});
}

$("toggle").addEventListener("click", () => {
  if (stream) {
    stream.close();
    stream = null;
    setStatus("disconnected");
    return;
  }
  setStatus("connecting…");
  // Add the event names your backend publishes to this list.
  stream = connectStream({
    events: [
      "profile_created", "profile_updated", "profile_deleted",
      // Sent by django-eventstream itself:
      "stream-reset", // away longer than storage keeps (24h)
      "stream-error", // e.g. {"condition": "forbidden"} when kicked
    ],
    onEvent: logEvent,
    onStatus: setStatus,
  });
});

$("clear").addEventListener("click", () => {
  $("events").replaceChildren();
  ribbon.clear();
  count = 0;
  $("count").textContent = $("nav-events").textContent = 0;
  $("empty").hidden = false;
});

// --- api ---
function csrfToken() {
  return document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? "";
}

// Same-origin fetch through the Vite proxy: the session cookie rides along,
// and Django wants the CSRF token on every unsafe request.
async function api(path, body, method = body === undefined ? "GET" : "POST") {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// DRF errors are {detail} or {field: [messages]}.
function errorText({ status, data }) {
  if (data?.detail) return data.detail;
  const msgs = Object.values(data ?? {}).flat();
  return msgs.length ? msgs.join(" ") : `Something went wrong (${status}).`;
}

const emailOf = (id) => team.find((u) => u.id === id)?.email ?? `user #${id}`;
const when = (iso) =>
  new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

// --- profiles ---
const PAGE_SIZE = 8;
let profilesCache = [];
let profilePage = 1;

function askConfirm({ title, copy, target }) {
  return new Promise((resolve) => {
    const root = $("confirm");
    $("confirm-title").textContent = title;
    $("confirm-copy").textContent = copy;
    $("confirm-target").textContent = target;
    root.hidden = false;
    $("confirm-ok").focus();

    const finish = (ok) => {
      root.hidden = true;
      $("confirm-ok").onclick = null;
      $("confirm-cancel").onclick = null;
      $("confirm-scrim").onclick = null;
      document.removeEventListener("keydown", onKey);
      resolve(ok);
    };
    const onKey = (e) => {
      if (e.key === "Escape") finish(false);
      if (e.key === "Enter") finish(true);
    };
    $("confirm-ok").onclick = () => finish(true);
    $("confirm-cancel").onclick = () => finish(false);
    $("confirm-scrim").onclick = () => finish(false);
    document.addEventListener("keydown", onKey);
  });
}

function totalPages() {
  return Math.max(1, Math.ceil(profilesCache.length / PAGE_SIZE));
}

function renderPager() {
  const pages = totalPages();
  const show = profilesCache.length > PAGE_SIZE;
  $("pager").hidden = !show;
  if (!show) return;
  if (profilePage > pages) profilePage = pages;
  const start = (profilePage - 1) * PAGE_SIZE + 1;
  const end = Math.min(profilePage * PAGE_SIZE, profilesCache.length);
  $("page-info").textContent = `${start}–${end} of ${profilesCache.length}`;
  $("page-prev").disabled = profilePage <= 1;
  $("page-next").disabled = profilePage >= pages;
}

function renderProfiles(flashId) {
  const pages = totalPages();
  if (profilePage > pages) profilePage = pages;
  const start = (profilePage - 1) * PAGE_SIZE;
  const slice = profilesCache.slice(start, start + PAGE_SIZE);
  $("profiles").replaceChildren(
    ...slice.map((p, i) => profileRow(p, start + i + 1, i)),
  );
  $("profile-count").textContent = $("nav-profiles").textContent = profilesCache.length;
  $("profiles-empty").hidden = profilesCache.length > 0;
  renderPager();
  if (flashId) {
    const row = $("profiles").querySelector(`[data-id="${flashId}"]`);
    row?.classList.add("flash");
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

async function loadProfiles(flashId) {
  const res = await api("/api/profiles/");
  if (!res.ok) {
    $("error").textContent = errorText(res);
    return;
  }
  profilesCache = res.data;
  if (flashId) {
    const idx = profilesCache.findIndex((p) => p.id === flashId);
    if (idx >= 0) profilePage = Math.floor(idx / PAGE_SIZE) + 1;
  }
  renderProfiles(flashId);
}

$("page-prev").addEventListener("click", () => {
  if (profilePage <= 1) return;
  profilePage -= 1;
  renderProfiles();
  $("profiles").closest(".table-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
});
$("page-next").addEventListener("click", () => {
  if (profilePage >= totalPages()) return;
  profilePage += 1;
  renderProfiles();
  $("profiles").closest(".table-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
});

function profileRow(p, number, animIndex = 0) {
  const { platform, handle, short } = parseUrl(p.profile_url);
  const by = p.created_by ? (p.created_by === me.id ? "You" : emailOf(p.created_by)) : "Deleted user";
  const link = el("a", { href: p.profile_url ?? "#", textContent: handle, target: "_blank", rel: "noopener" });
  const text = el("div", { className: "prof-text" },
    link,
    el("small", { textContent: short }),
    el("small", { className: "m-meta", textContent: `${by}, ${when(p.created_at)}` }),
  );
  const edit = el("button", { className: "icon-btn", title: "Edit" }, svg(ICON.pencil));
  edit.setAttribute("aria-label", `Edit ${handle}`);
  const del = el("button", { className: "icon-btn danger", title: "Delete" }, svg(ICON.trash));
  del.setAttribute("aria-label", `Delete ${handle}`);
  const row = el("tr", { className: "row-in" },
    el("td", { className: "c-num", textContent: String(number) }),
    el("td", {}, el("div", { className: "prof" }, el("span", { className: "pm" }, markIcon(platform)), text)),
    el("td", { className: "dim c-platform", textContent: PLATFORM[platform] }),
    el("td", { className: "dim c-by", textContent: by, title: by }),
    el("td", { className: "dim c-when", textContent: when(p.created_at) }),
    el("td", { className: "acts" }, edit, del),
  );
  row.dataset.id = p.id;
  row.style.animationDelay = `${animIndex * 40}ms`;

  edit.onclick = () => {
    const input = el("input", { className: "field", type: "url", value: p.profile_url ?? "", required: true });
    input.setAttribute("aria-label", "Profile URL");
    const err = el("p", { className: "err", role: "alert" });
    const save = el("button", { className: "btn primary sm", textContent: "Save" });
    const cancel = el("button", { className: "btn sm", textContent: "Cancel", type: "button" });
    const form = el("form", { className: "row-edit", noValidate: true }, input, save, cancel);
    row.replaceChildren(el("td", { colSpan: 6 }, form, err));
    input.focus();
    input.oninput = () => (err.textContent = "");
    cancel.onclick = () => row.replaceWith(profileRow(p, number, 0));
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!input.checkValidity()) {
        err.textContent = "Enter a full URL, starting with https://";
        return;
      }
      const res = await api(`/api/profiles/${p.id}/`, { profile_url: input.value }, "PATCH");
      if (!res.ok) err.textContent = errorText(res);
      else loadProfiles(p.id);
    };
  };

  del.onclick = async () => {
    const ok = await askConfirm({
      title: "Delete this profile?",
      copy: "This removes it for everyone on your team. You can’t undo this.",
      target: p.profile_url || handle,
    });
    if (!ok) return;
    row.classList.add("row-out");
    const res = await api(`/api/profiles/${p.id}/`, undefined, "DELETE");
    if (!res.ok) {
      row.classList.remove("row-out");
      $("error").textContent = errorText(res);
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
    loadProfiles();
  };
  return row;
}

const form = $("profile-form");
form.profile_url.addEventListener("input", () => ($("error").textContent = ""));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  $("error").textContent = "";
  if (!form.profile_url.checkValidity()) {
    $("error").textContent = "Enter a full URL, starting with https://";
    return;
  }
  const res = await api("/api/profiles/", { profile_url: form.profile_url.value });
  if (!res.ok) {
    $("error").textContent = errorText(res);
    return;
  }
  form.reset();
  loadProfiles(res.data.id); // also refreshed by the SSE event when connected
});

// --- team members ---
async function loadTeam() {
  const res = await api("/api/accounts/users/");
  if (!res.ok) {
    $("member-error").textContent = errorText(res);
    return;
  }
  team = res.data;
  $("team").replaceChildren(...team.map(memberRow));
  $("team-count").textContent = team.length;
}

function memberRow(u) {
  const isAdmin = me.user_type === "admin";
  const role = u.user_type === "admin" ? "admin" : u.is_active ? "member" : "inactive";
  const roleEl = el("small", { textContent: role[0].toUpperCase() + role.slice(1) });
  roleEl.dataset.role = role;
  const who = el("span", { className: "who" },
    el("b", { textContent: u.id === me.id ? `${u.email} (you)` : u.email, title: u.email }),
    roleEl,
  );
  const row = el("li", {}, el("span", { className: "av", textContent: u.email[0].toUpperCase() }), who);
  if (!isAdmin || u.user_type === "admin") return row;

  const action = u.is_active ? "Deactivate" : "Activate";
  const toggle = el("button", { className: "icon-btn", title: action }, svg(u.is_active ? ICON.x : ICON.check));
  toggle.setAttribute("aria-label", `${action} ${u.email}`);
  const del = el("button", { className: "icon-btn danger", title: "Remove" }, svg(ICON.trash));
  del.setAttribute("aria-label", `Remove ${u.email}`);
  toggle.onclick = async () => {
    const res = await api(`/api/accounts/users/${u.id}/`, { is_active: !u.is_active }, "PATCH");
    if (!res.ok) $("member-error").textContent = errorText(res);
    else loadTeam();
  };
  del.onclick = async () => {
    if (!confirm(`Remove ${u.email}? Their account is deleted and can't be restored.`)) return;
    const res = await api(`/api/accounts/users/${u.id}/`, undefined, "DELETE");
    if (!res.ok) $("member-error").textContent = errorText(res);
    else loadTeam();
  };
  row.append(toggle, del);
  return row;
}

const memberForm = $("member-form");
memberForm.addEventListener("input", () => ($("member-error").textContent = ""));
memberForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!memberForm.email.checkValidity() || memberForm.password.value.length < 8) {
    $("member-error").textContent = "Enter an email and a password of 8+ characters.";
    return;
  }
  const res = await api("/api/accounts/users/", {
    email: memberForm.email.value,
    password: memberForm.password.value,
  });
  if (!res.ok) {
    $("member-error").textContent = errorText(res);
    return;
  }
  memberForm.reset();
  loadTeam();
});

// --- auth ---
const authForm = $("auth-form");
let mode = "signin";

function setMode(next) {
  mode = next;
  const up = mode === "signup";
  $("auth-title").textContent = up ? "Create your account" : "Sign in to SSE Lab";
  $("auth-submit").textContent = up ? "Create account" : "Sign in";
  $("switch-text").textContent = up ? "Already have an account?" : "No account yet?";
  $("auth-switch").textContent = up ? "Sign in" : "Create one";
  authForm.password.autocomplete = up ? "new-password" : "current-password";
  $("auth-error").textContent = "";
}

async function showApp(user) {
  me = user;
  $("auth").hidden = !!user;
  $("app").hidden = !user;
  if (!user) {
    authForm.reset();
    authForm.email.focus();
    return;
  }
  $("me").textContent = user.email;
  $("me-av").textContent = user.email[0].toUpperCase();
  $("member-form").hidden = user.user_type !== "admin";
  if (!stream) $("toggle").click(); // open the SSE stream as soon as you sign in
  await loadTeam(); // first, so profile rows can show emails
  loadProfiles();
}

$("auth-switch").addEventListener("click", () =>
  setMode(mode === "signin" ? "signup" : "signin"),
);
authForm.addEventListener("input", () => ($("auth-error").textContent = ""));

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!authForm.email.checkValidity() || !authForm.password.value) {
    $("auth-error").textContent = "Enter your email and password.";
    return;
  }
  $("auth-submit").setAttribute("aria-busy", "true");
  const res = await api(`/api/accounts/${mode}/`, {
    email: authForm.email.value,
    password: authForm.password.value,
  });
  $("auth-submit").removeAttribute("aria-busy");
  if (!res.ok) {
    $("auth-error").textContent = errorText(res);
    return;
  }
  showApp(res.data);
});

$("signout").addEventListener("click", async () => {
  if (stream) $("toggle").click(); // close the stream before the session goes
  await api("/api/accounts/signout/", {});
  $("clear").click();
  $("channels").replaceChildren(el("span", { textContent: "Connect to see your channels" }));
  profilesCache = [];
  profilePage = 1;
  $("profiles").replaceChildren();
  $("pager").hidden = true;
  $("team").replaceChildren();
  setDrawer(false);
  setMode("signin");
  showApp(null);
});

// --- pages: #profiles (default) and #live ---
// Same page underneath, so the stream stays open while you switch.
function route() {
  const page = location.hash === "#live" ? "live" : "profiles";
  $("page-profiles").hidden = page !== "profiles";
  $("page-live").hidden = page !== "live";
  $("signal").classList.toggle("tall", page === "live");
  $("page-title").textContent = page === "live" ? "Live events" : "Profiles";
  $("profile-count").hidden = page === "live";
  for (const a of document.querySelectorAll("#nav a")) {
    if (a.hash === `#${page}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", route);
route();

// /me/ also sets the csrftoken cookie for the first POST.
api("/api/accounts/me/").then((res) => showApp(res.ok ? res.data : null));
