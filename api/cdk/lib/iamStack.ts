import { API_SERVICE_NAME } from "@businessnjgovnavigator/api/src/libs/constants";
import { RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";
import {
  AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY,
  BUSINESSES_TABLE,
  DEV_STAGE,
  DOCUMENT_S3_BUCKET_NAME,
  LEGACY_AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY,
  MESSAGES_TABLE,
  PROD_STAGE,
  STAGING_STAGE,
  USERS_TABLE,
} from "./constants";
import { applyStandardTags } from "./stackUtils";

export interface IamStackProps extends StackProps {
  stage: string;
}

export class IamStack extends Stack {
  readonly serviceName: string;
  public readonly role: iam.Role;
  public readonly backupRole?: iam.Role;
  public readonly taxKMSRole?: iam.Role;
  public readonly authRole?: iam.Role;
  public readonly unauthRole?: iam.Role;
  public readonly githubOidcRole?: iam.Role;

  get requiredBackupRole(): iam.Role {
    if (!this.backupRole) {
      throw new Error(
        "IamStack creates the backup role only for the dev, staging, and prod stages",
      );
    }
    return this.backupRole;
  }

  constructor(scope: Construct, id: string, props: IamStackProps) {
    super(scope, id, props);
    this.serviceName = API_SERVICE_NAME;

    const isIamCreatedForDevStagingProdOnly =
      props.stage === DEV_STAGE || props.stage === STAGING_STAGE || props.stage === PROD_STAGE;

    const deployRoleAllowlist: Record<string, string[]> = {
      dev: ["dev", "testing", "content"],
      staging: ["staging"],
      prod: ["prod"],
    };

    const allowedStages = deployRoleAllowlist[props.stage] ?? [];
    const shouldCreateDeployRoles = props.stage !== "local";

    if (isIamCreatedForDevStagingProdOnly) {
      const githubOidcProvider = iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
        this,
        "GitHubOIDC",
        `arn:aws:iam::${this.account}:oidc-provider/token.actions.githubusercontent.com`,
      );

      this.githubOidcRole = new iam.Role(this, "GitHubOidcRole", {
        roleName: "bfs_github_actions_oidc_role",
        assumedBy: new iam.FederatedPrincipal(
          githubOidcProvider.openIdConnectProviderArn,
          {
            StringEquals: {
              "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
            },
            StringLike: {
              "token.actions.githubusercontent.com:sub": [
                "repo:newjersey/app.permits.nj.gov:ref:refs/heads/main",
                "repo:newjersey/app.permits.nj.gov:environment:testing",
                "repo:newjersey/app.permits.nj.gov:environment:dev",
                "repo:newjersey/app.permits.nj.gov:environment:staging",
                "repo:newjersey/app.permits.nj.gov:environment:prod",
                "repo:newjersey/business-data-warehouse-cdk:ref:refs/heads/main",
                "repo:newjersey/business-data-warehouse-cdk:environment:dev",
                "repo:newjersey/business-data-warehouse-cdk:environment:staging",
                "repo:newjersey/business-data-warehouse-cdk:environment:production",
              ],
            },
          },
          "sts:AssumeRoleWithWebIdentity",
        ),
      });

      this.githubOidcRole.addToPolicy(
        new iam.PolicyStatement({
          actions: ["sts:AssumeRole"],
          resources: [
            ...allowedStages.map(
              (stage) =>
                `arn:aws:iam::${this.account}:role/njbfs-business-data-warehouse-deploy-${stage}`,
            ),
            ...allowedStages.map(
              (stage) => `arn:aws:iam::${this.account}:role/njbfs-permits-deploy-${stage}`,
            ),
          ],
        }),
      );

      applyStandardTags(this.githubOidcRole, props.stage);

      const backupRole = new iam.Role(this, "backupRole", {
        assumedBy: new iam.ServicePrincipal("backup.amazonaws.com"),
        roleName: `Backups`,
        description: `Role For Backup Service`,
      });

      backupRole.addManagedPolicy(
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          "service-role/AWSBackupServiceRolePolicyForBackup",
        ),
      );
      backupRole.addManagedPolicy(
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          "service-role/AWSBackupServiceRolePolicyForRestores",
        ),
      );

      applyStandardTags(backupRole, props.stage);
      this.backupRole = backupRole;

      const taxKMSRole = new iam.Role(this, "taxKMSRole", {
        assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
        roleName: "iamRoleForTaxIdEncryptionAndHashing",
        description: `Role For Lambda Functions To Access KMS Key For Encrypting, Hashing Tax Ids`,
      });

      applyStandardTags(taxKMSRole, props.stage);
      this.taxKMSRole = taxKMSRole;

      const identityPoolIds: string[] =
        props.stage === DEV_STAGE
          ? (process.env.SHARED_IDENTITY_POOL_IDS?.split(",").map((id) => id.trim()) ?? [])
          : process.env.COGNITO_IDENTITY_POOL_ID
            ? [process.env.COGNITO_IDENTITY_POOL_ID]
            : [];

      if (props.stage === DEV_STAGE && identityPoolIds.length === 0) {
        throw new Error("SHARED_IDENTITY_POOL_IDS must be set for dev");
      }

      if (props.stage !== DEV_STAGE && identityPoolIds.length === 0) {
        throw new Error("COGNITO_IDENTITY_POOL_ID must be set for this stage");
      }

      const authRole = new iam.Role(this, "navigatorAuthRole", {
        roleName: "navigator_authRole",
        assumedBy: new iam.FederatedPrincipal(
          "cognito-identity.amazonaws.com",
          {
            StringEquals: {
              "cognito-identity.amazonaws.com:aud": identityPoolIds,
            },
            "ForAnyValue:StringLike": {
              "cognito-identity.amazonaws.com:amr": "authenticated",
            },
          },
          "sts:AssumeRoleWithWebIdentity",
        ),
      });

      authRole.applyRemovalPolicy(RemovalPolicy.RETAIN);
      applyStandardTags(authRole, props.stage);
      this.authRole = authRole;

      const unauthRole = new iam.Role(this, "navigatorUnauthRole", {
        roleName: "navigator_unauthRole",
        assumedBy: new iam.FederatedPrincipal(
          "cognito-identity.amazonaws.com",
          {
            StringEquals: {
              "cognito-identity.amazonaws.com:aud": identityPoolIds,
            },
            "ForAnyValue:StringLike": {
              "cognito-identity.amazonaws.com:amr": "unauthenticated",
            },
          },
          "sts:AssumeRoleWithWebIdentity",
        ),
      });

      unauthRole.applyRemovalPolicy(RemovalPolicy.RETAIN);
      applyStandardTags(unauthRole, props.stage);
      this.unauthRole = unauthRole;
    }

    const putMetricDataPolicyInCloudwatch = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      sid: "PutMetricDataForCloudwatchResources",
      actions: ["cloudwatch:PutMetricData"],
      resources: ["*"],
    });

    const snsPublishPolicyToCmsAlertTopic = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      sid: "SnsPublishPolicyToCmsAlertTopic",
      actions: ["sns:Publish"],
      resources: [`arn:aws:sns:${this.region}:${this.account}:bfs-navigator-dev-cms-alert-topic`],
    });

    const messagingServiceInvokePolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["lambda:InvokeFunction"],
      resources: [
        `arn:aws:lambda:${this.region}:*:function:${this.serviceName}-${props.stage}-messagingService`,
      ],
      sid: "InvokeMessagingServiceLambda",
    });

    const employerRatesInvokePolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["lambda:InvokeFunction"],
      resources: [
        `arn:aws:lambda:${this.region}:*:function:${this.serviceName}-${props.stage}-employerRates`,
      ],
      sid: "InvokeEmployerRatesLambda",
    });

    const dcaLicenseStatusInvokePolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["lambda:InvokeFunction"],
      resources: [
        `arn:aws:lambda:${this.region}:*:function:${this.serviceName}-${props.stage}-dcaLicenseStatus`,
      ],
      sid: "InvokeDcaLicenseStatusLambda",
    });

    const secretsManagerPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      sid: "SecretsManagerGetSecretValue",
      actions: ["secretsmanager:GetSecretValue"],
      resources: [`arn:aws:secretsmanager:${this.region}:*:secret:*`],
    });

    const s3WritePolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["s3:PutObject", "s3:ListBucket", "s3:GetObject"],
      resources: [`arn:aws:s3:::${DOCUMENT_S3_BUCKET_NAME}-${props.stage}/*`],
      sid: "S3PermissionForDocumentsStorageBucket",
    });

    const ssmPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["ssm:GetParameter", "ssm:PutParameter"],
      resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter/${props.stage}/*`],
      sid: "SSMParameterPermissions",
    });

    const dynamoPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: [
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:PartiQLSelect",
        "dynamodb:TransactWriteItems",
      ],
      resources: [
        `arn:aws:dynamodb:${this.region}:*:table/${USERS_TABLE}-${props.stage}`,
        `arn:aws:dynamodb:${this.region}:*:table/${USERS_TABLE}-${props.stage}/index/*`,
        `arn:aws:dynamodb:${this.region}:*:table/${BUSINESSES_TABLE}-${props.stage}`,
        `arn:aws:dynamodb:${this.region}:*:table/${BUSINESSES_TABLE}-${props.stage}/index/*`,
        `arn:aws:dynamodb:${this.region}:*:table/${MESSAGES_TABLE}-${props.stage}`,
        `arn:aws:dynamodb:${this.region}:*:table/${MESSAGES_TABLE}-${props.stage}/index/*`,
      ],
      sid: "DynamoDBAccessPolicy",
    });

    const sendEmailPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["ses:sendEmail", "ses:sendRawEmail"],
      resources: [
        `arn:aws:ses:${this.region}:${this.account}:identity/business.nj.gov`,
        `arn:aws:ses:${this.region}:${this.account}:configuration-set/*`,
      ],
    });

    const kmsEncryptPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["kms:Encrypt", "kms:Decrypt", "kms:GenerateDataKey"],
      resources: [AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY, LEGACY_AWS_CRYPTO_TAX_ID_ENCRYPTION_KEY],
    });

    const loggingPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: [
        "logs:CreateLogStream",
        "logs:CreateLogGroup",
        "logs:TagResource",
        "logs:PutLogEvents",
      ],
      resources: [
        `arn:aws:logs:${this.region}:${this.account}:log-group:/aws/lambda/${this.serviceName}-${props.stage}*:*`,
        `arn:aws:logs:${this.region}:${this.account}:log-group:/aws/lambda/${this.serviceName}-${props.stage}*:*:*`,
      ],
      sid: "CloudWatchLogsPermissions",
    });

    const s3ReadPolicy = new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ["s3:GetObject"],
      resources: ["arn:aws:s3:::*/*"],
    });

    const lambdaRole = new iam.Role(this, "lambdaRole", {
      assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
      roleName: `${this.serviceName}-${props.stage}-lambdaRole`,
      description: `Role For ${this.serviceName} Lambda Functions`,
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName("CloudWatchLogsFullAccess"),
        iam.ManagedPolicy.fromAwsManagedPolicyName("service-role/AWSLambdaVPCAccessExecutionRole"),
      ],
    });

    const inlinePolicies: iam.PolicyStatement[] = [
      putMetricDataPolicyInCloudwatch,
      secretsManagerPolicy,
      s3WritePolicy,
      ssmPolicy,
      dynamoPolicy,
      loggingPolicy,
      s3ReadPolicy,
      kmsEncryptPolicy,
      messagingServiceInvokePolicy,
      employerRatesInvokePolicy,
      dcaLicenseStatusInvokePolicy,
      sendEmailPolicy,
    ];

    const appLogGroups = ["NavigatorWebService", "NavigatorDBClient", "HealthCheckService"];

    for (const group of appLogGroups) {
      const logGroupArn = `arn:aws:logs:${this.region}:${this.account}:log-group:/${group}/*:log-stream:*`;

      lambdaRole.addToPrincipalPolicy(
        new iam.PolicyStatement({
          effect: iam.Effect.ALLOW,
          actions: [
            "logs:CreateLogGroup",
            "logs:CreateLogStream",
            "logs:DescribeLogStreams",
            "logs:PutLogEvents",
          ],
          resources: [logGroupArn],
          sid: `${group.replace("/", "")}LogAccessPolicy`,
        }),
      );
    }
    for (const policy of inlinePolicies) {
      lambdaRole.addToPrincipalPolicy(policy);
    }
    if (props.stage === DEV_STAGE) {
      lambdaRole.addToPrincipalPolicy(snsPublishPolicyToCmsAlertTopic);
    }
    applyStandardTags(lambdaRole, props.stage);

    this.role = lambdaRole;

    const githubRoleArn = this.githubOidcRole
      ? this.githubOidcRole.roleArn
      : `arn:aws:iam::${this.account}:role/bfs_github_actions_oidc_role`;
    if (shouldCreateDeployRoles) {
      const permitsDeployRole = new iam.Role(this, "PermitsDeployRole", {
        roleName: `njbfs-permits-deploy-${props.stage}`,
        assumedBy: new iam.ArnPrincipal(githubRoleArn),
        description: `Deploy role for app.permits.nj.gov repo`,
      });

      const warehouseDeployRole = new iam.Role(this, "WarehouseDeployRole", {
        roleName: `njbfs-business-data-warehouse-deploy-${props.stage}`,
        assumedBy: new iam.ArnPrincipal(githubRoleArn),
        description: `Deploy role for Business Data Warehouse`,
      });

      // Permissions are intentionally broad to allow for bootstrap for data warehouse project.
      warehouseDeployRole.addToPolicy(
        new iam.PolicyStatement({
          actions: [
            "s3:*",
            "dynamodb:*",
            "glue:*",
            "athena:*",
            "sns:*",
            "events:*",
            "cloudwatch:*",
            "logs:*",
            "kms:*",
            "lambda:*",
            "cloudformation:*",
            "states:*",
            "iam:CreateRole",
            "iam:DeleteRole",
            "iam:UpdateRole",
            "iam:UpdateAssumeRolePolicy",
            "iam:PutRolePolicy",
            "iam:DeleteRolePolicy",
            "iam:AttachRolePolicy",
            "iam:DetachRolePolicy",
            "iam:TagRole",
            "iam:UntagRole",
            "iam:GetRole",
            "iam:GetRolePolicy",
            "iam:ListRolePolicies",
            "iam:ListAttachedRolePolicies",
            "iam:PassRole",
            "iam:CreateServiceLinkedRole",
            "ssm:GetParameter",
            "ssm:GetParameters",
            "ssm:PutParameter",
            "ssm:DeleteParameter",
            "ecr:*",
          ],
          resources: ["*"],
        }),
      );

      applyStandardTags(warehouseDeployRole, props.stage);

      permitsDeployRole.addToPolicy(
        new iam.PolicyStatement({
          actions: [
            "cloudformation:*",
            "ec2:Describe*",
            "ec2:CreateVpc",
            "ec2:DeleteVpc",
            "ec2:CreateSubnet",
            "ec2:DeleteSubnet",
            "ec2:CreateRouteTable",
            "ec2:DeleteRouteTable",
            "ec2:AssociateRouteTable",
            "ec2:DisassociateRouteTable",
            "ec2:CreateInternetGateway",
            "ec2:AttachInternetGateway",
            "ec2:DetachInternetGateway",
            "ec2:DeleteInternetGateway",
            "ec2:CreateNatGateway",
            "ec2:DeleteNatGateway",
            "ec2:AllocateAddress",
            "ec2:ReleaseAddress",
            "ec2:CreateSecurityGroup",
            "ec2:DeleteSecurityGroup",
            "ec2:AuthorizeSecurityGroupIngress",
            "ec2:AuthorizeSecurityGroupEgress",
            "ec2:RevokeSecurityGroupIngress",
            "ec2:RevokeSecurityGroupEgress",
            "ec2:CreateTags",
            "ec2:DeleteTags",
            "rds:*",
            "secretsmanager:*",
            "iam:PassRole",
            "logs:*",
            "kms:*",
            "elasticache:*",
          ],
          resources: ["*"],
        }),
      );
      applyStandardTags(permitsDeployRole, props.stage);
    }
  }
}
