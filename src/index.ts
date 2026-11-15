import { constants } from "node:fs";
import { access, mkdir, rename } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { promisify } from "node:util";
import { lock as lockCb, unlock as unlockCb } from "lockfile";
import { type ICommonTagsResult, parseFile } from "music-metadata";
import slugify from "standard-slugify";

const lock = promisify(lockCb);
const unlock = promisify(unlockCb);

const exists = async (path: string) => {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
};

/**
 * Options for renaming an audio file using its metadata tags.
 */
export interface TagToNameOptions {
  /**
   * Keep the original case of the tags when renaming. Defaults to `false`.
   */
  keepCase?: boolean;

  /**
   * Perform a dry run without renaming the file. Defaults to `false`.
   */
  noop?: boolean;

  /**
   * The separator used to split the tags in the new name. Defaults to `"-"`.
   */
  separator?: string;

  /**
   * An array of the tags used in the new name. Defaults to `["artist", "title"]`.
   */
  tags?: string[];
}

/**
 * Renames an audio file using its metadata tags. Resolves with the new path.
 *
 * @param path The path of the file to be renamed.
 * @param options An options object.
 * @returns A Promise resolving with the new path.
 */
export default async function tagToName(
  path = "",
  {
    keepCase = false,
    noop = false,
    separator = "-",
    tags = ["artist", "title"],
  }: TagToNameOptions = {},
): Promise<string> {
  let common: ICommonTagsResult;
  try {
    ({ common } = await parseFile(path));
  } catch (error) {
    if (error instanceof Error && error.message.includes("ENOENT")) {
      throw Error(`Failed because '${path}' does not exist`);
    } else {
      throw Error(`Failed to parse file '${path}'`);
    }
  }
  const name = tags
    .reduce<string[]>((tags, key) => {
      const value: unknown = common[key as keyof ICommonTagsResult];
      const tag: unknown =
        value != null && typeof value === "object" ? Object.values(value)[0] : value;
      if (tag != null) {
        tags.push(slugify(String(tag as string | number), { keepCase }));
      }

      return tags;
    }, [])
    .join(separator);
  if (name === "") {
    throw Error(`Failed because '${path}' is missing all tags`);
  }

  const newPath = join(dirname(path), name + extname(path));
  if (path === newPath) {
    return newPath;
  }

  if (await exists(newPath)) {
    throw Error(`Failed because '${newPath}' already exists`);
  }

  if (noop) {
    return newPath;
  }

  const dir = dirname(newPath);
  const lockFile = join(dir, `${basename(newPath)}.lock`);
  try {
    await lock(lockFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    await mkdir(dir, { recursive: true });
    await lock(lockFile);
  }

  await rename(path, newPath);
  await unlock(lockFile);
  return newPath;
}
