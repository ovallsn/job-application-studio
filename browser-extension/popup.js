const API_BASE = "http://127.0.0.1:3117";

const statusNode = document.getElementById("status");
const pairingPanel = document.getElementById("pairing");
const applicationPanel = document.getElementById("application-panel");
const pairCodeInput = document.getElementById("pair-code");
const pairButton = document.getElementById("pair-button");
const applicationSelect = document.getElementById("application-select");
const fillButton = document.getElementById("fill-button");
const factSummary = document.getElementById("fact-summary");
const disconnectButton = document.getElementById("disconnect-button");

let token = "";
let applications = [];

function announce(message, kind = "") {
  statusNode.textContent = message;
  statusNode.className = `status${kind ? ` ${kind}` : ""}`;
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "RoleKit no respondió.");
  return body;
}

async function showPairing(message = "Enlaza la extensión desde la sección de privacidad de RoleKit.") {
  pairingPanel.hidden = false;
  applicationPanel.hidden = true;
  disconnectButton.hidden = true;
  announce(message);
}

async function loadApplications() {
  const result = await request("/api/extension/applications");
  applications = Array.isArray(result.applications) ? result.applications : [];
  applicationSelect.replaceChildren();
  for (const application of applications) {
    const option = document.createElement("option");
    option.value = application.id;
    option.textContent = `${application.title} · ${application.company}`;
    applicationSelect.append(option);
  }
  pairingPanel.hidden = true;
  applicationPanel.hidden = false;
  disconnectButton.hidden = false;
  updateFactsSummary();
  announce(applications.length ? "Enlace privado activo." : "No hay candidaturas guardadas para completar.", "success");
}

function updateFactsSummary() {
  const application = applications.find((item) => item.id === applicationSelect.value);
  const factCount = application?.facts ? Object.values(application.facts).filter((fact) => fact && fact.value).length : 0;
  factSummary.textContent = factCount
    ? `${factCount} tipos de datos con evidencia literal disponibles. Los campos dudosos se dejarán vacíos.`
    : "Esta candidatura no tiene datos verificables para rellenar automáticamente.";
  fillButton.disabled = !factCount;
}

pairButton.addEventListener("click", async () => {
  const code = pairCodeInput.value.trim();
  if (!code) {
    announce("Pega el código de enlace que acabas de generar en RoleKit.", "error");
    return;
  }
  pairButton.disabled = true;
  try {
    const result = await request("/api/extension/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    token = result.token;
    await chrome.storage.local.set({ rolekitToken: token });
    pairCodeInput.value = "";
    await loadApplications();
  } catch (error) {
    announce(error instanceof Error ? error.message : "No se pudo enlazar la extensión.", "error");
  } finally {
    pairButton.disabled = false;
  }
});

applicationSelect.addEventListener("change", updateFactsSummary);

fillButton.addEventListener("click", async () => {
  const application = applications.find((item) => item.id === applicationSelect.value);
  if (!application) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    announce("Abre la página del formulario en una pestaña HTTPS y vuelve a pulsar.", "error");
    return;
  }
  try {
    const host = new URL(tab.url).hostname.toLowerCase();
    if (host === "127.0.0.1" || host === "localhost") {
      announce("Cambia a la página de candidatura antes de rellenar campos.", "error");
      return;
    }
  } catch {
    announce("No se pudo identificar la página activa.", "error");
    return;
  }

  fillButton.disabled = true;
  announce("Buscando campos vacíos con etiquetas claras…");
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fillKnownFields,
      args: [application.facts],
    });
    const result = injection?.result || { filled: [], ambiguous: 0 };
    if (result.filled.length) {
      const names = result.filled.map(labelForFact).join(", ");
      announce(`Rellenados: ${names}. Revisa los datos, adjunta el PDF y completa el resto manualmente.`, "success");
    } else {
      announce("No se rellenó ningún campo: las etiquetas no eran suficientemente claras o los campos ya tenían contenido.");
    }
  } catch {
    announce("Chrome no pudo acceder a esta pestaña. Vuelve a abrir la extensión desde el formulario.", "error");
  } finally {
    fillButton.disabled = false;
  }
});

