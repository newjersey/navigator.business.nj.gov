export const CONTENT_STAGE = "content";
export const TESTING_STAGE = "testing";
export const STAGING_STAGE = "staging";
export const PROD_STAGE = "prod";
export const DEV_STAGE = "dev";
export const LOCAL_STAGE = "local";
export const LOWER_STAGES = [LOCAL_STAGE, DEV_STAGE, TESTING_STAGE, CONTENT_STAGE];
export const DOCUMENT_S3_BUCKET_NAME = `nj-bfs-user-documents`;
export const BUSINESSES_TABLE = "businesses-table";
export const USERS_TABLE = "users-table";
export const MESSAGES_TABLE = "messages-table";
export const AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY = process.env.AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY || "";
export const LEGACY_AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY =
  process.env.LEGACY_AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY || "";
export const NAVIGATOR_WEBSERVICE = "NavigatorWebService";
export const NAVIGATOR_DB_CLIENT = "NavigatorDBClient";
export const HEALTH_CHECK_SERVICE = "HealthCheckService";
export const ECS_SERVICE_NAME = "bfs-navigator";
export const ECS_CLUSTER_NAME = "bfs_container_cluster";
/** Shared ECS cluster name for every static-site service in an AWS account. */
export const STATIC_SITE_CLUSTER_NAME = "bfs-static-site";
/** STAGE tag value for static-site resources shared by every stage in an AWS account. */
export const STATIC_SITE_SHARED_RESOURCE_TAG = "shared";
/** Base name used for static-site AWS resources that are duplicated per stage. */
export const STATIC_SITE_SERVICE_BASE_NAME = "bfs-static-site";
/** ECS container name used in the static-site task definition and ALB target mapping. */
export const STATIC_SITE_CONTAINER_NAME = "static-site";
/** Port exposed by the static-site Next.js standalone server inside the Fargate task. */
export const STATIC_SITE_CONTAINER_PORT = 3000;
/** Health-check route served by the static site for ALB and container health checks. */
export const STATIC_SITE_HEALTH_CHECK_PATH = "/healthz";
/** Public hostnames that external DNS and WAF configuration map to each internal ALB origin. */
export const STATIC_SITE_HOSTNAMES: Record<string, string> = {
  [DEV_STAGE]: "dev.next.business.nj.gov",
  [TESTING_STAGE]: "testing.next.business.nj.gov",
  [CONTENT_STAGE]: "content.next.business.nj.gov",
  [STAGING_STAGE]: "staging.next.business.nj.gov",
  [PROD_STAGE]: "business.nj.gov",
};
/**
 * Hostnames under *.business.nj.gov that will replace the non-prod *.next.business.nj.gov
 * hostnames. Until cutover, the ALB listener serves both sets from a single certificate.
 */
export const STATIC_SITE_UPCOMING_HOSTNAMES: Record<string, string> = {
  [DEV_STAGE]: "dev.business.nj.gov",
  [TESTING_STAGE]: "testing.business.nj.gov",
  [CONTENT_STAGE]: "content.business.nj.gov",
  [STAGING_STAGE]: "staging.business.nj.gov",
};
/** ACM certificate IDs covering the static-site hostnames in each AWS account. */
export const STATIC_SITE_CERTIFICATE_IDS_BY_STAGE: Record<string, string> = {
  [DEV_STAGE]: "59d3fa79-9ee2-4498-856e-e1bbbe021e6a",
  [TESTING_STAGE]: "59d3fa79-9ee2-4498-856e-e1bbbe021e6a",
  [CONTENT_STAGE]: "59d3fa79-9ee2-4498-856e-e1bbbe021e6a",
  [STAGING_STAGE]: "e25a9a20-422f-4d6f-8d9b-8ea9a17b13a6",
  [PROD_STAGE]: "360cd9b3-13b8-41ce-a7f9-2a3131c7269b",
};
/** API domain names by environment. */
export const API_CUSTOM_DOMAIN_NAMES_BY_STAGE: Readonly<Record<string, string>> = {
  [DEV_STAGE]: "dev.api.account.business.nj.gov",
  [CONTENT_STAGE]: "content.api.account.business.nj.gov",
  [TESTING_STAGE]: "testing.api.account.business.nj.gov",
  [STAGING_STAGE]: "staging.api.account.business.nj.gov",
  [PROD_STAGE]: "api.account.business.nj.gov",
};
/**
 * api.{stage}.account.business.nj.gov domains served alongside the existing
 * {stage}.api.account.business.nj.gov domains until those are retired. They share the stage's
 * API_GATEWAY_CERT_ARN certificate, which must cover both names. Prod keeps
 * api.account.business.nj.gov.
 */
export const API_UPCOMING_CUSTOM_DOMAIN_NAMES_BY_STAGE: Record<string, string> = {
  [DEV_STAGE]: "api.dev.account.business.nj.gov",
  [CONTENT_STAGE]: "api.content.account.business.nj.gov",
  [TESTING_STAGE]: "api.testing.account.business.nj.gov",
  [STAGING_STAGE]: "api.staging.account.business.nj.gov",
};
export const HEALTH_CHECK_ENDPOINTS: Record<string, string> = {
  self: "self",
  elevator: "dynamics/elevator",
  fireSafety: "dynamics/fire-safety",
  housing: "dynamics/housing",
  rgbDynamicsLicenseStatus: "rgbDynamics/license-status",
  webserviceLicenseStatus: "webservice/license-status",
  webserviceFormation: "webservice/formation",
  taxClearance: "tax-clearance",
  xrayRegistration: "xray-registration",
  taxFilingClient: "tax-filing-client",
};
export const COGNITO_USERPOOL_NAME = "businessnjgov-navigator-userpool";
export const COGNITO_DOMAIN_NAME = "businessnjgov-navigator";
export const COGNITO_USERPOOL_CLIENT_NAME = "businessnjgov-navigator_app_client";
export const COGNITO_USERPOOL_WEBCLIENT_NAME = "businessnjgov-navigator-clientWeb";

// Environments whose user pool federates with ProfileNJ. Custom attributes can't
// be removed from a pool, so a stage stays on this list once deployed.
export const PROFILE_NJ_STAGES: readonly string[] = [DEV_STAGE];
export const PROFILE_NJ_PROVIDER_NAME = "ProfileNJ";
export const PROFILE_NJ_RESIDENT_ID_ATTRIBUTE_NAME = "profileNJResidentId";
export const PROFILE_NJ_RESIDENT_ID_CLAIM = "https://login.nj.gov/claims/resident_id";
