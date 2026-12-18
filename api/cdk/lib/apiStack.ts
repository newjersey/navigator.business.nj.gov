import {
  API_SERVICE_NAME,
  REMINDER_EMAIL_CONFIG_SET_BASE,
  WELCOME_EMAIL_CONFIG_SET_BASE,
} from "@businessnjgovnavigator/api/src/libs/constants";
import { RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import { applyStandardTags, createSesConfigSet, requireEnvVar } from "./stackUtils";

/** Properties required to create the API Gateway stack. */
export interface ApiStackProps extends StackProps {
  /** Deployment stage used for API names, tags, and stage-specific routing. */
  readonly stage: string;
}

/** Retains shared resources under their existing stack identity after gateway retirement. */
export class ApiStack extends Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    if (props.stage === "local") {
      const restApi = new apigateway.RestApi(this, "ApiGatewayRestApi", {
        restApiName: `LocalApi-${props.stage}`,
        description: "Local API for testing purposes",
      });

      applyStandardTags(restApi, props.stage);
      // Default 4XX response
      new apigateway.CfnGatewayResponse(this, "GatewayResponseDefault4XX", {
        responseType: "DEFAULT_4XX",
        restApiId: restApi.restApiId,
        responseParameters: {
          "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
          "gatewayresponse.header.Access-Control-Allow-Headers": "'*'",
        },
      });

      // Default 5XX response
      new apigateway.CfnGatewayResponse(this, "GatewayResponseDefault5XX", {
        responseType: "DEFAULT_5XX",
        restApiId: restApi.restApiId,
        responseParameters: {
          "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
          "gatewayresponse.header.Access-Control-Allow-Headers": "'*'",
        },
      });

      restApi.root.addMethod(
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
    this.preserveExistingSharedResources(props.stage);

    createSesConfigSet(this, `${WELCOME_EMAIL_CONFIG_SET_BASE}-${props.stage}`);
    createSesConfigSet(this, `${REMINDER_EMAIL_CONFIG_SET_BASE}-${props.stage}`);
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
