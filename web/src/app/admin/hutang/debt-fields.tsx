import { Field, Input, Select, Textarea } from "@/components/ui";
import type { DebtDirection } from "@/db/schema";
import type { DebtLine } from "@/lib/debts";
import { todayWib } from "@/lib/time";

/** The same fields for a new debt and for editing one. */
export function DebtFields({ debt, direction }: { debt?: DebtLine; direction: DebtDirection }) {
  return (
    <>
      <Field label="Siapa yang berhutang?">
        <Select name="direction" defaultValue={debt?.direction ?? direction} key={debt?.direction ?? direction}>
          <option value="piutang">Orang lain hutang ke gue</option>
          <option value="hutang">Gue hutang ke orang lain</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nama">
          <Input name="person" required maxLength={120} autoComplete="off" defaultValue={debt?.person} />
        </Field>
        <Field label="WhatsApp (opsional)">
          <Input name="wa" inputMode="tel" autoComplete="off" defaultValue={debt?.wa ?? ""} />
        </Field>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
        <Field label="Jumlah hutang">
          <Input name="amount" inputMode="decimal" required autoComplete="off" defaultValue={debt?.amount} />
        </Field>
        <Field label="Mata uang">
          <Select name="currency" defaultValue={debt?.currency ?? "IDR"}>
            <option value="IDR">Rp</option>
            <option value="USD">US$</option>
            <option value="EGP">LE</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tanggal hutang">
          <Input name="startedOn" type="date" defaultValue={debt?.startedOn ?? todayWib()} />
        </Field>
        <Field label="Jatuh tempo">
          <Input name="dueOn" type="date" defaultValue={debt?.dueOn ?? ""} />
        </Field>
      </div>
      <Field label="Catatan (opsional)">
        <Textarea name="note" rows={2} maxLength={1000} defaultValue={debt?.note ?? ""} />
      </Field>
    </>
  );
}