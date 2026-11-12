import { CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { type Action, Actions } from "../components/Actions";

// The Details card's header, read-only or editing alike: its title and the record's actions.
export function DetailsHeader({ headingId, actions = [] }: { headingId: string; actions?: readonly Action[] }) {
  return (
    <CardHeader className="items-center">
      <CardTitle id={headingId} role="heading" aria-level={2} className="text-card-title">
        Details
      </CardTitle>
      {actions.length > 0 && (
        <CardAction className="self-center">
          <Actions actions={actions} />
        </CardAction>
      )}
    </CardHeader>
  );
}
