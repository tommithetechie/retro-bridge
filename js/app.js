const catalogUrl = new URL("data/catalog.json", window.location.href);

const setupEl = document.querySelector("#setup");
const resultsEl = document.querySelector("#results");
const colophonEl = document.querySelector("#colophon");

function directionLabel(direction) {
  switch (direction) {
    case "onto":
      return "Onto this machine";
    case "off":
      return "Off this machine";
    case "both":
      return "Onto this machine and off it";
    default: {
      const unexpected = direction;
      throw new Error(`Unknown direction: ${unexpected}`);
    }
  }
}

function isHttpUrl(url) {
  return url.startsWith("https://") || url.startsWith("http://");
}

function byId(list) {
  const map = new Map();
  for (const item of list) {
    map.set(item.id, item);
  }
  return map;
}

function requirementsMet(method, machine, selected) {
  const osMatch = method.requirements.operating_systems.some((id) =>
    machine.operating_systems.includes(id),
  );
  if (!osMatch) {
    return false;
  }
  if (!method.requirements.ports_all.every((id) => selected.has(id))) {
    return false;
  }
  if (
    method.requirements.ports_any.length > 0 &&
    !method.requirements.ports_any.some((id) => selected.has(id))
  ) {
    return false;
  }
  return true;
}

function requirementSentence(method, ports) {
  const all = method.requirements.ports_all.map((id) => ports.get(id).label);
  const any = method.requirements.ports_any.map((id) => ports.get(id).label);
  const parts = [];
  if (all.length > 0) {
    parts.push(`needs ${all.join(" and ")}`);
  }
  if (any.length > 0) {
    parts.push(`needs one of ${any.join(" or ")}`);
  }
  if (parts.length === 0) {
    parts.push("has no port requirement");
  }
  return `${method.name} ${parts.join(", ")}.`;
}

function appendClaim(parent, claim, sources, methodId) {
  if (claim.needs_check) {
    const flag = document.createElement("span");
    flag.className = "flag";
    flag.textContent = "Needs check";
    parent.append(flag);
  }
  parent.append(document.createTextNode(claim.text));
  const sup = document.createElement("sup");
  claim.sources.forEach((url, index) => {
    const number = sources.indexOf(url) + 1;
    if (index > 0) {
      sup.append(document.createTextNode(", "));
    }
    const link = document.createElement("a");
    link.className = "fnref";
    link.href = `#fn-${methodId}-${number}`;
    link.textContent = String(number);
    sup.append(link);
  });
  parent.append(sup);
}

function renderMethod(method, index, osLabels) {
  const article = document.createElement("article");
  article.className = index === 0 ? "method best" : "method";

  const kicker = document.createElement("p");
  kicker.className = "kicker";
  kicker.textContent = index === 0 ? "Best match" : `Also fits · ${index + 1}`;

  const title = document.createElement("h3");
  title.textContent = method.name;

  const meta = document.createElement("p");
  meta.className = "meta";
  const os = method.requirements.operating_systems
    .map((id) => osLabels.get(id).label)
    .join(", ");
  meta.textContent = `${directionLabel(method.direction)} · ${os}`;

  const summary = document.createElement("p");
  appendClaim(summary, method.summary, method.sources, method.id);

  const reason = document.createElement("p");
  reason.className = "reason";
  appendClaim(reason, method.preference_reason, method.sources, method.id);

  article.append(kicker, title, meta, summary, reason);
  article.append(renderParts(method));
  article.append(renderSteps(method));
  article.append(renderPitfalls(method));
  article.append(renderFootnotes(method));
  return article;
}

function renderParts(method) {
  const block = document.createElement("div");
  block.className = "block";
  const heading = document.createElement("h4");
  heading.textContent = "Parts";
  block.append(heading);
  for (const part of method.parts) {
    const row = document.createElement("div");
    row.className = "part";
    const name = document.createElement("strong");
    name.textContent = part.name;
    const text = document.createElement("p");
    text.append(name, document.createTextNode(" "));
    appendClaim(text, part.claim, method.sources, method.id);
    row.append(text);
    block.append(row);
  }
  return block;
}

function renderSteps(method) {
  const block = document.createElement("div");
  block.className = "block";
  const heading = document.createElement("h4");
  heading.textContent = "Steps";
  const list = document.createElement("ol");
  list.className = "steps";
  for (const step of method.steps) {
    const item = document.createElement("li");
    item.className = "step";
    const text = document.createElement("p");
    appendClaim(text, step, method.sources, method.id);
    item.append(text);
    list.append(item);
  }
  block.append(heading, list);
  return block;
}

function renderPitfalls(method) {
  const block = document.createElement("div");
  block.className = "block";
  const heading = document.createElement("h4");
  heading.textContent = "Pitfalls";
  block.append(heading);
  for (const pitfall of method.pitfalls) {
    const row = document.createElement("div");
    row.className = "pitfall";
    const text = document.createElement("p");
    appendClaim(text, pitfall, method.sources, method.id);
    row.append(text);
    block.append(row);
  }
  return block;
}

function renderFootnotes(method) {
  const list = document.createElement("ol");
  list.className = "footnotes";
  method.sources.forEach((url, index) => {
    const item = document.createElement("li");
    item.className = "footnote";
    item.id = `fn-${method.id}-${index + 1}`;
    item.value = index + 1;
    if (isHttpUrl(url)) {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = url;
      item.append(link);
    } else {
      item.textContent = url;
    }
    list.append(item);
  });
  return list;
}

