import { GetSecretValueCommand, type SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { z } from "zod";

const oracleIdentifier = z.string().regex(/^[A-Za-z][\w.]*$/);

// Boomi's connection to DCA may identify the database by SID or by service name, so the secret
// accepts either one.
const dcaDbConfigSchema = z
  .object({
    host: z.string().regex(/^[\d.A-Za-z-]+$/),
    port: z.coerce.number().int().min(1).max(65_535),
    sid: oracleIdentifier.optional(),
    serviceName: oracleIdentifier.optional(),
    user: z.string().min(1),
    password: z.string().min(1),
  })
  .refine((config) => (config.sid === undefined) !== (config.serviceName === undefined), {
    message: "exactly one of sid or serviceName is required",
    path: ["sid|serviceName"],
  });

export type DcaDbConfig = z.infer<typeof dcaDbConfigSchema>;

export const parseDcaDbConfig = (secretString: string): DcaDbConfig => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(secretString);
  } catch {
    // biome-ignore lint/style/useErrorCause: JSON.parse errors quote the input, which is the secret
    throw new Error("DCA DB secret is not valid JSON");
  }

  const result = dcaDbConfigSchema.safeParse(parsed);
  if (!result.success) {
    const invalidKeys = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`DCA DB secret is missing or has invalid keys: ${invalidKeys}`);
  }
  return result.data;
};

export const fetchDcaDbConfig = async (
  secretsManagerClient: SecretsManagerClient,
  secretId: string,
): Promise<DcaDbConfig> => {
  const response = await secretsManagerClient.send(
    new GetSecretValueCommand({ SecretId: secretId }),
  );
  if (!response.SecretString) {
    throw new Error("DCA DB secret has no string value");
  }
  return parseDcaDbConfig(response.SecretString);
};

export const buildConnectDescriptor = (
  config: Pick<DcaDbConfig, "host" | "port" | "sid" | "serviceName">,
  timeoutSeconds: number,
): string => {
  const connectData = config.sid ? `(SID=${config.sid})` : `(SERVICE_NAME=${config.serviceName})`;
  return [
    `(DESCRIPTION=(CONNECT_TIMEOUT=${timeoutSeconds})(TRANSPORT_CONNECT_TIMEOUT=${timeoutSeconds})(RETRY_COUNT=0)`,
    `(ADDRESS=(PROTOCOL=TCP)(HOST=${config.host})(PORT=${config.port}))`,
    `(CONNECT_DATA=${connectData}))`,
  ].join("");
};
