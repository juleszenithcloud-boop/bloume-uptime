import { json, err, withAuth } from "@/lib/api";
import { duplicatePage } from "@/lib/pages";
export const POST = withAuth<{ id: string }>(async (_r, { params }) => {
  const copy = await duplicatePage((await params).id);
  return copy ? json(copy, 201) : err("Not found", 404);
}, { editor: true });
