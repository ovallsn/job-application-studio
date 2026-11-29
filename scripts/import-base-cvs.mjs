import { chmod, copyFile, mkdir, readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const args = parseArgs(process.argv.slice(2));
const source = args.source;
if (!source) {
  console.error('Usage: npm run cvs:import -- --source "C:\\path\\to\\six-docx-cvs" [--host ssh-alias]');
  process.exit(2);
}

const directory = path.resolve(source);
const files = await readdir(directory, { withFileTypes: true });
const required = new Map();
for (const entry of files) {
  if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".docx")) continue;
  const match = entry.name.match(/(?:^|_)CV_([ABC])_.*_(ES|EN)\.docx$/i);
  if (!match) continue;
  const key = `${match[1].toUpperCase()}-${match[2].toLowerCase()}`;
  if (!required.has(key)) required.set(key, path.join(directory, entry.name));
}

const expected = ["A-es", "A-en", "B-es", "B-en", "C-es", "C-en"];
const missing = expected.filter((key) => !required.has(key));
if (missing.length) {
  console.error(`Could not identify all six DOCX files in the selected folder. Missing: ${missing.join(", ")}`);
  process.exit(1);
}

if (args.host) {
  const host = validateHost(args.host);
  await run("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, 'umask 077; mkdir -p "$HOME/.local/share/rolekit/private/profiles"; chmod 700 "$HOME/.local/share/rolekit/private" "$HOME/.local/share/rolekit/private/profiles"']);
  for (const key of expected) {
    const file = required.get(key);
    await run("scp", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", file, `${host}:.local/share/rolekit/private/profiles/${key}.docx`]);
    await run("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, `chmod 600 "$HOME/.local/share/rolekit/private/profiles/${key}.docx"`]);
  }
  console.log("Imported six CV source files into the private RoleKit folder on the SSH host.");
} else {
  const destination = path.resolve(process.env.PRIVATE_DATA_DIR || path.join(process.cwd(), ".private"), "profiles");
  await mkdir(destination, { recursive: true, mode: 0o700 });
  for (const key of expected) {
    const target = path.join(destination, `${key}.docx`);
    await copyFile(required.get(key), target);
    await chmod(target, 0o600).catch(() => undefined);
  }
  console.log("Imported six CV source files into the private local RoleKit folder.");
}

function parseArgs(values) {
  const result = {};
  for (let index = 0; index < values.length; index += 1) {
    const flag = values[index];
    if (flag === "--source" || flag === "--host") result[flag.slice(2)] = values[++index];
  }
  return result;
}

function validateHost(value) {
  if (!/^[A-Za-z0-9._@-]+$/.test(value)) throw new Error("The SSH host must be an alias or user@host without spaces.");
  return value;
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "ignore"] });
    child.once("error", () => reject(new Error(`Could not start ${command}. Make sure OpenSSH is installed and available on PATH.`)));
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${command} failed. Check the SSH alias, key, and remote folder permissions.`)));
  });
}