disconnectButton.addEventListener("click", async () => {
  token = "";
  applications = [];
  await chrome.storage.local.remove("rolekitToken");
  await showPairing("La extensión se desconectó de este navegador. También puedes revocarla desde RoleKit.");
});

function labelForFact(key) {
  const labels = {
    fullName: "nombre",
    email: "email",
    phone: "teléfono",
    linkedin: "LinkedIn",
    github: "GitHub",
    portfolio: "portfolio",
    skills: "competencias",
    languages: "idiomas",
    education: "formación",
    experience: "experiencia",
  };
  return labels[key] || "dato";
}

function fillKnownFields(facts) {
  const normalize = (value) => String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  const aliases = {
    fullName: ["full name", "your full name", "nombre completo", "nombre y apellidos"],
    email: ["email", "email address", "e mail", "correo electronico", "correo"],
    phone: ["phone", "phone number", "telephone", "telephone number", "telefono", "numero de telefono"],
    linkedin: ["linkedin", "linkedin profile", "linkedin url", "perfil de linkedin"],
    github: ["github", "github profile", "github url", "perfil de github"],
    portfolio: ["portfolio", "portfolio url", "personal website", "personal site", "sitio web personal"],
    skills: ["skills", "technical skills", "competencias", "habilidades"],
    languages: ["languages", "spoken languages", "idiomas"],
    education: ["education", "education history", "educacion", "formacion academica"],
    experience: ["work experience", "professional experience", "employment history", "experiencia laboral", "experiencia profesional"],
  };

  const fields = [...document.querySelectorAll("input, textarea")].filter((element) => {
    const type = element instanceof HTMLInputElement ? element.type.toLowerCase() : "textarea";
    if (element.disabled || element.readOnly || element.getAttribute("aria-hidden") === "true") return false;
    if (element.value.trim()) return false;
    if (element instanceof HTMLInputElement && !["text", "email", "tel", "url", "search"].includes(type)) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  });

  const labelValues = (element) => {
    const values = [];
    if (element.labels) values.push(...[...element.labels].map((label) => label.textContent || ""));
    values.push(element.getAttribute("aria-label") || "", element.getAttribute("placeholder") || "", element.getAttribute("name") || "");
    return [...new Set(values.map(normalize).filter(Boolean))];
  };

  const matched = new Map();
  for (const element of fields) {
    const labels = labelValues(element);
    for (const [key, accepted] of Object.entries(aliases)) {
      const fact = facts?.[key];
      if (!fact?.value || !labels.some((label) => accepted.includes(label))) continue;
      const isLongText = ["skills", "languages", "education", "experience"].includes(key);
      if (isLongText && !(element instanceof HTMLTextAreaElement)) continue;
      if (key === "email" && element instanceof HTMLInputElement && element.type !== "email" && element.type !== "text") continue;
      if (key === "phone" && element instanceof HTMLInputElement && element.type !== "tel" && element.type !== "text") continue;
      const items = matched.get(key) || [];
      items.push(element);
      matched.set(key, items);
    }
  }

  const filled = [];
  let ambiguous = 0;
  for (const [key, elements] of matched.entries()) {
    if (elements.length !== 1) {
      ambiguous += elements.length;
      continue;
    }
    const element = elements[0];
    const setterPrototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(setterPrototype, "value")?.set;
    if (setter) setter.call(element, facts[key].value);
    else element.value = facts[key].value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    filled.push(key);
  }
  return { filled, ambiguous };
}

(async () => {
  try {
    const stored = await chrome.storage.local.get("rolekitToken");
    token = typeof stored.rolekitToken === "string" ? stored.rolekitToken : "";
    if (!token) return showPairing();
    await loadApplications();
  } catch (error) {
    token = "";
    await chrome.storage.local.remove("rolekitToken");
    await showPairing(error instanceof Error ? error.message : "Enlaza la extensión con RoleKit.");
  }
})();
