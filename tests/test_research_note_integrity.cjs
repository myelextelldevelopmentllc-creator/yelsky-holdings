const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const src = fs.readFileSync("research/desk.js", "utf8");
const start = src.indexOf("function appendResearchNote(");
const end = src.indexOf("\nfunction initDesk()", start);
assert.ok(start >= 0 && end > start);

function node(tag, text = "") {
  return {
    tag, textContent: text, children: [], hidden: false, dataset: {}, isConnected: true,
    value: "", append(...xs) { this.children.push(...xs); },
    replaceChildren(...xs) { this.children = xs; },
    setAttribute(k, v) { this[k] = v; },
  };
}

const first = {cik:"0001", exchange:"TEST", ticker:"AAA"};
const key = "yelsky.note.0001:TEST:AAA";
function harness(initial, fail = {}) {
  const saved = new Map([[key, initial]]);
  const fields = [], listeners = [];
  const localStorage = {
    getItem(k) { if (fail.get) throw Error("blocked"); return saved.get(k) ?? null; },
    setItem(k, v) { if (fail.set) throw Error("quota"); saved.set(k, String(v)); },
  };
  const ctx = {
    interfaceNode: node, heading: x => node("h", x),
    securityKey: r => r.cik + ":" + r.exchange + ":" + r.ticker, localStorage,
    document: {
      createElement: node,
      querySelectorAll(selector) {
        assert.equal(selector, "textarea[data-note-editor]");
        return fields.filter(f => f.isConnected);
      },
    },
    window: {addEventListener(k, f) { assert.equal(k, "storage"); listeners.push(f); }},
  };
  const append = vm.runInNewContext(src.slice(start, end) + "\nappendResearchNote", ctx);
  function open(row = first) {
    const host = node("main");
    append(host, row);
    const [, label, status, actions] = host.children;
    const field = label.children[0];
    fields.push(field);
    return {field, status, actions, edit(value) { field.value = value; field.oninput({type:"input"}); }};
  }
  return {saved, open, listeners, change(k) { for (const f of listeners) f({key:k}); }};
}

const fail = {}, h = harness("old", fail);
const {field, status, actions, edit} = h.open();
assert.equal(field.value, "old");
assert.equal(field.dataset.privateKey, key);
assert.equal(field["aria-label"], "Research notes for AAA");
assert.equal(status.role, "status");
edit("mine");
assert.equal(h.saved.get(key), "mine");
h.saved.set(key, "other");
h.change(key);
assert.match(status.textContent, /changed in another editor/);
assert.equal(field.value, "mine");
assert.equal(field.dataset.privateKey, undefined);
assert.equal(actions.hidden, false);
assert.equal(actions.children.length, 2);
const [useSaved, keep] = actions.children;
assert.equal(keep.textContent, "Keep my edit");
assert.equal(useSaved.textContent, "Use saved note");
edit("mine continued");
assert.equal(h.saved.get(key), "other");
fail.set = true;
keep.onclick();
assert.match(status.textContent, /unavailable or full/);
assert.equal(h.saved.get(key), "other");
assert.equal(actions.hidden, false);
assert.equal(field.value, "mine continued");
fail.set = false;
keep.onclick();
assert.equal(h.saved.get(key), "mine continued");
assert.equal(actions.hidden, true);
assert.equal(actions.children.length, 0);
assert.equal(field.dataset.privateKey, key);
assert.match(status.textContent, /Saved in this browser/);
// The same document can change localStorage without receiving a storage event.
h.saved.set(key, "other again");
edit("dry edit");
assert.equal(h.saved.get(key), "other again");
h.saved.set(key, "latest");
actions.children[0].onclick();
assert.equal(field.value, "latest");
assert.equal(actions.hidden, true);
const second = h.open({...first, exchange:"ELSEWHERE"});
assert.equal(second.field.value, "");
assert.equal(h.listeners.length, 1);
second.edit("on the other listing");
assert.equal(h.saved.get(key), "latest");
h.saved.clear();
h.change(null);
assert.equal(actions.hidden, false);
assert.equal(second.actions.hidden, false);
actions.children[0].onclick();
assert.equal(field.value, "");
field.isConnected = false;
edit("detached");
h.change(key);
assert.equal(h.saved.has(key), false);
assert.equal(second.field.value, "on the other listing");
const deny = {get:true}, locked = harness("existing", deny);
const blocked = locked.open();
assert.match(blocked.status.textContent, /unavailable or full/);
blocked.edit("unsaved");
assert.equal(locked.saved.get(key), "existing");
deny.get = false;
blocked.edit("try again");
assert.equal(blocked.actions.hidden, false);
assert.equal(locked.saved.get(key), "existing");
const full = harness("old", {set:true}), quota = full.open();
quota.edit("edit");
assert.match(quota.status.textContent, /unavailable or full/);
assert.equal(quota.field.value, "edit");
assert.equal(quota.field.dataset.privateKey, undefined);
assert.equal(full.saved.get(key), "old");
console.log("Research note isolation, explicit conflict resolution and failed writes passed.");
