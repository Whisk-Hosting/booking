import postgres from "postgres";
import { env } from "./whisk.js";

export const sql = postgres(env("DATABASE_URL"), { prepare: false, max: 5, onnotice: () => {}, connect_timeout: 10 });

export type Sql = postgres.Sql | postgres.TransactionSql;
