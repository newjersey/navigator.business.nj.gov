import type { EmployerRatesRequest, EmployerRatesResponse } from "@shared/employerRates";

type ResponseField = keyof EmployerRatesResponse;

const IN_ARGUMENTS: Readonly<Record<keyof EmployerRatesRequest, string>> = {
  businessName: "I_BUSINESS_NAME",
  email: "I_CONTACT_EMAIL",
  ein: "I_FEIN",
  qtr: "I_QTR",
  year: "I_YEAR",
};

const OUT_ARGUMENTS: Readonly<Record<ResponseField, string>> = {
  employerUiRate: "RATE1",
  employerWfRate: "RATE2",
  employerHcRate: "RATE3",
  employerDiRate: "RATE4",
  workerUiRate: "RATE5",
  workerWfRate: "RATE6",
  workerHcRate: "RATE7",
  workerDiRate: "RATE8",
  workerFliRate: "RATE9",
  totalDi: "RATE10",
  TotalUiHcWf: "RATE11",
  TotalFli: "RATE12",
  baseWeekAmt: "BASE_WEEK_AMT",
  numberOfBaseWeeks: "NUMBER_BASE_WEEKS",
  taxableWageBase: "TAXABLE_WAGES",
  taxableWageBaseDiFli: "TAXABLE_WAGES_W",
  error: "OVC_ERROR_MSG",
};

const IN_FIELDS = Object.keys(IN_ARGUMENTS) as (keyof EmployerRatesRequest)[];
const OUT_FIELDS = Object.keys(OUT_ARGUMENTS) as ResponseField[];

export interface ProcedureCall {
  readonly sql: string;
  readonly inBinds: Readonly<Record<string, string | number>>;
  readonly outBindNames: readonly string[];
}

export const buildEmployerRatesProcedureCall = (request: EmployerRatesRequest): ProcedureCall => {
  const namedArguments = [
    ...IN_FIELDS.map((field) => `${IN_ARGUMENTS[field]} => :${field}`),
    ...OUT_FIELDS.map((field) => `${OUT_ARGUMENTS[field]} => :${field}`),
  ];

  return {
    sql: `BEGIN TWES.PRC_GET_EMP_EXP_RATE(${namedArguments.join(", ")}); END;`,
    inBinds: Object.fromEntries(IN_FIELDS.map((field) => [field, request[field]])),
    outBindNames: OUT_FIELDS,
  };
};

const toText = (value: unknown): string => String(value ?? "").trim();

export const mapEmployerRatesOutBinds = (
  outBinds: Readonly<Record<string, unknown>>,
): EmployerRatesResponse => {
  const { error, ...rates } = Object.fromEntries(
    OUT_FIELDS.map((field) => [field, toText(outBinds[field])]),
  ) as Required<EmployerRatesResponse>;

  return error ? { ...rates, error } : rates;
};
