// import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Hono } from "hono";
import { sendMessageToOpenAIStream } from "../../services/open_ai/send_message_to_open_ai";

import { createOpenAIStreamStartSSE } from "../../lib/create_openai_stream_start";
import { testInstructions } from "../../services/open_ai/instructions/test_instructions";
// import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

const v1Routes = new Hono();
// const mcp = new McpServer({ name: "my-hono-mcp", version: "1.0.0" });
// const transport = new WebStandardStreamableHTTPServerTransport({
//   sessionIdGenerator: undefined,
// });
// let connectPromise: Promise<void> | null = null;

// mcp.registerTool(
//   "ping",
//   { title: "Ping", description: "Ping the server" },
//   async () => {
//     return { content: [{ type: "text", text: "pong" }] };
//   },
// );

v1Routes.post("/chat/openai", async (c) => {
  try {
    const body = await c.req.json();
    const { content, parent_message_id } = body;
    const response = await sendMessageToOpenAIStream(
      { content, parent_message_id },
      {
        instructions: testInstructions,
      },
    );

    const stream = new ReadableStream({
      start: createOpenAIStreamStartSSE(response),
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        // For nginx (if any): disable buffering (may also need nginx config)
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error: unknown) {
    return c.json(
      { error: (error as any).message },
      (error as any).status || 500,
    );
  }
});

// v1Routes.get("/mcp", async (c) => {
//   try {
//     if (!connectPromise) {
//       connectPromise = mcp.connect(transport);
//     }
//     await connectPromise;
//     return transport.handleRequest(c.req.raw);
//   } catch (error) {
//     return c.json({ error: (error as Error).message }, 500);
//   } finally {
//     connectPromise = null;
//   }
// });

export { v1Routes };
