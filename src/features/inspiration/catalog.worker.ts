import { type CatalogRequest, createCatalogEngine } from "./catalogEngine";

const engine = createCatalogEngine((message) => self.postMessage(message));
self.onmessage = (event: MessageEvent<CatalogRequest>) => engine.send(event.data);
