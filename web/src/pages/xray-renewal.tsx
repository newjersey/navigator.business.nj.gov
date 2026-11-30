import { loadXrayRenewalCalendarEvent } from "@businessnjgovnavigator/shared/static";
import type { XrayRenewalCalendarEventType } from "@businessnjgovnavigator/shared/types";
import type { GetStaticPropsResult } from "next";
import type { ReactElement } from "react";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageSeo } from "@/components/Seo";
import { TaskSidebarPageLayout } from "@/components/TaskSidebarPageLayout";
import { Xray } from "@/components/xray/Xray";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";

interface Props {
  renewal: XrayRenewalCalendarEventType;
}

const XrayRenewalCalendarEvent = (props: Props): ReactElement => {
  const renewalName = props.renewal.name;

  return (
    <>
      <PageSeo title={getNextSeoTitle(renewalName)} />
      <PageSkeleton showNavBar showSidebar hideMiniRoadmap>
        <TaskSidebarPageLayout hideMiniRoadmap={true}>
          <Xray renewal={props.renewal} />
        </TaskSidebarPageLayout>
      </PageSkeleton>
    </>
  );
};

export const getStaticProps = (): GetStaticPropsResult<Props> => {
  return {
    props: {
      renewal: loadXrayRenewalCalendarEvent(),
    },
  };
};

export default XrayRenewalCalendarEvent;
