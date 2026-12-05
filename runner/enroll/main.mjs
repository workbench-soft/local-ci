import { main } from "./main.ts";

main().catch((error) => {
  console.error(
    `\nSetup stopped: ${error instanceof Error ? error.message : "Unexpected setup failure."}`,
  );
  process.exitCode = 1;
});
