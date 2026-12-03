import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import type { IBucket } from "aws-cdk-lib/aws-s3";
import { IamStack, type IamStackProps } from "../lib/iamStack";
import { LambdaStack, type LambdaStackProps } from "../lib/lambdaStack";
import { MonitoringStack } from "../lib/monitoringStack";

describe("LambdaStack", () => {
  let app: App;
  let stack: LambdaStack;
  let template: Template;
  let iamStack: IamStack;
  let monitoringStack: MonitoringStack;
  let originalCognitoIdentityPoolId: string | undefined;

  beforeEach(() => {
    originalCognitoIdentityPoolId = process.env.COGNITO_IDENTITY_POOL_ID;
    process.env.COGNITO_IDENTITY_POOL_ID = "us-east-1:single-pool-id";

    app = new App();
    iamStack = new IamStack(app, "TestIamStack", { stage: "local" } as IamStackProps);
    monitoringStack = new MonitoringStack(app, "TestMonitoringStack", { stage: "local" });
    const defaultProps: LambdaStackProps = {
      stage: "local",
      lambdaRole: iamStack.role,
      messagesBucket: {
        bucketName: "messages-bucket-local",
        grantWrite: () => {},
      } as unknown as IBucket,
      intercomMacrosBucket: {
        bucketName: "intercom-macros-bucket-local",
        grantWrite: () => {},
      } as unknown as IBucket,
      migrationLambdaTopic: monitoringStack.migrationLambdaTopic,
    };

    stack = new LambdaStack(app, "TestLambdaStack", defaultProps);
    template = Template.fromStack(stack);
  });

  afterEach(() => {
    if (originalCognitoIdentityPoolId === undefined) {
      delete process.env.COGNITO_IDENTITY_POOL_ID;
    } else {
      process.env.COGNITO_IDENTITY_POOL_ID = originalCognitoIdentityPoolId;
    }
  });

  test("creates the express Lambda with correct environment variables", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-express"),
        Runtime: "nodejs22.x",
        Environment: {
          Variables: Match.objectLike({
            ADMIN_PASSWORD: Match.anyValue(),
            AWS_CRYPTO_TAX_ID_ENCRYPTED_HASHING_SALT: Match.anyValue(),
            API_BASE_URL: Match.anyValue(),
            USERS_TABLE: "users-table-local",
            BUSINESSES_TABLE: "businesses-table-local",
          }),
        },
      });
    }).not.toThrow();
  });

  test("creates the migrateUsersVersion Lambda with correct environment variables", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-migrateUsersVersion"),
        Runtime: "nodejs22.x",
        Timeout: 240,
        Environment: {
          Variables: Match.objectLike({
            USERS_TABLE: "users-table-local",
            BUSINESSES_TABLE: "businesses-table-local",
            AWS_CRYPTO_TAX_ID_HASHING_KEY: Match.anyValue(),
            AWS_CRYPTO_CONTEXT_TAX_ID_HASHING_PURPOSE: Match.anyValue(),
            AWS_CRYPTO_TAX_ID_ENCRYPTED_HASHING_SALT: Match.anyValue(),
          }),
        },
      });
    }).not.toThrow();
  });

  test("creates the updateExternalStatus Lambda with correct environment variables", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-updateExternalStatus"),
        Runtime: "nodejs22.x",
        Environment: {
          Variables: Match.objectLike({
            USERS_TABLE: "users-table-local",
            BUSINESSES_TABLE: "businesses-table-local",
          }),
        },
      });
    }).not.toThrow();
  });

  test("creates the healthCheck Lambda with correct environment variables", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-healthCheck"),
        Runtime: "nodejs22.x",
        Environment: {
          Variables: Match.objectLike({
            STAGE: "local",
            API_BASE_URL: Match.anyValue(),
          }),
        },
      });
    }).not.toThrow();
  });

  test("creates the updateKillSwitchParameter Lambda with correct environment variables", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp(
          "businessnjgov-api-v2-local-updateKillSwitchParameter",
        ),
        Runtime: "nodejs22.x",
        Environment: {
          Variables: Match.objectLike({
            STAGE: "local",
          }),
        },
      });
    }).not.toThrow();
  });

  test("keeps express on Boomi and creates no employerRates Lambda when DOL rates aren't configured", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-express"),
        Environment: {
          Variables: Match.objectLike({ DOL_EMPLOYER_RATES_FUNCTION_NAME: "" }),
        },
      });
    }).not.toThrow();
    expect(
      Object.values(template.findResources("AWS::Lambda::Function")).filter((resource) =>
        String(resource.Properties?.FunctionName).endsWith("-employerRates"),
      ),
    ).toHaveLength(0);
    template.resourceCountIs("AWS::Lambda::LayerVersion", 0);
  });

  test("keeps express on Boomi and creates no dcaLicenseStatus Lambda when DCA isn't configured", () => {
    expect(() => {
      template.hasResourceProperties("AWS::Lambda::Function", {
        FunctionName: Match.stringLikeRegexp("businessnjgov-api-v2-local-express"),
        Environment: {
          Variables: Match.objectLike({ DCA_LICENSE_STATUS_FUNCTION_NAME: "" }),
        },
      });
    }).not.toThrow();
    expect(
      Object.values(template.findResources("AWS::Lambda::Function")).filter((resource) =>
        String(resource.Properties?.FunctionName).endsWith("-dcaLicenseStatus"),
      ),
    ).toHaveLength(0);
  });
});
