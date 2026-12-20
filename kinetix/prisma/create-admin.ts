import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAdminAccount } from "@/server/admin-service";
import { AuthServiceError } from "@/server/auth-service";
import { disconnectDb } from "@/server/infra/db";

interface ParsedCreateAdminArgs {
  email?: string;
  displayName?: string;
  password?: string;
}

export function parseCreateAdminArgs(
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): ParsedCreateAdminArgs {
  const result: ParsedCreateAdminArgs = {
    email: env.ADMIN_EMAIL,
    displayName: env.ADMIN_NAME,
    password: env.ADMIN_PASSWORD,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg) continue;

    if (arg.startsWith("--email=")) {
      result.email = arg.slice("--email=".length);
    } else if (arg === "--email" && i + 1 < argv.length) {
      result.email = argv[++i];
    } else if (arg.startsWith("--name=")) {
      result.displayName = arg.slice("--name=".length);
    } else if (arg === "--name" && i + 1 < argv.length) {
      result.displayName = argv[++i];
    } else if (arg.startsWith("--display-name=")) {
      result.displayName = arg.slice("--display-name=".length);
    } else if (arg === "--display-name" && i + 1 < argv.length) {
      result.displayName = argv[++i];
    } else if (arg.startsWith("--password=")) {
      result.password = arg.slice("--password=".length);
    } else if (arg === "--password" && i + 1 < argv.length) {
      result.password = argv[++i];
    }
  }

  return result;
}

function printUsage(): void {
  console.error(
    "Usage: npm --prefix kinetix run admin:create -- --email <email> --name <displayName> --password <passphrase>\n" +
      "   or set ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD environment variables.",
  );
}

async function main(): Promise<void> {
  const { email, displayName, password } = parseCreateAdminArgs(
    process.argv.slice(2),
    process.env,
  );

  if (!email || !displayName || !password) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  try {
    const created = await createAdminAccount(
      {
        email,
        displayName,
        password,
      },
      {
        provisionedVia: "cli",
        reason: "Private CLI admin provisioning",
      },
    );

    // Never print the passphrase or credential hash.
    console.log(
      `Admin account provisioned: id=${created.account.id} email=${created.account.email} name="${created.account.displayName}" auditEventId=${created.auditEventId}`,
    );
  } catch (error) {
    if (error instanceof AuthServiceError) {
      console.error(`Failed to provision admin [${error.code}]: ${error.message}`);
    } else {
      console.error(
        `Failed to provision admin: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  void main();
}
