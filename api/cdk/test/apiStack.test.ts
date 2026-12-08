import { API_SERVICE_NAME } from "@businessnjgovnavigator/api/src/libs/constants";
import { App, Stack } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { ApiPrivateEndpointStack } from "../lib/apiPrivateEndpointStack";
import { ApiStack } from "../lib/apiStack";
import { PrivateApiStack } from "../lib/privateApiStack";

const TEST_AWS_ACCOUNT_ID = "123456789012";
const TEST_AWS_REGION = "us-east-1";
const TEST_API_STACK_ENVIRONMENT = {
  account: TEST_AWS_ACCOUNT_ID,
  region: TEST_AWS_REGION,
};
const TEST_API_GATEWAY_CERT_ARN = `arn:aws:acm:${TEST_AWS_REGION}:${TEST_AWS_ACCOUNT_ID}:certificate/test-certificate-id`;

interface TestApiStackTemplate {
  /** Synthesized CloudFormation template for the API stack under test. */
  readonly template: Template;
}

interface CloudFormationReference {
  readonly Ref?: string;
  readonly "Fn::GetAtt"?: readonly string[];
}

interface ApiGatewayResourceProperties {
  readonly ParentId: CloudFormationReference;
  readonly PathPart: string;
}

interface ApiGatewayMethodProperties {
  readonly HttpMethod: string;
  readonly AuthorizationType: string;
  readonly ResourceId: CloudFormationReference;
}

/** Routes whose methods are reachable without a Cognito token. Add to this list deliberately. */
const PUBLIC_ROUTES = [
  "/",
  "/api",
  "/api/cms",
  "/api/cms/{proxy+}",
  "/api/external",
  "/api/external/{proxy+}",
  "/api/guest",
  "/api/guest/{proxy+}",
  "/api/mgmt",
  "/api/mgmt/{proxy+}",
  "/api/self-reg",
  "/api/users/emailCheck",
  "/health",
  "/health/{proxy+}",
];

const COGNITO_ROUTES = ["/{proxy+}", "/api/users"];

/** Public route that only exists when `FEATURE_USERDATA_ENDPOINT` is "true". */
const USER_SCHEMA_ROUTE = "/api/user-schema";

const getExpectedAuthorizationTypes = (publicRoutes: string[]): Record<string, string> => {
  return Object.fromEntries([
    ...publicRoutes.map((route) => {
      return [route, "NONE"];
    }),
    ...COGNITO_ROUTES.map((route) => {
      return [route, "COGNITO_USER_POOLS"];
    }),
  ]);
};

const resolveResourcePath = (
  resourceId: CloudFormationReference,
  resources: Record<string, ApiGatewayResourceProperties>,
): string => {
  if (resourceId.Ref === undefined) {
    return "/";
  }
  const resource = resources[resourceId.Ref];
  const parentPath = resolveResourcePath(resource.ParentId, resources);
  return parentPath === "/" ? `/${resource.PathPart}` : `${parentPath}/${resource.PathPart}`;
};

const getAuthorizationTypesByRoute = (
  template: Template,
  httpMethod: string,
): Record<string, string> => {
  const resources = Object.fromEntries(
    Object.entries(template.findResources("AWS::ApiGateway::Resource")).map(
      ([logicalId, resource]) => {
        return [logicalId, resource.Properties as ApiGatewayResourceProperties];
      },
    ),
  );
  const methods = Object.values(
    template.findResources("AWS::ApiGateway::Method", { Properties: { HttpMethod: httpMethod } }),
  ).map((method) => {
    return method.Properties as ApiGatewayMethodProperties;
  });

  return Object.fromEntries(
    methods.map((method) => {
      return [resolveResourcePath(method.ResourceId, resources), method.AuthorizationType];
    }),
  );
};

