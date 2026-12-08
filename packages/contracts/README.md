# @tuntas/contracts

The oRPC contract between the server and its clients: procedures with Zod input and output schemas. It is the adapter interface (ADR-003, ADR-004), so it holds no server code.

An internal package: it is not published or versioned. Apps import its TypeScript source, and server-side apps bundle it at build time.
