import { buildConnectDescriptor, type DolDbConfig } from "@functions/employerRates/dolDbConfig";
import type { ProcedureCall } from "@functions/employerRates/dolEmployerRatesProcedure";
import oracledb from "oracledb";

const CONNECT_TIMEOUT_SECONDS = 5;
const CALL_TIMEOUT_MS = 8000;
const OUT_BIND_MAX_SIZE = 4000;

export const runOracleProcedure = async (
  config: DolDbConfig,
  call: ProcedureCall,
): Promise<Readonly<Record<string, unknown>>> => {
  const connection = await oracledb.getConnection({
    user: config.user,
    password: config.password,
    connectString: buildConnectDescriptor(config, CONNECT_TIMEOUT_SECONDS),
  });

  try {
    connection.callTimeout = CALL_TIMEOUT_MS;
    const binds: Record<string, oracledb.BindParameter> = {};
    for (const [name, value] of Object.entries(call.inBinds)) {
      binds[name] = { dir: oracledb.BIND_IN, val: value };
    }
    for (const name of call.outBindNames) {
      binds[name] = { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: OUT_BIND_MAX_SIZE };
    }

    const result = await connection.execute<Record<string, unknown>>(call.sql, binds);
    return result.outBinds ?? {};
  } finally {
    await connection.close();
  }
};
