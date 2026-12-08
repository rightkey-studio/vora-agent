import type { LoaderFunctionArgs } from "react-router";
import type { SiteItemDetail } from "../../contracts/site";
import { loadOr404 } from "../lib/api.server";

export { default, headers, meta } from "./item";

export async function loader({ params, request }: LoaderFunctionArgs) {
  const item = await loadOr404<SiteItemDetail>(`/api/site/items/${encodeURIComponent(params.id)}/original`, { signal: request.signal });
  return { item };
}
