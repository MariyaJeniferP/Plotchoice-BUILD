import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/rbac";
import {
  buildReportFilename,
  generateEstimatePdf,
  loadScopedProjectReportData,
} from "@/lib/reports";
import { projectIdSchema } from "@/lib/validation/project";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { user, response } = await requirePermission("report:download");
  if (response) return response;

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
  }

  try {
    const reportData = await loadScopedProjectReportData(user, parsedId.data);
    if (!reportData) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const pdfBuffer = generateEstimatePdf(reportData);
    const filename = buildReportFilename(reportData.project.projectName, "pdf");

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Generate PDF report error:", error);
    return NextResponse.json(
      { error: "Unable to generate PDF report right now." },
      { status: 500 }
    );
  }
}
