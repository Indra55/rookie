import { hasSarvam } from "@/lib/sarvam";

/** Whether Indian-language voice, mic and translation are switched on here. */
export function GET() {
  return Response.json({ sarvam: hasSarvam() });
}
