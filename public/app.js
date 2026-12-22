const $ = (id) => document.getElementById(id);
const messages = $("messages");
const input = $("input");
const session = crypto.randomUUID();
const LANGUAGES = { en: "English", rw: "Kinyarwanda" };
let busy = false;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** Shows WhatsApp's *bold* without ever treating a reply as HTML. */
function formatted(text) {
  return text.split(/(\*[^*\n]+\*)/).map((part) =>
    /^\*[^*\n]+\*$/.test(part) ? el("strong", "", part.slice(1, -1)) : part
  );
}

function add(node) {
  messages.append(node);
  // Leave the welcome at its start; after that, follow the conversation.
  if (messages.querySelector(".mine")) messages.scrollTop = messages.scrollHeight;
  return node;
}

const bubble = (text, mine = false) =>
  el("div", mine ? "message mine" : "message", el("div", "bubble", ...formatted(text)));

function showMenu({ text, rows }) {
  const list = el("div", "menu");
  for (const row of rows) {
    const button = el("button", "", row.title);
    button.type = "button";
    button.disabled = busy;
    button.addEventListener("click", () => send({ choice: row.id }, row.title));
    list.append(button);
  }
  const node = bubble(text);
  node.append(list);
  add(node);
}

function showAlert(text) {
  $("alerts").querySelector(".empty")?.remove();
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("alerts").prepend(el("div", "alert", el("strong", "", "New customer request"), text, el("time", "", time)));
}

function explain({ decision, events }, wasChoice) {
  if (decision) {
    const what = {
      answer: "Answered by AI",
      handoff: "Not in the documents, so a person was alerted",
      person: "Customer asked for a person",
    }[decision.action];
    return `${what} · ${LANGUAGES[decision.language]} · ${(decision.ms / 1000).toFixed(1)} s`;
  }
  if (wasChoice) return events.some((e) => e.type === "alert") ? "A person was alerted" : "Fixed answer, no AI";
  return "";
}

const LIMITS = {
  visitor: "You’ve used today’s questions for this demo. The topics in the menu still work.",
  everyone: "This demo has reached its question limit for today. The topics in the menu still work.",
};

function setRemaining(remaining) {
  $("left").textContent =
    remaining === 1 ? "1 question left today" : `${remaining} questions left today`;
}

function setBusy(value) {
  busy = value;
  for (const button of document.querySelectorAll("button")) button.disabled = value;
}

async function send(body, shown) {
  if (busy) return;
  setBusy(true);
  if (shown) add(bubble(shown, true));
  const typing = add(el("div", "message", el("div", "bubble typing", el("i"), el("i"), el("i"))));
  typing.setAttribute("aria-label", "The bot is typing");
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session, ...body }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const result = await res.json();
    typing.remove();
    if (result.limit) add(el("p", "notice", LIMITS[result.limit]));
    for (const event of result.events) {
      if (event.type === "alert") showAlert(event.text);
      else if (event.type === "menu") showMenu(event);
      else add(bubble(event.text));
    }
    const note = explain(result, Boolean(body.choice));
    if (note) add(el("p", "note", note));
    setRemaining(result.remaining);
  } catch {
    typing.remove();
    add(el("p", "notice", "That message didn’t get through. Check your connection and send it again."));
    if (body.text && shown) input.value = body.text;
  } finally {
    setBusy(false);
  }
}

function renderDocument({ name, text }) {
  const body = el("div", "doc");
  const lines = text.split("\n").filter((line) => line.trim());
  if (name.endsWith(".csv") && !text.includes('"')) {
    const row = (tag) => (line) => el("tr", "", ...line.split(",").map((cell) => {
      const number = tag === "td" && /^\d{4,}$/.test(cell);
      return el(tag, "", number ? Number(cell).toLocaleString("en") : cell);
    }));
    const [head, ...rest] = lines;
    const table = el("table", "", el("thead", "", row("th")(head)), el("tbody", "", ...rest.map(row("td"))));
    const scroll = el("div", "scroll", table);
    scroll.tabIndex = 0;
    body.append(scroll);
  } else {
    for (const line of lines) {
      const heading = line.match(/^#+\s+(.*)/);
      body.append(heading ? el("h3", "", heading[1]) : el("p", "", line.replace(/^-\s+/, "")));
    }
  }
  return el("details", "", el("summary", "", name), body);
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = "";
  send({ text }, text);
});

for (const button of $("tries").querySelectorAll("button")) {
  button.addEventListener("click", () => {
    if (matchMedia("(max-width: 56rem)").matches) $("messages").scrollIntoView({ block: "center" });
    send({ text: button.textContent }, button.textContent);
  });
}

send({ text: "menu" });

try {
  const info = await (await fetch("/api/info")).json();
  $("documents").append(...info.documents.map(renderDocument));
  if (info.sourceUrl) {
    $("source").hidden = false;
    $("source").firstElementChild.href = info.sourceUrl;
  }
} catch {
  $("documents").append(el("p", "empty", "The files couldn’t be loaded. Reload the page to try again."));
}
