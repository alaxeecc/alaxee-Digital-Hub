import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_BASELINE_FILES = [
  "20261108082241_0001_initial_schema.sql",
  "20261108082306_0002_avatars_storage.sql",
  "20261108082312_0003_wallpapers_storage.sql",
  "20261108082402_0004_restrict_internal_function_execution.sql",
];

const MIGRATION_FILE_PATTERN = /^(\d{14})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;
const EXPLICIT_TRANSACTION_PATTERN = /^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;\s*$/im;

export async function validateSupabaseMigrations(
  migrationsDirectory,
  { requireCanonicalBaseline = true } = {},
) {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true });
  const sqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();

  const issues = [];
  const seenVersions = new Map();
  const validFiles = [];

  if (sqlFiles.length === 0) {
    issues.push("No SQL migration files were found.");
  }

  for (const fileName of sqlFiles) {
    const match = MIGRATION_FILE_PATTERN.exec(fileName);
    if (!match) {
      issues.push(
        `${fileName}: expected <14-digit timestamp>_<snake_case_name>.sql.`,
      );
      continue;
    }

    const [, version] = match;
    const previous = seenVersions.get(version);
    if (previous) {
      issues.push(
        `Duplicate migration version ${version}: ${previous} and ${fileName}.`,
      );
    } else {
      seenVersions.set(version, fileName);
    }

    const sql = await readFile(resolve(migrationsDirectory, fileName), "utf8");
    if (!sql.trim()) {
      issues.push(`${fileName}: migration file is empty.`);
    }
    if (EXPLICIT_TRANSACTION_PATTERN.test(sql)) {
      issues.push(
        `${fileName}: remove top-level BEGIN/COMMIT/ROLLBACK; Supabase owns the migration transaction.`,
      );
    }

    validFiles.push({ fileName, version });
  }

  if (requireCanonicalBaseline) {
    for (const requiredFile of REQUIRED_BASELINE_FILES) {
      if (!sqlFiles.includes(requiredFile)) {
        issues.push(`Missing canonical baseline migration: ${requiredFile}.`);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(`Supabase migration validation failed:\n- ${issues.join("\n- ")}`);
  }

  return validFiles.sort((left, right) => left.version.localeCompare(right.version));
}

const scriptPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (scriptPath && fileURLToPath(import.meta.url) === scriptPath) {
  try {
    const migrationsDirectory = resolve(
      fileURLToPath(new URL("../supabase/migrations/", import.meta.url)),
    );
    const migrations = await validateSupabaseMigrations(migrationsDirectory);
    console.log(`Verified ${migrations.length} Supabase migration files:`);
    for (const migration of migrations) console.log(`- ${migration.fileName}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
