import { generateUserData } from "@businessnjgovnavigator/shared";
import { render, screen, within } from "@testing-library/react";
import { HousingRegistrationStatusSummary } from "@/components/tasks/HousingRegistrationStatusSummary";
import { generateTask } from "@/test/factories";
import { WithStatefulUserData } from "@/test/mock/withStatefulUserData";

describe("<HousingRegistrationStatusSummary />", () => {
  const renderSummaryWithStatus = (status: string): void => {
    render(
      <WithStatefulUserData initialUserData={generateUserData({})}>
        <HousingRegistrationStatusSummary
          task={generateTask({})}
          address={{ address1: "123 street", municipalityName: "Town Name" }}
          onEdit={jest.fn()}
          summary={{
            lookupStatus: "SUCCESSFUL",
            registrations: [
              { date: "2026-01-15", propertyInterestType: 1, id: "id-0", status, buildingCount: 3 },
            ],
          }}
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

  it("shows a cancel icon for a cancelled registration", () => {
    renderSummaryWithStatus("Cancelled");
    expect(queryStatusIcon()?.innerHTML).toContain("#cancel");
  });

  it("keeps the icon space empty for an unrecognized status", () => {
    renderSummaryWithStatus("UNRECOGNIZED STATUS");
    expect(queryStatusIcon()).not.toBeInTheDocument();
    expect(screen.getByTestId("registration-0-icon-placeholder")).toHaveClass(
      "usa-icon",
      "inline-icon",
    );
  });
});
