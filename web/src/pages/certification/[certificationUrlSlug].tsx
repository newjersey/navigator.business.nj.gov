import {
  type CertificationUrlSlugParameter,
  loadAllCertificationUrlSlugs,
  loadCertificationByUrlSlug,
} from "@businessnjgovnavigator/shared/static";
import type { Certification } from "@businessnjgovnavigator/shared/types";
import type { GetStaticPathsResult, GetStaticPropsResult } from "next";
import type { ReactElement } from "react";
import { Content } from "@/components/Content";
import { HorizontalLine } from "@/components/HorizontalLine";
import { SingleCtaLink } from "@/components/njwds-extended/cta/SingleCtaLink";
import { Heading } from "@/components/njwds-extended/Heading";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageSeo } from "@/components/Seo";
import { TaskSidebarPageLayout } from "@/components/TaskSidebarPageLayout";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { getNaicsDisplayMd } from "@/lib/domain-logic/getNaicsDisplayMd";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import { templateEval } from "@/lib/utils/helpers";

interface Props {
  certification: Certification;
}

export const CertificationElement = (props: { certification: Certification }): ReactElement => {
  const { business } = useUserData();

  const addNaicsCodeData = (contentMd: string): string => {
    const naicsCode = business?.profileData.naicsCode || "";
    const naicsTemplateValue = getNaicsDisplayMd(naicsCode);
    return templateEval(contentMd, { naicsCode: naicsTemplateValue });
  };

  return (
    <>
      <div className="min-height-38rem">
        <div className="margin-bottom-2">
          {props.certification.name && <Heading level={1}>{props.certification.name}</Heading>}
        </div>
        {props.certification.summaryDescriptionMd && (
          <Content>{props.certification.summaryDescriptionMd}</Content>
        )}
        <HorizontalLine />
        {props.certification.contentMd && (
          <Content>{addNaicsCodeData(props.certification.contentMd)}</Content>
        )}
      </div>
      {props.certification.callToActionLink && props.certification.callToActionText && (
        <SingleCtaLink
          link={props.certification.callToActionLink}
          text={props.certification.callToActionText}
        />
      )}
    </>
  );
};

const CertificationPage = (props: Props): ReactElement => {
  return (
    <>
      {props.certification.name && <PageSeo title={getNextSeoTitle(props.certification.name)} />}
      <PageSkeleton showNavBar showSidebar hideMiniRoadmap>
        <TaskSidebarPageLayout hideMiniRoadmap={true}>
          <CertificationElement certification={props.certification} />
        </TaskSidebarPageLayout>
      </PageSkeleton>
    </>
  );
};

export const getStaticPaths = (): GetStaticPathsResult<CertificationUrlSlugParameter> => {
  const paths = loadAllCertificationUrlSlugs();
  return {
    paths,
    fallback: false,
  };
};

export const getStaticProps = ({
  params,
}: {
  params: CertificationUrlSlugParameter;
}): GetStaticPropsResult<Props> => {
  return {
    props: {
      certification: loadCertificationByUrlSlug(params.certificationUrlSlug),
    },
  };
};

export default CertificationPage;
