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
    let lastEmotionSignature = "";
    let outputBuffer = "";
    let cleanedOutputText = "";
    let pendingFinalEmotion: Record<string, number> | null = null;

    const setAssistantPhase = (
      phase: "idle" | "reasoning" | "speaking" | "done",
    ) => {
      if (assistantPhase === phase) return;
      assistantPhase = phase;
      sendSSE(controller, encoder, "assistant.phase", { phase });
    };

    const setAssistantEmotion = (emotions: Record<string, number>) => {
      const signature = JSON.stringify(emotions);
      if (lastEmotionSignature === signature) return;
      lastEmotionSignature = signature;
      sendSSE(controller, encoder, "assistant.emotion", {
        emotions,
      });
    };

    const flushOutputBuffer = (isFinal: boolean) => {
      const OPEN_TAG = "<emotion>";
      const CLOSE_TAG = "</emotion>";
      const RETAIN_FOR_PARTIAL = OPEN_TAG.length - 1;

      let continueLoop = true;
      while (continueLoop) {
        const openIdx = outputBuffer.indexOf(OPEN_TAG);
        if (openIdx === -1) {
          if (isFinal) {
            if (outputBuffer.length > 0) {
              cleanedOutputText += outputBuffer;
              sendSSE(controller, encoder, "response.output_text.delta", {
                delta: outputBuffer,
              });
              outputBuffer = "";
            }
          } else {
            const emitLen = Math.max(
              0,
              outputBuffer.length - RETAIN_FOR_PARTIAL,
            );
            if (emitLen > 0) {
              const safeText = outputBuffer.slice(0, emitLen);
              cleanedOutputText += safeText;
              sendSSE(controller, encoder, "response.output_text.delta", {
                delta: safeText,
              });
              outputBuffer = outputBuffer.slice(emitLen);
            }
          }
          continueLoop = false;
          continue;
        }

        if (openIdx > 0) {
          const beforeTag = outputBuffer.slice(0, openIdx);
          cleanedOutputText += beforeTag;
          sendSSE(controller, encoder, "response.output_text.delta", {
            delta: beforeTag,
          });
          outputBuffer = outputBuffer.slice(openIdx);
        }

        const closeIdx = outputBuffer.indexOf(CLOSE_TAG);
        if (closeIdx === -1) {
          continueLoop = false;
          continue;
        }

        const rawJson = outputBuffer.slice(OPEN_TAG.length, closeIdx).trim();
        const parsed = parseEmotionJson(rawJson);
        if (parsed) {
          // Final-only mode: keep latest parsed marker, emit on output_text.done.
          pendingFinalEmotion = parsed;
        }

        outputBuffer = outputBuffer.slice(closeIdx + CLOSE_TAG.length);
        continueLoop = true;
      }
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
            outputBuffer += event.delta ?? "";
            flushOutputBuffer(false);
            break;
          }
          case "response.output_text.done": {
            flushOutputBuffer(true);
            setAssistantEmotion(
              pendingFinalEmotion ?? {
                neutral: 1,
                thinking: 0,
                happy: 0,
                surprised: 0,
                sad: 0,
                angry: 0,
              },
            );
            sendSSE(controller, encoder, event.type, {
              delta: cleanedOutputText,
            });
            break;
          }
          case "response.completed": {
            setAssistantPhase("done");
            sendSSE(controller, encoder, event.type, {
              id: event.response.id,
            });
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

function parseEmotionJson(rawJson: string): Record<string, number> | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object") return null;

    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      out[key] = Math.max(0, Math.min(1, value));
    }

    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}
