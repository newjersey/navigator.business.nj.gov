import {
  buildLicenseStatusQuery,
  mapLicenseStatusRow,
} from "@functions/dcaLicenseStatus/licenseStatusQuery";

describe("licenseStatusQuery", () => {
  describe("buildLicenseStatusQuery", () => {
    it("queries the Boomi view by uppercased name pattern and 5-digit zip", () => {
      const { sql, binds } = buildLicenseStatusQuery({
        businessName: "cool shop",
        zipCode: "08608",
      });

      expect(sql).toContain("FROM LCPS.V_BUSINESS_INNOVATION");
      expect(sql).toContain(
        String.raw`WHERE UPPER(FULL_NAME) LIKE :businessNamePattern ESCAPE '\'`,
      );
      expect(sql).toContain("AND SUBSTR(ADDR_ZIPCODE, 1, 5) = :zipCode");
      expect(binds).toEqual({ businessNamePattern: "%COOL SHOP%", zipCode: "08608" });
    });

    it("escapes LIKE wildcards in the business name", () => {
      const { binds } = buildLicenseStatusQuery({ businessName: "100% a_b", zipCode: "08608" });

      expect(binds.businessNamePattern).toEqual(String.raw`%100\% A\_B%`);
    });

    it("selects every license entity field, formatting dates the way Boomi did", () => {
      const { sql } = buildLicenseStatusQuery({ businessName: "x", zipCode: "08608" });

      expect(sql).toContain(`ADDRESS_LINE_1 AS "addressLine1"`);
      expect(sql).toContain(`TO_CHAR(APPLICATION_NUMBER) AS "applicationNumber"`);
      expect(sql).toContain(
        `TO_CHAR(EXPIRATION_DATE, 'YYYYMMDD HH24MISS".000"') AS "expirationDate"`,
      );
      expect(sql).toContain(`TO_CHAR(ENTRY_DATE, 'YYYYMMDD HH24MISS".000"') AS "dateThisStatus"`);
    });
  });

  describe("mapLicenseStatusRow", () => {
    it("keeps known fields and drops nulls, like Boomi's JSON", () => {
      const entity = mapLicenseStatusRow({
        fullName: "COOL SHOP LLC",
        licenseStatus: "Active",
        expirationDate: "20250724 000000.000",
        issueDate: null,
        unexpected: "ignored",
      });

      expect(entity).toEqual({
        fullName: "COOL SHOP LLC",
        licenseStatus: "Active",
        expirationDate: "20250724 000000.000",
      });
    });
  });
});
