import { xrayRegistrationRouterFactory } from "@api/xrayRegistrationRouter";
import type {
  FacilityDetails,
  XrayRegistrationStatusResponse,
} from "@businessnjgovnavigator/shared";
import { setupExpress } from "@libs/express";
import { DummyLogWriter } from "@libs/logWriter";
import type { Express } from "express";
import { StatusCodes } from "http-status-codes";
import type { XrayRegistrationStatusLookup } from "src/domain/types";
import request from "supertest";

describe("xrayRegistrationRouter", () => {
  let app: Express;

  let stubXrayRegistrationLookup: jest.Mocked<XrayRegistrationStatusLookup>;

  const facilityDetails: FacilityDetails = {
    businessName: "Some Business LLC",
    addressLine1: "123 Main Street",
    addressLine2: "Apt 1",
    addressZipCode: "12345",
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    stubXrayRegistrationLookup = { getStatus: jest.fn() };
    app = setupExpress(false);
    app.use(xrayRegistrationRouterFactory(stubXrayRegistrationLookup, DummyLogWriter));
    jest.spyOn(DummyLogWriter, "LogInfo").mockImplementation(() => {});
    jest.spyOn(DummyLogWriter, "LogError").mockImplementation(() => {});
  });

  afterAll(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 500);
    });
  });

  it("returns the registration status for the facility without a signed-in user", async () => {
    const registrationStatus: XrayRegistrationStatusResponse = {
      machines: [
        {
          name: "CORAMEX",
          registrationNumber: "12345",
          roomId: "1",
          registrationCategory: "Dentist in Private Practice",
          modelNumber: "MODEL-1",
          serialNumber: "SERIAL-1",
          annualFee: 92,
        },
      ],
      status: "ACTIVE",
      expirationDate: "2027-08-31",
      deactivationDate: undefined,
    };
    stubXrayRegistrationLookup.getStatus.mockResolvedValue(registrationStatus);

    const response = await request(app).post(`/xray-registration`).send({ facilityDetails });

    expect(response.status).toEqual(StatusCodes.OK);
    expect(response.body).toEqual({
      machines: [
        {
          name: "CORAMEX",
          registrationNumber: "12345",
          roomId: "1",
          registrationCategory: "Dentist in Private Practice",
          modelNumber: "MODEL-1",
          serialNumber: "SERIAL-1",
          annualFee: 92,
        },
      ],
      status: "ACTIVE",
      expirationDate: "2027-08-31",
    });
    expect(stubXrayRegistrationLookup.getStatus).toHaveBeenCalledWith(
      "Some Business LLC",
      "123 Main Street",
      "12345",
    );
  });

  it("returns BAD REQUEST without looking up status when required facility details are missing", async () => {
    const response = await request(app)
      .post(`/xray-registration`)
      .send({
        facilityDetails: { businessName: "Some Business LLC", addressLine1: "123 Main Street" },
      });

    expect(response.status).toEqual(StatusCodes.BAD_REQUEST);
    expect(stubXrayRegistrationLookup.getStatus).not.toHaveBeenCalled();
  });

  it("returns INTERNAL SERVER ERROR when the registration status lookup fails", async () => {
    stubXrayRegistrationLookup.getStatus.mockRejectedValue(new Error("DEP unavailable"));

    const response = await request(app).post(`/xray-registration`).send({ facilityDetails });

    expect(response.status).toEqual(StatusCodes.INTERNAL_SERVER_ERROR);
    expect(DummyLogWriter.LogError).toHaveBeenCalledWith(
      expect.stringContaining("DEP unavailable"),
    );
  });
});
