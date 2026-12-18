import { API_SERVICE_NAME } from "@businessnjgovnavigator/api/src/libs/constants";
import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import type * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";
import { configureApiGatewayRoutes, type LambdaConfig } from "./apiGatewayRoutes";
import {
  API_CUSTOM_DOMAIN_NAMES_BY_STAGE,
  API_UPCOMING_CUSTOM_DOMAIN_NAMES_BY_STAGE,
} from "./constants";
import { requireEnvVar } from "./stackUtils";

export interface PrivateApiStackProps extends StackProps {
  readonly stage: string;
  readonly endpoint: ec2.IInterfaceVpcEndpoint;
  readonly lambdas: Readonly<Record<string, LambdaConfig>>;
}

// Gateway throttling applies across Lambda instances rather than per-process counters.
const CMS_METHOD_THROTTLING: apigateway.MethodDeploymentOptions = {
  throttlingRateLimit: 5,
  throttlingBurstLimit: 10,
};

const createEndpointPolicy = (endpointId: string): iam.PolicyDocument => {
  return new iam.PolicyDocument({
    statements: [
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        principals: [new iam.AnyPrincipal()],
        actions: ["execute-api:Invoke"],
        resources: ["execute-api:/*"],
      }),
      new iam.PolicyStatement({
        effect: iam.Effect.DENY,
        principals: [new iam.AnyPrincipal()],
        actions: ["execute-api:Invoke"],
        resources: ["execute-api:/*"],
        conditions: { StringNotEquals: { "aws:SourceVpce": endpointId } },
      }),
    ],
  });
};

/** Private entry point to the existing Navigator application. */
export class PrivateApiStack extends Stack {
  public readonly restApi: apigateway.RestApi;

  constructor(scope: Construct, id: string, props: PrivateApiStackProps) {
    super(scope, id, props);

    this.restApi = new apigateway.RestApi(this, `PrivateRestApi-${props.stage}`, {
      restApiName: `${API_SERVICE_NAME}-${props.stage}-private`,
      description: `Private API for stage: ${props.stage}`,
      disableExecuteApiEndpoint: false,
      endpointConfiguration: {
        types: [apigateway.EndpointType.PRIVATE],
        ipAddressType: apigateway.IpAddressType.DUAL_STACK,
        vpcEndpoints: [props.endpoint],
      },
      policy: createEndpointPolicy(props.endpoint.vpcEndpointId),
      deployOptions: {
        stageName: props.stage,
        methodOptions: props.lambdas.githubOauth2?.lambda
          ? {
              "/api/cms/GET": CMS_METHOD_THROTTLING,
              "/api/cms/{proxy+}/GET": CMS_METHOD_THROTTLING,
            }
          : undefined,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowHeaders: apigateway.Cors.DEFAULT_HEADERS,
        allowMethods: apigateway.Cors.ALL_METHODS,
      },
    });
    const resource = this.restApi.node.defaultChild as apigateway.CfnRestApi;
    resource.securityPolicy = apigateway.SecurityPolicy.TLS13_1_2_PQ_2025_09;
    resource.endpointAccessMode = apigateway.EndpointAccessMode.BASIC;

    configureApiGatewayRoutes(this, {
      api: this.restApi,
      stage: props.stage,
      lambdas: props.lambdas,
      // Share permissions across routes to stay within the policy size limit.
      integrationOptions: { scopePermissionToMethod: false },
    });
    const originDomains = this.configureOriginDomains(props);
    const originDnsName = `${this.restApi.restApiId}-${props.endpoint.vpcEndpointId}.execute-api.${this.region}.${this.urlSuffix}`;

    new CfnOutput(this, "PrivateApiId", { value: this.restApi.restApiId });
    new CfnOutput(this, "PrivateApiInvokeUrl", {
      value: `https://${originDnsName}/${props.stage}/`,
    });
    new CfnOutput(this, "PrivateApiOriginDnsName", {
      value: originDnsName,
    });
    new CfnOutput(this, "PrivateApiOriginHostnames", {
      value: originDomains.join(","),
    });
  }

  private configureOriginDomains({ stage, endpoint }: PrivateApiStackProps): readonly string[] {
    const domainName = API_CUSTOM_DOMAIN_NAMES_BY_STAGE[stage];
    if (!domainName) {
      throw new Error(`Invalid stage for private API domain: ${stage}`);
    }
    const domainNames = [domainName];
    const upcoming = API_UPCOMING_CUSTOM_DOMAIN_NAMES_BY_STAGE[stage];
    if (upcoming) {
      domainNames.push(upcoming);
    }

    for (const name of domainNames) {
      const domain = new apigateway.CfnDomainNameV2(this, `PrivateDomain-${name}`, {
        domainName: name,
        certificateArn: requireEnvVar("API_GATEWAY_CERT_ARN"),
        endpointConfiguration: { types: ["PRIVATE"], ipAddressType: "dualstack" },
        routingMode: "BASE_PATH_MAPPING_ONLY",
        securityPolicy: apigateway.SecurityPolicy.TLS13_1_2_PQ_2025_09,
        endpointAccessMode: apigateway.EndpointAccessMode.BASIC,
        policy: createEndpointPolicy(endpoint.vpcEndpointId).toJSON(),
      });
      const mapping = new apigateway.CfnBasePathMappingV2(this, `PrivateMapping-${name}`, {
        domainNameArn: domain.attrDomainNameArn,
        restApiId: this.restApi.restApiId,
        stage: this.restApi.deploymentStage.stageName,
      });
      mapping.addResourceDependency(
        this.restApi.deploymentStage.node.defaultChild as apigateway.CfnStage,
      );
      new apigateway.CfnDomainNameAccessAssociation(this, `PrivateAccess-${name}`, {
        domainNameArn: domain.attrDomainNameArn,
        accessAssociationSource: endpoint.vpcEndpointId,
        accessAssociationSourceType: "VPCE",
      });
    }
    return domainNames;
  }
}
