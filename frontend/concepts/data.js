// Mock data + a fake SSE stream shared by the concept mockups. Not used by the real app.
// Open any concept with ?admin to see it as the team admin (member management appears).
const asAdmin = new URLSearchParams(location.search).has("admin");

export const team = [
  { id: 2, email: "mokodi7951@aluminico.com", user_type: "member", is_active: true },
  { id: 1, email: "admin@gmail.com", user_type: "admin", is_active: true },
  { id: 3, email: "sana.r@aluminico.com", user_type: "member", is_active: false },
];
export const me = asAdmin ? team[1] : team[0];

export const profiles = [
  { id: 1, profile_url: "https://x.com/nadrapak", created_by: 2, created_at: "2026-12-07T15:19:00" },
  { id: 2, profile_url: "https://www.youtube.com/@arynewstvofficial", created_by: 2, created_at: "2026-12-07T15:19:30" },
  { id: 3, profile_url: "https://x.com/imrankhanpti", created_by: 2, created_at: "2026-12-07T15:19:50" },
  { id: 4, profile_url: "https://www.youtube.com/@geonews", created_by: 2, created_at: "2026-12-07T15:51:00" },
  { id: 5, profile_url: "https://x.com/cgpa2pointzero", created_by: 2, created_at: "2026-12-07T15:54:00" },
  { id: 6, profile_url: "https://www.youtube.com/@studywithayaz/", created_by: 2, created_at: "2026-12-07T16:01:00" },
];

// What the admin "adds" from another browser while you watch.
const incoming = [
  "https://x.com/dawn_com",
  "https://www.youtube.com/@samaatv",
  "https://www.linkedin.com/in/maria-memon",
  "https://x.com/bbcurdu",
];

export const channels = ["team-1", `user-${me.id}`];

export function parse(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const handle = u.pathname.replace(/^\/(in\/)?/, "").replace(/\/$/, "") || host;
    const platform = host.includes("youtube") ? "youtube"
      : host === "x.com" || host.includes("twitter") ? "x"
      : host.includes("linkedin") ? "linkedin" : "web";
    return { platform, handle, host };
  } catch {
    return { platform: "web", handle: url, host: "" };
  }
}
export const platformName = { x: "X", youtube: "YouTube", linkedin: "LinkedIn", web: "Website" };

export const emailOf = (id) => team.find((u) => u.id === id)?.email ?? `user #${id}`;
export const nameOf = (id) => emailOf(id).split("@")[0];
export const when = (iso) =>
  new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
export const clock = (d = new Date()) => d.toLocaleTimeString([], { hour12: false });

// Fake EventSource with the same callbacks as src/sse.js connectStream.
// emit() mirrors what the server broadcasts after your own API calls.
export function fakeStream({ onEvent, onStatus }) {
  let open = false, k = 0;
  const send = (name, data) => open && onEvent(name, data);
  onStatus("connecting…");
  const t0 = setTimeout(() => {
    open = true;
    onStatus("connected");
    send("connected", { user: me.id, channels });
  }, 600);
  const beat = setInterval(() => send("heartbeat", { ts: Date.now() }), 5000);
  const other = setInterval(() => {
    if (!open || k >= incoming.length) return;
    const p = { id: 100 + k, profile_url: incoming[k++], created_by: 1, created_at: new Date().toISOString() };
    profiles.push(p);
    send("profile_created", p);
  }, 9000);
  return {
    emit: send,
    close() { open = false; clearTimeout(t0); clearInterval(beat); clearInterval(other); onStatus("disconnected"); },
  };
}

// lucide icons (ISC licence), 24px grid, drawn with currentColor.
const paths = {
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
};
export const icon = (name, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

// Platform marks, solid, for identifying where a profile lives.
export const mark = {
  x: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.6l5.24 6.93zM17.6 20.64h2.04L6.49 3.24H4.3z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05a3.74 3.74 0 0 1 3.37-1.85c3.6 0 4.27 2.37 4.27 5.46zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56zM22.22 0H1.77C.8 0 0 .77 0 1.73v20.54C0 23.23.8 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>',
};

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
