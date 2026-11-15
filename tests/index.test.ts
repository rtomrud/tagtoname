import { access, copyFile, mkdtemp, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { expect, test } from "vite-plus/test";
import tagtoname from "../src/index.ts";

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
  const files = await readdir(dir, { withFileTypes: true });
  await Promise.all(
    files.map(async (file) => {
      const path = join(dir, file.name);
      return file.isDirectory() ? teardown(path) : unlink(path);
    }),
  );
  return rmdir(dir);
};

test("tagtoname without a path", async () => {
  await expect(tagtoname()).rejects.toMatchObject({
    message: "Failed because '' does not exist",
  });
});

test("tagtoname without options", async () => {
  const [dir, oldPath] = await setup(["./samples/Paradise-Lost-Victim-Of-The-Past.flac"]);
  const newPath = join(dir, "paradise-lost-victim-of-the-past.flac");
  expect(await tagtoname(oldPath)).toBe(newPath);
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname without options and with a file that already exists", async () => {
  const [dir, oldPath] = await setup(["./samples/paradise-lost-victim-of-the-past.flac"]);
  expect(await tagtoname(oldPath)).toBe(oldPath);
  await expect(access(oldPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with the keepCase option", async () => {
  const [dir, oldPath] = await setup(["./samples/paradise-lost-victim-of-the-past.flac"]);
  const newPath = join(dir, "Paradise-Lost-Victim-Of-The-Past.flac");
  expect(await tagtoname(oldPath, { keepCase: true })).toBe(newPath);
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with the noop option", async () => {
  const [dir, oldPath] = await setup(["./samples/Paradise-Lost-Victim-Of-The-Past.flac"]);
  const newPath = join(dir, "paradise-lost-victim-of-the-past.flac");
  expect(await tagtoname(oldPath, { noop: true })).toBe(newPath);
  await expect(access(oldPath)).resolves.toBeUndefined();
  await expect(access(newPath)).rejects.toThrow();
  await teardown(dir);
});

test("tagtoname with the separator option", async () => {
  const [dir, oldPath] = await setup(["./samples/Paradise-Lost-Victim-Of-The-Past.flac"]);
  const newPath = join(dir, "paradise-lost/victim-of-the-past.flac");
  expect(await tagtoname(oldPath, { separator: "/" })).toBe(newPath);
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with the tags option", async () => {
  const [dir, oldPath] = await setup(["./samples/9-Addicted-Numbered.ogg"]);
  const newPath = join(dir, "addicted-9-numbered.ogg");
  expect(await tagtoname(oldPath, { tags: ["album", "track", "title"] })).toBe(newPath);
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with the tags option and a missing tag", async () => {
  const [dir, oldPath] = await setup(["./samples/9-Addicted-Numbered.ogg"]);
  const newPath = join(dir, "addicted-numbered.ogg");
  expect(await tagtoname(oldPath, { tags: ["genre", "album", "title"] })).toBe(newPath);
  await expect(access(oldPath)).rejects.toThrow();
  await expect(access(newPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with the tags option but all tags missing", async () => {
  const [dir, oldPath] = await setup(["./samples/paradise-lost-victim-of-the-past.flac"]);
  const newPath = join(dir, ".flac");
  await expect(tagtoname(oldPath, { tags: ["album", "track"] })).rejects.toMatchObject({
    message: `Failed because '${oldPath}' is missing all tags`,
  });
  await expect(access(oldPath)).resolves.toBeUndefined();
  await expect(access(newPath)).rejects.toThrow();
  await teardown(dir);
});

test("tagtoname with a file that would override another file", async () => {
  const [dir, oldPath, newPath] = await setup([
    "./samples/Paradise-Lost-Victim-Of-The-Past.flac",
    "./samples/paradise-lost-victim-of-the-past.flac",
  ]);
  await expect(tagtoname(oldPath)).rejects.toMatchObject({
    message: `Failed because '${newPath}' already exists`,
  });
  await expect(access(oldPath)).resolves.toBeUndefined();
  await teardown(dir);
});

test("tagtoname with a locked file", async () => {
  const [dir, oldPath, lockPath] = await setup([
    "./samples/Paradise-Lost-Victim-Of-The-Past.flac",
    "./samples/paradise-lost-victim-of-the-past.flac.lock",
  ]);
  const newPath = join(dir, "paradise-lost-victim-of-the-past.flac");
  await expect(tagtoname(oldPath)).rejects.toMatchObject({
    message: `EEXIST: file already exists, open '${lockPath}'`,
  });
  await expect(access(oldPath)).resolves.toBeUndefined();
  await expect(access(newPath)).rejects.toThrow();
  await teardown(dir);
});

test("tagtoname with a path that does not exist", async () => {
  const [dir] = await setup([]);
  const oldPath = join(dir, "null");
  await expect(tagtoname(oldPath)).rejects.toMatchObject({
    message: `Failed because '${oldPath}' does not exist`,
  });
  await teardown(dir);
});

test("tagtoname with a file without metadata", async () => {
  const [dir, oldPath] = await setup(["./samples/empty"]);
  await expect(tagtoname(oldPath)).rejects.toMatchObject({
    message: `Failed to parse file '${oldPath}'`,
  });
  await expect(access(oldPath)).resolves.toBeUndefined();
  await teardown(dir);
});
