import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  REQUIRED_BASELINE_FILES,
  validateSupabaseMigrations,
} from "../scripts/verify-supabase-migrations.mjs";

async function withMigrationDirectory(files, run) {
  const directory = await mkdtemp(join(tmpdir(), "alaxee-supabase-migrations-"));
  try {
    for (const [name, sql] of Object.entries(files)) {
      await writeFile(join(directory, name), sql, "utf8");
    }
    return await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function canonicalFiles(sql = "select 1;\n") {
  return Object.fromEntries(REQUIRED_BASELINE_FILES.map((name) => [name, sql]));
}

test("accepts the canonical timestamped baseline and future migrations", async () => {
  const files = {
    ...canonicalFiles(),
    "20261110120000_add_workspace_index.sql": "select 1;\n",
  };

  await withMigrationDirectory(files, async (directory) => {
    const migrations = await validateSupabaseMigrations(directory);
    assert.deepEqual(
      migrations.map((migration) => migration.fileName),
      Object.keys(files).sort(),
    );
  });
});

test("rejects legacy short-number migration names", async () => {
  await withMigrationDirectory(
    { ...canonicalFiles(), "0005_new_change.sql": "select 1;\n" },
    async (directory) => {
      await assert.rejects(
        validateSupabaseMigrations(directory),
        /expected <14-digit timestamp>/,
      );
    },
  );
});

test("rejects duplicate timestamp versions", async () => {
  await withMigrationDirectory(
    {
      ...canonicalFiles(),
      "20261110120000_add_first_index.sql": "select 1;\n",
      "20261110120000_add_second_index.sql": "select 2;\n",
    },
    async (directory) => {
      await assert.rejects(
        validateSupabaseMigrations(directory),
        /Duplicate migration version 20261110120000/,
      );
    },
  );
});

test("rejects top-level explicit transaction control", async () => {
  await withMigrationDirectory(
    { "20261110120000_bad_transaction.sql": "BEGIN;\nselect 1;\nCOMMIT;\n" },
    async (directory) => {
      await assert.rejects(
        validateSupabaseMigrations(directory, { requireCanonicalBaseline: false }),
        /remove top-level BEGIN\/COMMIT\/ROLLBACK/,
      );
    },
  );
});

test("requires every migration in the recovered baseline", async () => {
  await withMigrationDirectory(
    { [REQUIRED_BASELINE_FILES[0]]: "select 1;\n" },
    async (directory) => {
      await assert.rejects(
        validateSupabaseMigrations(directory),
        /Missing canonical baseline migration/,
      );
    },
  );
});
