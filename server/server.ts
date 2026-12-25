import { createServer } from "node:http";
import { searchMet } from "../shared/metSearch.ts";
import { searchWikimediaCommons } from "../shared/wikimediaClient.ts";
import { createApiHandler } from "./app.ts";
import { loadServerConfig } from "./config.ts";
import { createPexelsProvider } from "./providers/pexelsProvider.ts";

const config = loadServerConfig();
const handleApiRequest = createApiHandler(config, {
  met: {
    id: "met",
    configured: true,
    search: async ({ query }) => ({
      references: await searchMet(query, AbortSignal.timeout(config.providerTimeoutMs)),
      rateLimit: null,
    }),
  },
  wikimedia: {
    id: "wikimedia",
    configured: true,
    search: async ({ query, breadth, poseLabel }) => ({
      references: await searchWikimediaCommons(
        query,
        breadth,
        poseLabel,
        AbortSignal.timeout(config.providerTimeoutMs),
      ),
      rateLimit: null,
    }),
  },
  pexels: createPexelsProvider(config.pexelsApiKey, config.providerTimeoutMs),
});

const server = createServer(async (request, response) => {
  const host = request.headers.host ?? `127.0.0.1:${config.port}`;
  const webRequest = new Request(`http://${host}${request.url ?? "/"}`, {
    method: request.method ?? "GET",
    headers: request.headers as HeadersInit,
  });
  const webResponse = await handleApiRequest(webRequest);
  response.writeHead(webResponse.status, Object.fromEntries(webResponse.headers));
  response.end(await webResponse.text());
});

server.listen(config.port, config.host, () => {
  console.log(`Reference API listening on http://${config.host}:${config.port}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
