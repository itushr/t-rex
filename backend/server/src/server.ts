import app from "./app.js";
import { config } from "dotenv";
import { name } from "./brand.js";

config();

const PORT = process.env.PORT || 3002;
const isProduction = process.env.NODE_ENV === "production";

async function startServer() {
    app.listen(PORT, () => {
        console.log(name)
        console.log(`> server running at ${isProduction ? `http://localhost:${PORT}` : `http://localhost:${PORT}`}`);
    });
}

startServer();