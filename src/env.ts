import "server-only";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export function getEnv() {
  return createEnv({
    server: {
      DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/u }),
    },
    runtimeEnv: { DATABASE_URL: process.env.DATABASE_URL },
    emptyStringAsUndefined: true,
  });
}
