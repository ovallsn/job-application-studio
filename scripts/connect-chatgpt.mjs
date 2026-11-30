import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { createRemoteJWKSet, jwtVerify } from "jose";

const ISSUER = "https://auth.openai.com";
const AUTHORIZE_URL = `${ISSUER}/api/accounts/authorize`;
const TOKEN_URL = `${ISSUER}/api/accounts/oauth/token`;
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`));
const CREDENTIAL_FILE = '.local/share/rolekit/private/chatgpt-credentials.json';
const HOST_ID_FILE = '.local/share/rolekit/private/ext-agent-host-id';

const args = parseArgs(process.argv.slice(2));
const host = args.host;
if (Boolean(host) === Boolean(args.local) || (host && !/^[A-Za-z0-9._@-]+$/.test(host))) {
  console.error("Usage: npm run chatgpt:connect -- --host ssh-alias  |  npm run chatgpt:connect -- --local");
  process.exit(2);
}

const existingText = host
  ? await sshCapture(host, `if [ -f "$HOME/${CREDENTIAL_FILE}" ]; then cat "$HOME/${CREDENTIAL_FILE}"; fi`)
  : await readLocalCredentials();
let existing = null;
if (existingText.trim()) {
  try { existing = JSON.parse(existingText); } catch { throw new Error("The saved ChatGPT connection file is invalid. Remove it from the VPS before reconnecting."); }
}

const hostIdText = host
  ? await sshCapture(host, `umask 077; mkdir -p "$HOME/.local/share/rolekit/private"; if [ ! -s "$HOME/${HOST_ID_FILE}" ]; then printf 'urn:uuid:%s\\n' "$(cat /proc/sys/kernel/random/uuid)" > "$HOME/${HOST_ID_FILE}"; chmod 600 "$HOME/${HOST_ID_FILE}"; fi; cat "$HOME/${HOST_ID_FILE}"`)
  : await localHostId();
const hostId = hostIdText.trim();
if (!hostId.startsWith("urn:uuid:") || hostId.length < 45) throw new Error("Could not create a stable identifier for the VPS.");

const state = randomBytes(32).toString("base64url");
const nonce = randomBytes(32).toString("base64url");
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const callback = await listenForCallback(state);
const clientId = existing?.client_id || "dynamic_agent_client";
const authUrl = new URL(AUTHORIZE_URL);
authUrl.searchParams.set("client_id", clientId);
if (!existing) authUrl.searchParams.set("agent_name_hint", "RoleKit");
if (!existing) authUrl.searchParams.set("ext_agent_host_id", hostId);
if (existing?.id_token) authUrl.searchParams.set("id_token_hint", existing.id_token);
if (existing?.email) authUrl.searchParams.set("login_hint", existing.email);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("redirect_uri", callback.redirectUri);
authUrl.searchParams.set("scope", "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct");
authUrl.searchParams.set("resource", "https://api.openai.com/v1");
authUrl.searchParams.set("state", state);
authUrl.searchParams.set("nonce", nonce);
authUrl.searchParams.set("code_challenge_method", "S256");
authUrl.searchParams.set("code_challenge", challenge);

console.log("Se abrirá el inicio de sesión oficial de ChatGPT. Autoriza RoleKit para usar el Responses API con tu plan; no compartas la contraseña ni códigos por la terminal.");
openBrowser(authUrl.toString());
console.log(`Si no se abre el navegador, visita: ${authUrl.toString()}`);

try {
  const { code, callbackClientId } = await callback.result;
  const issuedClientId = callbackClientId || existing?.client_id;
  if (!issuedClientId || issuedClientId === "dynamic_agent_client") {
    throw new Error("OpenAI no devolvió un client ID registrado. Repite el inicio de sesión.");
  }
  if (existing?.client_id && callbackClientId && callbackClientId !== existing.client_id) {
    throw new Error("OpenAI devolvió otro client ID. No se ha sustituido la conexión guardada.");
  }

  const tokenResponse = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: issuedClientId,
      code,
      code_verifier: verifier,
      redirect_uri: callback.redirectUri,
      resource: "https://api.openai.com/v1",
    }),
    cache: "no-store",
  });
  if (!tokenResponse.ok) throw new Error("OpenAI no pudo completar el intercambio de autorización. Repite el inicio de sesión.");
  const tokens = await tokenResponse.json();
  if (!tokens.id_token || !tokens.access_token || !tokens.refresh_token || !tokens.expires_in) {
    throw new Error("OpenAI devolvió una autorización incompleta. Repite el inicio de sesión.");
  }

  const grantedScopes = String(tokens.scope || "").split(/\s+/).filter(Boolean);
  if (!grantedScopes.includes("chatgpt.tokens.use.direct") || !grantedScopes.includes("resource.invoke")) {
    throw new Error("No se autorizó el uso del plan de ChatGPT para Responses API. No se transfirió ninguna credencial.");
  }

  const { payload } = await jwtVerify(tokens.id_token, JWKS, {
    issuer: ISSUER,
    audience: issuedClientId,
    requiredClaims: ["sub", "exp", "iat"],
    clockTolerance: 5,
  });
  if (payload.nonce !== nonce || typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("La identidad de ChatGPT no pasó la validación. No se transfirió ninguna credencial.");
  }
  if (existing?.subject && existing.subject !== payload.sub) {
    throw new Error("La cuenta seleccionada no coincide con la conexión anterior. No se ha sustituido el archivo guardado.");
  }

  const credentials = {
    email: typeof payload.email === "string" ? payload.email : existing?.email || "",
    issuer: ISSUER,
    subject: payload.sub,
    client_id: issuedClientId,
    ext_agent_host_id: hostId,
    id_token: tokens.id_token,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    token_type: "Bearer",
    expires_in: tokens.expires_in,
    expires_at: Date.now() + tokens.expires_in * 1000,
    scopes: grantedScopes,
    saved_at: new Date().toISOString(),
  };
  if (host) {
    await sshWrite(host, `umask 077; mkdir -p "$HOME/.local/share/rolekit/private"; chmod 700 "$HOME/.local/share/rolekit/private"; cat > "$HOME/${CREDENTIAL_FILE}"`, Buffer.from(`${JSON.stringify(credentials, null, 2)}\n`));
    console.log(`ChatGPT quedó conectado a RoleKit en ${host}. Las credenciales se enviaron por SSH y no se guardaron en este ordenador.`);
  } else {
    await writeLocalCredentials(credentials);
    console.log("ChatGPT quedó conectado a RoleKit en este ordenador. Las credenciales se guardaron en el directorio privado local.");
  }
  console.log("Puedes revisar o retirar el acceso desde la configuración de uso de ChatGPT: https://chatgpt.com/#settings/usage");
} finally {
  callback.close();
}

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === "--host") parsed.host = values[++index];
    if (values[index] === "--local") parsed.local = true;
  }
  return parsed;
}

function localPrivateDir() {
  return path.resolve(process.env.PRIVATE_DATA_DIR || path.join(process.cwd(), ".private"));
}

async function readLocalCredentials() {
  try { return await readFile(path.join(localPrivateDir(), "chatgpt-credentials.json"), "utf8"); }
  catch (error) { if (error?.code === "ENOENT") return ""; throw error; }
}

async function localHostId() {
  const directory = localPrivateDir();
  const file = path.join(directory, "ext-agent-host-id");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700).catch(() => undefined);
  try { return await readFile(file, "utf8"); }
  catch (error) {
    if (error?.code !== "ENOENT") throw error;
    const value = `urn:uuid:${randomUUID()}`;
    await writeFile(file, `${value}\n`, { encoding: "utf8", mode: 0o600 });
    await chmod(file, 0o600).catch(() => undefined);
    return `${value}\n`;
  }
}

async function writeLocalCredentials(credentials) {
  const directory = localPrivateDir();
  const file = path.join(directory, "chatgpt-credentials.json");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700).catch(() => undefined);
  await writeFile(file, `${JSON.stringify(credentials, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  await chmod(file, 0o600).catch(() => undefined);
}

async function listenForCallback(expectedState) {
  let finish;
  let fail;
  const result = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
  const server = createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname === "/auth/done") {
      response.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" })
        .end("Autorización recibida. Puedes volver a la terminal de RoleKit.");
      return;
    }
    if (url.pathname !== "/auth/callback") {
      response.writeHead(404).end("Not found");
      return;
    }
    if (url.searchParams.get("state") !== expectedState) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end("No se pudo validar el inicio de sesión. Cierra esta pestaña y revisa la terminal.");
      fail(new Error("La respuesta de autorización no coincidía con el estado pendiente."));
      return;
    }
    if (url.searchParams.has("error")) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end("El inicio de sesión se canceló. Puedes cerrar esta pestaña.");
      fail(new Error("El usuario canceló el permiso de ChatGPT."));
      return;
    }
    const code = url.searchParams.get("code");
    if (!code) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end("No se recibió el código. Cierra esta pestaña y revisa la terminal.");
      fail(new Error("OpenAI no devolvió un código de autorización."));
      return;
    }
    const issuer = url.searchParams.get("iss");
    if (issuer && issuer !== ISSUER) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end("El emisor no coincide. Cierra esta pestaña y revisa la terminal.");
      fail(new Error("El emisor de autorización no coincidía."));
      return;
    }
    response.writeHead(303, { location: `http://127.0.0.1:${server.address().port}/auth/done`, "cache-control": "no-store", "referrer-policy": "no-referrer" }).end();
    finish({ code, callbackClientId: url.searchParams.get("client_id") || undefined });
  });
  await new Promise((resolve, reject) => {
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    const onError = () => {
      server.off("listening", onListening);
      reject(new Error("No se pudo abrir el callback local de OAuth."));
    };
    server.once("listening", onListening);
    server.once("error", onError);
    server.listen(0, "127.0.0.1");
  });
  server.on("error", () => fail(new Error("No se pudo abrir el callback local de OAuth.")));
  const timer = setTimeout(() => fail(new Error("El inicio de sesión agotó el tiempo de espera.")), 5 * 60 * 1000);
  result.finally(() => clearTimeout(timer)).catch(() => undefined);
  return {
    result,
    close: () => server.close(),
    get redirectUri() {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("No se pudo iniciar el callback local.");
      return `http://127.0.0.1:${address.port}/auth/callback`;
    },
  };
}

function openBrowser(url) {
  const browser = process.platform === "win32"
    ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]]
    : process.platform === "darwin"
      ? ["open", [url]]
      : ["xdg-open", [url]];
  try {
    const child = spawn(browser[0], browser[1], { detached: true, stdio: "ignore" });
    child.on("error", () => undefined);
    child.unref();
  } catch {
    // The full authorization URL is printed for manual opening.
  }
}

function sshCapture(target, command) {
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", target, command], { stdio: ["ignore", "pipe", "ignore"] });
    let output = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (part) => { output += part; });
    child.on("error", () => reject(new Error("Could not start OpenSSH. Make sure ssh is installed and available on PATH.")));
    child.on("close", (code) => code === 0 ? resolve(output) : reject(new Error("SSH could not reach the VPS. Check the alias, key, and private data folder.")));
  });
}

function sshWrite(target, command, data) {
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", target, command], { stdio: ["pipe", "ignore", "ignore"] });
    child.once("error", () => reject(new Error("Could not start OpenSSH. Make sure ssh is installed and available on PATH.")));
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error("SSH could not transfer the protected ChatGPT connection file.")));
    child.stdin.end(data);
  });
}
