import type { LicenseEntity } from "@shared/license";

export interface LicenseStatusRequest {
  readonly businessName: string;
  readonly zipCode: string;
}

export interface LicenseStatusQuery {
  readonly sql: string;
  readonly binds: Readonly<Record<string, string>>;
}

// Boomi serialized DATE columns as "YYYYMMDD HHmmss.SSS", and the license status processor and
// date helpers parse that format, so the query formats dates the same way.
const BOOMI_DATE_FORMAT = `'YYYYMMDD HH24MISS".000"'`;

type LicenseEntityField = keyof LicenseEntity;

const COLUMNS: Readonly<Record<LicenseEntityField, string>> = {
  fullName: "FULL_NAME",
  addressLine1: "ADDRESS_LINE_1",
  addressCity: "ADDR_CITY",
  addressState: "ADDR_STATE",
  addressCounty: "ADDR_COUNTY",
  addressZipCode: "ADDR_ZIPCODE",
  professionName: "PROFESSION_NAME",
  licenseType: "LICENSE_TYPE",
  applicationNumber: `TO_CHAR(APPLICATION_NUMBER)`,
  licenseNumber: "LICENSE_NUMBER",
  licenseStatus: "LICENSE_STATUS",
  issueDate: `TO_CHAR(ISSUE_DATE, ${BOOMI_DATE_FORMAT})`,
  expirationDate: `TO_CHAR(EXPIRATION_DATE, ${BOOMI_DATE_FORMAT})`,
  checklistItem: "CHECKLIST_ITEM",
  checkoffStatus: "CHECKOFF_STATUS",
  dateThisStatus: `TO_CHAR(ENTRY_DATE, ${BOOMI_DATE_FORMAT})`,
};

const FIELDS = Object.keys(COLUMNS) as LicenseEntityField[];

// Oracle uppercases unquoted aliases, so they're quoted to keep the camelCase field names.
const SELECT_LIST = FIELDS.map((field) => `${COLUMNS[field]} AS "${field}"`).join(", ");

const escapeLikePattern = (value: string): string => value.replaceAll(/[%\\_]/g, String.raw`\$&`);

export const buildLicenseStatusQuery = (request: LicenseStatusRequest): LicenseStatusQuery => ({
  sql:
    `SELECT ${SELECT_LIST} FROM LCPS.V_BUSINESS_INNOVATION` +
    String.raw` WHERE UPPER(FULL_NAME) LIKE :businessNamePattern ESCAPE '\'` +
    " AND SUBSTR(ADDR_ZIPCODE, 1, 5) = :zipCode",
  binds: {
    businessNamePattern: `%${escapeLikePattern(request.businessName.toUpperCase())}%`,
    zipCode: request.zipCode,
  },
});

// Boomi left null columns out of its JSON instead of sending null, and the processor was written
// against that shape.
export const mapLicenseStatusRow = (row: Readonly<Record<string, unknown>>): LicenseEntity =>
  Object.fromEntries(
    FIELDS.filter((field) => row[field] !== null && row[field] !== undefined).map((field) => [
      field,
      String(row[field]),
    ]),
  ) as LicenseEntity;
