import { app } from "./app";
import { env } from "./config/env";
import { verifyDatabaseConnection } from "./config/db";

if (!process.env.VERCEL) {
  app.listen(env.PORT, () => {
    console.log(`EventHive API listening on port ${env.PORT}`);
  });

  // Non-blocking diagnostic: logs a clear message if the DB is unreachable.
  void verifyDatabaseConnection();
}

export default app;
