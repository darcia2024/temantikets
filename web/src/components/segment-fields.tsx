import { Field, Input } from "@/components/ui";
import type { FlightSegment } from "@/db/schema";
import { MAX_SEGMENTS } from "@/lib/itinerary";

/** Admin inputs for an itinerary, one row per flight. Read back with parseSegments(). */
export function SegmentFields({
  segments,
  airlineList,
  rows = MAX_SEGMENTS,
  openFirst = true,
}: {
  segments?: FlightSegment[];
  /** id of the <datalist> with airline names. */
  airlineList: string;
  rows?: number;
  /** Show the first row open even when nothing is filled in. */
  openFirst?: boolean;
}) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => {
        const s = segments?.[i];
        const filled = !!s || (i === 0 && openFirst);
        return (
          <details
            key={i}
            open={filled}
            className="rounded-xl bg-white p-3 ring-1 ring-ink/5"
          >
            <summary className="cursor-pointer text-sm font-medium">
              Penerbangan {i + 1}
              {s
                ? ` · ${s.flightNo} ${s.from} → ${s.to}`
                : i > 0 || !openFirst
                  ? " (opsional)"
                  : ""}
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="No. penerbangan">
                <Input
                  name={`seg${i}_flightNo`}
                  defaultValue={s?.flightNo ?? ""}
                  placeholder="SV 817"
                  className="uppercase"
                />
              </Field>
              <Field label="Maskapai (jika beda)">
                <Input
                  name={`seg${i}_airline`}
                  list={airlineList}
                  defaultValue={s?.airline ?? ""}
                />
              </Field>
              <Field label="Dari">
                <Input
                  name={`seg${i}_from`}
                  defaultValue={s?.from ?? ""}
                  placeholder="CGK"
                  maxLength={3}
                  className="uppercase"
                />
              </Field>
              <Field label="Ke">
                <Input
                  name={`seg${i}_to`}
                  defaultValue={s?.to ?? ""}
                  placeholder="JED"
                  maxLength={3}
                  className="uppercase"
                />
              </Field>
              <div className="col-span-2">
                <Field label="Berangkat (waktu lokal)">
                  <Input
                    name={`seg${i}_depart`}
                    type="datetime-local"
                    defaultValue={s?.depart ?? ""}
                  />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Tiba (waktu lokal)">
                  <Input
                    name={`seg${i}_arrive`}
                    type="datetime-local"
                    defaultValue={s?.arrive ?? ""}
                  />
                </Field>
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
