import { generateUserData } from "@businessnjgovnavigator/shared";
import {
  generateElevatorSafetyRegistration,
  generateElevatorSafetyRegistrationSummary,
} from "@businessnjgovnavigator/shared/elevatorSafety";
import { render, screen } from "@testing-library/react";
import { ElevatorRegistrationStatusSummary } from "@/components/tasks/ElevatorRegistrationStatusSummary";
import { generateTask } from "@/test/factories";
import { WithStatefulUserData } from "@/test/mock/withStatefulUserData";

describe("<ElevatorRegistrationStatusSummary />", () => {
  it.each([
    { dateStarted: "2026-01-04T12:00:00Z", displayedDate: "January 4, 2026" },
    { dateStarted: "2026-12-21T12:00:00Z", displayedDate: "December 21, 2026" },
  ])("shows $displayedDate as the application date", ({ dateStarted, displayedDate }) => {
    render(
      <WithStatefulUserData initialUserData={generateUserData({})}>
        <ElevatorRegistrationStatusSummary
          task={generateTask({})}
          address={{ address1: "123 street", municipalityName: "Town Name" }}
          onEdit={jest.fn()}
          summary={generateElevatorSafetyRegistrationSummary({
            registrations: [generateElevatorSafetyRegistration({ dateStarted })],
          })}
        />
      </WithStatefulUserData>,
    );

    expect(screen.getByTestId("registration-0-date")).toHaveTextContent(displayedDate);
  });
});
