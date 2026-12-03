import { SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { STAGE } from "@functions/config";
import { type DcaDbConfig, fetchDcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";
import { dcaLicenseStatusHandlerFactory } from "@functions/dcaLicenseStatus/dcaLicenseStatusHandler";
import { runOracleQuery } from "@functions/dcaLicenseStatus/runOracleQuery";
import { LogWriter } from "@libs/logWriter";
import oracledb from "oracledb";

// Thick mode works with Oracle versions older than 12.1, which Thin mode rejects (NJS-138). DCA's
// version is unconfirmed, and the Lambda shares the employerRates Instant Client layer anyway.
oracledb.initOracleClient();

const secretsManagerClient = new SecretsManagerClient({});
const secretId = process.env.DCA_LICENSE_STATUS_SECRET_ID;

let dbConfig: DcaDbConfig | undefined;
const getDbConfig = async (): Promise<DcaDbConfig> => {
  if (!secretId) {
    throw new Error("DCA_LICENSE_STATUS_SECRET_ID is not set");
  }
  dbConfig ??= await fetchDcaDbConfig(secretsManagerClient, secretId);
  return dbConfig;
};

export const handler = dcaLicenseStatusHandlerFactory({
  getDbConfig,
  runQuery: runOracleQuery,
  logWriter: LogWriter(`NavigatorWebService/${STAGE}`, "ApiLogs"),
});
