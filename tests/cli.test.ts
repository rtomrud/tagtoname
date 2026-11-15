import { execFile as execFileCb } from "node:child_process";
import { access, copyFile, mkdtemp, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vite-plus/test";

const execFile = promisify(execFileCb);

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

const setup = async (srcs: string[]) => {
  const dir = await mkdtemp(join(tmpdir(), "test-"));
  const dests = await Promise.all(
    srcs.map(async (src) => {
      const dest = join(dir, basename(src));
      await copyFile(fileURLToPath(new URL(`../${src}`, import.meta.url)), dest);
      return dest;
    }),
  );
  return [dir, ...dests];
};

const teardown = async (dir: string): Promise<void> => {
  const files = await readdir(dir);
  await Promise.all(files.map((file) => unlink(join(dir, file))));
  return rmdir(dir);
};

test("cli with no options", async () => {
  const { code, stdout, stderr } = await execFile("node", [cli]).catch((e) => e);
  expect(code).toBe(1);
  expect(stdout).toBe("");
  expect(stderr).toMatch(/^Usage:/);
});

test("cli with the --help option", async () => {
  const { stdout, stderr } = await execFile("node", [cli, "--help"]);
  expect(stdout).toMatch(/^Usage:/);
  expect(stderr).toBe("");
});

test("cli with the --version option", async () => {
  const { stdout, stderr } = await execFile("node", [cli, "--version"]);
  expect(stdout).toMatch(/^tagtoname/);
  expect(stderr).toBe("");
});

test("cli with one glob", async () => {
  const [dir, oldPath1, oldPath2] = await setup([
    "./samples/4-Ruun-RUUN.ogg",
    "./samples/9-Addicted-Numbered.ogg",
  ]);
  const newPath1 = join(dir, "ruun-ruun.ogg");
  const newPath2 = join(dir, "addicted-numbered.ogg");
  const { stdout, stderr } = await execFile("node", [
    cli,
    "-t",
    "album",
    "-t",
    "title",
    `${dir}/**/*.ogg`,
  ]);
  expect(stdout).toContain(newPath1);
  expect(stdout).toContain(newPath2);
  expect(stderr).toBe("");
  await expect(access(oldPath1)).rejects.toThrow();
  await expect(access(oldPath2)).rejects.toThrow();
  await expect(access(newPath1)).resolves.toBeUndefined();
  await expect(access(newPath2)).resolves.toBeUndefined();
  await teardown(dir);
});

test("cli with many globs", async () => {
  const [dir, oldPath1, oldPath2] = await setup([
    "./samples/Mr-Bungle-Quote-Unquote.ogg",
    "./samples/Strapping-Young-Lad-Skeksis.m4a",
  ]);
  const newPath1 = join(dir, "mr-bungle-quote-unquote.ogg");
  const newPath2 = join(dir, "strapping-young-lad-skeksis.m4a");
  const { stdout, stderr } = await execFile("node", [cli, `${dir}/**/*.ogg`, `${dir}/**/*.m4a`]);
  expect(stdout).toContain(newPath1);
  expect(stdout).toContain(newPath2);
  expect(stderr).toBe("");
  await expect(access(oldPath1)).rejects.toThrow();
  await expect(access(oldPath2)).rejects.toThrow();
  await expect(access(newPath1)).resolves.toBeUndefined();
  await expect(access(newPath2)).resolves.toBeUndefined();
  await teardown(dir);
});

test("cli with a glob and an ignore pattern", async () => {
  const [dir, oldPath, ignoredPath] = await setup([
    "./samples/Mr-Bungle-Quote-Unquote.ogg",
    "./samples/Strapping-Young-Lad-Skeksis.m4a",
  ]);
  const newPath = join(dir, "mr-bungle-quote-unquote.ogg");
  const { stdout, stderr } = await execFile("node", [cli, "-i", `${dir}/**/*.m4a`, `${dir}/**/*`]);
  expect(stdout).toContain(newPath);
  expect(stderr).toBe("");
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await expect(access(ignoredPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("cli with one operand and one option", async () => {
  const [dir, oldPath] = await setup(["./samples/paradise-lost-victim-of-the-past.flac"]);
  const newPath = join(dir, "victim-of-the-past.flac");
  const { stdout, stderr } = await execFile("node", [cli, "-t", "title", oldPath]);
  expect(stdout).toContain(newPath);
  expect(stderr).toBe("");
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("cli with many operands", async () => {
  const [dir, oldPath1, oldPath2, oldPath3, oldPath4, oldPath5] = await setup([
    "./samples/Carnivore-Five-Billion-Dead.opus",
    "./samples/Killing-Joke-On-All-Hallows-Eve.mp3",
    "./samples/Mr-Bungle-Quote-Unquote.ogg",
    "./samples/Strapping-Young-Lad-Skeksis.m4a",
    "./samples/paradise-lost-victim-of-the-past.flac",
  ]);
  const newPath1 = join(dir, "carnivore-five-billion-dead.opus");
  const newPath2 = join(dir, "killing-joke-on-all-hallows-eve.mp3");
  const newPath3 = join(dir, "mr-bungle-quote-unquote.ogg");
  const newPath5 = join(dir, "strapping-young-lad-skeksis.m4a");
  const newPath4 = join(dir, "paradise-lost-victim-of-the-past.flac");
  const { stdout, stderr } = await execFile("node", [
    cli,
    oldPath1,
    oldPath2,
    oldPath3,
    oldPath4,
    oldPath5,
  ]);
  expect(stdout).toContain(newPath1);
  expect(stdout).toContain(newPath2);
  expect(stdout).toContain(newPath3);
  expect(stdout).toContain(newPath4);
  expect(stdout).toContain(newPath5);
  expect(stderr).toBe("");
  await expect(access(oldPath1)).rejects.toThrow();
  await expect(access(newPath1)).resolves.toBeUndefined();
  await expect(access(oldPath2)).rejects.toThrow();
  await expect(access(newPath2)).resolves.toBeUndefined();
  await expect(access(oldPath3)).rejects.toThrow();
  await expect(access(newPath3)).resolves.toBeUndefined();
  await expect(access(oldPath4)).rejects.toThrow();
  await expect(access(newPath4)).resolves.toBeUndefined();
  await expect(access(oldPath5)).resolves.toBeUndefined();
  await teardown(dir);
});

test("cli with many operands and options", async () => {
  const [dir, oldPath, errorPath, existingPath] = await setup([
    "./samples/4-Ruun-RUUN.ogg",
    "./samples/9-Addicted-Numbered.ogg",
    "./samples/Addicted_9_Numbered.ogg",
  ]);
  const newPath = join(dir, "Ruun_4_RUUN.ogg");
  const { code, stdout, stderr } = await execFile("node", [
    cli,
    "-k",
    "-n",
    "-s",
    "_",
    "-t",
    "album",
    "-t",
    "track",
    "-t",
    "title",
    oldPath,
    errorPath,
  ]).catch((e) => e);
  expect(code).toBe(1);
  expect(stdout).toContain(newPath);
  expect(stderr).toContain(errorPath);
  expect(stderr).toContain(existingPath);
  await expect(access(oldPath)).resolves.toBeUndefined();
  await expect(access(newPath)).rejects.toThrow();
  await teardown(dir);
});

test("cli with many operands and long options", async () => {
  const [dir, oldPath, errorPath, existingPath] = await setup([
    "./samples/4-Ruun-RUUN.ogg",
    "./samples/9-Addicted-Numbered.ogg",
    "./samples/Addicted_9_Numbered.ogg",
  ]);
  const newPath = join(dir, "Ruun_4_RUUN.ogg");
  const { code, stdout, stderr } = await execFile("node", [
    cli,
    "--keep-case",
    "--noop",
    "--separator=_",
    "--tag=album",
    "--tag=track",
    "--tag=title",
    oldPath,
    errorPath,
  ]).catch((e) => e);
  expect(code).toBe(1);
  expect(stdout).toContain(newPath);
  expect(stderr).toContain(errorPath);
  expect(stderr).toContain(existingPath);
  await expect(access(oldPath)).resolves.toBeUndefined();
  await expect(access(newPath)).rejects.toThrow();
  await teardown(dir);
});
