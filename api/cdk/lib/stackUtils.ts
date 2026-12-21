import path from "node:path";
import * as cdk from "aws-cdk-lib";
import { Duration, type RemovalPolicy, Size, type Stack } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import {
  type AttributeType,
  BillingMode,
  type GlobalSecondaryIndexProps,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
import type { ISecurityGroup, ISubnet, IVpc } from "aws-cdk-lib/aws-ec2";
import type { Role } from "aws-cdk-lib/aws-iam";
import { type IFunction, type ILayerVersion, Runtime } from "aws-cdk-lib/aws-lambda";
import { LogLevel, NodejsFunction, type NodejsFunctionProps } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import { ConfigurationSet } from "aws-cdk-lib/aws-ses";
import type { Construct, IConstruct } from "constructs";

export const requireEnvVar = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
};

/**
 * Apply standard tags to a given resource.
 */
export const applyStandardTags = (resource: IConstruct, stage: string): void => {
  cdk.Tags.of(resource).add("STAGE", stage);
};

/**
 * Interface for creating a Lambda function with standard properties.
 */
export interface LambdaFunctionProps {
  id: string;
  stage: string;
  functionName: string;
  entry: string;
  handler: string;
  runtime?: Runtime;
  vpc?: IVpc;
  role: Role;
  securityGroups?: ISecurityGroup[];
  vpcSubnets?: { subnets: ISubnet[] };
  environment?: { [key: string]: string };
  timeout?: Duration;
  memorySize?: number;
  ephemeralStorageSize?: Size;
  bundling?: NodejsFunctionProps["bundling"];
  layers?: ILayerVersion[];
}

export function createLambda(stack: Stack, props: LambdaFunctionProps): NodejsFunction {
  const logGroup = new logs.LogGroup(stack, `${props.id}-LogGroup`, {
    logGroupName: `/aws/lambda/${props.functionName}`,
    retention: logs.RetentionDays.SIX_MONTHS,
    removalPolicy: cdk.RemovalPolicy.DESTROY,
  });

  return new NodejsFunction(stack, props.id, {
    functionName: props.functionName,
    runtime: props.runtime ?? Runtime.NODEJS_26_X,
    depsLockFilePath: path.join(__dirname, "../../../pnpm-lock.yaml"),
    entry: props.entry,
    handler: props.handler,
    vpc: props.vpc,
    securityGroups: props.securityGroups,
    vpcSubnets: props.vpcSubnets,
    role: props.role,
    layers: props.layers,
    environment: {
      STAGE: props.stage,
      ...props.environment,
    },
    bundling: {
      externalModules: [],
      logLevel: LogLevel.ERROR,
      minify: true,
      sourceMap: true,
      ...props.bundling,
    },
    logGroup,
    timeout: props.timeout ?? Duration.seconds(30),
    memorySize: props.memorySize ?? 512,
    ephemeralStorageSize: props.ephemeralStorageSize ?? Size.gibibytes(1),
  });
}

export interface AttachLambdaToResourceOptions {
  readonly httpMethod?: "ANY" | "GET";
  readonly integrationOptions?: apigateway.LambdaIntegrationOptions;
}

export const attachLambdaToResource = (
  resource: apigateway.IResource,
  lambda?: IFunction,
  authorizer?: apigateway.CognitoUserPoolsAuthorizer,
  options: AttachLambdaToResourceOptions = {},
) => {
  const methodOptions: apigateway.MethodOptions = authorizer
    ? { authorizationType: apigateway.AuthorizationType.COGNITO, authorizer }
    : { authorizationType: apigateway.AuthorizationType.NONE };

  if (lambda === undefined) {
    // biome-ignore lint/suspicious/noConsole: intentional CDK synth/deploy output
    console.warn(`No lambda attached for resource: ${resource.path}`);
  } else {
    resource.addMethod(
      options.httpMethod ?? "ANY",
      new apigateway.LambdaIntegration(lambda, options.integrationOptions),
      methodOptions,
    );
  }
  const hasOptionsMethod = resource.node.tryFindChild("OPTIONS");
  if (hasOptionsMethod === undefined) {
    resource.addMethod(
      "OPTIONS",
      new apigateway.MockIntegration({
        integrationResponses: [
          {
            statusCode: "200",
            responseParameters: {
              "method.response.header.Access-Control-Allow-Origin": "'*'",
              "method.response.header.Access-Control-Allow-Methods":
                "'GET,POST,PUT,DELETE,OPTIONS'",
              "method.response.header.Access-Control-Allow-Headers": "'*'",
            },
          },
        ],
        passthroughBehavior: apigateway.PassthroughBehavior.NEVER,
        requestTemplates: { "application/json": '{"statusCode":200}' },
      }),
      {
        methodResponses: [
          {
            statusCode: "200",
            responseParameters: {
              "method.response.header.Access-Control-Allow-Origin": true,
              "method.response.header.Access-Control-Allow-Methods": true,
              "method.response.header.Access-Control-Allow-Headers": true,
            },
          },
        ],
      },
    );
  }
};

export interface DynamoDBProps {
  stage: string;
  id: string;
  tableName: string;
  removalPolicy: RemovalPolicy;
  partitionKey: { name: string; type: AttributeType };
  billingMode?: BillingMode;
  globalSecondaryIndices?: Array<GlobalSecondaryIndexProps>;
}
export const createDynamoDBTable = (scope: Construct, props: DynamoDBProps): Table => {
  const table = new Table(scope, props.id, {
    tableName: props.tableName,
    partitionKey: props.partitionKey,
    billingMode: props.billingMode ?? BillingMode.PAY_PER_REQUEST,
    removalPolicy: props.removalPolicy,
  });
  for (const indexProps of props.globalSecondaryIndices ?? []) {
    table.addGlobalSecondaryIndex(indexProps);
  }
  applyStandardTags(table, props.stage);
  return table;
};

export const exportLambdaArn = (
  stack: Stack,
  lambda: IFunction,
  id: string,
  stage: string,
): void => {
  new cdk.CfnOutput(stack, `${id}LambdaArnOutput`, {
    value: lambda.functionArn,
    exportName: `${id}LambdaArn-${stage}`,
  });
};

export function createSesConfigSet(scope: Construct, name: string) {
  return new ConfigurationSet(scope, name, {
    configurationSetName: name,
  });
}
