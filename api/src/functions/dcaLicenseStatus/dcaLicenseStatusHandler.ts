import type { DcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";
import {
  buildLicenseStatusQuery,
  type LicenseStatusQuery,
  type LicenseStatusRequest,
  mapLicenseStatusRow,
} from "@functions/dcaLicenseStatus/licenseStatusQuery";
import type { LogWriterType } from "@libs/logWriter";
import type { LicenseEntity } from "@shared/license";
import { z } from "zod";

export interface DcaLicenseStatusEvent {
  readonly licenseStatusRequest: LicenseStatusRequest;
}

export type RunQuery = (
  config: DcaDbConfig,
  query: LicenseStatusQuery,
) => Promise<ReadonlyArray<Readonly<Record<string, unknown>>>>;

export interface DcaLicenseStatusHandlerDependencies {
  readonly getDbConfig: () => Promise<DcaDbConfig>;
  readonly runQuery: RunQuery;
  readonly logWriter: LogWriterType;
}

// An empty name would become the pattern '%%' and return every license in the zip code.
const dcaLicenseStatusEventSchema: z.ZodType<DcaLicenseStatusEvent> = z.object({
  licenseStatusRequest: z.object({
    businessName: z.string().trim().min(1),
    zipCode: z.string().regex(/^\d{5}$/),
  }),
});

const getErrorCode = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/\b(?:ORA|NJS|DPI)-\d+/)?.[0] ?? "unknown error";
};

export const dcaLicenseStatusHandlerFactory = ({
  getDbConfig,
  runQuery,
  logWriter,
}: DcaLicenseStatusHandlerDependencies) => {
  return async (event: unknown): Promise<LicenseEntity[]> => {
    const logId = logWriter.GetId();
    const parsedEvent = dcaLicenseStatusEventSchema.safeParse(event);
    if (!parsedEvent.success) {
      logWriter.LogError(`DcaLicenseStatus - Id:${logId} - Invalid request event`);
      throw new Error("DcaLicenseStatus - invalid request event");
    }

    const startTime = Date.now();
    let rows: ReadonlyArray<Readonly<Record<string, unknown>>>;
    try {
      const config = await getDbConfig();
      rows = await runQuery(config, buildLicenseStatusQuery(parsedEvent.data.licenseStatusRequest));
    } catch (error: unknown) {
      const errorCode = getErrorCode(error);
      logWriter.LogError(
        `DcaLicenseStatus - Id:${logId} - Query failed after ${Date.now() - startTime}ms: ${errorCode}`,
      );
      // biome-ignore lint/style/useErrorCause: only keeping the code because Oracle messages can echo bind values (business name)
      throw new Error(`DcaLicenseStatus - query failed: ${errorCode}`);
    }

    logWriter.LogInfo(
      `DcaLicenseStatus - Id:${logId} - Query succeeded in ${Date.now() - startTime}ms. Rows: ${rows.length}`,
    );
    return rows.map((row) => mapLicenseStatusRow(row));
  };
};
