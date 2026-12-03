import { InvokeCommand, type LambdaClient } from "@aws-sdk/client-lambda";
import type { HealthCheckMethod, LicenseStatusClient } from "@domain/types";
import type { LogWriterType } from "@libs/logWriter";
import type { LicenseEntity } from "@shared/license";
import { ReasonPhrases } from "http-status-codes";

interface DcaLicenseStatusClientConfig {
  readonly logWriter: LogWriterType;
  readonly lambdaClient: LambdaClient;
  readonly functionName: string;
}

const HEALTH_CHECK_REQUEST = { businessName: "Innovation Test Business", zipCode: "12345" };

export const DcaLicenseStatusClient = ({
  logWriter,
  lambdaClient,
  functionName,
}: DcaLicenseStatusClientConfig): LicenseStatusClient => {
  const invoke = async (businessName: string, zipCode: string): Promise<LicenseEntity[]> => {
    const logId = logWriter.GetId();
    const startTime = Date.now();

    const response = await lambdaClient.send(
      new InvokeCommand({
        FunctionName: functionName,
        InvocationType: "RequestResponse",
        Payload: Buffer.from(JSON.stringify({ licenseStatusRequest: { businessName, zipCode } })),
      }),
    );
    const payloadText = Buffer.from(response.Payload ?? new Uint8Array()).toString();

    if (response.FunctionError) {
      logWriter.LogError(
        `DcaLicenseStatusClient - Id:${logId} - Lambda error after ${Date.now() - startTime}ms: ${payloadText}`,
      );
      throw new Error("DCA license status lookup failed");
    }

    const entities = JSON.parse(payloadText) as LicenseEntity[];
    logWriter.LogInfo(
      `DcaLicenseStatusClient - Id:${logId} - ${entities.length} rows received in ${Date.now() - startTime}ms`,
    );
    return entities;
  };

  const search = (name: string, zipCode: string): Promise<LicenseEntity[]> => invoke(name, zipCode);

  const health: HealthCheckMethod = async () => {
    try {
      await invoke(HEALTH_CHECK_REQUEST.businessName, HEALTH_CHECK_REQUEST.zipCode);
      return { success: true, data: { message: ReasonPhrases.OK } };
    } catch (error: unknown) {
      logWriter.LogError("DcaLicenseStatusClient - Health check failed", error);
      return { success: false, error: { message: ReasonPhrases.BAD_GATEWAY, timeout: false } };
    }
  };

  return { search, health };
};
