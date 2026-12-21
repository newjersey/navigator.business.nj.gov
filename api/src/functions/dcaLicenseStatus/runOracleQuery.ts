import { buildConnectDescriptor, type DcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";
import type { LicenseStatusQuery } from "@functions/dcaLicenseStatus/licenseStatusQuery";
import oracledb from "oracledb";

const CONNECT_TIMEOUT_SECONDS = 5;
const CALL_TIMEOUT_MS = 8000;

export const runOracleQuery = async (
  config: DcaDbConfig,
  query: LicenseStatusQuery,
): Promise<ReadonlyArray<Readonly<Record<string, unknown>>>> => {
  const connection = await oracledb.getConnection({
    user: config.user,
    password: config.password,
    connectString: buildConnectDescriptor(config, CONNECT_TIMEOUT_SECONDS),
  });

  try {
    connection.callTimeout = CALL_TIMEOUT_MS;
    const result = await connection.execute<Record<string, unknown>>(query.sql, query.binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });
    return result.rows ?? [];
  } finally {
    await connection.close();
  }
};
