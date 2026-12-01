import { GetSecretValueCommand, type SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { z } from "zod";

const dolDbConfigSchema = z.object({
  host: z.string().regex(/^[\d.A-Za-z-]+$/),
  port: z.coerce.number().int().min(1).max(65_535),
  sid: z.string().regex(/^[A-Za-z]\w*$/),
  user: z.string().min(1),
  password: z.string().min(1),
});

export type DolDbConfig = z.infer<typeof dolDbConfigSchema>;

export const parseDolDbConfig = (secretString: string): DolDbConfig => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(secretString);
  } catch {
    // biome-ignore lint/style/useErrorCause: JSON.parse errors quote the input, which is the secret
    throw new Error("DOL DB secret is not valid JSON");
  }

  const result = dolDbConfigSchema.safeParse(parsed);
  if (!result.success) {
    const invalidKeys = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`DOL DB secret is missing or has invalid keys: ${invalidKeys}`);
  }
  return result.data;
};

export const fetchDolDbConfig = async (
  secretsManagerClient: SecretsManagerClient,
  secretId: string,
): Promise<DolDbConfig> => {
  const response = await secretsManagerClient.send(
    new GetSecretValueCommand({ SecretId: secretId }),
  );
  if (!response.SecretString) {
    throw new Error("DOL DB secret has no string value");
  }
  return parseDolDbConfig(response.SecretString);
};

export const buildConnectDescriptor = (
  config: Pick<DolDbConfig, "host" | "port" | "sid">,
  timeoutSeconds: number,
): string =>
  [
    `(DESCRIPTION=(CONNECT_TIMEOUT=${timeoutSeconds})(TRANSPORT_CONNECT_TIMEOUT=${timeoutSeconds})(RETRY_COUNT=0)`,
    `(ADDRESS=(PROTOCOL=TCP)(HOST=${config.host})(PORT=${config.port}))`,
    `(CONNECT_DATA=(SID=${config.sid})))`,
  ].join("");
