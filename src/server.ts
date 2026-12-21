import { createApi } from "./api.ts";

const api = createApi();
const server = Bun.serve({ port: Number(process.env.PORT ?? 3000), fetch: api.handle });
console.log(`Listening on http://localhost:${server.port}`);
