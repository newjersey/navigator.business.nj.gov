import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { DcaLicenseStatusClient } from "@client/DcaLicenseStatusClient";
import type { LogWriterType } from "@libs/logWriter";
import { generateLicenseEntity } from "@test/factories";
import { ReasonPhrases } from "http-status-codes";

const mockSend = jest.fn();

jest.mock("@aws-sdk/client-lambda", () => {
  return {
    LambdaClient: jest.fn().mockImplementation(() => ({
      send: mockSend,
    })),
    InvokeCommand: jest.fn().mockImplementation((params) => params),
  };
});

describe("DcaLicenseStatusClient", () => {
  const logWriter = {
    GetId: jest.fn().mockReturnValue("test-id"),
    LogInfo: jest.fn(),
    LogError: jest.fn(),
  } as unknown as LogWriterType;

  const client = DcaLicenseStatusClient({
    logWriter,
    lambdaClient: new LambdaClient({}),
    functionName: "dca-license-status-function",
  });

  const lambdaReturns = (payload: unknown): void => {
    mockSend.mockResolvedValueOnce({
      StatusCode: 200,
      Payload: Buffer.from(JSON.stringify(payload)),
    });
  };

  const lambdaFails = (): void => {
    mockSend.mockResolvedValueOnce({
      StatusCode: 200,
      FunctionError: "Unhandled",
      Payload: Buffer.from(
        JSON.stringify({ errorMessage: "DcaLicenseStatus - query failed: ORA-01017" }),
      ),
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("search", () => {
    it("invokes the DCA license status Lambda and returns its rows", async () => {
      const entities = [generateLicenseEntity({})];
      lambdaReturns(entities);

      expect(await client.search("some-name", "12345")).toEqual(entities);
      expect(InvokeCommand).toHaveBeenCalledWith({
        FunctionName: "dca-license-status-function",
        InvocationType: "RequestResponse",
        Payload: Buffer.from(
          JSON.stringify({ licenseStatusRequest: { businessName: "some-name", zipCode: "12345" } }),
        ),
      });
    });

    it("throws when the Lambda reports a function error", async () => {
      lambdaFails();

      await expect(client.search("some-name", "12345")).rejects.toThrow(
        "DCA license status lookup failed",
      );
      expect(logWriter.LogError).toHaveBeenCalledWith(expect.stringContaining("ORA-01017"));
    });

    it("does not log the business name", async () => {
      lambdaReturns([]);

      await client.search("secret shop name", "12345");

      const logged = jest.mocked(logWriter.LogInfo).mock.calls.flat().join("\n");
      expect(logged).not.toContain("secret shop name");
    });
  });

  describe("health", () => {
    it("reports success when the Lambda answers", async () => {
      lambdaReturns([]);

      expect(await client.health()).toEqual({ success: true, data: { message: ReasonPhrases.OK } });
    });

    it("reports a bad gateway when the Lambda fails", async () => {
      lambdaFails();

      expect(await client.health()).toEqual({
        success: false,
        error: { message: ReasonPhrases.BAD_GATEWAY, timeout: false },
      });
    });
  });
});
