import type { DcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";

const mockFetchDcaDbConfig = jest.fn();
const mockRunOracleQuery = jest.fn();
const mockLogWriter = {
  GetId: jest.fn().mockReturnValue("test-id"),
  LogInfo: jest.fn(),
  LogError: jest.fn(),
};

jest.mock("oracledb", () => ({ __esModule: true, default: { initOracleClient: jest.fn() } }), {
  virtual: true, // This is needed because oracledb is in the Lambda layer, not node_modules
});
jest.mock("@functions/dcaLicenseStatus/runOracleQuery", () => ({
  runOracleQuery: mockRunOracleQuery,
}));
jest.mock("@functions/dcaLicenseStatus/dcaDbConfig", () => ({
  fetchDcaDbConfig: mockFetchDcaDbConfig,
}));
jest.mock("@libs/logWriter", () => ({ LogWriter: () => mockLogWriter }));

const dbConfig: DcaDbConfig = {
  host: "db.example.test",
  port: 1521,
  sid: "TESTSID",
  user: "api_user",
  password: "not-a-real-password",
};

// app.ts reads the secret id and caches the DB config at module load, so each test
// needs a fresh copy of the module to start from a cold Lambda.
interface LoadHandlerOptions {
  readonly secretId?: string;
}

const loadHandler = async (
  { secretId }: LoadHandlerOptions = { secretId: "dca-secret" },
): Promise<typeof import("@functions/dcaLicenseStatus/app").handler> => {
  jest.resetModules();
  if (secretId === undefined) {
    delete process.env.DCA_LICENSE_STATUS_SECRET_ID;
  } else {
    process.env.DCA_LICENSE_STATUS_SECRET_ID = secretId;
  }
  const { handler } = await import("@functions/dcaLicenseStatus/app");
  return handler;
};

describe("dcaLicenseStatus handler", () => {
  const licenseStatusRequest = { businessName: "secret shop name", zipCode: "08608" };

  const loggedMessages = (): string =>
    [...mockLogWriter.LogInfo.mock.calls, ...mockLogWriter.LogError.mock.calls]
      .map(([message]) => message)
      .join("\n");

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchDcaDbConfig.mockResolvedValue(dbConfig);
  });

  it("returns the query rows as license entities", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockResolvedValue([
      { fullName: "SECRET SHOP NAME LLC", licenseStatus: "Active", issueDate: null },
    ]);

    const response = await handler({ licenseStatusRequest });

    expect(response).toEqual([{ fullName: "SECRET SHOP NAME LLC", licenseStatus: "Active" }]);
    expect(mockRunOracleQuery).toHaveBeenCalledWith(
      dbConfig,
      expect.objectContaining({
        binds: { businessNamePattern: "%SECRET SHOP NAME%", zipCode: "08608" },
      }),
    );
  });

  it("returns an empty list when nothing matches", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockResolvedValue([]);

    expect(await handler({ licenseStatusRequest })).toEqual([]);
  });

  it("throws with only the Oracle error code when the query fails", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockRejectedValue(
      new Error("ORA-01017: invalid username/password; logon denied"),
    );

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      "DcaLicenseStatus - query failed: ORA-01017",
    );
  });

  it("reports the error name and location but not the message for non-Oracle errors", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockRejectedValue(
      new TypeError(`unexpected value\n${licenseStatusRequest.businessName}`),
    );

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      /DcaLicenseStatus - query failed: TypeError at /,
    );
    expect(loggedMessages()).toMatch(/Query failed after \d+ms: TypeError at /);
    expect(loggedMessages()).not.toContain(licenseStatusRequest.businessName);
  });

  it("throws when the DB config can't be loaded", async () => {
    const handler = await loadHandler();
    mockFetchDcaDbConfig.mockRejectedValue(new Error("DCA DB secret is not valid JSON"));

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      "DcaLicenseStatus - failed to load DB config",
    );
    expect(loggedMessages()).toContain("DCA DB secret is not valid JSON");
    expect(mockRunOracleQuery).not.toHaveBeenCalled();
  });

  it("throws when the secret id env var is not set", async () => {
    const handler = await loadHandler({});

    await expect(handler({ licenseStatusRequest })).rejects.toThrow(
      "DcaLicenseStatus - failed to load DB config",
    );
    expect(loggedMessages()).toContain("DCA_LICENSE_STATUS_SECRET_ID is not set");
    expect(mockFetchDcaDbConfig).not.toHaveBeenCalled();
  });

  it("fetches the DB config once across warm invocations", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockResolvedValue([]);

    await handler({ licenseStatusRequest });
    await handler({ licenseStatusRequest });

    expect(mockFetchDcaDbConfig).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["an empty business name", { businessName: "  ", zipCode: "08608" }],
    ["a zip code that isn't 5 digits", { businessName: "shop", zipCode: "08608-1234" }],
  ])("rejects %s without calling the database", async (_label, request) => {
    const handler = await loadHandler();

    await expect(handler({ licenseStatusRequest: request })).rejects.toThrow(
      "DcaLicenseStatus - invalid request event",
    );
    expect(mockFetchDcaDbConfig).not.toHaveBeenCalled();
  });

  it("never logs the business name", async () => {
    const handler = await loadHandler();
    mockRunOracleQuery.mockResolvedValue([]);
    await handler({ licenseStatusRequest });
    mockRunOracleQuery.mockRejectedValue(
      new Error(`ORA-01722: bad value ${licenseStatusRequest.businessName}`),
    );
    await expect(handler({ licenseStatusRequest })).rejects.toThrow();

    expect(loggedMessages()).not.toContain(licenseStatusRequest.businessName);
  });
});
