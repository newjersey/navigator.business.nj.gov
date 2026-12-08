import type { DolDbConfig } from "@functions/employerRates/dolDbConfig";
import {
  buildEmployerRatesProcedureCall,
  mapEmployerRatesOutBinds,
  type ProcedureCall,
} from "@functions/employerRates/dolEmployerRatesProcedure";
import type { LogWriterType } from "@libs/logWriter";
import type { EmployerRatesRequest, EmployerRatesResponse } from "@shared/employerRates";
import { z } from "zod";

export interface EmployerRatesEvent {
  readonly employerRatesRequest: EmployerRatesRequest;
}

export type RunProcedure = (
  config: DolDbConfig,
  call: ProcedureCall,
) => Promise<Readonly<Record<string, unknown>>>;

export interface EmployerRatesHandlerDependencies {
  readonly getDbConfig: () => Promise<DolDbConfig>;
  readonly runProcedure: RunProcedure;
  readonly logWriter: LogWriterType;
}

const employerRatesEventSchema: z.ZodType<EmployerRatesEvent> = z.object({
  employerRatesRequest: z.object({
    businessName: z.string(),
    email: z.string(),
    ein: z.string(),
    qtr: z.number().int().min(1).max(4),
    year: z.number().int(),
  }),
});

const getErrorCode = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.match(/\b(?:ORA|NJS|DPI)-\d+/)?.[0] ?? "unknown error";
};

export const employerRatesHandlerFactory = ({
  getDbConfig,
  runProcedure,
  logWriter,
}: EmployerRatesHandlerDependencies) => {
  return async (event: unknown): Promise<EmployerRatesResponse> => {
    const logId = logWriter.GetId();
    const parsedEvent = employerRatesEventSchema.safeParse(event);
    if (!parsedEvent.success) {
      logWriter.LogError(`EmployerRates - Id:${logId} - Invalid request event`);
      throw new Error("EmployerRates - invalid request event");
    }

    const startTime = Date.now();
    let outBinds: Readonly<Record<string, unknown>>;
    try {
      const config = await getDbConfig();
      outBinds = await runProcedure(
        config,
        buildEmployerRatesProcedureCall(parsedEvent.data.employerRatesRequest),
      );
    } catch (error: unknown) {
      const errorCode = getErrorCode(error);
      logWriter.LogError(
        `EmployerRates - Id:${logId} - Procedure call failed after ${Date.now() - startTime}ms: ${errorCode}`,
      );
      // biome-ignore lint/style/useErrorCause: Oracle messages can echo bind values (EIN, email) so we only log the error code
      throw new Error(`EmployerRates - procedure call failed: ${errorCode}`);
    }

    const response = mapEmployerRatesOutBinds(outBinds);
    logWriter.LogInfo(
      `EmployerRates - Id:${logId} - Procedure call succeeded in ${Date.now() - startTime}ms. Returned error message: ${response.error ? "yes" : "no"}`,
    );
    return response;
  };
};
