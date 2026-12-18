import {
  buildEmployerRatesProcedureCall,
  mapEmployerRatesOutBinds,
} from "@functions/employerRates/dolEmployerRatesProcedure";
import { generateEmployerRatesRequestData } from "@shared/test";

describe("dolEmployerRatesProcedure", () => {
  describe("buildEmployerRatesProcedureCall", () => {
    it("calls the procedure with named arguments for every input and output", () => {
      const { sql } = buildEmployerRatesProcedureCall(generateEmployerRatesRequestData({}));

      expect(sql).toMatch(/^BEGIN TWES\.PRC_GET_EMP_EXP_RATE\(.*\); END;$/);
      expect(sql).toContain("I_BUSINESS_NAME => :businessName");
      expect(sql).toContain("I_CONTACT_EMAIL => :email");
      expect(sql).toContain("I_FEIN => :ein");
      expect(sql).toContain("I_QTR => :qtr");
      expect(sql).toContain("I_YEAR => :year");
      expect(sql).toContain("RATE1 => :employerUiRate");
      expect(sql).toContain("RATE12 => :TotalFli");
      expect(sql).toContain("TAXABLE_WAGES_W => :taxableWageBaseDiFli");
      expect(sql).toContain("OVC_ERROR_MSG => :error");
    });

    it("binds each request field as an input", () => {
      const request = generateEmployerRatesRequestData({});

      const { inBinds } = buildEmployerRatesProcedureCall(request);

      expect(inBinds).toEqual({
        businessName: request.businessName,
        email: request.email,
        ein: request.ein,
        qtr: request.qtr,
        year: request.year,
      });
    });

    it("declares every output argument of the stored procedure", () => {
      const request = generateEmployerRatesRequestData({});
      const { outBindNames } = buildEmployerRatesProcedureCall(request);

      expect(outBindNames).toHaveLength(17);
      expect(outBindNames).toContain("numberOfBaseWeeks");
      expect(outBindNames).toContain("error");
    });
  });

  describe("mapEmployerRatesOutBinds", () => {
    it("maps output values to the response fields", () => {
      const response = mapEmployerRatesOutBinds({
        employerUiRate: "0.0285",
        TotalUiHcWf: " 0.0425 ",
        numberOfBaseWeeks: "20",
        error: null,
      });

      expect(response.employerUiRate).toEqual("0.0285");
      expect(response.TotalUiHcWf).toEqual("0.0425");
      expect(response.numberOfBaseWeeks).toEqual("20");
      expect(response).not.toHaveProperty("error");
    });

    it("returns empty strings for missing outputs", () => {
      const response = mapEmployerRatesOutBinds({});

      expect(response.workerFliRate).toEqual("");
      expect(response.taxableWageBaseDiFli).toEqual("");
    });

    it("includes the procedure error message when present", () => {
      const response = mapEmployerRatesOutBinds({ error: "No employer account found" });

      expect(response.error).toEqual("No employer account found");
    });
  });
});
