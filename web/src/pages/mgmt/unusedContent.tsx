import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import type { GetServerSidePropsResult } from "next";
import { type ReactElement, useState } from "react";
import { MgmtAuth } from "@/components/auth/MgmtAuth";
import { SingleColumnContainer } from "@/components/njwds/SingleColumnContainer";
import { Heading } from "@/components/njwds-extended/Heading";
import { PrimaryButton } from "@/components/njwds-extended/PrimaryButton";
import { PageSkeleton } from "@/components/njwds-layout/PageSkeleton";
import { PageSeo } from "@/components/Seo";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";
import { findDeadLicenseTasks, findDeadTasks } from "@/lib/static/admin/findDeadLinks";

interface Props {
  deadTasks: string[];
  deadLicenseTasks: string[];
  noAuth: boolean;
}

const UnusedContent = (props: Props): ReactElement => {
  const [isAuthed, setIsAuthed] = useState<boolean>(false);
  const [password, setPassword] = useState<string>("");
  const config = getMergedConfig();

  const generateContent = (): string => {
    let unusedTasksOutput = "Unused Tasks \n\n";

    unusedTasksOutput = `${unusedTasksOutput}\n\n Tasks:`;
    for (const deadTasks of props.deadTasks) {
      unusedTasksOutput = `${unusedTasksOutput}\n\n ${deadTasks}`;
    }

    unusedTasksOutput = `${unusedTasksOutput}\n\n License Tasks:`;
    for (const deadLicenseTask of props.deadLicenseTasks) {
      unusedTasksOutput = `${unusedTasksOutput}\n\n ${deadLicenseTask}`;
    }

    return unusedTasksOutput;
  };

  const handleDownloadClick = (): void => {
    const content = generateContent();

    const blob = new Blob([content], { type: "text/plain" });
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = "unusedTasks.txt";
    link.textContent = "Download Text File";

    document.body.append(link);
    link.click();

    URL.revokeObjectURL(blobUrl);
    link.remove();
  };

  const authedView = (
    <>
      <h1>Dead Content</h1>
      <PrimaryButton onClick={handleDownloadClick} isColor={"primary"}>
        Click Here to Download, as a txt file
      </PrimaryButton>
      <Heading level={2} data-testid="dl-task-header">
        Tasks not referenced in any the application:
      </Heading>
      <ul>
        {props.deadTasks.map((task, i) => {
          // biome-ignore lint/suspicious/noArrayIndexKey: stateless rows from one unused-content report, never reordered
          return <li key={i}>{task}</li>;
        })}
      </ul>

      <Heading level={2} data-testid="dl-task-header">
        License Tasks not referenced in any the application:
      </Heading>
      <ul>
        {props.deadLicenseTasks.map((licenseTasks, i) => {
          // biome-ignore lint/suspicious/noArrayIndexKey: stateless rows from one unused-content report, never reordered
          return <li key={i}>{licenseTasks}</li>;
        })}
      </ul>

      {/* This is dangerous and misleading, because any md content can have contextual info links and this does not check all md content */}
      {/* future refactor to leverage search tool functions to search all content for a regex matching contextual info */}
      {/*

      <Heading level={2}>Contextual infos not referenced anywhere:</Heading>
      <ul>
        {props.deadContextualInfo.map((info, i) => {
          return <li key={i}>{info}</li>;
        })}
      </ul> */}
    </>
  );

  return (
    <PageSkeleton>
      <PageSeo title={getNextSeoTitle(config.pagesMetadata.deadLinksTitle)} noindex={true} />
      <main>
        <SingleColumnContainer>
          {isAuthed ? (
            authedView
          ) : (
            <MgmtAuth password={password} setIsAuthed={setIsAuthed} setPassword={setPassword} />
          )}
        </SingleColumnContainer>
      </main>
    </PageSkeleton>
  );
};

export const getServerSideProps = async (): Promise<GetServerSidePropsResult<Props>> => {
  const buildCheckDeadPages =
    (process.env.CHECK_DEAD_LINKS && process.env.CHECK_DEAD_LINKS === "true") || false;
  return buildCheckDeadPages
    ? {
        props: {
          deadTasks: await findDeadTasks(),
          deadLicenseTasks: await findDeadLicenseTasks(),
          // deadContextualInfo: await findDeadContextualInfo(),
          noAuth: true,
        },
      }
    : { notFound: true };
};

export default UnusedContent;
