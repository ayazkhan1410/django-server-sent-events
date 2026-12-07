// EventSource is built into the browser: it parses SSE frames and
// reconnects on its own.
export function connectStream({ events, onEvent, onStatus }) {
  const source = new EventSource("/api/realtime/stream/");

  source.onopen = () => onStatus("connected");
  source.onerror = () =>
    onStatus(
      source.readyState === EventSource.CLOSED ? "closed" : "reconnecting…",
    );

  // Unnamed events arrive here; named ones (`event: xyz`) need a listener.
  source.onmessage = (e) => onEvent("message", JSON.parse(e.data));
  for (const name of events) {
    source.addEventListener(name, (e) => onEvent(name, JSON.parse(e.data)));
  }
  return source;
}
