import { postOwnerUpdate } from "@/app/tracking-actions";
import { orderUpdates, type OrderKind } from "@/lib/tracking";
import { OrderTimeline } from "./order-timeline";
import { TrackingForm } from "./tracking-form";
import { Card, SectionTitle } from "./ui";

/** Admin order page: tracking timeline (owner + agent updates) and a form to post one. */
export async function AdminTrackingSection({
  kind,
  orderId,
}: {
  kind: OrderKind;
  orderId: number;
}) {
  const updates = await orderUpdates(kind, orderId);
  return (
    <>
      <SectionTitle>
        Tracking order{updates.length ? ` (${updates.length})` : ""}
      </SectionTitle>
      <Card className="space-y-5">
        <div id="tracking">
          <OrderTimeline updates={updates} showVisibility tone="admin" />
        </div>
        <div className="border-t border-gray-100 pt-4">
          <TrackingForm
            action={postOwnerUpdate.bind(null, kind, orderId)}
            ownerControls
          />
        </div>
      </Card>
    </>
  );
}
