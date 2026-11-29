import "server-only";

import { randomUUID } from "node:crypto";
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type PrivateDirectories = {
  root: string;
  profiles: string;
  applications: string;
  credentials: string;
};

export function privateDirectories(): PrivateDirectories {
  const projectRoot = path.resolve(/*turbopackIgnore: true*/ process.cwd());
  const root = path.resolve(/*turbopackIgnore: true*/ process.env.PRIVATE_DATA_DIR || path.join(projectRoot, ".private"));
  const relativeRoot = path.relative(projectRoot, root);
  const isInsideProject = relativeRoot === "" || (relativeRoot !== ".." && !relativeRoot.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeRoot));
  const isIgnoredDefault = relativeRoot.toLowerCase() === ".private";
  const publicRoot = path.join(projectRoot, "public");
  if (root === publicRoot || root.startsWith(`${publicRoot}${path.sep}`)) {
    throw new Error("PRIVATE_DATA_DIR must not be inside the public directory.");
  }
  if (isInsideProject && !isIgnoredDefault) {
    throw new Error("PRIVATE_DATA_DIR must be outside the project directory. The ignored .private folder is the only in-project exception.");
  }

  return {
    root,
    profiles: path.join(root, "profiles"),
    applications: path.join(root, "applications"),
    credentials: path.join(root, "chatgpt-credentials.json"),
  };
}

export async function ensurePrivateDirectories(): Promise<PrivateDirectories> {
  const dirs = privateDirectories();
  await mkdir(dirs.profiles, { recursive: true, mode: 0o700 });
  await mkdir(dirs.applications, { recursive: true, mode: 0o700 });
  await chmod(dirs.root, 0o700).catch(() => undefined);
  await chmod(dirs.profiles, 0o700).catch(() => undefined);
  await chmod(dirs.applications, 0o700).catch(() => undefined);
  return dirs;
}

export async function readPrivateJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function writePrivateJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  const data = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(temporaryPath, data, { encoding: "utf8", mode: 0o600 });
  await chmod(temporaryPath, 0o600).catch(() => undefined);
  await rename(temporaryPath, filePath);
  await chmod(filePath, 0o600).catch(() => undefined);
}

export async function writePrivateBuffer(filePath: string, value: Buffer): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await writeFile(filePath, value, { mode: 0o600 });
  await chmod(filePath, 0o600).catch(() => undefined);
}

export async function readPrivateBuffer(filePath: string): Promise<Buffer | null> {
  try {
    return await readFile(filePath);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function removePrivateFile(filePath: string): Promise<void> {
  await rm(filePath, { force: true });
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
