import {
  formationTaskId,
  type HousingMunicipality,
  type Municipality,
} from "@businessnjgovnavigator/shared";
import {
  loadAllHousingMunicipalities,
  loadAllMunicipalities,
  loadAllTaskUrlSlugs,
  loadFormationDbaContent,
  loadTaskByUrlSlug,
  type TaskUrlSlugParameter,
} from "@businessnjgovnavigator/shared/static";
import type { FormationDbaDisplayContent, Task } from "@businessnjgovnavigator/shared/types";
import type { GetStaticPathsResult, GetStaticPropsResult } from "next";
import { useRouter } from "next/compat/router";
import { type ReactElement, useMemo } from "react";
import { Icon } from "@/components/njwds/Icon";
import { UnStyledButton } from "@/components/njwds-extended/UnStyledButton";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageCircularIndicator } from "@/components/PageCircularIndicator";
import { PageSeo } from "@/components/Seo";
import { TaskPageSwitchComponent } from "@/components/TaskPageSwitchComponent";
import { TaskSidebarPageLayout } from "@/components/TaskSidebarPageLayout";
import { HousingMunicipalitiesContext } from "@/contexts/housingMunicipalitiesContext";
import { MunicipalitiesContext } from "@/contexts/municipalitiesContext";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useRoadmap } from "@/lib/data-hooks/useRoadmap";
import { useUserData } from "@/lib/data-hooks/useUserData";
import { allowFormation } from "@/lib/domain-logic/allowFormation";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import { getUrlSlugs } from "@/lib/utils/roadmap-helpers";

interface Props {
  task: Task;
  displayContent: FormationDbaDisplayContent;
  municipalities: Municipality[];
  housingMunicipalities: HousingMunicipality[];
  noAuth?: boolean;
}

const TaskPage = (props: Props): ReactElement => {
  const router = useRouter();
  const { business } = useUserData();
  const { roadmap } = useRoadmap();
  const { previousUrlSlug, nextUrlSlug } = useMemo(() => {
    const arrayOfTasks = getUrlSlugs(roadmap);
    const currentUrlSlugIndex = arrayOfTasks.indexOf(props.task.urlSlug);
    return {
      previousUrlSlug: arrayOfTasks[currentUrlSlugIndex - 1],
      nextUrlSlug: arrayOfTasks[currentUrlSlugIndex + 1],
    };
  }, [props.task.urlSlug, roadmap]);
  const { Config } = useConfig();
  const renderLoadingState = !props.noAuth && (!business || !roadmap);

  const renderNextAndPreviousButtons = (): ReactElement | undefined => {
    const isValidLegalStructure = allowFormation(
      business?.profileData.legalStructureId,
      business?.profileData.businessPersona,
    );
    if (props.task.id === formationTaskId && isValidLegalStructure) {
      return undefined;
    }

    return (
      <div
        className={`flex flex-row ${
          previousUrlSlug ? "flex-justify" : "flex-justify-end"
        } margin-top-2 `}
        data-testid="nextAndPreviousButtons"
      >
        {previousUrlSlug && (
          <UnStyledButton
            onClick={(): void => {
              router?.push(`/tasks/${previousUrlSlug}`);
            }}
          >
            <Icon className="usa-icon--size-4" iconName="navigate_before" />
            <span className="margin-left-2"> {Config.taskDefaults.previousTaskButtonText}</span>
          </UnStyledButton>
        )}
        {nextUrlSlug && (
          <UnStyledButton
            dataTestid={"nextUrlSlugButton"}
            onClick={(): void => {
              router?.push(`/tasks/${nextUrlSlug}`);
            }}
          >
            <span className="margin-right-2">{Config.taskDefaults.nextTaskButtonText}</span>
            <Icon className="usa-icon--size-4" iconName="navigate_next" />
          </UnStyledButton>
        )}
      </div>
    );
  };

  if (props.noAuth) {
    return (
      <>
        <PageSeo title={getNextSeoTitle(props.task.name)} />
        <PageSkeleton showNavBar={false} showSidebar={false} task={props.task}>
          <TaskSidebarPageLayout
            task={props.task}
            belowBoxComponent={renderNextAndPreviousButtons()}
            hideMiniRoadmap
            showBackButton={false}
          >
            {renderLoadingState && <PageCircularIndicator />}
            {!renderLoadingState && (
              <TaskPageSwitchComponent
                task={props.task}
                business={business}
                displayContent={props.displayContent}
                roadmap={roadmap}
              />
            )}
          </TaskSidebarPageLayout>
        </PageSkeleton>
      </>
    );
  }

  return (
    <MunicipalitiesContext.Provider value={{ municipalities: props.municipalities }}>
      <HousingMunicipalitiesContext.Provider
        value={{ municipalities: props.housingMunicipalities }}
      >
        <PageSeo title={getNextSeoTitle(props.task.name)} />
        <PageSkeleton showNavBar showSidebar task={props.task}>
          <TaskSidebarPageLayout
            task={props.task}
            belowBoxComponent={renderNextAndPreviousButtons()}
          >
            {renderLoadingState && <PageCircularIndicator />}
            {!renderLoadingState && (
              <TaskPageSwitchComponent
                task={props.task}
                business={business}
                displayContent={props.displayContent}
                roadmap={roadmap}
              />
            )}
          </TaskSidebarPageLayout>
        </PageSkeleton>
      </HousingMunicipalitiesContext.Provider>
    </MunicipalitiesContext.Provider>
  );
};

export const getStaticPaths = (): GetStaticPathsResult<TaskUrlSlugParameter> => {
  const paths = loadAllTaskUrlSlugs();
  return {
    paths,
    fallback: false,
  };
};

export const getStaticProps = ({
  params,
}: {
  params: TaskUrlSlugParameter;
}): GetStaticPropsResult<Props> => {
  return {
    props: {
      task: loadTaskByUrlSlug(params.taskUrlSlug),
      displayContent: loadFormationDbaContent(),
      municipalities: loadAllMunicipalities(),
      housingMunicipalities: loadAllHousingMunicipalities(),
      noAuth: params.taskUrlSlug === "xray-reg",
    },
  };
};

export default TaskPage;
