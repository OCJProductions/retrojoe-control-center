# Third-party notices

The RetroJoe license covers OCJ Productions material. Each third-party component keeps its own terms, including the rights granted by those terms. This inventory covers the actual Windows ZIP payload.

## Bundled runtime and browser assets

- **Node.js 24.24.0 for Windows x64** ships with the upstream license and bundled component notices at `runtime/LICENSE`. [Official Node.js distribution](https://nodejs.org/dist/v24.24.0/)
- The compiled web dashboard incorporates React, React DOM, Scheduler and Lucide code. Their npm notices are retained under `node_modules`. Lucide credits Feather by Cole Bemis. The supplement includes the [upstream Feather MIT license](https://github.com/feathericons/feather/blob/v4.29.2/LICENSE) at `licenses/feather-4.29.2-MIT.txt`.
- The browser bundle includes Vite’s module-preload helper. The Vite notice is supplied at `licenses/vite-7.3.8-LICENSE.md`. [Vite license](https://github.com/vitejs/vite/blob/v7.3.8/LICENSE.md)

## npm packages shipped in the Windows ZIP

The archive retains the upstream license files. Both Sapphire packages omit standalone licenses in their npm tarballs, so copies from the matching releases are included. The abstract-logging package links directly to its author's MIT notice, reproduced in the supplement for offline use. [Async Queue notice](https://github.com/sapphiredev/utilities/blob/36268acb83cc613e06836f6ebbdafeeba99c2365/LICENSE.md), [Snowflake notice](https://github.com/sapphiredev/utilities/blob/dd52b66fc63099b2f95163eebd4df23c26b1cd16/LICENSE.md), [abstract-logging license reference](https://github.com/jsumners/abstract-logging/tree/v2.0.1#license)

| Component | Version | Declared license | Notice in the package |
| --- | --- | --- | --- |
| @discordjs/collection | 2.1.1 | Apache-2.0 | `node_modules/@discordjs/collection/LICENSE` |
| @discordjs/rest | 2.6.3 | Apache-2.0 | `node_modules/@discordjs/rest/LICENSE` |
| @discordjs/util | 1.2.0 | Apache-2.0 | `node_modules/@discordjs/util/LICENSE` |
| @fastify/ajv-compiler | 4.0.9 | MIT | `node_modules/@fastify/ajv-compiler/LICENSE` |
| @fastify/deepmerge | 3.2.4 | MIT | `node_modules/@fastify/deepmerge/LICENSE` |
| @fastify/error | 4.3.0 | MIT | `node_modules/@fastify/error/LICENSE` |
| @fastify/fast-json-stringify-compiler | 5.2.0 | MIT | `node_modules/@fastify/fast-json-stringify-compiler/LICENSE` |
| @fastify/forwarded | 3.1.2 | MIT | `node_modules/@fastify/forwarded/LICENSE` |
| @fastify/merge-json-schemas | 0.2.2 | MIT | `node_modules/@fastify/merge-json-schemas/LICENSE` |
| @fastify/proxy-addr | 5.1.3 | MIT | `node_modules/@fastify/proxy-addr/LICENSE` |
| @pinojs/redact | 0.4.0 | MIT | `node_modules/@pinojs/redact/LICENSE` |
| @sapphire/async-queue | 1.5.5 | MIT | `licenses/sapphire-async-queue-1.5.5-MIT.md` |
| @sapphire/snowflake | 3.5.5 | MIT | `licenses/sapphire-snowflake-3.5.5-MIT.md` |
| @vladfrangu/async_event_emitter | 2.4.7 | MIT | `node_modules/@vladfrangu/async_event_emitter/LICENSE.md` |
| abstract-logging | 2.0.1 | MIT | `licenses/abstract-logging-2.0.1-MIT.txt` |
| ajv | 8.21.0 | MIT | `node_modules/ajv/LICENSE` |
| ajv-formats | 3.0.1 | MIT | `node_modules/ajv-formats/LICENSE` |
| atomic-sleep | 1.0.0 | MIT | `node_modules/atomic-sleep/LICENSE` |
| avvio | 9.3.1 | MIT | `node_modules/avvio/LICENSE` |
| cookie | 2.0.2 | MIT | `node_modules/cookie/LICENSE` |
| dequal | 2.0.3 | MIT | `node_modules/dequal/license` |
| discord-api-types | 0.38.65 | MIT | `node_modules/discord-api-types/LICENSE` |
| fast-decode-uri-component | 1.0.1 | MIT | `node_modules/fast-decode-uri-component/LICENSE` |
| fast-deep-equal | 3.1.5 | MIT | `node_modules/fast-deep-equal/LICENSE` |
| fast-json-stringify | 7.4.3 | MIT | `node_modules/fast-json-stringify/LICENSE` |
| fast-querystring | 1.1.2 | MIT | `node_modules/fast-querystring/LICENSE` |
| fast-uri | 3.1.9 | BSD-3-Clause | `node_modules/ajv/node_modules/fast-uri/LICENSE` |
| fast-uri | 4.2.4 | BSD-3-Clause | `node_modules/fast-uri/LICENSE` |
| fastify | 5.12.10 | MIT | `node_modules/fastify/LICENSE` |
| fastq | 1.20.5 | ISC | `node_modules/fastq/LICENSE` |
| find-my-way | 9.11.0 | MIT | `node_modules/find-my-way/LICENSE` |
| ipaddr.js | 2.5.0 | MIT | `node_modules/ipaddr.js/LICENSE` |
| json-schema-ref-resolver | 3.0.1 | MIT | `node_modules/json-schema-ref-resolver/LICENSE` |
| json-schema-traverse | 1.1.0 | MIT | `node_modules/json-schema-traverse/LICENSE` |
| light-my-request | 6.8.4 | BSD-3-Clause | `node_modules/light-my-request/LICENSE` |
| lucide-react | 0.468.0 | ISC | `node_modules/lucide-react/LICENSE` |
| magic-bytes.js | 1.14.7 | MIT | `node_modules/magic-bytes.js/LICENSE` |
| on-exit-leak-free | 2.1.2 | MIT | `node_modules/on-exit-leak-free/LICENSE` |
| pino | 10.4.0 | MIT | `node_modules/pino/LICENSE` |
| pino-abstract-transport | 3.0.0 | MIT | `node_modules/pino-abstract-transport/LICENSE` |
| pino-std-serializers | 7.1.0 | MIT | `node_modules/pino-std-serializers/LICENSE` |
| process-warning | 5.1.1 | MIT | `node_modules/process-warning/LICENSE` |
| quick-format-unescaped | 4.0.4 | MIT | `node_modules/quick-format-unescaped/LICENSE` |
| react | 19.3.1 | MIT | `node_modules/react/LICENSE` |
| react-dom | 19.3.1 | MIT | `node_modules/react-dom/LICENSE` |
| real-require | 1.0.0 | MIT | `node_modules/real-require/LICENSE.md` |
| require-from-string | 2.0.2 | MIT | `node_modules/require-from-string/license` |
| ret | 0.5.1 | MIT | `node_modules/ret/LICENSE` |
| reusify | 1.1.0 | MIT | `node_modules/reusify/LICENSE` |
| rfdc | 1.4.1 | MIT | `node_modules/rfdc/LICENSE` |
| safe-regex2 | 5.1.2 | MIT | `node_modules/safe-regex2/LICENSE` |
| safe-stable-stringify | 2.5.0 | MIT | `node_modules/safe-stable-stringify/LICENSE` |
| scheduler | 0.28.0 | MIT | `node_modules/scheduler/LICENSE` |
| secure-json-parse | 4.1.1 | BSD-3-Clause | `node_modules/secure-json-parse/LICENSE` |
| semver | 7.8.6 | ISC | `node_modules/semver/LICENSE` |
| set-cookie-parser | 4.1.1 | MIT | `node_modules/set-cookie-parser/LICENSE` |
| sonic-boom | 4.2.1 | MIT | `node_modules/sonic-boom/LICENSE` |
| split2 | 4.2.0 | ISC | `node_modules/split2/LICENSE` |
| thread-stream | 4.2.1 | MIT | `node_modules/thread-stream/LICENSE` |
| toad-cache | 3.7.4 | MIT | `node_modules/toad-cache/LICENSE` |
| tslib | 2.9.1 | 0BSD | `node_modules/tslib/LICENSE.txt` |
| undici | 6.29.2 | MIT | `node_modules/undici/LICENSE` |
