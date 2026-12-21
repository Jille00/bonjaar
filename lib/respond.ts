export type Problem = "invalid" | "name" | "taken" | "busy" | "crowd" | "group" | "groupName" | "full" | "unavailable";

export const fail = (problem: Problem, status: number) => Response.json({ problem }, { status });

/**
 * Whether another website sent this through the browser of its visitor. That would let it report names
 * or add entries from everyone's own IP address. The iPhone app is no browser and sends neither header.
 */
export function isFromElsewhere(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  return origin !== null && origin.replace(/^https?:\/\//, "") !== request.headers.get("host");
}

const isJson = (request: Request) => /^application\/json\b/i.test(request.headers.get("content-type") ?? "");

/** Turns a database problem into an answer that the site and the app can explain. */
export const guarded =
  (handler: (request: Request) => Promise<Response>) =>
  async (request: Request): Promise<Response> => {
    // Reading the request tells Next.js that this can't be answered ahead of time.
    void request.headers;
    if (request.method !== "GET" && (isFromElsewhere(request) || !isJson(request))) return fail("invalid", 403);
    try {
      return await handler(request);
    } catch (error) {
      console.error("API:", error);
      return fail("unavailable", 503);
    }
  };