function renderEmpty(methods, ports) {
  const box = document.createElement("div");
  box.className = "empty";
  const title = document.createElement("h2");
  title.textContent = "No method matches these ports";
  const copy = document.createElement("p");
  copy.textContent = "Tick a port a method asks for. A port no method uses yet stays on the list for the next one.";
  const list = document.createElement("ul");
  for (const method of methods) {
    const item = document.createElement("li");
    item.textContent = requirementSentence(method, ports);
    list.append(item);
  }
  box.append(title, copy, list);
  return box;
}

function renderResults(catalog, machine, selected) {
  const ports = byId(catalog.ports);
  const osLabels = byId(catalog.operating_systems);
  const matched = catalog.methods
    .filter((method) => requirementsMet(method, machine, selected))
    .slice()
    .sort((a, b) => a.preference - b.preference || a.name.localeCompare(b.name));

  resultsEl.replaceChildren();
  const head = document.createElement("div");
  head.className = "results-head";
  const heading = document.createElement("h2");
  heading.textContent = matched.length === 1 ? "1 method" : `${matched.length} methods`;
  const print = document.createElement("button");
  print.type = "button";
  print.className = "no-print";
  print.textContent = "Print card";
  print.addEventListener("click", () => window.print());
  head.append(heading, print);

  const note = document.createElement("p");
  note.className = "machine-note";
  const ticked = machine.ports.filter((id) => selected.has(id)).map((id) => ports.get(id).label);
  note.textContent = ticked.length
    ? `${machine.name}. Ports ticked: ${ticked.join(", ")}.`
    : `${machine.name}. No ports ticked.`;

  resultsEl.append(head, note);
  if (matched.length === 0) {
    resultsEl.append(renderEmpty(catalog.methods, ports));
    return;
  }
  matched.forEach((method, index) => {
    resultsEl.append(renderMethod(method, index, osLabels));
  });
}

function writeQuery(machineId, selected) {
  const params = new URLSearchParams();
  params.set("machine", machineId);
  const ports = [...selected];
  if (ports.length > 0) {
    params.set("ports", ports.join(","));
  }
  const next = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, "", next);
}

function renderSetup(catalog, state) {
  const ports = byId(catalog.ports);
  const machine = catalog.machines.find((item) => item.id === state.machineId) ?? catalog.machines[0];
  state.machineId = machine.id;
  for (const id of [...state.selected]) {
    if (!machine.ports.includes(id)) {
      state.selected.delete(id);
    }
  }

  setupEl.replaceChildren();
  const heading = document.createElement("h2");
  heading.textContent = "This machine";

  const machineField = document.createElement("div");
  machineField.className = "machine-field";
  const machineLabel = document.createElement("label");
  machineLabel.htmlFor = "machine";
  machineLabel.textContent = "Machine";
  const select = document.createElement("select");
  select.id = "machine";
  select.name = "machine";
  for (const item of catalog.machines) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name;
    option.selected = item.id === machine.id;
    select.append(option);
  }
  select.addEventListener("change", () => {
    state.machineId = select.value;
    state.selected.clear();
    writeQuery(state.machineId, state.selected);
    renderSetup(catalog, state);
  });
  machineField.append(machineLabel, select);

  const group = document.createElement("fieldset");
  group.className = "ports";
  const legend = document.createElement("legend");
  legend.textContent = "Ports on it";
  group.append(legend);
  for (const id of machine.ports) {
    const row = document.createElement("label");
    row.className = "port";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.name = "port";
    box.value = id;
    box.checked = state.selected.has(id);
    box.addEventListener("change", () => {
      if (box.checked) {
        state.selected.add(id);
      } else {
        state.selected.delete(id);
      }
      writeQuery(state.machineId, state.selected);
      renderResults(catalog, machine, state.selected);
    });
    const text = document.createElement("span");
    text.textContent = ports.get(id).label;
    row.append(box, text);
    group.append(row);
  }

  const blurb = document.createElement("p");
  blurb.className = "machine-note";
  blurb.textContent = machine.summary.text;

  setupEl.append(heading, machineField, group, blurb);
  renderResults(catalog, machine, state.selected);
}

function renderColophon(catalog) {
  const line = document.createElement("p");
  line.textContent = `Catalog reviewed ${catalog.reviewed}. Each factual line cites a URL in the card footnotes. “Needs check” means that line is not confirmed beyond the cited page.`;
  colophonEl.replaceChildren(line);
}

function showLoadError() {
  resultsEl.replaceChildren();
  const box = document.createElement("div");
  box.className = "empty";
  const title = document.createElement("h2");
  title.textContent = "The catalog did not load";
  const copy = document.createElement("p");
  copy.textContent = "Serve this folder with any static file server, then open the site from that server. Opening the HTML file directly blocks the catalog fetch.";
  box.append(title, copy);
  resultsEl.append(box);
}

async function main() {
  let catalog;
  try {
    const response = await fetch(catalogUrl);
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    catalog = await response.json();
  } catch {
    showLoadError();
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("machine");
  const machineId = catalog.machines.some((machine) => machine.id === requested)
    ? requested
    : catalog.machines[0].id;
  const selected = new Set(
    (params.get("ports") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const state = { machineId, selected };
  renderColophon(catalog);
  renderSetup(catalog, state);
}

main();
