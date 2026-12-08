import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { ApiPrivateEndpointStack } from "../lib/apiPrivateEndpointStack";

const createTemplate = (): Template => {
  const stack = new ApiPrivateEndpointStack(new App(), "EndpointStack", {
    env: { account: "123456789012", region: "us-east-1" },
  });
  return Template.fromStack(stack);
};

describe("ApiPrivateEndpointStack", () => {
  const originalEnvironment = { ...process.env };

  beforeEach(() => {
    process.env.VPC_ID = "vpc-1234567890abcdef0";
    process.env.SUBNET_ID_01 = "subnet-11111111111111111";
    process.env.SUBNET_ID_02 = "subnet-22222222222222222";
    process.env.API_ALLOWED_CIDR_01 = "10.0.1.0/24";
    process.env.API_ALLOWED_CIDR_02 = "10.0.2.0/24";
  });

  afterEach(() => {
    process.env = { ...originalEnvironment };
  });

  test("only accepts HTTPS from the two configured networks", () => {
    const template = createTemplate();
    const https = { IpProtocol: "tcp", FromPort: 443, ToPort: 443 };
    expect(template.findResources("AWS::EC2::SecurityGroupIngress")).toEqual({});
    template.hasResourceProperties("AWS::EC2::SecurityGroup", {
      SecurityGroupIngress: Match.arrayEquals([
        Match.objectLike({ ...https, CidrIp: "10.0.1.0/24" }),
        Match.objectLike({ ...https, CidrIp: "10.0.2.0/24" }),
      ]),
    });
  });

  test.each(["", "0.0.0.0/0", "10.0.1.0/24"])("rejects an invalid second network: %s", (cidr) => {
    process.env.API_ALLOWED_CIDR_02 = cidr;
    expect(createTemplate).toThrow(/Missing required env var|Expected/);
  });

  test("uses only the dedicated group and preserves public DNS", () => {
    const template = createTemplate();
    const group = template.getResourceId("AWS::EC2::SecurityGroup");
    expect(Object.keys(template.findResources("AWS::EC2::VPCEndpoint"))).toHaveLength(1);
    template.hasResourceProperties("AWS::EC2::VPCEndpoint", {
      PrivateDnsEnabled: false,
      SecurityGroupIds: [{ "Fn::GetAtt": [group, "GroupId"] }],
      PolicyDocument: {
        Statement: [
          {
            Action: "execute-api:Invoke",
            Effect: "Allow",
            Resource: {
              "Fn::Join": [
                "",
                ["arn:", { Ref: "AWS::Partition" }, ":execute-api:us-east-1:123456789012:*/*"],
              ],
            },
          },
        ],
      },
    });
  });
});
