import { integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { timestamps } from "./helper/columns.helper";

export const usersTable = pgTable("chat", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  messages: integer().notNull(),
  email: varchar({ length: 255 }).notNull().unique(),
  ...timestamps,
});
