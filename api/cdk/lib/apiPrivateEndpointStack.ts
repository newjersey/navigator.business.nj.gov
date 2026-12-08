import { isIPv4 } from "node:net";
import { ArnFormat, CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";
import { applyStandardTags, requireEnvVar } from "./stackUtils";

const approvedSubnets = (): string[] => {
  const subnets = [requireEnvVar("API_ALLOWED_CIDR_01"), requireEnvVar("API_ALLOWED_CIDR_02")];
  for (const subnet of subnets) {
    if (!subnet.startsWith("10.") || !subnet.endsWith(".0/24") || !isIPv4(subnet.slice(0, -3))) {
      throw new Error("Expected a private IPv4 /24 network");
    }
  }
  if (subnets[0] === subnets[1]) {
    throw new Error("Expected two distinct API networks");
  }
  return subnets;
};

/** Provides shared API connectivity across environments. */
export class ApiPrivateEndpointStack extends Stack {
  public readonly endpoint: ec2.InterfaceVpcEndpoint;

  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    const vpc = ec2.Vpc.fromVpcAttributes(this, "Vpc", {
      vpcId: requireEnvVar("VPC_ID"),
      availabilityZones: [`${this.region}a`, `${this.region}b`],
      privateSubnetIds: [requireEnvVar("SUBNET_ID_01"), requireEnvVar("SUBNET_ID_02")],
    });
    const securityGroup = new ec2.SecurityGroup(this, "EndpointSecurityGroup", {
      vpc,
      description: "Private API endpoint ingress",
      allowAllOutbound: false,
    });

    for (const cidr of approvedSubnets()) {
      securityGroup.addIngressRule(ec2.Peer.ipv4(cidr), ec2.Port.tcp(443), "Approved network");
    }

    applyStandardTags(securityGroup, "shared");

    this.endpoint = new ec2.InterfaceVpcEndpoint(this, "ApiEndpoint", {
      vpc,
      service: ec2.InterfaceVpcEndpointAwsService.APIGATEWAY,
      subnets: { subnets: vpc.privateSubnets },
      securityGroups: [securityGroup],
      privateDnsEnabled: false,
      open: false,
    });
    // Per-API policies bind this endpoint; referencing API IDs here would create a stack cycle.
    this.endpoint.addToPolicy(
      new iam.PolicyStatement({
        principals: [new iam.AnyPrincipal()],
        actions: ["execute-api:Invoke"],
        resources: [
          this.formatArn({
            service: "execute-api",
            resource: "*",
            resourceName: "*",
            arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
          }),
        ],
      }),
    );
    applyStandardTags(this.endpoint, "shared");

    new CfnOutput(this, "PrivateApiVpcEndpointId", { value: this.endpoint.vpcEndpointId });
    new CfnOutput(this, "PrivateApiEndpointSecurityGroupId", {
      value: securityGroup.securityGroupId,
    });
  }
}
