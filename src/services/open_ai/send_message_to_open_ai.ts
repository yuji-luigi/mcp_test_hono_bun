import OpenAI from "openai";
import { ResponseCreateParams } from "openai/resources/responses/responses";
const client = new OpenAI({
  apiKey: process.env.OPEN_AI_API_KEY,
});
type CreateBody = Parameters<typeof client.responses.create>[0];
type ModelParam = NonNullable<CreateBody["model"]>;
type Options = {
  stream?: boolean;
  stream_options?: ResponseCreateParams.StreamOptions;
  model?: ModelParam;
  instructions?: string;
};

export async function sendMessageToOpenAIStream(
  message: string,
  options: Omit<Options, "stream"> | null = null,
) {
  const { stream_options = undefined, model = "gpt-5-nano-2025-08-07" } =
    options ?? {};

  const response = await client.responses.create({
    model: model,

    input: message,
    instructions: "You are a helpful assistant.",
    stream: true,
    stream_options,
    reasoning: {
      summary: "auto",
    },
  });

  return response;
}
