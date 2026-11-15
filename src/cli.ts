#!/usr/bin/env node

import console from "node:console";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { URL } from "node:url";
import { parseArgs } from "node:util";
import { globIterate } from "glob";
import tagtoname from "./index.ts";

const usage = `Usage: tagtoname [-i] [-k] [-n] [-s separator] [-t tag]... file...

Renames audio files using the metadata tags.

Options:

  -i, --ignore=GLOB          Ignore a glob pattern
  -k, --keep-case            Keep the original case of the tags when renaming
  -n, --noop                 Dry run, show new paths without renaming the files
  -s, --separator=SEPARATOR  Split tags with SEPARATOR;
                             defaults to -s-
  -t, --tag=TAG              Append TAG(s) to the new name;
                             defaults to -t artist -t title
  --help                     Show help
  --version                  Output the version number

For example, by default a file with the "mp3" ext, the artist tag "Beethoven",
and the title tag "Ode to Joy" is renamed to "beethoven-ode-to-joy.mp3".`;

const parse = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        ignore: { type: "string", short: "i", multiple: true },
        "keep-case": { type: "boolean", short: "k", default: false },
        noop: { type: "boolean", short: "n", default: false },
        separator: { type: "string", short: "s", default: "-" },
        tag: { type: "string", short: "t", multiple: true, default: ["artist", "title"] },
        help: { type: "boolean", default: false },
        version: { type: "boolean", default: false },
      },
    });
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\n\n${usage}`);
    process.exit(1);
  }
};

const { values, positionals } = parse();

if (values.help || (!values.version && positionals.length === 0)) {
  if (values.help) {
    console.log(usage);
    process.exit(0);
  }

  console.error(usage);
  process.exit(1);
} else if (values.version) {
  // The path is the same from src/cli.ts and dist/cli.mjs
  const data = await readFile(new URL("../package.json", import.meta.url), "utf8");
  const { version } = JSON.parse(data) as { version: string };
  console.log(`tagtoname ${version}`);
} else {
  const options = {
    keepCase: values["keep-case"],
    noop: values.noop,
    separator: values.separator,
    tags: values.tag,
  };
  for await (const path of globIterate(positionals, { ignore: values.ignore })) {
    try {
      const dest = await tagtoname(path, options);
      console.log(dest);
    } catch (error) {
      process.exitCode = 1;
      console.error(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
