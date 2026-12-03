import { NextResponse } from "next/server";
import { isGroqConfigured, isRapidApiConfigured, isAdzunaConfigured, isOpenAiConfigured } from "@/lib/ai";

export async function GET() {
  return NextResponse.json({
    groq: isGroqConfigured(),
    rapidApi: isRapidApiConfigured(),
    adzuna: isAdzunaConfigured(),
    openai: isOpenAiConfigured(),
  });
}
