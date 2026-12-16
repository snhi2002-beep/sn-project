import "dotenv/config";

import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // This fallback lets prisma generate run in build containers without secrets.
    // Migrations still use the real DATABASE_URL from the API environment.
    url:
      process.env.DATABASE_URL ??
      "postgresql://workbench:workbench_dev_password@localhost:5432/workbench?schema=public",
  },
});
