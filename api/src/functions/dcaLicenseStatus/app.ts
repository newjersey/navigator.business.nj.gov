import { SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { STAGE } from "@functions/config";
import { type DcaDbConfig, fetchDcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";
import {
  buildLicenseStatusQuery,
  mapLicenseStatusRow,
} from "@functions/dcaLicenseStatus/licenseStatusQuery";
import { runOracleQuery } from "@functions/dcaLicenseStatus/runOracleQuery";
import { LogWriter } from "@libs/logWriter";
import type { LicenseEntity } from "@shared/license";
import oracledb from "oracledb";
import { z } from "zod";

oracledb.initOracleClient();

const secretsManagerClient = new SecretsManagerClient({});
const secretId = process.env.DCA_LICENSE_STATUS_SECRET_ID;
const logWriter = LogWriter(`NavigatorWebService/${STAGE}`, "ApiLogs");

// An empty name would become the pattern '%%' and return every license in the zip code.
const licenseStatusEventSchema = z.object({
  licenseStatusRequest: z.object({
    businessName: z.string().trim().min(1),
    zipCode: z.string().regex(/^\d{5}$/),
  }),
});

let dbConfig: DcaDbConfig | undefined;
const getDbConfig = async (): Promise<DcaDbConfig> => {
  if (!secretId) {
    throw new Error("DCA_LICENSE_STATUS_SECRET_ID is not set");
  }
  dbConfig ??= await fetchDcaDbConfig(secretsManagerClient, secretId);
  return dbConfig;
};

const getOracleErrorCode = (error: unknown): string | undefined =>
  error instanceof Error ? error.message.match(/\b(?:ORA|NJS|DPI)-\d+/)?.[0] : undefined;

const describeErrorWithoutMessage = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return `non-Error thrown (${typeof error})`;
  }
  const topFrame = error.stack
    ?.split("\n")
    .find((line) => line.trimStart().startsWith("at "))
    ?.trim();
  return topFrame ? `${error.name} ${topFrame}` : error.name;
};

export const handler = async (event: unknown): Promise<LicenseEntity[]> => {
  const logId = logWriter.GetId();
  const parsedEvent = licenseStatusEventSchema.safeParse(event);
  if (!parsedEvent.success) {
    logWriter.LogError(`DcaLicenseStatus - Id:${logId} - Invalid request event`);
    throw new Error("DcaLicenseStatus - invalid request event");
  }

  let config: DcaDbConfig;
  try {
    config = await getDbConfig();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logWriter.LogError(`DcaLicenseStatus - Id:${logId} - Failed to load DB config: ${message}`);
    throw new Error("DcaLicenseStatus - failed to load DB config", { cause: error });
  }

  const startTime = Date.now();
  let rows: ReadonlyArray<Readonly<Record<string, unknown>>>;
  try {
    rows = await runOracleQuery(
      config,
      buildLicenseStatusQuery(parsedEvent.data.licenseStatusRequest),
    );
  } catch (error: unknown) {
    const errorSummary = getOracleErrorCode(error) ?? describeErrorWithoutMessage(error);
    logWriter.LogError(
      `DcaLicenseStatus - Id:${logId} - Query failed after ${Date.now() - startTime}ms: ${errorSummary}`,
    );
    // biome-ignore lint/style/useErrorCause: we avoid logging errors directly as Oracle errors can echo bind values (business name)
    throw new Error(`DcaLicenseStatus - query failed: ${errorSummary}`);
  }

  logWriter.LogInfo(
    `DcaLicenseStatus - Id:${logId} - Query succeeded in ${Date.now() - startTime}ms. Rows: ${rows.length}`,
  );
  return rows.map((row) => mapLicenseStatusRow(row));
};
