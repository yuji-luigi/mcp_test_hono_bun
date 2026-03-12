import OpenAI from "openai";
import { ResponseCreateParams } from "openai/resources/responses/responses";
import { testInstructions } from "./instructions/test_instructions";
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
  {
    content,
    parent_message_id,
  }: { content: string; parent_message_id?: string },
  options: Omit<Options, "stream"> | null = null,
) {
  const {
    stream_options = undefined,
    model = "gpt-5-nano-2025-08-07",
    instructions = testInstructions,
  } = options ?? {};

  const response = await client.responses.create({
    model: model,
    input: content,
    previous_response_id: parent_message_id,
    instructions,
    stream: true,
    stream_options,
    reasoning: {
      summary: "auto",
    },
  });

  return response;
}
