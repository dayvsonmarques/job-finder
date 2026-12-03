import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DEFAULT_CONFIG_ID } from "@/lib/constants";

export async function GET() {
  const config = await prisma.searchConfig.upsert({
    where: { id: DEFAULT_CONFIG_ID },
    update: {},
    create: { id: DEFAULT_CONFIG_ID },
  });

  return NextResponse.json(config);
}

export async function PUT(request: NextRequest) {
  const body = await request.json();

  const previous = await prisma.searchConfig.findUnique({ where: { id: DEFAULT_CONFIG_ID } });

  const config = await prisma.searchConfig.upsert({
    where: { id: DEFAULT_CONFIG_ID },
    update: {
      keywords: body.keywords,
      location: body.location,
      intervalHours: body.intervalHours,
      enabledSources: body.enabledSources ?? "",
      excludedStacks: body.excludedStacks ?? previous?.excludedStacks,
      isActive: body.isActive,
    },
    create: {
      id: DEFAULT_CONFIG_ID,
      keywords: body.keywords || "",
      location: body.location || "",
      intervalHours: body.intervalHours || 6,
      enabledSources: body.enabledSources ?? "",
      ...(body.excludedStacks !== undefined && { excludedStacks: body.excludedStacks }),
      isActive: body.isActive ?? true,
    },
  });

  // Stack selection changed → rescore every job on next listing.
  if (previous && previous.excludedStacks !== config.excludedStacks) {
    await prisma.job.updateMany({
      data: { matchScore: null, matchedSkills: null, missingSkills: null },
    });
  }

  return NextResponse.json(config);
}
