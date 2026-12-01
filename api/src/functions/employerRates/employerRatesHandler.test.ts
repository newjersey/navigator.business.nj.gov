import type { DolDbConfig } from "@functions/employerRates/dolDbConfig";
import { employerRatesHandlerFactory } from "@functions/employerRates/employerRatesHandler";
import type { LogWriterType } from "@libs/logWriter";
import { generateEmployerRatesRequestData } from "@shared/test";

const dbConfig: DolDbConfig = {
  host: "db.example.test",
  port: 1521,
  sid: "TESTSID",
  user: "api_user",
  password: "not-a-real-password",
};

describe("employerRatesHandler", () => {
  const logWriter = {
    GetId: jest.fn().mockReturnValue("test-id"),
    LogInfo: jest.fn(),
    LogError: jest.fn(),
  } as unknown as LogWriterType;
  const getDbConfig = jest.fn();
  const runProcedure = jest.fn();
  const handler = employerRatesHandlerFactory({ getDbConfig, runProcedure, logWriter });

  const employerRatesRequest = generateEmployerRatesRequestData({ qtr: 3, year: 2022 });

  const loggedMessages = (): string =>
    [...jest.mocked(logWriter.LogInfo).mock.calls, ...jest.mocked(logWriter.LogError).mock.calls]
      .map(([message]) => message)
      .join("\n");

  beforeEach(() => {
    jest.clearAllMocks();
    getDbConfig.mockResolvedValue(dbConfig);
  });

  it("returns the mapped procedure outputs", async () => {
    runProcedure.mockResolvedValue({ employerUiRate: "0.0285", baseWeekAmt: "303", error: null });

    const response = await handler({ employerRatesRequest });

    expect(response.employerUiRate).toEqual("0.0285");
    expect(response.baseWeekAmt).toEqual("303");
    expect(response.error).toBeUndefined();
    expect(runProcedure).toHaveBeenCalledWith(
      dbConfig,
      expect.objectContaining({
        inBinds: expect.objectContaining({ ein: employerRatesRequest.ein, qtr: 3 }),
      }),
    );
  });

  it("returns the procedure error message rather than throwing", async () => {
    runProcedure.mockResolvedValue({ error: "No employer account found" });

    const response = await handler({ employerRatesRequest });

    expect(response.error).toEqual("No employer account found");
  });

  it("throws with only the Oracle error code when the call fails", async () => {
    runProcedure.mockRejectedValue(new Error("ORA-01017: invalid username/password; logon denied"));

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      "EmployerRates - procedure call failed: ORA-01017",
    );
  });

  it("throws when the DB config can't be loaded", async () => {
    getDbConfig.mockRejectedValue(new Error("DOL DB secret is not valid JSON"));

    await expect(handler({ employerRatesRequest })).rejects.toThrow(
      "EmployerRates - procedure call failed",
    );
    expect(runProcedure).not.toHaveBeenCalled();
  });

  it("rejects an invalid event without calling the database", async () => {
    await expect(
      handler({ employerRatesRequest: { ...employerRatesRequest, qtr: 5 } }),
    ).rejects.toThrow("EmployerRates - invalid request event");
    expect(getDbConfig).not.toHaveBeenCalled();
  });

  it("never logs the EIN, email, or business name", async () => {
    runProcedure.mockResolvedValue({});
    await handler({ employerRatesRequest });
    runProcedure.mockRejectedValue(new Error(`ORA-01400: bad value ${employerRatesRequest.ein}`));
    await expect(handler({ employerRatesRequest })).rejects.toThrow();

    const logs = loggedMessages();
    expect(logs).not.toContain(employerRatesRequest.ein);
    expect(logs).not.toContain(employerRatesRequest.email);
    expect(logs).not.toContain(employerRatesRequest.businessName);
  });
});
