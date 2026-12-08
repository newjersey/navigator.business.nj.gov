import type { XrayRegistrationStatusLookup } from "@domain/types";
import { getDurationMs } from "@libs/logUtils";
import type { LogWriterType } from "@libs/logWriter";
import type { FacilityDetails } from "@shared/xray";
import { Router } from "express";
import { StatusCodes } from "http-status-codes";

const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === "string" && value.trim() !== "";
};

const isFacilityDetails = (value: unknown): value is FacilityDetails => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { businessName, addressLine1, addressZipCode } = value as Record<string, unknown>;
  return (
    isNonEmptyString(businessName) &&
    isNonEmptyString(addressLine1) &&
    isNonEmptyString(addressZipCode)
  );
};

export const xrayRegistrationRouterFactory = (
  xrayRegistrationLookupClient: XrayRegistrationStatusLookup,
  logger: LogWriterType,
): Router => {
  const router = Router();

  router.post("/xray-registration", async (req, res) => {
    const method = req.method;
    const endpoint = req.originalUrl;
    const requestStart = Date.now();
    const { facilityDetails } = req.body;
    logger.LogInfo(`[START] ${method} ${endpoint}`);

    if (!isFacilityDetails(facilityDetails)) {
      const status = StatusCodes.BAD_REQUEST;
      logger.LogError(
        `${method} ${endpoint} - Missing required facility details, status: ${status}, duration: ${getDurationMs(
          requestStart,
        )}ms`,
      );
      res.status(status).json({ error: "Missing required facility details" });
      return;
    }

    try {
      const registrationStatus = await xrayRegistrationLookupClient.getStatus(
        facilityDetails.businessName,
        facilityDetails.addressLine1,
        facilityDetails.addressZipCode,
      );
      const status = StatusCodes.OK;
      logger.LogInfo(
        `[END] ${method} ${endpoint} - status: ${status}, successfully looked up x-ray registration, duration: ${getDurationMs(
          requestStart,
        )}ms`,
      );
      res.json(registrationStatus);
    } catch (error) {
      const status = StatusCodes.INTERNAL_SERVER_ERROR;
      const message = error instanceof Error ? error.message : String(error);
      logger.LogError(
        `${method} ${endpoint} - Failed to look up x-ray registration: ${message}, status: ${status}, duration: ${getDurationMs(
          requestStart,
        )}ms`,
      );
      res.status(status).json({ error: "Failed to look up x-ray registration" });
    }
  });

  return router;
};
