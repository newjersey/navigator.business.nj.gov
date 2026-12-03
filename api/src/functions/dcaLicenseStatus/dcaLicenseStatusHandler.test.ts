import type { DcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";
import { dcaLicenseStatusHandlerFactory } from "@functions/dcaLicenseStatus/dcaLicenseStatusHandler";
import type { LogWriterType } from "@libs/logWriter";

const dbConfig: DcaDbConfig = {
  host: "db.example.test",
  port: 1521,
  sid: "TESTSID",
  user: "api_user",
  password: "not-a-real-password",
};

describe("dcaLicenseStatusHandler", () => {
  const logWriter = {
    GetId: jest.fn().mockReturnValue("test-id"),
    LogInfo: jest.fn(),
    LogError: jest.fn(),
  } as unknown as LogWriterType;
  const getDbConfig = jest.fn();
  const runQuery = jest.fn();
  const handler = dcaLicenseStatusHandlerFactory({ getDbConfig, runQuery, logWriter });

  const licenseStatusRequest = { businessName: "secret shop name", zipCode: "08608" };

  const loggedMessages = (): string =>
    [...jest.mocked(logWriter.LogInfo).mock.calls, ...jest.mocked(logWriter.LogError).mock.calls]
      .map(([message]) => message)
      .join("\n");

  beforeEach(() => {
    jest.clearAllMocks();
    getDbConfig.mockResolvedValue(dbConfig);
  });

  it("returns the query rows as license entities", async () => {
    runQuery.mockResolvedValue([
      { fullName: "SECRET SHOP NAME LLC", licenseStatus: "Active", issueDate: null },
    ]);

    const response = await handler({ licenseStatusRequest });

    expect(response).toEqual([{ fullName: "SECRET SHOP NAME LLC", licenseStatus: "Active" }]);
    expect(runQuery).toHaveBeenCalledWith(
      dbConfig,
      expect.objectContaining({
        binds: { businessNamePattern: "%SECRET SHOP NAME%", zipCode: "08608" },
      }),
    );
  });

  it("returns an empty list when nothing matches", async () => {
    runQuery.mockResolvedValue([]);

    expect(await handler({ licenseStatusRequest })).toEqual([]);
  });

  it("throws with only the Oracle error code when the query fails", async () => {
    runQuery.mockRejectedValue(new Error("ORA-01017: invalid username/password; logon denied"));

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      "DcaLicenseStatus - query failed: ORA-01017",
    );
  });

  it("throws when the DB config can't be loaded", async () => {
    getDbConfig.mockRejectedValue(new Error("DCA DB secret is not valid JSON"));

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      "DcaLicenseStatus - query failed",
    );
    expect(runQuery).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty business name", { businessName: "  ", zipCode: "08608" }],
    ["a zip code that isn't 5 digits", { businessName: "shop", zipCode: "08608-1234" }],
  ])("rejects %s without calling the database", async (_label, request) => {
    await expect(handler({ licenseStatusRequest: request })).rejects.toThrow(
      "DcaLicenseStatus - invalid request event",
    );
    expect(getDbConfig).not.toHaveBeenCalled();
  });

  it("never logs the business name", async () => {
    runQuery.mockResolvedValue([]);
    await handler({ licenseStatusRequest });
    runQuery.mockRejectedValue(
      new Error(`ORA-01722: bad value ${licenseStatusRequest.businessName}`),
    );
    await expect(handler({ licenseStatusRequest })).rejects.toThrow();

    expect(loggedMessages()).not.toContain(licenseStatusRequest.businessName);
  });
});
