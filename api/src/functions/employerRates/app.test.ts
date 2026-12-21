import type { DolDbConfig } from "@functions/employerRates/dolDbConfig";
import { generateEmployerRatesRequestData } from "@shared/test";

const mockFetchDolDbConfig = jest.fn();
const mockRunOracleProcedure = jest.fn();
const mockLogWriter = {
  GetId: jest.fn().mockReturnValue("test-id"),
  LogInfo: jest.fn(),
  LogError: jest.fn(),
};

jest.mock("oracledb", () => ({ __esModule: true, default: { initOracleClient: jest.fn() } }), {
  virtual: true, // This is needed because oracledb is in the Lambda layer, not node_modules
});
jest.mock("@functions/employerRates/runOracleProcedure", () => ({
  runOracleProcedure: mockRunOracleProcedure,
}));
jest.mock("@functions/employerRates/dolDbConfig", () => ({
  fetchDolDbConfig: mockFetchDolDbConfig,
}));
jest.mock("@libs/logWriter", () => ({ LogWriter: () => mockLogWriter }));

const dbConfig: DolDbConfig = {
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
  { secretId }: LoadHandlerOptions = { secretId: "dol-secret" },
): Promise<typeof import("@functions/employerRates/app").handler> => {
  jest.resetModules();
  if (secretId === undefined) {
    delete process.env.DOL_EMPLOYER_RATES_SECRET_ID;
  } else {
    process.env.DOL_EMPLOYER_RATES_SECRET_ID = secretId;
  }
  const { handler } = await import("@functions/employerRates/app");
  return handler;
};

describe("employerRates handler", () => {
  const employerRatesRequest = generateEmployerRatesRequestData({ qtr: 3, year: 2022 });

  const loggedMessages = (): string =>
    [...mockLogWriter.LogInfo.mock.calls, ...mockLogWriter.LogError.mock.calls]
      .map(([message]) => message)
      .join("\n");

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchDolDbConfig.mockResolvedValue(dbConfig);
  });

  it("returns the mapped procedure outputs", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockResolvedValue({
      employerUiRate: "0.0285",
      baseWeekAmt: "303",
      error: null,
    });

    const response = await handler({ employerRatesRequest });

    expect(response.employerUiRate).toEqual("0.0285");
    expect(response.baseWeekAmt).toEqual("303");
    expect(response.error).toBeUndefined();
    expect(mockRunOracleProcedure).toHaveBeenCalledWith(
      dbConfig,
      expect.objectContaining({
        inBinds: expect.objectContaining({ ein: employerRatesRequest.ein, qtr: 3 }),
      }),
    );
  });

  it("returns the procedure error message rather than throwing", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockResolvedValue({ error: "No employer account found" });

    const response = await handler({ employerRatesRequest });

    expect(response.error).toEqual("No employer account found");
  });

  it("throws with only the Oracle error code when the call fails", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockRejectedValue(
      new Error("ORA-01017: invalid username/password; logon denied"),
    );

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      "EmployerRates - procedure call failed: ORA-01017",
    );
  });

  it("reports the error name and location but not the message for non-Oracle errors", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockRejectedValue(
      new TypeError(`unexpected value\n${employerRatesRequest.ein}`),
    );

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      /EmployerRates - procedure call failed: TypeError at /,
    );
    expect(loggedMessages()).toMatch(/Procedure call failed after \d+ms: TypeError at /);
    expect(loggedMessages()).not.toContain(employerRatesRequest.ein);
  });

  it("throws when the DB config can't be loaded", async () => {
    const handler = await loadHandler();
    mockFetchDolDbConfig.mockRejectedValue(new Error("DOL DB secret is not valid JSON"));

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      "EmployerRates - failed to load DB config",
    );
    expect(loggedMessages()).toContain("DOL DB secret is not valid JSON");
    expect(mockRunOracleProcedure).not.toHaveBeenCalled();
  });

  it("throws when the secret id env var is not set", async () => {
    const handler = await loadHandler({});

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      "EmployerRates - failed to load DB config",
    );
    expect(loggedMessages()).toContain("DOL_EMPLOYER_RATES_SECRET_ID is not set");
    expect(mockFetchDolDbConfig).not.toHaveBeenCalled();
  });

  it("fetches the DB config once across warm invocations", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockResolvedValue({});

    await handler({ employerRatesRequest });
    await handler({ employerRatesRequest });

    expect(mockFetchDolDbConfig).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid event without calling the database", async () => {
    const handler = await loadHandler();

    await expect(
      handler({ employerRatesRequest: { ...employerRatesRequest, qtr: 5 } }),
    ).rejects.toThrow("EmployerRates - invalid request event");
    expect(mockFetchDolDbConfig).not.toHaveBeenCalled();
  });

  it("never logs the EIN, email, or business name", async () => {
    const handler = await loadHandler();
    mockRunOracleProcedure.mockResolvedValue({});
    await handler({ employerRatesRequest });
    mockRunOracleProcedure.mockRejectedValue(
      new Error(`ORA-01400: bad value ${employerRatesRequest.ein}`),
    );
    await expect(handler({ employerRatesRequest })).rejects.toThrow();

    const logs = loggedMessages();
    expect(logs).not.toContain(employerRatesRequest.ein);
    expect(logs).not.toContain(employerRatesRequest.email);
    expect(logs).not.toContain(employerRatesRequest.businessName);
  });
});
