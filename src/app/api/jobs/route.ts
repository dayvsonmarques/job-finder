import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { computeMatch, isGoodMatch, MIN_MATCH_SCORE, parseExcludedStacks } from "@/lib/ats-match";
import { DEFAULT_CONFIG_ID } from "@/lib/constants";
import { detectCity, detectState, detectWorkMode } from "@/lib/location";

async function backfillMatchScores() {
  const config = await prisma.searchConfig.findUnique({ where: { id: DEFAULT_CONFIG_ID } });
  const excludedStacks = config ? parseExcludedStacks(config.excludedStacks) : undefined;

  const pending = await prisma.job.findMany({
    where: { matchScore: null, matchedSkills: null },
    select: { id: true, title: true, description: true, tags: true },
  });

  for (const job of pending) {
    const match = computeMatch(job, excludedStacks);
    await prisma.job.update({
      where: { id: job.id },
      data: {
        matchScore: match.score,
        matchedSkills: match.matched.join(", "),
        missingSkills: match.missing.join(", "),
      },
    });
  }
}

export async function GET(request: NextRequest) {
  const filter = request.nextUrl.searchParams.get("filter") || "all";
  const minScore = Number(request.nextUrl.searchParams.get("minScore") ?? MIN_MATCH_SCORE);

  await backfillMatchScores();

  const where: Record<string, unknown> = {};
  if (filter === "favorite") where.isFavorite = true;
  if (filter === "submitted") where.isSubmitted = true;
  if (filter === "all" && minScore > 0) where.matchScore = { gte: minScore };

  const jobs = await prisma.job.findMany({
    where,
    orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }],
  });

  const filtered =
    filter === "all" && minScore > 0
      ? jobs.filter((job) =>
          isGoodMatch({
            score: job.matchScore,
            matched: job.matchedSkills?.split(", ").filter(Boolean) ?? [],
            missing: job.missingSkills?.split(", ").filter(Boolean) ?? [],
          })
        )
      : jobs;

  return NextResponse.json(
    filtered.map((job) => ({
      ...job,
      uf: detectState(job.location),
      city: detectCity(job.location),
      workMode: detectWorkMode(job),
    }))
  );
}
