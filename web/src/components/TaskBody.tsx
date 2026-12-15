import type { Business } from "@businessnjgovnavigator/shared/";
import type { Roadmap, Task } from "@businessnjgovnavigator/shared/types";
import type { ReactElement } from "react";
import { TaskElement } from "@/components/TaskElement";
import { UnlockedBy } from "@/components/tasks/UnlockedBy";
import { getNaicsDisplayMd } from "@/lib/domain-logic/getNaicsDisplayMd";
import { templateEval } from "@/lib/utils/helpers";
import { getModifiedTaskContent } from "@/lib/utils/roadmap-helpers";

interface Props {
  task: Task;
  business?: Business;
  roadmap?: Roadmap;
}
export const TaskBody = (props: Props): ReactElement => {
  const addNaicsCodeData = (contentMd: string): string => {
    const naicsCode = props.business?.profileData.naicsCode || "";
    const naicsTemplateValue = getNaicsDisplayMd(naicsCode);
    return templateEval(contentMd, { naicsCode: naicsTemplateValue });
  };

  const updatedTask = {
    ...props.task,
    contentMd: addNaicsCodeData(getModifiedTaskContent(props.roadmap, props.task, "contentMd")),
    callToActionLink: getModifiedTaskContent(props.roadmap, props.task, "callToActionLink"),
    callToActionText: getModifiedTaskContent(props.roadmap, props.task, "callToActionText"),
  };

  return <TaskElement task={updatedTask}>{<UnlockedBy task={props.task} />}</TaskElement>;
};
