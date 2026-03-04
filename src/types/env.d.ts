export {};

declare global {
  namespace Bun {
    interface Env {
      OPEN_AI_API_KEY: string;
      DATABASE_URI: string;
    }
  }
}
