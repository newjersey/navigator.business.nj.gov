import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import type { EmployerRatesClient } from "@domain/types";
import type { LogWriterType } from "@libs/logWriter";
import type { EmployerRatesRequest, EmployerRatesResponse } from "@shared/employerRates";

interface LambdaEmployerRatesClientConfig {
  readonly logWriter: LogWriterType;
  readonly functionName: string;
}

export const LambdaEmployerRatesClient = ({
  logWriter,
  functionName,
}: LambdaEmployerRatesClientConfig): EmployerRatesClient => {
  const lambdaClient = new LambdaClient({});

  const getEmployerRates = async (
    employerRatesRequest: EmployerRatesRequest,
  ): Promise<EmployerRatesResponse> => {
    const logId = logWriter.GetId();
    const startTime = Date.now();

    const response = await lambdaClient.send(
      new InvokeCommand({
        FunctionName: functionName,
        InvocationType: "RequestResponse",
        Payload: Buffer.from(JSON.stringify({ employerRatesRequest })),
      }),
    );
    const payloadText = Buffer.from(response.Payload ?? new Uint8Array()).toString();

    if (response.FunctionError) {
      logWriter.LogError(
        `LambdaEmployerRatesClient - Id:${logId} - Lambda error after ${Date.now() - startTime}ms: ${payloadText}`,
      );
      throw new Error("DOL employer rates lookup failed");
    }

    logWriter.LogInfo(
      `LambdaEmployerRatesClient - Id:${logId} - Response received in ${Date.now() - startTime}ms`,
    );
    return JSON.parse(payloadText) as EmployerRatesResponse;
  };

  return { getEmployerRates };
};
