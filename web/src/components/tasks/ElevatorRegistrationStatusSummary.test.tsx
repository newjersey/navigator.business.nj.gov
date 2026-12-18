import { generateUserData } from "@businessnjgovnavigator/shared";
import {
  generateElevatorSafetyRegistration,
  generateElevatorSafetyRegistrationSummary,
} from "@businessnjgovnavigator/shared/elevatorSafety";
import { render, screen, within } from "@testing-library/react";
import { ElevatorRegistrationStatusSummary } from "@/components/tasks/ElevatorRegistrationStatusSummary";
import { generateTask } from "@/test/factories";
import { WithStatefulUserData } from "@/test/mock/withStatefulUserData";

describe("<ElevatorRegistrationStatusSummary />", () => {
  const renderSummaryWithStatus = (status: string): void => {
    render(
      <WithStatefulUserData initialUserData={generateUserData({})}>
        <ElevatorRegistrationStatusSummary
          task={generateTask({})}
          address={{ address1: "123 street", municipalityName: "Town Name" }}
          onEdit={jest.fn()}
          summary={generateElevatorSafetyRegistrationSummary({
            registrations: [generateElevatorSafetyRegistration({ status })],
          })}
        />
      </WithStatefulUserData>,
    );
  };

  const queryStatusIcon = (): HTMLElement | null => {
    return within(screen.getByTestId("registration-0")).queryByRole("img", { hidden: true });
  };

  it("shows a check icon for an approved registration", () => {
    renderSummaryWithStatus("Approved");
    expect(queryStatusIcon()?.innerHTML).toContain("#check_circle");
  });

  it("shows a cancel icon for a rejected registration", () => {
    renderSummaryWithStatus("Rejected");
    expect(queryStatusIcon()?.innerHTML).toContain("#cancel");
  });

  it.each(["Cancelled", "UNRECOGNIZED STATUS"])("keeps the icon space empty for %s", (status) => {
    renderSummaryWithStatus(status);
    expect(queryStatusIcon()).not.toBeInTheDocument();
    expect(screen.getByTestId("registration-0-icon-placeholder")).toHaveClass(
      "usa-icon",
      "inline-icon",
    );
  });
});
