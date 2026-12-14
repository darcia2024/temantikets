import { changeUpdate, postOwnerUpdate } from "@/app/tracking-actions";
import { orderUpdates, type OrderKind, type OrderUpdateView } from "@/lib/tracking";
import { OrderTimeline } from "./order-timeline";
import { TrackingForm } from "./tracking-form";
import { SubmitButton } from "./submit-button";
import { Card, SectionTitle, Textarea } from "./ui";

const editor = (u: OrderUpdateView) => (
  <details className="mt-1">
    <summary className="cursor-pointer py-1 text-xs font-semibold text-brand-700">Ubah</summary>
    <form action={changeUpdate.bind(null, u.id)} className="mt-2 space-y-3">
      <Textarea name="message" aria-label="Isi kabar" rows={3} defaultValue={u.message} maxLength={1000} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isPublic" defaultChecked={u.isPublic} className="h-4 w-4" />
        Tampil ke customer
      </label>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="secondary">Simpan</SubmitButton>
        <SubmitButton variant="danger" name="do" value="hapus" confirm="Hapus kabar ini?">
          Hapus
        </SubmitButton>
      </div>
    </form>
  </details>
);

/** Admin order page: tracking timeline (owner + agent updates) and a form to post one. */
export async function AdminTrackingSection({
  kind,
  orderId,
  documentationHref,
}: {
  kind: OrderKind;
  orderId: number;
  documentationHref?: string;
}) {
  const updates = await orderUpdates(kind, orderId);
  const recent = documentationHref ? updates.slice(0, 1) : updates;
  const history = documentationHref ? updates.slice(1) : [];
  return (
    <>
      <SectionTitle>
        Tracking order{updates.length ? ` (${updates.length})` : ""}
      </SectionTitle>
      <Card className="space-y-5">
        <div id="tracking">
          <OrderTimeline updates={recent} showVisibility tone="admin" editor={editor} showPhotos={!documentationHref} />
        </div>
        {documentationHref && (
          <div className="flex flex-wrap items-center gap-3">
            <a href={documentationHref} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 hover:decoration-brand-700">
              Lihat dokumentasi kedatangan
            </a>
            {recent[0]?.file && (
              <a href={`/f/${recent[0].file.shareToken}`} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-800 underline">
                Buka lampiran kabar
              </a>
            )}
          </div>
        )}
        {history.length > 0 && (
          <details className="border-t border-ink/10 pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Riwayat tracking ({history.length})
            </summary>
            <div className="mt-3">
              <OrderTimeline updates={history} showVisibility tone="admin" editor={editor} />
            </div>
          </details>
        )}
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
