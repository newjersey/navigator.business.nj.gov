import {
  type Business,
  defaultDateFormat,
  formationTaskId,
  generateBusiness,
  generateFormationData,
  generateFormationSubmitResponse,
  generateProfileData,
  generateUserDataForBusiness,
  getCurrentDate,
  type TaskProgress,
  taxTaskId,
} from "@businessnjgovnavigator/shared";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import { createTheme, ThemeProvider } from "@mui/material";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TaskProgressCheckbox } from "@/components/TaskProgressCheckbox";
import { MunicipalitiesContext } from "@/contexts/municipalitiesContext";
import { ROUTES } from "@/lib/domain-logic/routes";
import { getTaskStatusUpdatedMessage } from "@/lib/utils/helpers";
import { selectDate } from "@/test/helpers/helpers-testing-library-selectors";
import { mockPush, useMockRouter } from "@/test/mock/mockRouter";
import { useMockRoadmap } from "@/test/mock/mockUseRoadmap";
import {
  currentBusiness,
  setupStatefulUserDataContext,
  userDataWasNotUpdated,
  WithStatefulUserData,
} from "@/test/mock/withStatefulUserData";

jest.mock("next/compat/router", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/data-hooks/useUserData", () => ({ useUserData: jest.fn() }));
jest.mock("@/lib/data-hooks/useRoadmap", () => ({ useRoadmap: jest.fn() }));
jest.mock("@/lib/roadmap/buildUserRoadmap", () => ({
  buildUserRoadmap: jest.fn(),
}));

const Config = getMergedConfig();

describe("<TaskProgressCheckbox />", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useMockRoadmap({});
    useMockRouter({});
    setupStatefulUserDataContext();
  });

  const renderTaskCheckbox = (taskId: string, initialBusiness: Business): void => {
    render(
      <MunicipalitiesContext.Provider value={{ municipalities: [] }}>
        <ThemeProvider theme={createTheme()}>
          <WithStatefulUserData initialUserData={generateUserDataForBusiness(initialBusiness)}>
            <TaskProgressCheckbox taskId={taskId} disabledTooltipText={undefined} />
          </WithStatefulUserData>
        </ThemeProvider>
      </MunicipalitiesContext.Provider>,
    );
  };

  it("displays To Do status when user data does not contain status", () => {
    renderTaskCheckbox("123", generateBusiness({}));
    expect(screen.getByText(Config.taskProgress.TO_DO)).toBeInTheDocument();
  });

  it("displays task status from user data", () => {
    const taskId = "123";
    const taskProgress: Record<string, TaskProgress> = {
      "some-id": "COMPLETED",
      [taskId]: "TO_DO",
    };
    renderTaskCheckbox(taskId, generateBusiness({ taskProgress }));
    expect(screen.getByText(Config.taskProgress.TO_DO)).toBeInTheDocument();
  });

  it("keeps the icon space empty in the checkbox while the task is To Do", () => {
    renderTaskCheckbox("123", generateBusiness({ taskProgress: { "123": "TO_DO" } }));
    const checkbox = screen.getByTestId("change-task-progress-checkbox");
    expect(within(checkbox).queryByRole("img", { hidden: true })).not.toBeInTheDocument();
    expect(within(checkbox).getByTestId("checkbox-icon-placeholder")).toHaveClass("usa-icon");
  });

  it("shows a check icon in the checkbox when the task is Completed", () => {
    renderTaskCheckbox("123", generateBusiness({ taskProgress: { "123": "COMPLETED" } }));
    const checkbox = screen.getByTestId("change-task-progress-checkbox");
    expect(within(checkbox).getByRole("img", { hidden: true }).innerHTML).toContain("#check");
  });

  it("updates task status when progress checkbox is clicked", async () => {
    const taskId = "123";
    const taskProgress: Record<string, TaskProgress> = {
      "some-id": "COMPLETED",
    };

    renderTaskCheckbox(taskId, generateBusiness({ taskProgress }));

    fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
    await waitFor(() => {
      return expect(currentBusiness().taskProgress).toEqual({
        "some-id": "COMPLETED",
        [taskId]: "COMPLETED",
      });
    });
    await screen.findByText(Config.taskProgress.COMPLETED);

    fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
    await waitFor(() => {
      return expect(currentBusiness().taskProgress).toEqual({
        "some-id": "COMPLETED",
        [taskId]: "TO_DO",
      });
    });
    await screen.findByText(Config.taskProgress.TO_DO);
  });

  it("shows a success snackbar when an option is selected", async () => {
    renderTaskCheckbox("123", generateBusiness({}));
    expect(screen.queryByText(getTaskStatusUpdatedMessage("COMPLETED"))).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
    await screen.findByText(getTaskStatusUpdatedMessage("COMPLETED"));
  });

  describe("tax registration warning modal", () => {
    it("shows the warning modal if the user tries to change status from completed", () => {
      const userData = generateBusiness({
        taskProgress: { [taxTaskId]: "COMPLETED" },
      });

      renderTaskCheckbox(taxTaskId, userData);
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      expect(
        screen.getByText(Config.registeredForTaxesModal.areYouSureTaxBody),
      ).toBeInTheDocument();
    });

    it("updates the task progress if the user continues in the warning modal", async () => {
      const userData = generateBusiness({
        taskProgress: { [taxTaskId]: "COMPLETED" },
      });

      renderTaskCheckbox(taxTaskId, userData);
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));

      fireEvent.click(screen.getByText(Config.registeredForTaxesModal.areYouSureTaxContinueButton));
      await screen.findByText(Config.taskProgress.TO_DO);
      expect(currentBusiness().taskProgress[taxTaskId]).toEqual("TO_DO");
    });

    it("doesn't update the task progress if the user cancels in the warning modal", async () => {
      const userData = generateBusiness({
        taskProgress: {
          [taxTaskId]: "COMPLETED",
        },
      });

      renderTaskCheckbox(taxTaskId, userData);
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      fireEvent.click(screen.getByText(Config.registeredForTaxesModal.areYouSureTaxCancelButton));
      expect(screen.getByText(Config.taskProgress.COMPLETED)).toBeInTheDocument();
      expect(userDataWasNotUpdated()).toBe(true);
    });
  });

  describe("formation completion", () => {
    it("opens formation date modal when task changed to complete", async () => {
      renderTaskCheckbox(formationTaskId, generateBusiness({}));
      expect(screen.queryByText(Config.formationDateModal.header)).not.toBeInTheDocument();
      await selectCompleted();
      expect(screen.getByText(Config.formationDateModal.header)).toBeInTheDocument();
    });

    it("does not open modal when task changed to TO_DO", () => {
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          taskProgress: { [formationTaskId]: "COMPLETED" },
        }),
      );
      expect(screen.queryByText(Config.formationDateModal.header)).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      expect(screen.queryByText(Config.formationDateModal.header)).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      expect(screen.queryByText(Config.formationDateModal.header)).not.toBeInTheDocument();
    });

    it("does not update status when modal opens", async () => {
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          taskProgress: { [formationTaskId]: "TO_DO" },
        }),
      );
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      await waitFor(() => {
        return expect(userDataWasNotUpdated()).toBe(true);
      });
    });

    it("does not update status when modal is closed", async () => {
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          taskProgress: { [formationTaskId]: "TO_DO" },
        }),
      );
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      fireEvent.click(screen.getByText(Config.formationDateModal.cancelButtonText));
      await waitFor(() => {
        return expect(userDataWasNotUpdated()).toBe(true);
      });
    });

    it("updates status and date of formation, and redirects user on save", async () => {
      jest.useFakeTimers();
      const id = formationTaskId;
      const startingPersonaForRoadmapUrl = generateProfileData({
        businessPersona: "STARTING",
      });
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({ profileData: startingPersonaForRoadmapUrl }),
      );
      await selectCompleted();

      const date = getCurrentDate().subtract(1, "month").date(1);
      selectDate(date);
      fireEvent.click(screen.getByText(Config.formationDateModal.saveButtonText));
      await waitFor(() => {
        expect(
          screen.queryByText(getTaskStatusUpdatedMessage("COMPLETED")),
        ).not.toBeInTheDocument();
      });
      await waitFor(() => {
        return expect(currentBusiness().profileData.dateOfFormation).toEqual(
          date.format(defaultDateFormat),
        );
      });
      expect(currentBusiness().taskProgress[id]).toEqual("COMPLETED");
      expect(mockPush).toHaveBeenCalledWith({
        pathname: ROUTES.dashboard,
        query: { fromFormBusinessEntity: "true" },
      });
    });

    it("shows warning modal and sets dateOfFormation to undefined if user sets back to not completed", async () => {
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          profileData: generateProfileData({ businessPersona: "STARTING" }),
        }),
      );
      await selectCompleted();
      const date = getCurrentDate().subtract(1, "month").date(1);
      selectDate(date);
      fireEvent.click(screen.getByText(Config.formationDateModal.saveButtonText));
      await waitFor(() => {
        return expect(currentBusiness().profileData.dateOfFormation).toEqual(
          date.format(defaultDateFormat),
        );
      });

      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));

      expect(screen.getByText(Config.formationDateModal.areYouSureModalHeader)).toBeInTheDocument();
      fireEvent.click(
        screen.getByText(Config.formationDateModal.areYouSureModalContinueButtonText),
      );
      await waitFor(() => {
        return expect(currentBusiness().profileData.dateOfFormation).toBeUndefined();
      });
    });

    it("does not show warning modal if status is not already completed", async () => {
      renderTaskCheckbox(formationTaskId, generateBusiness({}));
      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      expect(
        screen.queryByText(Config.formationDateModal.areYouSureModalHeader),
      ).not.toBeInTheDocument();
    });

    it("does not update dateOfFormation or status if user changes their mind", async () => {
      const id = formationTaskId;
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          profileData: generateProfileData({ businessPersona: "STARTING" }),
        }),
      );
      await selectCompleted();
      const date = getCurrentDate().subtract(1, "month").date(1);
      selectDate(date);
      fireEvent.click(screen.getByText(Config.formationDateModal.saveButtonText));
      await waitFor(() => {
        return expect(currentBusiness().profileData.dateOfFormation).toEqual(
          date.format(defaultDateFormat),
        );
      });

      fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
      fireEvent.click(
        screen.getAllByText(Config.formationDateModal.areYouSureModalCancelButtonText)[0],
      );
      expect(currentBusiness().taskProgress[id]).toEqual("COMPLETED");
      expect(currentBusiness().profileData.dateOfFormation).toEqual(date.format(defaultDateFormat));
    });
  });

  describe("wire mock is true", () => {
    const originalEnvironment = process.env;

    beforeEach(() => {
      process.env = {
        ...originalEnvironment,
        USE_WIREMOCK_FOR_FORMATION_AND_BUSINESS_SEARCH: "true",
      };
    });

    afterEach(() => {
      jest.resetModules();
      process.env = {
        ...originalEnvironment,
      };
    });

    it("updates task progress for wiremock formation completion when true", () => {
      const id = formationTaskId;
      renderTaskCheckbox(
        formationTaskId,
        generateBusiness({
          profileData: generateProfileData({ businessPersona: "STARTING" }),
          formationData: generateFormationData({
            completedFilingPayment: true,
            formationResponse: generateFormationSubmitResponse({
              success: true,
            }),
          }),
        }),
      );

      expect(currentBusiness().taskProgress[id]).toEqual("COMPLETED");
    });
  });

  const selectCompleted = async (): Promise<void> => {
    fireEvent.click(screen.getByTestId("change-task-progress-checkbox"));
    await screen.findByText(Config.taskProgress.TO_DO);
  };
});
