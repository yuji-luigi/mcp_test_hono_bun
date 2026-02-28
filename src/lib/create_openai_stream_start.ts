import { sendMessageToOpenAIStream } from "../services/open_ai/send_message_to_open_ai";

type StreamController = ReadableStreamDefaultController<Uint8Array>;

type OpenAIEvent =
  Awaited<ReturnType<typeof sendMessageToOpenAIStream>> extends AsyncIterable<
    infer T
  >
    ? T
    : never;

export function createOpenAIStreamStartSSE(
  response: Awaited<ReturnType<typeof sendMessageToOpenAIStream>>,
  encoder = new TextEncoder(),
) {
  return async function start(controller: StreamController) {
    const hb = setInterval(() => sendHeartbeat(controller, encoder), 15000);

    try {
      for await (const event of response as AsyncIterable<OpenAIEvent>) {
        switch (event.type) {
          case "response.created": {
            sendSSE(controller, encoder, event.type, {
              id: event.response.id,
            });
            break;
          }

          case "response.output_item.added": {
            // NOTE: started to reasoning
            if (event.item.type === "reasoning") {
              sendSSE(controller, encoder, event.type, {});
            }
            break;
          }
          case "response.reasoning_summary_part.added": {
            sendSSE(controller, encoder, event.type, {
              delta: event.part.text,
            });
            break;
          }
          //NOTE: outputting reasoning in text format
          case "response.reasoning_summary_text.delta": {
            sendSSE(controller, encoder, event.type, {
              delta: event.delta,
            });
            break;
          }
          // NOTE: chunk of reasoning summary text is done
          case "response.reasoning_summary_text.done": {
            sendSSE(controller, encoder, event.type, {});
            break;
          }
          // NOTE: chunk of reasoning summary part is done
          case "response.reasoning_summary_part.done": {
            sendSSE(controller, encoder, event.type, {});
            break;
          }
          case "response.output_item.done": {
            sendSSE(controller, encoder, event.type, {});
            break;
          }

          case "response.output_text.delta": {
            sendSSE(controller, encoder, event.type, {
              delta: event.delta,
            });
            break;
          }
          case "response.output_text.done": {
            sendSSE(controller, encoder, event.type, { delta: event.text });
            break;
          }
          case "response.completed": {
            // sendSSE(controller, encoder, event.type, {
            //   id: event.response.id,
            // });
            controller.close();
            break;
          }
          case "response.failed": {
            const error =
              event.response.error ??
              new Error("OpenAI response failed with no error");
            sendSSE(controller, encoder, event.type, {
              message: error.message,
            });
            controller.error(error);
            break;
          }
          default: {
            // Unknown or unhandled event type
            console.log(event.type);
            console.log(event);
            console.log("\n");
            break;
          }
        }
      }
    } finally {
      clearInterval(hb);
    }
  };
}

function sendSSE(
  controller: StreamController,
  encoder: TextEncoder,
  event: string,
  data: unknown,
) {
  const payload = `event: ${event}\n` + `data: ${JSON.stringify(data)}\n\n`;

  controller.enqueue(encoder.encode(payload));
}

function sendHeartbeat(controller: StreamController, encoder: TextEncoder) {
  controller.enqueue(encoder.encode(`: keep-alive\n\n`));
}
