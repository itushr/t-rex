import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";

function ortStaticAssetsPlugin(): Plugin {
  const ortDistDir = path.resolve(__dirname, "node_modules/onnxruntime-web/dist");

  const attachOrtMiddleware = (middlewares: {
    use: (path: string, handler: (req: any, res: any, next: () => void) => void) => void;
  }) => {
    middlewares.use("/ort", (req, res, next) => {
      const cleanName = String(req.url || "").split("?")[0].replace(/^\/+/, "");
      if (!cleanName || cleanName.includes("..")) return next();
      const filePath = path.join(ortDistDir, cleanName);
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return next();

      if (cleanName.endsWith(".wasm")) res.setHeader("Content-Type", "application/wasm");
      else if (cleanName.endsWith(".mjs") || cleanName.endsWith(".js")) {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      }
      fs.createReadStream(filePath).pipe(res);
    });
  };

  return {
    name: "ort-static-assets",
    configureServer(server) {
      attachOrtMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachOrtMiddleware(server.middlewares);
    },
    closeBundle() {
      if (!fs.existsSync(ortDistDir)) return;
      const outDir = path.resolve(__dirname, "dist/ort");
      fs.mkdirSync(outDir, { recursive: true });
      for (const file of fs.readdirSync(ortDistDir)) {
        if (/^ort-wasm.*\.(wasm|mjs)$/.test(file)) {
          fs.copyFileSync(path.join(ortDistDir, file), path.join(outDir, file));
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget =
    (env.VITE_DEV_PROXY_TARGET || env.VITE_SERVER_URL || "http://localhost:3002").replace(/\/+$/, "");

  return {
    plugins: [react(), tailwindcss(), ortStaticAssetsPlugin()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
