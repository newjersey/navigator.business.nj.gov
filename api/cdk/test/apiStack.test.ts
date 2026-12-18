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

const CMS_ROUTES = ["/api/cms", "/api/cms/{proxy+}"];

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
  const stack = new ApiStack(app, "Public", { stage, env: TEST_API_STACK_ENVIRONMENT });
  return { template: Template.fromStack(stack) };
};

const createPrivateGateway = (stage = "dev") => {
  const app = new App();
  const props = createApiProps(app, stage);
  const { endpoint } = new ApiPrivateEndpointStack(app, "Endpoint", { env: props.env });
  const privateStack = new PrivateApiStack(app, "Private", { ...props, endpoint });
  return {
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

  test.each(["dev", "content", "testing", "staging", "prod"])(
    "retires the public gateway and its invocation grants in %s without losing shared resources",
    (stage) => {
      const { template } = createApiStackTemplate(stage);
      const resources = Object.values(template.toJSON().Resources);
      expect(resources).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ Type: expect.stringMatching(/^AWS::ApiGateway/) }),
        ]),
      );
      template.resourceCountIs("AWS::Lambda::Permission", 0);
      template.resourceCountIs("AWS::SES::ConfigurationSet", 2);
      template.resourceCountIs("AWS::EC2::SecurityGroupIngress", 1);
      template.resourceCountIs("AWS::Logs::LogGroup", 1);
      expect(template.toJSON().Outputs).toBeUndefined();
    },
  );

  test("restricts the private gateway to its endpoint", () => {
    const { template, endpointId } = createPrivateGateway();
    expect(Object.keys(template.findResources("AWS::ApiGateway::RestApi"))).toHaveLength(1);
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
    const { template, endpointId } = createPrivateGateway();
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

  test("grants one private permission per handler scoped to the private API", () => {
    const { template, apiArn } = createPrivateGateway();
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
  });

  test("exposes CMS Lambda routes as public GET methods without ANY integrations", () => {
    const { template } = createPrivateGateway();

    expect(getAuthorizationTypesByRoute(template, "GET")).toEqual({
      "/api/cms": "NONE",
      "/api/cms/{proxy+}": "NONE",
    });
    const anyRoutes = getAuthorizationTypesByRoute(template, "ANY");
    for (const route of CMS_ROUTES) {
      expect(anyRoutes).not.toHaveProperty(route);
    }
    const getMethods = Object.values(
      template.findResources("AWS::ApiGateway::Method", {
        Properties: { HttpMethod: "GET" },
      }),
    );
    expect(getMethods.map((method) => method.Properties.Integration.Type)).toEqual([
      "AWS_PROXY",
      "AWS_PROXY",
    ]);
  });

  test("throttles CMS GET methods without changing application or preflight limits", () => {
    const { template } = createPrivateGateway();
    const [stage] = Object.values(template.findResources("AWS::ApiGateway::Stage"));

    expect(stage.Properties.MethodSettings).toEqual([
      expect.objectContaining({
        HttpMethod: "GET",
        ResourcePath: "/~1api~1cms",
        ThrottlingRateLimit: 5,
        ThrottlingBurstLimit: 10,
      }),
      expect.objectContaining({
        HttpMethod: "GET",
        ResourcePath: "/~1api~1cms~1{proxy+}",
        ThrottlingRateLimit: 5,
        ThrottlingBurstLimit: 10,
      }),
    ]);
  });

  test("does not configure CMS throttling when the stage has no CMS handler", () => {
    const app = new App();
    const props = createApiProps(app, "prod");
    const { endpoint } = new ApiPrivateEndpointStack(app, "Endpoint", { env: props.env });
    const stack = new PrivateApiStack(app, "Private", {
      ...props,
      endpoint,
      lambdas: { express: props.lambdas.express },
    });
    const template = Template.fromStack(stack);
    const [stage] = Object.values(template.findResources("AWS::ApiGateway::Stage"));

    expect(stage.Properties.MethodSettings).toBeUndefined();
    expect(getAuthorizationTypesByRoute(template, "GET")).toEqual({});
    const anyRoutes = getAuthorizationTypesByRoute(template, "ANY");
    for (const route of CMS_ROUTES) {
      expect(anyRoutes).not.toHaveProperty(route);
    }
  });

  test("requires Cognito authorization on every route not explicitly listed as public", () => {
    const { template } = createPrivateGateway();

    expect(getAuthorizationTypesByRoute(template, "ANY")).toEqual(
      getExpectedAuthorizationTypes(PUBLIC_ROUTES),
    );
  });

  test("leaves the user schema route public when the user data endpoint is enabled", () => {
    process.env.FEATURE_USERDATA_ENDPOINT = "true";
    const { template } = createPrivateGateway();

    expect(getAuthorizationTypesByRoute(template, "ANY")).toEqual(
      getExpectedAuthorizationTypes([...PUBLIC_ROUTES, USER_SCHEMA_ROUTE]),
    );
  });

  test("leaves CORS preflight unauthenticated on every route", () => {
    const { template } = createPrivateGateway();

    const optionsAuthorizationTypes = getAuthorizationTypesByRoute(template, "OPTIONS");
    expect(Object.keys(optionsAuthorizationTypes).sort()).toEqual(
      [...PUBLIC_ROUTES, ...CMS_ROUTES, ...COGNITO_ROUTES].sort(),
    );
    expect(new Set(Object.values(optionsAuthorizationTypes))).toEqual(new Set(["NONE"]));
  });

  test("retires only the API proxy resources while preserving shared access and historical logs", () => {
    const { template } = createApiStackTemplate("dev");

    expect(template.toJSON().Resources).toHaveProperty(
      "ApiLoadBalancerSecurityGroupfrom0000044337B2EA79",
    );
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
  });

  test.each([
    ["dev", "dev.api.account.business.nj.gov", "api.dev.account.business.nj.gov"],
    ["content", "content.api.account.business.nj.gov", "api.content.account.business.nj.gov"],
    ["testing", "testing.api.account.business.nj.gov", "api.testing.account.business.nj.gov"],
    ["staging", "staging.api.account.business.nj.gov", "api.staging.account.business.nj.gov"],
  ])(
    "preserves both private custom API domains on the %s stage with one certificate",
    (stage, existingDomainName, upcomingDomainName) => {
      const { template } = createPrivateGateway(stage);

      expect(template.toJSON()).toBeDefined();
      template.resourceCountIs("AWS::ApiGateway::DomainNameV2", 2);
      template.resourceCountIs("AWS::ApiGateway::BasePathMappingV2", 2);
      template.hasResourceProperties("AWS::ApiGateway::DomainNameV2", {
        DomainName: existingDomainName,
        CertificateArn: TEST_API_GATEWAY_CERT_ARN,
        EndpointConfiguration: { Types: ["PRIVATE"], IpAddressType: "dualstack" },
      });
      template.hasResourceProperties("AWS::ApiGateway::DomainNameV2", {
        DomainName: upcomingDomainName,
        CertificateArn: TEST_API_GATEWAY_CERT_ARN,
        EndpointConfiguration: { Types: ["PRIVATE"], IpAddressType: "dualstack" },
      });
    },
  );

  test("keeps a single private custom API domain on the prod stage", () => {
    const { template } = createPrivateGateway("prod");

    expect(Object.keys(template.findResources("AWS::ApiGateway::DomainNameV2"))).toHaveLength(1);
    template.hasResourceProperties("AWS::ApiGateway::DomainNameV2", {
      DomainName: "api.account.business.nj.gov",
      CertificateArn: TEST_API_GATEWAY_CERT_ARN,
      EndpointConfiguration: { Types: ["PRIVATE"], IpAddressType: "dualstack" },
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
