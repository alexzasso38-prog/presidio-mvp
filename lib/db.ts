import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const state = globalThis as typeof globalThis & { presidio?: PrismaClient };
export const db = state.presidio ??= new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
