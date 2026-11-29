import { cp, mkdir, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const projectRoot = process.cwd();
const standaloneRoot = path.join(projectRoot, ".next", "standalone");
const serverPath = path.join(standaloneRoot, "server.js");

try {
  await stat(serverPath);
} catch {
  throw new Error("Run `npm run build` before starting the standalone production server.");
}

await copyIfPresent(path.join(projectRoot, ".next", "static"), path.join(standaloneRoot, ".next", "static"));
await copyIfPresent(path.join(projectRoot, "public"), path.join(standaloneRoot, "public"));

const child = spawn(process.execPath, [serverPath], {
  cwd: standaloneRoot,
  env: {
    ...process.env,
    HOSTNAME: process.env.ROLEKIT_HOSTNAME || "127.0.0.1",
    PORT: process.env.PORT || "3000",
  },
  stdio: "inherit",
});

child.on("exit", (code) => process.exit(code ?? 0));
child.on("error", (error) => {
  console.error("Could not start the standalone server:", error.message);
  process.exit(1);
});

async function copyIfPresent(source, destination) {
  try {
    await stat(source);
  } catch {
    return;
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(source, destination, { recursive: true, force: true });
}
