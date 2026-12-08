import { Stack } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as cognito from "aws-cdk-lib/aws-cognito";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import type { Construct } from "constructs";
import { attachLambdaToResource, requireEnvVar } from "./stackUtils";

export interface LambdaConfig {
  readonly lambda?: IFunction;
}

export interface ApiGatewayRoutesProps {
  readonly api: apigateway.RestApi;
  readonly stage: string;
  readonly lambdas: Readonly<Record<string, LambdaConfig>>;
  readonly integrationOptions?: apigateway.LambdaIntegrationOptions;
}

interface RouteDependencies {
  readonly api: apigateway.RestApi;
  readonly lambda: IFunction;
  readonly authorizer: apigateway.CognitoUserPoolsAuthorizer;
  readonly githubLambda?: IFunction;
  readonly integrationOptions?: apigateway.LambdaIntegrationOptions;
}

const addRootRoutes = ({
  api,
  lambda,
  authorizer,
  integrationOptions,
}: RouteDependencies): void => {
  attachLambdaToResource(api.root, lambda, undefined, integrationOptions);
  attachLambdaToResource(api.root.addResource("{proxy+}"), lambda, authorizer, integrationOptions);

  const health = api.root.addResource("health");
  attachLambdaToResource(health, lambda, undefined, integrationOptions);
  attachLambdaToResource(health.addResource("{proxy+}"), lambda, undefined, integrationOptions);
};

const addApiRoutes = ({
  api,
  lambda,
  authorizer,
  githubLambda,
  integrationOptions,
}: RouteDependencies): void => {
  const root = api.root.addResource("api");
  attachLambdaToResource(root, lambda, undefined, integrationOptions);

  for (const name of ["external", "guest", "mgmt"]) {
    const route = root.addResource(name);
    attachLambdaToResource(route, lambda, undefined, integrationOptions);
    attachLambdaToResource(route.addResource("{proxy+}"), lambda, undefined, integrationOptions);
  }
  attachLambdaToResource(root.addResource("self-reg"), lambda, undefined, integrationOptions);

  if (process.env.FEATURE_USERDATA_ENDPOINT === "true") {
    attachLambdaToResource(root.addResource("user-schema"), lambda, undefined, integrationOptions);
  }

  const users = root.addResource("users");
  attachLambdaToResource(users, lambda, authorizer, integrationOptions);
  attachLambdaToResource(users.addResource("emailCheck"), lambda, undefined, integrationOptions);

  if (githubLambda) {
    const cms = root.addResource("cms");
    attachLambdaToResource(cms, githubLambda, undefined, integrationOptions);
    attachLambdaToResource(
      cms.addResource("{proxy+}"),
      githubLambda,
      undefined,
      integrationOptions,
    );
  }
};

/** Keep routes and authorization rules consistent across entry points. */
export const configureApiGatewayRoutes = (
  scope: Construct,
  { api, stage, lambdas, integrationOptions }: ApiGatewayRoutesProps,
): void => {
  const responses = [
    { id: "Global4xxCorsResponse", type: "DEFAULT_4XX" },
    { id: "Global5xxCorsResponse", type: "DEFAULT_5XX" },
    { id: "UnauthorizedCorsResponse", type: "UNAUTHORIZED" },
  ];
  for (const { id, type } of responses) {
    new apigateway.CfnGatewayResponse(scope, id, {
      restApiId: api.restApiId,
      responseType: type,
      responseParameters: {
        "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
        "gatewayresponse.header.Access-Control-Allow-Headers": "'*'",
        "gatewayresponse.header.Access-Control-Allow-Methods": "'*'",
      },
    });
  }

  const lambda = lambdas.express?.lambda;
  if (!lambda) {
    throw new Error("API routes require the express Lambda");
  }
  const userPoolId = requireEnvVar("COGNITO_USER_POOL_ID");
  const stack = Stack.of(scope);
  const userPool = cognito.UserPool.fromUserPoolArn(
    scope,
    `UserPool-${stage}`,
    `arn:aws:cognito-idp:${stack.region}:${stack.account}:userpool/${userPoolId}`,
  );
  const authorizer = new apigateway.CognitoUserPoolsAuthorizer(scope, `CognitoAuth-${stage}`, {
    cognitoUserPools: [userPool],
  });
  const dependencies = {
    api,
    lambda,
    authorizer,
    githubLambda: lambdas.githubOauth2?.lambda,
    integrationOptions,
  };
  addRootRoutes(dependencies);
  addApiRoutes(dependencies);
};
