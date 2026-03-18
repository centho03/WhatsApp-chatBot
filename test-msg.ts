import "dotenv/config";
import { handleIncomingMessage } from "./src/handlers/messageHandler";

async function run() {
  try {
    console.log("Starting...");
    await handleIncomingMessage({
      from: "250788123456",
      id: "test",
      timestamp: Date.now().toString(),
      type: "text",
      text: { body: "menu" }
    });
    console.log("Success!");
  } catch (err) {
    console.error("FAILED:", err);
  } finally {
    process.exit(0);
  }
}
run();
