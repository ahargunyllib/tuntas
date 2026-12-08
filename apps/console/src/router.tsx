import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useLoaderData,
} from "@tanstack/react-router";

import { server } from "./server.ts";

const rootRoute = createRootRoute({
  component: () => (
    <main className="page">
      <Outlet />
    </main>
  ),
});

const Home = () => {
  const { serverTime } = useLoaderData({ from: "/" });
  return (
    <>
      <h1 className="title">tuntas</h1>
      <p>
        Connected to the server. Server time:{" "}
        <code className="mono">{serverTime}</code>
      </p>
    </>
  );
};

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  loader: async () => await server.system.ping({ from: "console" }),
  component: Home,
  errorComponent: () => (
    <>
      <h1 className="title">tuntas</h1>
      <p>We couldn't reach the server. Start it, then reload this page.</p>
    </>
  ),
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([homeRoute]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
