import { exchangeForSession } from "@/lib/auth/gateway";

export async function POST(request: Request) {
  return exchangeForSession(request, "auth/register");
}