const createApiProps = (app: App, stage: string) => {
  const env = TEST_API_STACK_ENVIRONMENT;
  const handlers = new Stack(app, "Handlers", { env });
  const createHandler = (id: string) => ({
    lambda: new lambda.Function(handlers, id, {
      runtime: lambda.Runtime.NODEJS_26_X,
      handler: "index.handler",
      code: lambda.Code.fromInline("exports.handler = async () => ({});"),
    }),
  });
  return {
    stage,
    env,
    lambdas: { express: createHandler("Express"), githubOauth2: createHandler("Github") },
  };
};

const createApiStackTemplate = (stage: string): TestApiStackTemplate => {
  const app = new App();
  const stack = new ApiStack(app, "Public", createApiProps(app, stage));
  return { template: Template.fromStack(stack) };
};

const createGateways = () => {
  const app = new App();
  const props = createApiProps(app, "dev");
  const { endpoint } = new ApiPrivateEndpointStack(app, "Endpoint", { env: props.env });
  const publicStack = new ApiStack(app, "Public", props);
  const privateStack = new PrivateApiStack(app, "Private", { ...props, endpoint });
  return {
    publicTemplate: Template.fromStack(publicStack),
    template: Template.fromStack(privateStack),
    endpointId: privateStack.resolve(endpoint.vpcEndpointId),
    apiArn: privateStack.resolve(privateStack.restApi.arnForExecuteApi("*", "/*", "*")),
  };
};

