export type Problem = "invalid" | "name" | "taken" | "busy" | "crowd" | "group" | "groupName" | "full" | "unavailable";

export const fail = (problem: Problem, status: number) => Response.json({ problem }, { status });

/** Turns a database problem into an answer that the site and the app can explain. */
export const guarded =
  (handler: (request: Request) => Promise<Response>) =>
  async (request: Request): Promise<Response> => {
    // Reading the request tells Next.js that this can't be answered ahead of time.
    void request.headers;
    try {
      return await handler(request);
    } catch (error) {
      console.error("API:", error);
      return fail("unavailable", 503);
    }
  };
