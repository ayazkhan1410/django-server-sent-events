import { connectStream } from "./sse.js";

const $ = (id) => document.getElementById(id);
let stream = null;

function logEvent(name, data) {
  const li = document.createElement("li");
  const time = new Date().toLocaleTimeString();
  li.textContent = `${time}  ${name}  ${JSON.stringify(data)}`;
  $("events").prepend(li);
}

function setStatus(status) {
  $("status").textContent = status;
}

$("toggle").addEventListener("click", () => {
  if (stream) {
    stream.close();
    stream = null;
    setStatus("disconnected");
    $("toggle").textContent = "Connect";
    return;
  }
  // Add the event names your backend publishes to this list.
  stream = connectStream({
    events: ["connected"],
    onEvent: logEvent,
    onStatus: setStatus,
  });
  $("toggle").textContent = "Disconnect";
});
