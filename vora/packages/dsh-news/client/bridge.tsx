import { createContext, useContext } from "react";
export const NewsPortal = createContext<HTMLElement | null>(null);
export const useNewsPortal = () => useContext(NewsPortal);
type Call = (
  method: string,
  payload?: unknown,
  signal?: AbortSignal,
) => Promise<any>;
let connection: Call | null = null;
export function connect(call: Call) {
  connection = call;
  return () => {
    if (connection === call) connection = null;
  };
}
export function rpc(
  method: string,
  payload: unknown = {},
  signal?: AbortSignal,
) {
  if (!connection) throw Error("资讯连接未就绪");
  return connection(method, payload, signal);
}
export async function siteFetch(
  path: string,
  init: { signal?: AbortSignal } = {},
) {
  try {
    return new Response(
      JSON.stringify(await rpc("site/get", { path }, init.signal)),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  } catch (error) {
    if (init.signal?.aborted) throw error;
    return new Response(
      JSON.stringify({
        detail: error instanceof Error ? error.message : String(error),
      }),
      { status: 400 },
    );
  }
}
