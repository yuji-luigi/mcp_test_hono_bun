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
    let assistantPhase: "idle" | "reasoning" | "speaking" | "done" = "idle";
    let assistantEmotion: "neutral" | "thinking" | "happy" | "surprised" =
      "neutral";

    const setAssistantPhase = (
      phase: "idle" | "reasoning" | "speaking" | "done",
    ) => {
      if (assistantPhase === phase) return;
      assistantPhase = phase;
      sendSSE(controller, encoder, "assistant.phase", { phase });
    };

    const setAssistantEmotion = (
      emotion: "neutral" | "thinking" | "happy" | "surprised",
      intensity: number,
    ) => {
      if (assistantEmotion === emotion) return;
      assistantEmotion = emotion;
      sendSSE(controller, encoder, "assistant.emotion", {
        emotion,
        intensity,
      });
    };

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
              setAssistantPhase("reasoning");
              setAssistantEmotion("thinking", 0.9);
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
            setAssistantPhase("speaking");
            setAssistantEmotion("neutral", 0.5);
            sendSSE(controller, encoder, event.type, {
              delta: event.delta,
            });
            break;
          }
          case "response.output_text.done": {
            const text = event.text ?? "";
            const emotion =
              text.includes("!") || text.toLowerCase().includes("great")
                ? "happy"
                : "neutral";
            setAssistantEmotion(emotion, emotion === "happy" ? 0.75 : 0.45);
            sendSSE(controller, encoder, event.type, { delta: event.text });
            break;
          }
          case "response.completed": {
            // sendSSE(controller, encoder, event.type, {
            //   id: event.response.id,
            // });
            setAssistantPhase("done");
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
