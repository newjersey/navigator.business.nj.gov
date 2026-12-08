import {
  API_SERVICE_NAME,
  REMINDER_EMAIL_CONFIG_SET_BASE,
  WELCOME_EMAIL_CONFIG_SET_BASE,
} from "@businessnjgovnavigator/api/src/libs/constants";
import { CfnOutput, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import { configureApiGatewayRoutes, type LambdaConfig } from "./apiGatewayRoutes";
import {
  API_CUSTOM_DOMAIN_NAMES_BY_STAGE,
  API_UPCOMING_CUSTOM_DOMAIN_NAMES_BY_STAGE,
} from "./constants";
import { applyStandardTags, createSesConfigSet, requireEnvVar } from "./stackUtils";

export type { LambdaConfig } from "./apiGatewayRoutes";

/** Properties required to create the API Gateway stack. */
export interface ApiStackProps extends StackProps {
  /** Deployment stage used for API names, tags, and stage-specific routing. */
  readonly stage: string;

  /** Lambda functions used by API Gateway integrations. */
  readonly lambdas: Record<string, LambdaConfig>;
}

interface CustomDomainConfig {
  /** Custom domain name assigned to the API Gateway stage. */
  readonly domainName: string;

  /** ACM certificate ARN used by the API Gateway custom domain. */
  readonly certificateArn: string;
}

interface ConfigureUpcomingCustomDomainProps {
  /** Deployment stage used to look up the upcoming domain name and name its resources. */
  readonly stage: string;

  /** Certificate shared with the stage's existing custom domain; it must cover both domain names. */
  readonly certificate: acm.ICertificate;
}

export class ApiStack extends Stack {
  public readonly restApi: apigateway.RestApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    if (props.stage === "local") {
      this.restApi = new apigateway.RestApi(this, "ApiGatewayRestApi", {
        restApiName: `LocalApi-${props.stage}`,
        description: "Local API for testing purposes",
      });

      applyStandardTags(this.restApi, props.stage);
      // Default 4XX response
      new apigateway.CfnGatewayResponse(this, "GatewayResponseDefault4XX", {
        responseType: "DEFAULT_4XX",
        restApiId: this.restApi.restApiId,
        responseParameters: {
          "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
          "gatewayresponse.header.Access-Control-Allow-Headers": "'*'",
        },
      });

      // Default 5XX response
      new apigateway.CfnGatewayResponse(this, "GatewayResponseDefault5XX", {
        responseType: "DEFAULT_5XX",
        restApiId: this.restApi.restApiId,
        responseParameters: {
          "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
          "gatewayresponse.header.Access-Control-Allow-Headers": "'*'",
        },
      });

      this.restApi.root.addMethod(
        "GET",
        new apigateway.MockIntegration({
          integrationResponses: [
            {
              statusCode: "200",
              responseTemplates: {
                "application/json": JSON.stringify({ message: "Local API working" }),
              },
            },
          ],
          passthroughBehavior: apigateway.PassthroughBehavior.NEVER,
        }),
        {
          methodResponses: [{ statusCode: "200" }],
        },
      );
      return;
    }
    this.restApi = new apigateway.RestApi(this, `APIGatewayRestApi-${props.stage}`, {
      restApiName: `${API_SERVICE_NAME}-${props.stage}`,
      description: `API Gateway managed by CDK for stage: ${props.stage}`,
      disableExecuteApiEndpoint: false,
      deployOptions: {
        stageName: props.stage,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowHeaders: apigateway.Cors.DEFAULT_HEADERS,
        allowMethods: apigateway.Cors.ALL_METHODS,
      },
    });

    // RestApi does not expose these endpoint settings yet; domain policies are independent.
    const cfnRestApi = this.restApi.node.defaultChild as apigateway.CfnRestApi;
    cfnRestApi.securityPolicy = apigateway.SecurityPolicy.TLS12_2018_EDGE;
    cfnRestApi.endpointAccessMode = apigateway.EndpointAccessMode.BASIC;

    configureApiGatewayRoutes(this, {
      api: this.restApi,
      stage: props.stage,
      lambdas: props.lambdas,
    });

    this.configureCustomDomain(props.stage);
    this.preserveExistingSharedResources(props.stage);

    new CfnOutput(this, "ApiGatewayId", {
      value: this.restApi.restApiId,
      exportName: `${API_SERVICE_NAME}-${props.stage}-ApiGatewayId`,
    });

    createSesConfigSet(this, `${WELCOME_EMAIL_CONFIG_SET_BASE}-${props.stage}`);
    createSesConfigSet(this, `${REMINDER_EMAIL_CONFIG_SET_BASE}-${props.stage}`);
  }

  private getCustomDomainConfig(stage: string): CustomDomainConfig {
    const certificateArn = requireEnvVar("API_GATEWAY_CERT_ARN");

    const domainName = API_CUSTOM_DOMAIN_NAMES_BY_STAGE[stage];
    if (!domainName) {
      throw new Error(`Invalid stage for custom domain: ${stage}`);
    }
    return {
      domainName,
      certificateArn,
    };
  }

  private configureUpcomingCustomDomain(props: ConfigureUpcomingCustomDomainProps): void {
    const domainName = API_UPCOMING_CUSTOM_DOMAIN_NAMES_BY_STAGE[props.stage];

    if (!domainName) {
      return;
    }

    const domain = new apigateway.DomainName(this, `ApiUpcomingCustomDomain-${props.stage}`, {
      domainName,
      certificate: props.certificate,
      endpointType: apigateway.EndpointType.EDGE,
      securityPolicy: apigateway.SecurityPolicy.TLS_1_2,
    });

    new apigateway.BasePathMapping(this, `ApiUpcomingBasePathMapping-${props.stage}`, {
      domainName: domain,
      restApi: this.restApi,
      stage: this.restApi.deploymentStage,
    });
    new CfnOutput(this, "ApiUpcomingCustomDomainName", {
      value: domainName,
      exportName: `${API_SERVICE_NAME}-${props.stage}-ApiUpcomingCustomDomainName`,
    });
    new CfnOutput(this, "ApiUpcomingCustomDomainAliasTarget", {
      value: domain.domainNameAliasDomainName,
      exportName: `${API_SERVICE_NAME}-${props.stage}-ApiUpcomingCustomDomainAliasTarget`,
    });
  }

  private configureCustomDomain(stage: string) {
    const { domainName, certificateArn } = this.getCustomDomainConfig(stage);

    const certificate = acm.Certificate.fromCertificateArn(
      this,
      `ApiDomainCertificate-${stage}`,
      certificateArn,
    );

    const domain = new apigateway.DomainName(this, `ApiCustomDomain-${stage}-v2`, {
      domainName,
      certificate,
      endpointType: apigateway.EndpointType.EDGE,
      securityPolicy: apigateway.SecurityPolicy.TLS_1_2,
    });

    new apigateway.BasePathMapping(this, `ApiBasePathMapping-${stage}-v2`, {
      domainName: domain,
      restApi: this.restApi,
      stage: this.restApi.deploymentStage,
    });

    this.configureUpcomingCustomDomain({ stage, certificate });
  }

  private preserveExistingSharedResources(stage: string): void {
    const securityGroup = ec2.SecurityGroup.fromSecurityGroupId(
      this,
      "ApiLoadBalancerSecurityGroup",
      requireEnvVar("SG_ID"),
      { mutable: true },
    );
    // Keep the existing resource ID because another stack also uses this rule.
    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      "Allow HTTPS traffic to the API load balancer.",
    );

    const retiredFunctionName = `${API_SERVICE_NAME}-${stage}-apiGatewayLoadBalancerProxy`;
    new logs.LogGroup(this, `${retiredFunctionName}-LogGroup`, {
      logGroupName: `/aws/lambda/${retiredFunctionName}`,
      retention: logs.RetentionDays.SIX_MONTHS,
      removalPolicy: RemovalPolicy.RETAIN,
    });
  }
}