describe("ApiStack", () => {
  const originalEnvironment = { ...process.env };

  beforeEach(() => {
    process.env.API_GATEWAY_CERT_ARN = TEST_API_GATEWAY_CERT_ARN;
    process.env.COGNITO_USER_POOL_ID = "us-east-1_test-user-pool";
    process.env.SG_ID = "sg-1234567890abcdef0";
    process.env.SUBNET_ID_01 = "subnet-11111111111111111";
    process.env.SUBNET_ID_02 = "subnet-22222222222222222";
    process.env.VPC_ID = "vpc-1234567890abcdef0";
    process.env.API_ALLOWED_CIDR_01 = "10.0.1.0/24";
    process.env.API_ALLOWED_CIDR_02 = "10.0.2.0/24";
    delete process.env.FEATURE_USERDATA_ENDPOINT;
  });

  afterEach(() => {
    process.env = { ...originalEnvironment };
  });

  test("creates a REST API without HTTP API resources", () => {
    const { template } = createApiStackTemplate("dev");

    expect(template.toJSON()).toBeDefined();
    template.hasResourceProperties("AWS::ApiGateway::RestApi", {
      Name: `${API_SERVICE_NAME}-dev`,
      SecurityPolicy: "SecurityPolicy_TLS12_2018_EDGE",
      EndpointAccessMode: "BASIC",
      DisableExecuteApiEndpoint: false,
    });
    template.resourceCountIs("AWS::ApiGatewayV2::Api", 0);
    template.resourceCountIs("AWS::ApiGatewayV2::Stage", 0);
  });

  test("restricts the private gateway to its endpoint without changing route authorization", () => {
    const { template, publicTemplate, endpointId } = createGateways();

    expect(getAuthorizationTypesByRoute(template, "ANY")).toEqual(
      getAuthorizationTypesByRoute(publicTemplate, "ANY"),
    );
    expect(getAuthorizationTypesByRoute(template, "OPTIONS")).toEqual(
      getAuthorizationTypesByRoute(publicTemplate, "OPTIONS"),
    );
    template.hasResourceProperties("AWS::ApiGateway::RestApi", {
      EndpointConfiguration: {
        Types: ["PRIVATE"],
        IpAddressType: "dualstack",
        VpcEndpointIds: [endpointId],
      },
      SecurityPolicy: "SecurityPolicy_TLS13_1_2_PQ_2025_09",
      EndpointAccessMode: "BASIC",
      Policy: {
        Statement: Match.arrayEquals([
          {
            Action: "execute-api:Invoke",
            Effect: "Allow",
            Principal: { AWS: "*" },
            Resource: "execute-api:/*",
          },
          {
            Action: "execute-api:Invoke",
            Effect: "Deny",
            Principal: { AWS: "*" },
            Resource: "execute-api:/*",
            Condition: { StringNotEquals: { "aws:SourceVpce": endpointId } },
          },
        ]),
      },
    });
  });

  test("maps each private domain to the intended API, stage and endpoint", () => {
    const { template, endpointId } = createGateways();
    const api = template.getResourceId("AWS::ApiGateway::RestApi");
    const stage = template.getResourceId("AWS::ApiGateway::Stage", {
      Properties: { StageName: "dev" },
    });
    expect(Object.keys(template.findResources("AWS::ApiGateway::DomainNameV2"))).toHaveLength(2);
    template.resourceCountIs("AWS::ApiGateway::BasePathMappingV2", 2);
    template.resourceCountIs("AWS::ApiGateway::DomainNameAccessAssociation", 2);
    for (const domainName of [
      "dev.api.account.business.nj.gov",
      "api.dev.account.business.nj.gov",
    ]) {
      const domain = template.getResourceId("AWS::ApiGateway::DomainNameV2", {
        Properties: {
          DomainName: domainName,
          Policy: {
            Statement: Match.arrayWith([
              Match.objectLike({
                Effect: "Deny",
                Condition: { StringNotEquals: { "aws:SourceVpce": endpointId } },
              }),
            ]),
          },
        },
      });
      const domainArn = { "Fn::GetAtt": [domain, "DomainNameArn"] };
      template.hasResourceProperties("AWS::ApiGateway::BasePathMappingV2", {
        DomainNameArn: domainArn,
        RestApiId: { Ref: api },
        Stage: { Ref: stage },
      });
      template.hasResourceProperties("AWS::ApiGateway::DomainNameAccessAssociation", {
        DomainNameArn: domainArn,
        AccessAssociationSource: endpointId,
      });
    }
  });

  test("grants one private permission per handler and keeps public permissions per route", () => {
    const { template, publicTemplate, apiArn } = createGateways();
    template.resourceCountIs("AWS::Lambda::Permission", 2);
    template.allResourcesProperties("AWS::Lambda::Permission", {
      Action: "lambda:InvokeFunction",
      Principal: "apigateway.amazonaws.com",
      SourceArn: apiArn,
    });
    const permissions = Object.values(template.findResources("AWS::Lambda::Permission"));
    expect(permissions[0].Properties.FunctionName).not.toEqual(
      permissions[1].Properties.FunctionName,
    );
    publicTemplate.resourceCountIs(
      "AWS::Lambda::Permission",
      Object.keys(getAuthorizationTypesByRoute(publicTemplate, "ANY")).length * 2,
    );
  });

  test("requires Cognito authorization on every route not explicitly listed as public", () => {
    const { template } = createApiStackTemplate("dev");

    expect(getAuthorizationTypesByRoute(template, "ANY")).toEqual(
      getExpectedAuthorizationTypes(PUBLIC_ROUTES),
    );
  });

  test("leaves the user schema route public when the user data endpoint is enabled", () => {
    process.env.FEATURE_USERDATA_ENDPOINT = "true";
    const { template } = createApiStackTemplate("dev");

    expect(getAuthorizationTypesByRoute(template, "ANY")).toEqual(
      getExpectedAuthorizationTypes([...PUBLIC_ROUTES, USER_SCHEMA_ROUTE]),
    );
  });

  test("leaves CORS preflight unauthenticated on every route", () => {
    const { template } = createApiStackTemplate("dev");

    const optionsAuthorizationTypes = getAuthorizationTypesByRoute(template, "OPTIONS");
    expect(Object.keys(optionsAuthorizationTypes).sort()).toEqual(
      [...PUBLIC_ROUTES, ...COGNITO_ROUTES].sort(),
    );
    expect(new Set(Object.values(optionsAuthorizationTypes))).toEqual(new Set(["NONE"]));
  });

  test("retires only the API proxy resources while preserving shared access and historical logs", () => {
    const { template } = createApiStackTemplate("dev");

    template.resourceCountIs("AWS::ElasticLoadBalancingV2::LoadBalancer", 0);
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::Listener", 0);
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::TargetGroup", 0);
    const proxy = `${API_SERVICE_NAME}-dev-apiGatewayLoadBalancerProxy`;
    template.resourcePropertiesCountIs("AWS::Lambda::Function", { FunctionName: proxy }, 0);
    template.resourcePropertiesCountIs(
      "AWS::Lambda::Permission",
      {
        Principal: "elasticloadbalancing.amazonaws.com",
      },
      0,
    );
    template.hasResourceProperties("AWS::EC2::SecurityGroupIngress", {
      GroupId: "sg-1234567890abcdef0",
      IpProtocol: "tcp",
      FromPort: 443,
      ToPort: 443,
      CidrIp: "0.0.0.0/0",
      Description: "Allow HTTPS traffic to the API load balancer.",
    });
    template.hasResource("AWS::Logs::LogGroup", {
      DeletionPolicy: "Retain",
      UpdateReplacePolicy: "Retain",
      Properties: {
        LogGroupName: `/aws/lambda/${proxy}`,
      },
    });
    for (const output of [
      "ApiLoadBalancerDnsName",
      "ApiLoadBalancerTargetGroupArn",
      "ApiLoadBalancerListenerArn",
    ]) {
      expect(template.toJSON().Outputs).not.toHaveProperty(output);
    }
  });

  test.each([
    ["dev", "dev.api.account.business.nj.gov", "api.dev.account.business.nj.gov"],
    ["content", "content.api.account.business.nj.gov", "api.content.account.business.nj.gov"],
    ["testing", "testing.api.account.business.nj.gov", "api.testing.account.business.nj.gov"],
    ["staging", "staging.api.account.business.nj.gov", "api.staging.account.business.nj.gov"],
  ])(
    "serves both the old and new custom API domains on the %s stage with one certificate",
    (stage, existingDomainName, upcomingDomainName) => {
      const { template } = createApiStackTemplate(stage);

      expect(template.toJSON()).toBeDefined();
      template.resourceCountIs("AWS::ApiGateway::DomainName", 2);
      template.resourceCountIs("AWS::ApiGateway::BasePathMapping", 2);
      template.hasResourceProperties("AWS::ApiGateway::DomainName", {
        DomainName: existingDomainName,
        CertificateArn: TEST_API_GATEWAY_CERT_ARN,
      });
      template.hasResourceProperties("AWS::ApiGateway::DomainName", {
        DomainName: upcomingDomainName,
        CertificateArn: TEST_API_GATEWAY_CERT_ARN,
        EndpointConfiguration: { Types: ["EDGE"] },
      });
      template.resourceCountIs("AWS::ElasticLoadBalancingV2::ListenerCertificate", 0);
      template.hasOutput("ApiUpcomingCustomDomainName", {
        Value: upcomingDomainName,
        Export: { Name: `${API_SERVICE_NAME}-${stage}-ApiUpcomingCustomDomainName` },
      });
      template.hasOutput("ApiUpcomingCustomDomainAliasTarget", {
        Value: Match.anyValue(),
        Export: { Name: `${API_SERVICE_NAME}-${stage}-ApiUpcomingCustomDomainAliasTarget` },
      });
    },
  );

  test("keeps a single custom API domain on the prod stage", () => {
    const { template } = createApiStackTemplate("prod");

    expect(template.toJSON().Outputs).not.toHaveProperty("ApiUpcomingCustomDomainName");
    template.resourceCountIs("AWS::ApiGateway::DomainName", 1);
    template.hasResourceProperties("AWS::ApiGateway::DomainName", {
      DomainName: "api.account.business.nj.gov",
    });
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::ListenerCertificate", 0);
  });

  test("does not create an API load balancer for the local API stack", () => {
    const { template } = createApiStackTemplate("local");

    expect(template.toJSON()).toBeDefined();
    template.hasResourceProperties("AWS::ApiGateway::RestApi", {
      Name: "LocalApi-local",
    });
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::LoadBalancer", 0);
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::Listener", 0);
    template.resourceCountIs("AWS::ElasticLoadBalancingV2::TargetGroup", 0);
  });
});
