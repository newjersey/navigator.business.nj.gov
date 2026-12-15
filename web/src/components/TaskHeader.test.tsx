import {
  type Business,
  formationTaskId,
  generateBusiness,
  generateUserDataForBusiness,
  type TaskProgress,
} from "@businessnjgovnavigator/shared";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import {
  generateFormationData,
  generateGetFilingResponse,
  generateUserData,
} from "@businessnjgovnavigator/shared/test";
import type { Task } from "@businessnjgovnavigator/shared/types";
import { createTheme, ThemeProvider } from "@mui/material";
import { fireEvent, render, screen } from "@testing-library/react";
import { TaskHeader } from "@/components/TaskHeader";
import { generateStep, generateTask } from "@/test/factories";
import { useMockRouter } from "@/test/mock/mockRouter";
import { useMockRoadmap } from "@/test/mock/mockUseRoadmap";
import {
  setupStatefulUserDataContext,
  WithStatefulUserData,
} from "@/test/mock/withStatefulUserData";

jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));

const renderTaskHeader = (task: Task, business?: Business, hideToDoCheckbox?: boolean): void => {
  render(
    <ThemeProvider theme={createTheme()}>
      <WithStatefulUserData
        initialUserData={business ? generateUserDataForBusiness(business) : generateUserData({})}
      >
        <TaskHeader hideToDoCheckbox={hideToDoCheckbox} task={task} />
      </WithStatefulUserData>
    </ThemeProvider>,
  );
};

const Config = getMergedConfig();

describe("<TaskHeader />", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useMockRoadmap({});
    useMockRouter({});
    setupStatefulUserDataContext();
  });

  it("displays required tag in header if task is required", () => {
    renderTaskHeader(generateTask({ required: true }));
    expect(screen.getByText(Config.taskDefaults.requiredLabelText)).toBeInTheDocument();
  });

  it("does not display required tag in header if task is not required", () => {
    renderTaskHeader(generateTask({ required: false }));
    expect(screen.queryByText(Config.taskDefaults.requiredLabelText)).not.toBeInTheDocument();
  });

  it("overrides required tag in header from task in roadmap", () => {
    const id = "123";
    const taskInRoadmap = generateTask({ id, required: false, stepNumber: 1 });
    const taskStaticGeneration = generateTask({ id, required: true });
    useMockRoadmap({
      steps: [generateStep({ stepNumber: 1, section: "PLAN" })],
      tasks: [taskInRoadmap],
    });
    renderTaskHeader(taskStaticGeneration);
    expect(screen.queryByText(Config.taskDefaults.requiredLabelText)).not.toBeInTheDocument();
  });

  it("locks task status if formation was completed through API", () => {
    const task = generateTask({ id: formationTaskId });
    const taskProgress: Record<string, TaskProgress> = { [formationTaskId]: "COMPLETED" };
    const formationData = generateFormationData({
      getFilingResponse: generateGetFilingResponse({ success: true }),
    });
    renderTaskHeader(task, generateBusiness({ taskProgress, formationData }));

    fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
    expect(screen.getByTestId("status-info-tooltip")).toBeInTheDocument();
  });

  it("shows the to-do checkbox by default", () => {
    renderTaskHeader(generateTask({ required: false }));
    expect(screen.getByRole("checkbox")).toBeInTheDocument();
  });

  it("hides the to-do checkbox and required tag when hideToDoCheckbox is true", () => {
    renderTaskHeader(generateTask({ required: true }), undefined, true);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(Config.taskDefaults.requiredLabelText)).not.toBeInTheDocument();
  });
});
