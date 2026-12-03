import { buildConnectDescriptor, parseDcaDbConfig } from "@functions/dcaLicenseStatus/dcaDbConfig";

const validSecret = {
  host: "db.example.test",
  port: "1521",
  sid: "TESTSID",
  user: "api_user",
  password: "not-a-real-password",
};

describe("dcaDbConfig", () => {
  describe("parseDcaDbConfig", () => {
    it("parses a secret with a SID and string port", () => {
      expect(parseDcaDbConfig(JSON.stringify(validSecret))).toEqual({ ...validSecret, port: 1521 });
    });

    it("parses a secret with a service name instead of a SID", () => {
      const { sid: _sid, ...withoutSid } = validSecret;
      const secret = JSON.stringify({ ...withoutSid, serviceName: "test.example" });

      expect(parseDcaDbConfig(secret).serviceName).toEqual("test.example");
    });

    it("rejects a secret with both a SID and a service name", () => {
      const secret = JSON.stringify({ ...validSecret, serviceName: "test.example" });

      expect(() => parseDcaDbConfig(secret)).toThrow(/invalid keys: sid\|serviceName$/);
    });

    it("rejects a secret that is not JSON", () => {
      expect(() => parseDcaDbConfig("not json")).toThrow("DCA DB secret is not valid JSON");
    });

    it("names the invalid keys without echoing their values", () => {
      const secret = JSON.stringify({ ...validSecret, host: "bad host)", password: "" });

      expect(() => parseDcaDbConfig(secret)).toThrow(/invalid keys: host, password$/);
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

    it("builds a service name descriptor", () => {
      expect(
        buildConnectDescriptor({ host: "db.example.test", port: 1521, serviceName: "svc.test" }, 5),
      ).toContain("(CONNECT_DATA=(SERVICE_NAME=svc.test))");
    });
  });
});
