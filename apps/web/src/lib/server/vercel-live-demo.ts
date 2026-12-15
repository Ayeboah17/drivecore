import "server-only";
import { proxy } from "./backend-proxy";
import { startDemoApiServer } from "./demo-api-core.mjs";

interface DemoServerHandle {
  url: string;
  port: number;
}

const globalForDemo = globalThis as typeof globalThis & {
  __drivecoreDemoServerPromise?: Promise<DemoServerHandle>;
};

export function isLiveDemoMode(): boolean {
  return (
    process.env.DRIVECORE_MODE === "live-demo" ||
    process.env.DRIVECORE_LIVE_DEMO === "1"
  );
}

function getDemoServer(): Promise<DemoServerHandle> {
  if (!globalForDemo.__drivecoreDemoServerPromise) {
    globalForDemo.__drivecoreDemoServerPromise = startDemoApiServer({
      port: 0,
      seed: true,
    });
  }
  return globalForDemo.__drivecoreDemoServerPromise;
}

export async function proxyLiveDemo(
  request: Request,
  path: string,
): Promise<Response> {
  const { url: backend } = await getDemoServer();
  const reqOrigin = new URL(request.url).origin;
  const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  const forwardedOrigin = fwdHost ? `${fwdProto}://${fwdHost}` : null;
  const vercelOrigin = process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : null;
  const vercelProdOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : null;
  const apps = [
    ...new Set(
      [reqOrigin, forwardedOrigin, vercelOrigin, vercelProdOrigin].filter(
        (v): v is string => Boolean(v),
      ),
    ),
  ];
  return proxy(request, path, {
    backend,
    app: forwardedOrigin ?? reqOrigin,
    apps,
    cookie: "drivecore_test",
    timeout: 15000,
  });
}
