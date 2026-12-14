"use client";

import { useState, type ChangeEvent, type ComponentProps } from "react";
import { Input } from "./ui";

// Vercel refuses requests above 4.5 MB, so phone photos are shrunk in the browser first.
// JPEG here because Safari can't write WebP; the server stores it as WebP (lib/files.ts).
const MAX_SIDE = 2200;
const SHRINK_ABOVE = 700 * 1024;
const MAX_TOTAL = 4 * 1024 * 1024;

async function shrink(file: File, budget: number): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (file.size <= SHRINK_ABOVE && file.type !== "image/heic") return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const g = canvas.getContext("2d");
    if (!g) return file;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    let blob: Blob | null = null;
    for (const quality of [0.88, 0.75, 0.6]) {
      blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, "image/jpeg", quality),
      );
      if (!blob || blob.size <= budget) break;
    }
    if (!blob || (blob.size >= file.size && file.type !== "image/heic"))
      return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file; // A format this browser can't read: send it as it is.
  }
}

/** File input that shrinks big photos before they are sent. */
export function PhotoInput(props: Omit<ComponentProps<"input">, "type" | "onChange">) {
  const [note, setNote] = useState("");

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const files = [...(input.files ?? [])];
    input.setCustomValidity("");
    setNote("");
    if (files.length === 0) return;
    // Blocks submitting until the smaller files are in place.
    input.setCustomValidity("Foto sedang disiapkan, tunggu sebentar.");
    const ready = await Promise.all(
      files.map((f) => shrink(f, MAX_TOTAL / files.length)),
    );
    const box = new DataTransfer();
    ready.forEach((f) => box.items.add(f));
    input.files = box.files;
    const tooBig = ready.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL;
    const message = tooBig ? "File terlalu besar. Maksimal 4 MB sekali kirim." : "";
    input.setCustomValidity(message);
    setNote(message);
  }

  return (
    <>
      <Input {...props} type="file" onChange={onChange} />
      {note && (
        <span role="alert" className="mt-1 block text-xs font-medium text-red-700">
          {note}
        </span>
      )}
    </>
  );
}