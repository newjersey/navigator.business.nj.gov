import { buildConnectDescriptor, parseDolDbConfig } from "@functions/employerRates/dolDbConfig";

const validSecret = {
  host: "db.example.test",
  port: "1521",
  sid: "TESTSID",
  user: "api_user",
  password: "not-a-real-password",
};

describe("dolDbConfig", () => {
  describe("parseDolDbConfig", () => {
    it("parses a secret with string port", () => {
      expect(parseDolDbConfig(JSON.stringify(validSecret))).toEqual({ ...validSecret, port: 1521 });
    });

    it("rejects a secret that is not JSON", () => {
      expect(() => parseDolDbConfig("not json")).toThrow("DOL DB secret is not valid JSON");
    });

    it("names the invalid keys without echoing their values", () => {
      const secret = JSON.stringify({ ...validSecret, host: "bad host)", password: "" });

      expect(() => parseDolDbConfig(secret)).toThrow(/invalid keys: host, password$/);
    });
  });

  describe("buildConnectDescriptor", () => {
    it("builds a SID descriptor with fail-fast timeouts", () => {
      expect(
        buildConnectDescriptor({ host: "db.example.test", port: 1521, sid: "TESTSID" }, 5),
      ).toEqual(
        "(DESCRIPTION=(CONNECT_TIMEOUT=5)(TRANSPORT_CONNECT_TIMEOUT=5)(RETRY_COUNT=0)" +
          "(ADDRESS=(PROTOCOL=TCP)(HOST=db.example.test)(PORT=1521))" +
          "(CONNECT_DATA=(SID=TESTSID)))",
      );
    });
  });
});
