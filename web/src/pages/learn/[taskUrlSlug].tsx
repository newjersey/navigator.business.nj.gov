import { type ConfigType, getMergedConfig } from "@businessnjgovnavigator/shared";
import type { GetStaticPaths, GetStaticProps } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import type { ReactElement } from "react";
import { DualTrackRoadmapSidebarPageLayout } from "@/components/DualTrackRoadmapSidebarPageLayout";
import { BusinessStructure } from "@/components/learn/BusinessStructure";
import { FindNaics } from "@/components/learn/FindNaics";
import { FormBusiness } from "@/components/learn/FormBusiness";
import { GetEin } from "@/components/learn/GetEin";
import { OpenAccount } from "@/components/learn/OpenAccount";
import { RegisterTaxes } from "@/components/learn/RegisterTaxes";
import { Icon } from "@/components/njwds/Icon";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageSeo } from "@/components/Seo";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import analytics from "@/lib/utils/analytics";

interface Props {
  learnStep: LearnStep;
}

type LearnStep = ConfigType["dualTrackRoadmap"]["learnPages"]["steps"][number];

const LearnTaskPage = (props: Props): ReactElement => {
  const router = useRouter();
  const { Config } = useConfig();
  const learnSteps = Config.dualTrackRoadmap.learnPages.steps;
  const pageComponents: Record<LearnStep["id"], ReactElement> = {
    "business-structure": <BusinessStructure heading={props.learnStep.name} />,
    "find-naics": <FindNaics heading={props.learnStep.name} />,
    "form-business": <FormBusiness heading={props.learnStep.name} />,
    "get-ein": <GetEin heading={props.learnStep.name} />,
    "open-account": <OpenAccount />,
    "register-taxes": <RegisterTaxes heading={props.learnStep.name} />,
  };

  const getNextAndPreviousButtons = (): ReactElement | undefined => {
    const currentTaskIndex = learnSteps.findIndex((task) => task.id === props.learnStep.id);
    const previousTask = learnSteps[currentTaskIndex - 1];
    const nextTask = learnSteps[currentTaskIndex + 1];

    return (
      <div
        className={`flex flex-row ${
          previousTask ? "flex-justify" : "flex-justify-end"
        } margin-top-2`}
      >
        {previousTask && (
          <Link
            className="usa-button usa-button--unstyled width-auto font-weight-inherit font-size-inherit"
            href={`/learn/${previousTask.id}`}
            onClick={() => {
              analytics.event.learn_page.click.step_nav_click(
                "previous",
                learnSteps.findIndex((task) => task.id === props.learnStep.id) + 1,
                learnSteps.findIndex((task) => task.id === previousTask.id) + 1,
              );
            }}
          >
            <span className="display-flex flex-row flex-justify-center flex-align-center">
              <Icon className="usa-icon--size-4" iconName="navigate_before" />
              <span className="margin-left-2">{Config.dualTrackRoadmap.previousStepText}</span>
            </span>
          </Link>
        )}
        {nextTask && (
          <Link
            className="usa-button usa-button--unstyled width-auto font-weight-inherit font-size-inherit"
            href={`/learn/${nextTask.id}`}
            onClick={() => {
              analytics.event.learn_page.click.step_nav_click(
                "next",
                learnSteps.findIndex((task) => task.id === props.learnStep.id) + 1,
                learnSteps.findIndex((task) => task.id === nextTask.id) + 1,
              );
            }}
          >
            <span className="display-flex flex-row flex-justify-center flex-align-center">
              <span className="margin-right-2">{Config.dualTrackRoadmap.nextStepText}</span>
              <Icon className="usa-icon--size-4" iconName="navigate_next" />
            </span>
          </Link>
        )}
      </div>
    );
  };
  return (
    <>
      <PageSeo title={getNextSeoTitle(props.learnStep.name || "")} />
      <PageSkeleton showNavBar showSidebar hideMiniRoadmap>
        <DualTrackRoadmapSidebarPageLayout
          taskId={props.learnStep.id}
          belowBoxComponent={getNextAndPreviousButtons()}
        >
          <h1>
            {`${Config.dualTrackRoadmap.stepText} ${learnSteps.findIndex((step) => step.id === props.learnStep.id) + 1}`}
          </h1>
          <div className="margin-right-1">{pageComponents[props.learnStep.id]}</div>
          <div className="display-flex flex-justify-end margin-top-2">
            <button
              className="usa-button usa-button--primary display-flex flex-align-center text-left text-normal"
              data-testid="open-account-button"
              type="button"
              onClick={(): void => {
                analytics.event.learn_page.click.account_setup(
                  learnSteps.find((step) => step.id === props.learnStep.id)?.name || "",
                  Config.dualTrackRoadmap.learnPages.accountButtonHeading,
                );
                router?.push("/account-setup/");
              }}
            >
              <span>
                <span className="display-block text-bold padding-bottom-1">
                  {Config.dualTrackRoadmap.learnPages.accountButtonHeading}
                </span>
                <span className="display-block">
                  {Config.dualTrackRoadmap.learnPages.accountButtonText}
                </span>
              </span>
              <Icon className="usa-icon--size-4 margin-left-3" iconName="navigate_next" />
            </button>
          </div>
        </DualTrackRoadmapSidebarPageLayout>
      </PageSkeleton>
    </>
  );
};

export const getStaticPaths: GetStaticPaths = () => {
  const learnSteps = getMergedConfig().dualTrackRoadmap.learnPages.steps;

  return {
    paths: learnSteps.map((task) => ({
      params: { taskUrlSlug: task.id },
    })),
    fallback: false,
  };
};

export const getStaticProps: GetStaticProps<Props> = ({ params }) => {
  const taskUrlSlug = params?.taskUrlSlug;

  if (typeof taskUrlSlug !== "string") {
    return { notFound: true };
  }

  const learnStep = getMergedConfig().dualTrackRoadmap.learnPages.steps.find(
    (task) => task.id === taskUrlSlug,
  );

  if (!learnStep) {
    return { notFound: true };
  }

  return {
    props: {
      learnStep,
    },
  };
};

export default LearnTaskPage;
