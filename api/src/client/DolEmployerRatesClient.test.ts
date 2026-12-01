import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { DolEmployerRatesClient } from "@client/DolEmployerRatesClient";
import type { LogWriterType } from "@libs/logWriter";
import { generateEmployerRatesRequestData, generateEmployerRatesResponse } from "@shared/test";

const mockSend = jest.fn();

jest.mock("@aws-sdk/client-lambda", () => {
  return {
    LambdaClient: jest.fn().mockImplementation(() => ({
      send: mockSend,
    })),
    InvokeCommand: jest.fn().mockImplementation((params) => params),
  };
});

describe("DolEmployerRatesClient", () => {
  const logWriter = {
    GetId: jest.fn().mockReturnValue("test-id"),
    LogInfo: jest.fn(),
    LogError: jest.fn(),
  } as unknown as LogWriterType;

  const client = DolEmployerRatesClient({
    logWriter,
    lambdaClient: new LambdaClient({}),
    functionName: "employer-rates-function",
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("invokes the employer rates Lambda and returns its response", async () => {
    const request = generateEmployerRatesRequestData({});
    const expectedResponse = generateEmployerRatesResponse({});
    mockSend.mockResolvedValueOnce({
      StatusCode: 200,
      Payload: Buffer.from(JSON.stringify(expectedResponse)),
    });

    const response = await client.getEmployerRates(request);

    expect(response).toEqual(expectedResponse);
    expect(InvokeCommand).toHaveBeenCalledWith({
      FunctionName: "employer-rates-function",
      InvocationType: "RequestResponse",
      Payload: Buffer.from(JSON.stringify({ employerRatesRequest: request })),
    });
  });

  it("throws when the Lambda reports a function error", async () => {
    mockSend.mockResolvedValueOnce({
      StatusCode: 200,
      FunctionError: "Unhandled",
      Payload: Buffer.from(
        JSON.stringify({ errorMessage: "EmployerRates - procedure call failed: ORA-01017" }),
      ),
    });

    await expect(client.getEmployerRates(generateEmployerRatesRequestData({}))).rejects.toThrow(
      "DOL employer rates lookup failed",
    );
    expect(logWriter.LogError).toHaveBeenCalledWith(expect.stringContaining("ORA-01017"));
  });

  it("does not log the request", async () => {
    const request = generateEmployerRatesRequestData({});
    mockSend.mockResolvedValueOnce({
      StatusCode: 200,
      Payload: Buffer.from(JSON.stringify(generateEmployerRatesResponse({}))),
    });

    await client.getEmployerRates(request);

    const logged = jest.mocked(logWriter.LogInfo).mock.calls.flat().join("\n");
    expect(logged).not.toContain(request.ein);
    expect(logged).not.toContain(request.email);
  });
});
