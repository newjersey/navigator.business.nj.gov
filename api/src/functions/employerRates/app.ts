import { SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { STAGE } from "@functions/config";
import { type DolDbConfig, fetchDolDbConfig } from "@functions/employerRates/dolDbConfig";
import { employerRatesHandlerFactory } from "@functions/employerRates/employerRatesHandler";
import { runOracleProcedure } from "@functions/employerRates/runOracleProcedure";
import { LogWriter } from "@libs/logWriter";
import oracledb from "oracledb";

// Thick mode: DOL's database is too old for node-oracledb Thin mode (NJS-138).
oracledb.initOracleClient();

const secretsManagerClient = new SecretsManagerClient({});
const secretId = process.env.DOL_EMPLOYER_RATES_SECRET_ID;

let dbConfig: DolDbConfig | undefined;
const getDbConfig = async (): Promise<DolDbConfig> => {
  if (!secretId) {
    throw new Error("DOL_EMPLOYER_RATES_SECRET_ID is not set");
  }
  dbConfig ??= await fetchDolDbConfig(secretsManagerClient, secretId);
  return dbConfig;
};

export const handler = employerRatesHandlerFactory({
  getDbConfig,
  runProcedure: runOracleProcedure,
  logWriter: LogWriter(`NavigatorWebService/${STAGE}`, "ApiLogs"),
});
