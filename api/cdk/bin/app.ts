import * as cdk from "aws-cdk-lib";
import * as dotenv from "dotenv";
import { ApiPrivateEndpointStack } from "../lib/apiPrivateEndpointStack";
import { ApiStack } from "../lib/apiStack";
import { BackupStack } from "../lib/backupStack";
import { CognitoStack } from "../lib/cognitoStack";
import {
  BUSINESSES_TABLE,
  CONTENT_STAGE,
  DEV_STAGE,
  LOCAL_STAGE,
  MESSAGES_TABLE,
  PROD_STAGE,
  STAGING_STAGE,
  TESTING_STAGE,
  USERS_TABLE,
} from "../lib/constants";
import { DataStack } from "../lib/dataStack";
import { EncryptionStack } from "../lib/encryptionStack";
import { IamStack } from "../lib/iamStack";
import { LambdaStack } from "../lib/lambdaStack";
import { MonitoringStack } from "../lib/monitoringStack";
import { PrivateApiStack } from "../lib/privateApiStack";
import { requireEnvVar } from "../lib/stackUtils";
import { StaticSiteClusterStack } from "../lib/staticSiteClusterStack";
import { StaticSiteRepositoryStack } from "../lib/staticSiteRepositoryStack";
import { StaticSiteServiceStack } from "../lib/staticSiteServiceStack";
import { StorageStack } from "../lib/storageStack";

dotenv.config({ path: "../.env" });

const app = new cdk.App();
const region = "us-east-1";
const stage = process.env.STAGE || "local";
const account_id = process.env.AWS_ACCOUNT_ID;
const shouldCreateStaticSiteServiceStack = stage !== LOCAL_STAGE;
const isStaticSiteDeploy = process.env.STATIC_SITE_INFRA_ONLY === "true";
const isMyAccountDeploy = !isStaticSiteDeploy;

const env = {
  account: account_id,
  region: region,
};

const staticSiteClusterStack = new StaticSiteClusterStack(app, "StaticSiteClusterStack", {
  env,
});

const staticSiteRepositoryStack = new StaticSiteRepositoryStack(app, "StaticSiteRepositoryStack", {
  env,
});

if (shouldCreateStaticSiteServiceStack) {
  const staticSiteServiceStack = new StaticSiteServiceStack(
    app,
    `StaticSiteServiceStack-${stage}`,
    {
      stage,
      env,
    },
  );

  staticSiteServiceStack.addDependency(staticSiteClusterStack);
  staticSiteServiceStack.addDependency(staticSiteRepositoryStack);
}

if (isMyAccountDeploy) {
  new DataStack(app, `DataStack-${stage}`, {
    stage: stage,
    env,
  });

  const iamStack = new IamStack(app, `IamStack-${stage}`, {
    stage,
    env,
  });

  const storageStack = new StorageStack(app, `StorageStack-${stage}`, {
    stage,
    env,
  });

  new EncryptionStack(app, `EncryptionStack-${stage}`, {
    stage,
    env,
  });

  const monitoringStack = new MonitoringStack(app, `MonitoringStack-${stage}`, {
    stage,
    env,
  });

  if (stage === DEV_STAGE) {
    new BackupStack(app, `BackupStack-${DEV_STAGE}-shared`, {
      env,
      backupRole: iamStack.requiredBackupRole,
      tableNames: [
        `${BUSINESSES_TABLE}-${DEV_STAGE}`,
        `${USERS_TABLE}-${DEV_STAGE}`,
        `${MESSAGES_TABLE}-${DEV_STAGE}`,
        `${BUSINESSES_TABLE}-${CONTENT_STAGE}`,
        `${MESSAGES_TABLE}-${CONTENT_STAGE}`,
        `${USERS_TABLE}-${CONTENT_STAGE}`,
        `${BUSINESSES_TABLE}-${TESTING_STAGE}`,
        `${MESSAGES_TABLE}-${TESTING_STAGE}`,
        `${USERS_TABLE}-${TESTING_STAGE}`,
      ],
    });
  }

  if (stage === STAGING_STAGE) {
    new BackupStack(app, `BackupStack-${STAGING_STAGE}`, {
      env,
      backupRole: iamStack.requiredBackupRole,
      tableNames: [
        `${BUSINESSES_TABLE}-${STAGING_STAGE}`,
        `${MESSAGES_TABLE}-${STAGING_STAGE}`,
        `${USERS_TABLE}-${STAGING_STAGE}`,
      ],
    });
  }

  if (stage === PROD_STAGE) {
    new BackupStack(app, `BackupStack-${PROD_STAGE}`, {
      env,
      backupRole: iamStack.requiredBackupRole,
      tableNames: [
        `${BUSINESSES_TABLE}-${PROD_STAGE}`,
        `${MESSAGES_TABLE}-${PROD_STAGE}`,
        `${USERS_TABLE}-${PROD_STAGE}`,
      ],
    });
  }

  const lambdaStack = new LambdaStack(app, `LambdaStack-${stage}`, {
    stage: stage,
    lambdaRole: iamStack.role,
    messagesBucket: storageStack.messagesBucket,
    intercomMacrosBucket: stage === DEV_STAGE ? storageStack.intercomMacrosBucket : undefined,
    migrationLambdaTopic: monitoringStack.migrationLambdaTopic,
    env,
  });

  new ApiStack(app, `ApiStack-${stage}`, {
    stage,
    lambdas: {
      express: { lambda: lambdaStack.expressLambda },
      githubOauth2: { lambda: lambdaStack.githubOauth2Lambda },
    },
  });

  if (stage !== LOCAL_STAGE) {
    const endpointStack = new ApiPrivateEndpointStack(app, "ApiPrivateEndpointStack", { env });
    new PrivateApiStack(app, `PrivateApiStack-${stage}`, {
      stage,
      env,
      endpoint: endpointStack.endpoint,
      lambdas: {
        express: { lambda: lambdaStack.expressLambda },
        githubOauth2: { lambda: lambdaStack.githubOauth2Lambda },
      },
    });
  }

  new CognitoStack(app, `CognitoStack-${stage}`, {
    stage,
    env,
    authRoleArn: iamStack.authRole?.roleArn ?? requireEnvVar("COGNITO_AUTH_ROLE_ARN"),
    unAuthRoleArn: iamStack.unauthRole?.roleArn ?? requireEnvVar("COGNITO_UNAUTH_ROLE_ARN"),
  });
}
