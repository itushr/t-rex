import app from "./app.js";
import { name } from "./brand.js";
import { warmDatabase } from "./config/database.js";
import { env } from "./config/env.js";

const PORT = env.PORT || 3002;
const isProduction = env.NODE_ENV === "production";

async function startServer() {
    void warmDatabase();
    app.listen(PORT, () => {
        console.log(name)
        console.log(`> server running at ${isProduction ? `http://localhost:${PORT}` : `http://localhost:${PORT}`}`);
    });
}

startServer();